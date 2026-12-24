import { describe, expect, it } from "vitest";
import {
  prepareVehiclePayload,
  sanitizeSearch,
  validateImage,
  validateVehicleDraft,
  validateVehicleSelections,
  vehicleValuesFromFormData,
} from "../static-site/inventory.js";

const validDraft = {
  brand_id: "7b2c9d4e-6f8a-4b1c-9d3e-5f7a0b2c4d61",
  model_id: "3f8a1c2e-5b7d-4e9a-8c1f-2a6b9d0e4f11",
  year: "2020",
  currency: "GHS",
};
const lookups = {
  vehicle_body_types: [],
  vehicle_categories: [],
  vehicle_conditions: [],
  fuel_types: [],
  transmission_types: [],
  drivetrain_types: [],
  colours: [],
};
const options = {
  brands: [{ id: validDraft.brand_id, name: "Mercedes-Benz", is_active: true }],
  models: [
    {
      id: validDraft.model_id,
      name: "C-Class",
      brand_id: validDraft.brand_id,
      is_active: true,
    },
  ],
  lookups,
  features: [],
};

describe("static inventory form validation", () => {
  it("requires a real model selection, valid year and supported currency", () => {
    expect(validateVehicleDraft(validDraft)).toEqual([]);
    expect(
      validateVehicleDraft({ ...validDraft, model_id: "", year: "1949", currency: "EUR" }),
    ).toEqual([
      "Choose a make and model.",
      "Year must be between 1950 and 2100.",
      "Choose GHS or USD.",
    ]);
  });

  it("rejects malformed numbers, unsafe video URLs and invalid JSON specifications", () => {
    const errors = validateVehicleDraft({
      ...validDraft,
      price: "-1",
      mileage_km: "2.5",
      video_url: "javascript:alert(1)",
      extra_specs: "[]",
    });
    expect(errors).toContain("price must be a non-negative amount with up to two decimals.");
    expect(errors).toContain("mileage km must be a non-negative whole number.");
    expect(errors).toContain("Video link must start with https://.");
    expect(errors).toContain("Additional specifications must be a JSON object.");
  });

  it("sanitizes search text before it is added to PostgREST filter syntax", () => {
    expect(sanitizeSearch("BMW, X5%_(2020)!")).toBe("BMW X52020");
  });

  it("rejects inactive or unrelated catalogue selections", () => {
    const options = {
      brands: [
        {
          id: validDraft.brand_id,
          name: "Mercedes-Benz",
          is_active: true,
        },
      ],
      models: [
        {
          id: validDraft.model_id,
          brand_id: "7b2c9d4e-6f8a-4b1c-9d3e-5f7a0b2c4d61",
          is_active: false,
        },
      ],
      lookups,
      features: [],
    };
    expect(
      validateVehicleSelections(
        { ...validDraft, brand_id: "f948f3f5-4db4-4f4a-a849-8af17a9b5b77" },
        [],
        options,
      ),
    ).toEqual([
      "Choose an active make.",
      "Choose an active make and model.",
      "Choose a model belonging to the selected make.",
    ]);
  });

  it("builds separate public and private RPC payloads", () => {
    const payload = prepareVehiclePayload(
      {
        ...validDraft,
        price: "120000.50",
        acquisition_cost: "90000",
        vin: "PRIVATE-VIN",
        internal_notes: "Staff only",
        is_negotiable: "on",
        extra_specs: '{"engine":"V6"}',
        status: "sold",
        publication_status: "published",
      },
      [],
      options,
    );
    expect(payload.details).toMatchObject({
      slug: "2020-mercedes-benz-c-class",
      price: 120000.5,
      is_negotiable: true,
      extra_specs: { engine: "V6" },
    });
    expect(payload.details).not.toHaveProperty("vin");
    expect(payload.details).not.toHaveProperty("acquisition_cost");
    expect(payload.details).not.toHaveProperty("internal_notes");
    expect(payload.details).not.toHaveProperty("status");
    expect(payload.details).not.toHaveProperty("publication_status");
    expect(payload.secret).toEqual({
      vin: "PRIVATE-VIN",
      acquisition_cost: 90000,
      internal_notes: "Staff only",
    });
  });

  it("reads form entries from the iterator and preserves every selected feature", () => {
    const data = new FormData();
    data.append("year", "2020");
    data.append("features", "first");
    data.append("features", "second");
    data.append("photos", new Blob(["image"]), "car.jpg");
    expect(vehicleValuesFromFormData(data)).toEqual({
      values: { year: "2020", is_negotiable: "" },
      featureIds: ["first", "second"],
    });
  });
});

describe("static vehicle photo validation", () => {
  it("checks actual file bytes and the bucket size limit", () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0]);
    expect(validateImage({ size: jpeg.length, type: "image/jpeg" }, jpeg)).toBe("");
    expect(validateImage({ size: jpeg.length, type: "image/png" }, jpeg)).toContain("valid JPEG");
    expect(validateImage({ size: 4 * 1024 * 1024, type: "image/jpeg" }, jpeg)).toContain("3.5 MB");
  });
});
