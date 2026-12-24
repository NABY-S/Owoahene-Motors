import { describe, expect, it } from "vitest";
import { range, toCsv } from "@/features/reports/reports";
import { mergeBusiness } from "@/features/settings/schema";

describe("reports", () => {
  it("neutralises spreadsheet formulas and quotes text", () => {
    const csv = toCsv([{ name: '=HYPERLINK("x")', price: -5 }]);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).toContain('"-5"');
  });
  it("defaults to twelve months and repairs reversed dates", () => {
    const today = new Date("2026-12-23T00:00:00Z");
    expect(range(undefined, undefined, today)).toEqual({ from: "2026-01-01", to: "2026-12-23" });
    expect(range("2026-05-01", "2026-04-01", today)).toEqual({
      from: "2026-04-01",
      to: "2026-05-01",
    });
    expect(range("junk", "2026-13-45", today).to).toBe("2026-12-23");
  });
});

describe("business details", () => {
  it("uses saved values and ignores damaged ones", () => {
    expect(mergeBusiness({ whatsapp: "0260867482" }).whatsapp).toBe("0260867482");
    expect(mergeBusiness({ whatsapp: "nope" }).whatsapp).toBe("0244291114");
  });
});
