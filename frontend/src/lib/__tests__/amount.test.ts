import { describe, it, expect } from "vitest";
import { sanitizeAmountExpression, sumAmounts } from "../amount";

describe("sumAmounts", () => {
  it("returns a single amount unchanged", () => {
    expect(sumAmounts("1500")).toBe(1500);
    expect(sumAmounts("40000.00")).toBe(40000);
  });

  it("adds several amounts, ignoring spaces", () => {
    expect(sumAmounts("1500 + 2000 + 500")).toBe(4000);
    expect(sumAmounts("1500+2000.50")).toBe(3500.5);
  });

  it("accepts a comma as the decimal separator", () => {
    expect(sumAmounts("10,5 + 0,25")).toBe(10.75);
  });

  it("avoids floating point drift", () => {
    expect(sumAmounts("0.1 + 0.2")).toBe(0.3);
  });

  it("returns null for empty or half-typed input so a wrong amount is never submitted", () => {
    expect(sumAmounts("")).toBeNull();
    expect(sumAmounts("1500 +")).toBeNull();
    expect(sumAmounts("+ 1500")).toBeNull();
    expect(sumAmounts("1500 ++ 200")).toBeNull();
    expect(sumAmounts("12.3.4")).toBeNull();
  });
});

describe("sanitizeAmountExpression", () => {
  it("keeps digits, separators, plus and spaces only", () => {
    expect(sanitizeAmountExpression("15a00 + 2,5-€")).toBe("1500 + 2,5");
  });
});
