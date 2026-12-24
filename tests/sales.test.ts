import { describe, expect, it } from "vitest";
import { amount } from "@/features/sales/schema";

describe("money entry", () => {
  it("accepts commas and two decimals", () => {
    expect(amount.parse("1,250,000.50")).toBe(1250000.5);
  });
  it("rejects negatives, blanks and exponents", () => {
    for (const bad of ["-1", "", "1e9", "10.999", "abc"]) {
      expect(amount.safeParse(bad).success).toBe(false);
    }
  });
});
