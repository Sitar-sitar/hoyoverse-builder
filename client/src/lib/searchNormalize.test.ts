import { describe, expect, it } from "vitest";
import { matchesSearchQuery, normalizeSearchText } from "./searchNormalize";

describe("searchNormalize", () => {
  it("normalizes NFKC fullwidth/halfwidth, case, katakana/hiragana, whitespace, and middle dots", () => {
    expect(normalizeSearchText("ルアン・メェイ")).toBe("るあんめぇい");
    expect(normalizeSearchText("ﾙｱﾝ･ﾒｪｲ")).toBe("るあんめぇい");
    expect(normalizeSearchText("ルアン メェイ")).toBe("るあんめぇい");
    expect(normalizeSearchText("ＳＰ / Sp")).toBe("sp/sp");
    expect(normalizeSearchText("カフカ")).toBe("かふか");
    expect(normalizeSearchText("丹恒・飲月")).toBe("丹恒飲月");
    expect(normalizeSearchText("丹恒 飲月")).toBe("丹恒飲月");
  });

  it("matches across variant Japanese spellings", () => {
    expect(matchesSearchQuery(["丹恒・飲月"], "丹恒 飲月")).toBe(true);
    expect(matchesSearchQuery(["ルアン・メェイ"], "ﾙｱﾝﾒｪｲ")).toBe(true);
    expect(matchesSearchQuery(["ホタル"], "ほたる")).toBe(true);
    expect(matchesSearchQuery(["SP"], "ｓｐ")).toBe(true);
    expect(matchesSearchQuery(["ホタル"], "黄泉")).toBe(false);
    expect(matchesSearchQuery(["ホタル"], "  ・ ")).toBe(true);
  });
});
