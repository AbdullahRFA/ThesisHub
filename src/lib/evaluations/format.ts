export function formatMark(value: number | string): string {
  const source = String(value).trim();
  if (!/^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(source)) return "0.00";
  const [mantissa, exponentText] = source.toLowerCase().split("e");
  const exponent = Number(exponentText ?? 0);
  const [integerPart, fractionPart = ""] = mantissa.includes(".") ? mantissa.split(".") : [mantissa, ""];
  const digits = `${integerPart}${fractionPart}`;
  const decimalPosition = integerPart.length + exponent;
  const expanded = decimalPosition <= 0
    ? `0.${"0".repeat(-decimalPosition)}${digits}`
    : decimalPosition >= digits.length
      ? `${digits}${"0".repeat(decimalPosition - digits.length)}`
      : `${digits.slice(0, decimalPosition)}.${digits.slice(decimalPosition)}`;
  const [whole = "0", fraction = ""] = expanded.split(".");
  let cents = BigInt(whole) * BigInt(100) + BigInt(fraction.padEnd(2, "0").slice(0, 2) || "0");
  if (Number(fraction[2] ?? "0") >= 5) cents += BigInt(1);
  return `${cents / BigInt(100)}.${String(cents % BigInt(100)).padStart(2, "0")}`;
}
