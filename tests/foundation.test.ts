import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import vehicles from "../data/sample/vehicles.json";
import { business } from "@/config/business";
import { isRole } from "@/lib/auth/roles";
import { parsePublicEnv } from "@/lib/env";
import { toInternationalGh, whatsappLink } from "@/lib/format";

describe("environment", () => {
  it("treats blank Supabase values as not configured", () => {
    const env = parsePublicEnv({ NEXT_PUBLIC_SUPABASE_URL: "" });
    expect(env.NEXT_PUBLIC_SUPABASE_URL).toBeUndefined();
  });
  it("rejects a malformed URL", () => {
    expect(() => parsePublicEnv({ NEXT_PUBLIC_SUPABASE_URL: "nope" })).toThrow();
  });
});

describe("phone numbers", () => {
  it("converts both dealership numbers", () => {
    expect(business.phones.map(toInternationalGh)).toEqual(["233244291114", "233260867482"]);
  });
  it("encodes the WhatsApp message", () => {
    expect(whatsappLink("0244291114", "Hi there")).toBe(
      "https://wa.me/233244291114?text=Hi%20there",
    );
  });
  it("rejects short numbers", () => {
    expect(() => toInternationalGh("024")).toThrow();
  });
});

describe("roles", () => {
  it("accepts only known roles", () => {
    expect(isRole("sales_rep")).toBe(true);
    expect(isRole("admin")).toBe(false);
    expect(isRole(undefined)).toBe(false);
  });
});

describe("sample data", () => {
  it("is flagged as sample and points to real files", () => {
    for (const vehicle of vehicles) {
      expect(vehicle.isSample).toBe(true);
      for (const image of vehicle.images) expect(existsSync(`public${image}`)).toBe(true);
    }
  });
});
