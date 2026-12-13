import { describe, expect, it } from "vitest";
import { formatMark } from "@/lib/evaluations/format";

describe("formatMark", () => {
  it("rounds half up to two decimals for display", () => {
    expect(formatMark("1.005")).toBe("1.01");
    expect(formatMark("19.995")).toBe("20.00");
    expect(formatMark("20.994")).toBe("20.99");
  });

  it("formats exact integer, small decimal, and exponent values", () => {
    expect(formatMark(100)).toBe("100.00");
    expect(formatMark("0.5")).toBe("0.50");
    expect(formatMark("1e-3")).toBe("0.00");
  });
});
