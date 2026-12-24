import { describe, expect, it } from "vitest";
import { accraToIso, normalisePhone, request } from "@/features/crm/schema";

describe("requests", () => {
  it("matches the same Ghana number written differently", () => {
    for (const input of ["024 429 1114", "+233244291114", "233244291114"]) {
      expect(normalisePhone(input)).toBe("0244291114");
    }
    expect(normalisePhone("+447911123456")).toBe("+447911123456");
    expect(normalisePhone("12345")).toBeNull();
  });
  it("reads times as Accra time", () => {
    expect(accraToIso("2027-01-04T10:30")).toBe("2027-01-04T10:30:00.000Z");
    expect(accraToIso("tomorrow")).toBeNull();
  });
  it("needs consent", () => {
    const base = {
      full_name: "Ama",
      phone: "0244291114",
      email: "",
      message: "",
      vehicle: "",
      kind: "general",
    };
    expect(request.safeParse(base).success).toBe(false);
    expect(request.safeParse({ ...base, consent: "on" }).success).toBe(true);
  });
});
