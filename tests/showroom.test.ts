import { describe, expect, it } from "vitest";
import { parseFilters, toQuery } from "@/features/showroom/filters";

const id = "3f8a1c2e-5b7d-4e9a-8c1f-2a6b9d0e4f11";

describe("search filters", () => {
  it("keeps valid values and drops the rest", () => {
    const f = parseFilters({
      make: id,
      fuel: "1 or 1=1",
      price_max: "500,000",
      sort: "constructor",
      page: "-3",
    });
    expect(f.ids).toEqual({ make: id });
    expect(f.ranges).toEqual({ price_max: 500000 });
    expect(f.sort).toBe("newest");
    expect(f.page).toBe(1);
  });
  it("round-trips through the address", () => {
    const f = parseFilters({ body: id, year_from: "2019", sort: "price_low" });
    const again = parseFilters(Object.fromEntries(new URLSearchParams(toQuery(f, 2))));
    expect(again).toEqual({ ...f, page: 2 });
  });
});
