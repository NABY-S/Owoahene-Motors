import { describe, expect, it } from "vitest";
import { imageType, parseVehicle, slugify } from "@/features/inventory/schema";
import { money } from "@/lib/format";

const base = {
  model_id: "3f8a1c2e-5b7d-4e9a-8c1f-2a6b9d0e4f11",
  year: "2020",
  currency: "GHS",
};

describe("vehicle form", () => {
  it("separates private values from public ones", () => {
    const { details, secret } = parseVehicle({ ...base, price: "1,200", acquisition_cost: "900" });
    expect(details.price).toBe(1200);
    expect(details).not.toHaveProperty("acquisition_cost");
    expect(secret.acquisition_cost).toBe(900);
  });
  it("cannot set status or publication", () => {
    const { details } = parseVehicle({ ...base, status: "sold", publication_status: "published" });
    expect(details).not.toHaveProperty("status");
    expect(details).not.toHaveProperty("publication_status");
  });
  it("rejects bad input", () => {
    expect(() => parseVehicle({ ...base, year: "" })).toThrow("Year is required");
    expect(() => parseVehicle({ ...base, mileage_km: "-1" })).toThrow();
    expect(() => parseVehicle({ ...base, video_url: "javascript:alert(1)" })).toThrow();
  });
});

describe("helpers", () => {
  it("checks image contents", () => {
    expect(imageType(new Uint8Array([0xff, 0xd8, 0xff, 0]))?.ext).toBe("jpg");
    expect(imageType(new TextEncoder().encode("<svg></svg>"))).toBeNull();
  });
  it("builds slugs and prices", () => {
    expect(slugify("2020 Mercedes-Benz C-Class")).toBe("2020-mercedes-benz-c-class");
    expect(money(185000, "GHS")).toBe("GH₵ 185,000");
    expect(money(null, "GHS")).toBe("No price");
  });
});
