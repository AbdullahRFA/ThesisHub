import type { AllocationGroup, AllocationRankingMethod } from "./types";

interface Decimal {
  coefficient: bigint;
  scale: number;
}

function decimal(value: number): Decimal {
  if (!Number.isFinite(value)) {
    throw new RangeError("CGPA values must be finite numbers");
  }

  const text = value.toString().toLowerCase();
  const [mantissa, exponentText] = text.split("e");
  const exponent = exponentText ? Number(exponentText) : 0;
  const [whole, fraction = ""] = mantissa!.split(".");
  const digits = `${whole}${fraction}`;
  let coefficient = BigInt(digits);
  const scale = fraction.length - exponent;

  if (scale < 0) {
    coefficient *= BigInt(10) ** BigInt(-scale);
    return { coefficient, scale: 0 };
  }

  return { coefficient, scale };
}

function compareDecimals(left: Decimal, right: Decimal): number {
  const scale = Math.max(left.scale, right.scale);
  const leftValue = left.coefficient * BigInt(10) ** BigInt(scale - left.scale);
  const rightValue = right.coefficient * BigInt(10) ** BigInt(scale - right.scale);
  return leftValue === rightValue ? 0 : leftValue > rightValue ? 1 : -1;
}

function compareAverages(left: AllocationGroup, right: AllocationGroup): number {
  if (left.members.length === 0 || right.members.length === 0) {
    throw new RangeError("Allocation groups must contain at least one member");
  }

  const values = [...left.members, ...right.members].map((member) =>
    decimal(member.cgpa),
  );
  const commonScale = Math.max(...values.map((value) => value.scale));
  const leftSum = left.members.reduce(
    (sum, member) =>
      sum + decimal(member.cgpa).coefficient * BigInt(10) ** BigInt(commonScale - decimal(member.cgpa).scale),
    BigInt(0),
  );
  const rightSum = right.members.reduce(
    (sum, member) =>
      sum + decimal(member.cgpa).coefficient * BigInt(10) ** BigInt(commonScale - decimal(member.cgpa).scale),
    BigInt(0),
  );
  const leftScaled = leftSum * BigInt(right.members.length);
  const rightScaled = rightSum * BigInt(left.members.length);
  return leftScaled === rightScaled ? 0 : leftScaled > rightScaled ? 1 : -1;
}

function compareHighest(left: AllocationGroup, right: AllocationGroup): number {
  if (left.members.length === 0 || right.members.length === 0) {
    throw new RangeError("Allocation groups must contain at least one member");
  }

  const highest = (group: AllocationGroup) =>
    group.members.reduce((best, member) => {
      const candidate = decimal(member.cgpa);
      return compareDecimals(candidate, best) > 0 ? candidate : best;
    }, decimal(group.members[0]!.cgpa));

  return compareDecimals(highest(left), highest(right));
}

function compareSubmissionTimes(left: AllocationGroup, right: AllocationGroup): number {
  if (left.preferenceSubmittedAt === right.preferenceSubmittedAt) return 0;
  if (left.preferenceSubmittedAt === null) return 1;
  if (right.preferenceSubmittedAt === null) return -1;
  return left.preferenceSubmittedAt < right.preferenceSubmittedAt ? -1 : 1;
}

/** Orders preference groups first, then no-preference groups, using stable SRS tie-breakers. */
export function rankGroups(
  groups: readonly AllocationGroup[],
  rankingMethod: AllocationRankingMethod,
): AllocationGroup[] {
  return [...groups].sort((left, right) => {
    const leftHasPreferences = left.preferences.length > 0;
    const rightHasPreferences = right.preferences.length > 0;
    if (leftHasPreferences !== rightHasPreferences) return leftHasPreferences ? -1 : 1;

    const primary =
      rankingMethod === "highest_member"
        ? compareHighest(left, right)
        : compareAverages(left, right);
    if (primary !== 0) return -primary;

    const secondary =
      rankingMethod === "highest_member"
        ? compareAverages(left, right)
        : compareHighest(left, right);
    if (secondary !== 0) return -secondary;

    if (leftHasPreferences) {
      const submission = compareSubmissionTimes(left, right);
      if (submission !== 0) return submission;
    }

    return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
  });
}
