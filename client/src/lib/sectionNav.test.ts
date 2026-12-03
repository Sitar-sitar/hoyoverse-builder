import { describe, expect, it } from "vitest";
import { HOME_SECTION_IDS, resolveActiveSectionId } from "./sectionNav";

describe("sectionNav", () => {
  it("picks the first visible section in document order", () => {
    expect(
      resolveActiveSectionId({
        visibleIds: ["section-parties", "section-constellations"],
        scrollY: 300,
        innerHeight: 800,
        scrollHeight: 3000,
      }),
    ).toBe("section-constellations");
  });

  it("falls back to the first section when nothing is intersecting", () => {
    expect(
      resolveActiveSectionId({
        visibleIds: [],
        scrollY: 0,
        innerHeight: 800,
        scrollHeight: 3000,
      }),
    ).toBe(HOME_SECTION_IDS[0]);
  });

  it("activates the last section when scrolled to the bottom of the page", () => {
    expect(
      resolveActiveSectionId({
        visibleIds: ["section-upgrades"],
        scrollY: 2180,
        innerHeight: 800,
        scrollHeight: 3000,
      }),
    ).toBe("section-relics");
  });
});
