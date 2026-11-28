import { describe, expect, it } from "vitest";
import { SITE } from "@/lib/site";

describe("SITE scaffold constant", () => {
  it("exposes the GADE site name", () => {
    expect(SITE.name).toBe("GADE");
  });

  it("starts in the coming_soon phase", () => {
    expect(SITE.phase).toBe("coming_soon");
  });
});
