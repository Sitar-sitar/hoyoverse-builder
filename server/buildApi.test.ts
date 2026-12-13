import { describe, expect, it } from "vitest";
import { exclusionErrors, glossaryTranslationFiles, isGlossaryTranslation } from "../scripts/build-api.mjs";

/** API bundle から用語集の翻訳生成物を外す判定と検査（設計: 修正設計書_本番APIのメモリ不足OOMKilled対策 §4.2）。 */

const onDisk = ["content/translations/en/glossary_hsr.ts", "content/translations/zh-CN/glossary_hsr.ts"];
const inputs = ["content/catalog.ts", "content/translations/en/batch33.ts",
  "empty-glossary-translation:content/translations/en/glossary_hsr.ts"];

describe("build-api glossary translation exclusion", () => {
  it.each([
    "content/translations/en/glossary_hsr.ts",
    "content\\translations\\zh-CN\\glossary_zzz.ts",
    "content/translations/en/glossary_categories.ts",
  ])("targets %s", file => {
    expect(isGlossaryTranslation(file)).toBe(true);
  });

  it.each([
    "content/translations/en/ui_components_SiteHeader_glossary1.ts",
    "content/translations/en/ui_pages_Glossary.ts",
    "content/translations/en/Glossary_hsr.ts",
    "content/ja/glossary/hsr.ts",
  ])("keeps %s", file => {
    expect(isGlossaryTranslation(file)).toBe(false);
  });

  it("accepts a bundle where exactly the files on disk were replaced", () => {
    expect(exclusionErrors({ inputs, replaced: onDisk, onDisk })).toEqual([]);
  });

  it("fails when a target is still a bundle input", () => {
    const errors = exclusionErrors({ inputs: [...inputs, "content/translations/en/glossary_new.ts"], replaced: onDisk, onDisk });
    expect(errors).toEqual([expect.stringContaining("check 1")]);
  });

  it("fails when a file on disk was not replaced", () => {
    const errors = exclusionErrors({ inputs, replaced: onDisk.slice(1), onDisk });
    expect(errors).toEqual([expect.stringContaining(`not replaced: ${onDisk[0]}`)]);
  });

  it("fails when a file outside the pattern was replaced", () => {
    const errors = exclusionErrors({ inputs, replaced: [...onDisk, "content/translations/en/batch33.ts"], onDisk });
    expect(errors).toEqual([expect.stringContaining("check 2"), expect.stringContaining("check 3")]);
  });

  it("fails when there is no target on disk", () => {
    expect(exclusionErrors({ inputs, replaced: [], onDisk: [] })).toEqual([expect.stringContaining("no glossary translation files")]);
  });

  it("finds the eight generated glossary translations on disk", () => {
    expect(glossaryTranslationFiles()).toEqual(["en", "zh-CN"].flatMap(language =>
      ["categories", "genshin", "hsr", "zzz"].map(name => `content/translations/${language}/glossary_${name}.ts`)));
  });
});
