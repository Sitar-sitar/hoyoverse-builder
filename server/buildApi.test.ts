import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import {
  exclusionErrors, glossaryInputErrors, glossaryInputFiles, glossaryJapaneseSourceFiles, glossaryTranslationFiles,
  isGlossaryJapaneseSource, isGlossaryTranslation, toAsciiSource,
} from "../scripts/build-api.mjs";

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

/** 用語集の日本語原文の生成物を API bundle から外す判定と検査（設計 §4.6.1・§4.6.2・§4.6.6）。 */
describe("build-api glossary Japanese source exclusion", () => {
  const rule = { name: "japanese-source", noun: "glossary Japanese source", matches: isGlossaryJapaneseSource, contents: "" };
  const sourcesOnDisk = ["content/ja/glossary/hsr.ts", "content/ja/glossary/zzz.ts"];
  const sourceInputs = ["content/catalog.ts", "content/glossary/hsr.ts", "content/ja/guides/batch33.ts", "empty-glossary-generated:content/ja/glossary/hsr.ts"];

  it.each([
    "content/ja/glossary/hsr.ts",
    "content\\ja\\glossary\\categories.ts",
  ])("targets %s", file => {
    expect(isGlossaryJapaneseSource(file)).toBe(true);
  });

  it.each([
    "content/glossary/hsr.ts",
    "content/ja/guides/batch33.ts",
    "content/ja/Glossary/hsr.ts",
    "content/ja/glossary/sub/x.ts",
    "content/translations/en/glossary_hsr.ts",
  ])("keeps %s", file => {
    expect(isGlossaryJapaneseSource(file)).toBe(false);
  });

  it("accepts a bundle where exactly the Japanese source files on disk were replaced", () => {
    expect(exclusionErrors({ inputs: sourceInputs, replaced: sourcesOnDisk, onDisk: sourcesOnDisk, rule })).toEqual([]);
  });

  it("fails when a Japanese source file is still a bundle input", () => {
    const errors = exclusionErrors({ inputs: [...sourceInputs, "content/ja/glossary/new.ts"], replaced: sourcesOnDisk, onDisk: sourcesOnDisk, rule });
    expect(errors).toEqual([expect.stringContaining("check 1")]);
  });

  it("fails when a Japanese source file on disk was not replaced", () => {
    const errors = exclusionErrors({ inputs: sourceInputs, replaced: sourcesOnDisk.slice(1), onDisk: sourcesOnDisk, rule });
    expect(errors).toEqual([expect.stringContaining(`not replaced: ${sourcesOnDisk[0]}`)]);
  });

  it("fails when a file outside the Japanese source pattern was replaced, including the glossary inputs", () => {
    const errors = exclusionErrors({ inputs: sourceInputs, replaced: [...sourcesOnDisk, "content/glossary/hsr.ts"], onDisk: sourcesOnDisk, rule });
    expect(errors).toEqual([expect.stringContaining("check 2"), expect.stringContaining("check 3")]);
  });

  it("fails when there is no Japanese source file on disk", () => {
    expect(exclusionErrors({ inputs: sourceInputs, replaced: [], onDisk: [], rule })).toEqual([expect.stringContaining("no glossary Japanese source files")]);
  });

  it("check 4: fails when a glossary input is missing from the bundle inputs", () => {
    const required = ["content/glossary/hsr.ts", "content/glossary/zzz.ts"];
    expect(glossaryInputErrors({ inputs: [...sourceInputs, "content/glossary/zzz.ts"], required })).toEqual([]);
    expect(glossaryInputErrors({ inputs: sourceInputs, required })).toEqual([expect.stringContaining("check 4")]);
    expect(glossaryInputErrors({ inputs: sourceInputs, required: [] })).toEqual([expect.stringContaining("check 4")]);
  });

  it("finds the four generated Japanese source files and four glossary inputs on disk", () => {
    expect(glossaryJapaneseSourceFiles()).toEqual(["categories", "genshin", "hsr", "zzz"].map(name => `content/ja/glossary/${name}.ts`));
    expect(glossaryInputFiles()).toEqual(["categories", "genshin", "hsr", "zzz"].map(name => `content/glossary/${name}.ts`));
  });
});

/** 置き換え後の本文（正規表現リテラル）を、bundle の中と同じくリテラルとして評価する。 */
function evaluateLiteral(literal: string): RegExp {
  return new Function(`return ${literal}`)() as RegExp;
}

describe("toAsciiSource (API bundle ASCII escaping, design §4.5)", () => {
  const inputs = ["あ", "ア", "ー", "ぁ", "ゖ", "\u3000", "\t", "😀", "\uD800", "", "abc"];
  it.each([
    ["/^[ぁ-ゖー]+$/", ""],
    ["/[ \\t\u3000]/", ""],
    ["/[😀-😂]/", "u"],
    ["/^(?:キャラクター|エージェント|avatar)\\s*#?\\d+$/", "i"],
    ["/[ぁ-ゖ]/", "v"],
  ])("keeps the meaning of %s (flags %s)", (source, flags) => {
    const literal = `${source}${flags}`;
    const { text, escaped } = toAsciiSource(literal);
    expect(text).toMatch(/^[\x00-\x7f]*$/);
    expect(escaped).toBeGreaterThan(0);
    const original = new RegExp(source.slice(1, -1), flags);
    const rebuilt = new RegExp(source.slice(1, -1).replace(/[^\x00-\x7f]/g, char => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`), flags);
    const literalRegExp = evaluateLiteral(text);
    for (const input of inputs) {
      const expected = original.test(input);
      expect(rebuilt.test(input)).toBe(expected);
      expect(literalRegExp.test(input)).toBe(expected);
    }
  });

  it("escapes non-ASCII in comments and surrogate pairs by code unit, in uppercase hex", () => {
    const result = toAsciiSource("// あ😀\nconst a = 1;");
    expect(result.text).toBe("// \\u3042\\uD83D\\uDE00\nconst a = 1;");
    expect(result.escaped).toBe(3);
  });

  it("returns ASCII-only text unchanged with zero escapes", () => {
    const text = "const a = \"\\u3042\";\n// ok\n";
    expect(toAsciiSource(text)).toEqual({ text, escaped: 0 });
    expect(toAsciiSource("")).toEqual({ text: "", escaped: 0 });
  });

  it("accepts an even number of backslashes before a non-ASCII character", () => {
    expect(toAsciiSource("/\\\\あ/").text).toBe("/\\\\\\u3042/");
  });

  it("fails on a backslash followed by a non-ASCII character and reports the line", () => {
    expect(() => toAsciiSource("const a = 1;\nconst b = /\\あ/;\n")).toThrow(/line 2, column 13/);
    expect(() => toAsciiSource("\\😀")).toThrow("after a backslash");
  });

  it("fails on U+2028 and U+2029 and reports the line", () => {
    expect(() => toAsciiSource("// a\nconst b = 1; // x\u2028y")).toThrow(/U\+2028.*line 2/);
    expect(() => toAsciiSource("// \u2029")).toThrow("U+2029");
  });

  it("keeps the failure excerpt ASCII", () => {
    try {
      toAsciiSource("// あいう\\え");
      expect.unreachable();
    } catch (error) {
      expect((error as Error).message).toMatch(/^[\x00-\x7f]*$/);
    }
  });
});

/**
 * タグ付きテンプレート（String.raw 等）は esbuild が raw 値を保つため非 ASCII をそのまま出力し、置き換えると raw 値が変わる。
 * 出力からは見分けられないので、API bundle の入力になりうるソースで禁止する（設計 §4.5.3・§4.5.4）。
 */
const repositoryRoot = path.resolve(import.meta.dirname, "..");
const ROOT_DIRECTORIES = ["server", "shared", "content", "drizzle"];
const SOURCE_FILE = /\.(ts|tsx|mts)$/;
const TEST_FILE = /\.(test|spec)\.(ts|tsx|mts)$/;

/** 生成器が JSON.stringify で書くデータ生成物は除く。 */
function isGeneratedData(relative: string) {
  return relative.startsWith("content/ja/") || relative.startsWith("content/translations/");
}

function bundleInputCandidates() {
  const files: string[] = readdirSync(repositoryRoot, { withFileTypes: true })
    .filter(entry => entry.isFile() && SOURCE_FILE.test(entry.name)).map(entry => entry.name);
  const walk = (directory: string) => {
    for (const entry of readdirSync(path.join(repositoryRoot, directory), { withFileTypes: true })) {
      const relative = `${directory}/${entry.name}`;
      if (entry.isDirectory()) walk(relative);
      else if (SOURCE_FILE.test(entry.name)) files.push(relative);
    }
  };
  ROOT_DIRECTORIES.forEach(walk);
  return files.filter(file => !TEST_FILE.test(file) && !isGeneratedData(file)).sort();
}

/** 本文に非 ASCII を含むタグ付きテンプレートの位置（行）を返す。 */
function nonAsciiTaggedTemplates(fileName: string, source: string): number[] {
  if (!/[^\x00-\x7f]/.test(source)) return []; // 非 ASCII が無いファイルは構文解析を省く。
  const file = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, false);
  const lines: number[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isTaggedTemplateExpression(node) && /[^\x00-\x7f]/.test(node.template.getText(file))) {
      lines.push(file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1);
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return lines;
}

describe("tagged templates in API bundle sources", () => {
  it("detects a tagged template with non-ASCII text and ignores plain templates", () => {
    expect(nonAsciiTaggedTemplates("a.ts", "const a = 1;\nconst b = String.raw`あ${a}`;")).toEqual([2]);
    expect(nonAsciiTaggedTemplates("a.ts", "const b = `あ${1}`; const c = tag`abc`; // あ")).toEqual([]);
  });

  it("covers server, shared, content, drizzle and root TypeScript files, excluding tests and generated data", () => {
    const files = bundleInputCandidates();
    expect(files).toContain("server/_core/index.ts");
    expect(files).toContain("shared/content/glossary.ts");
    expect(files).toContain("content/catalog.ts");
    expect(files).toContain("vite.config.ts");
    expect(files.some(file => file.startsWith("drizzle/"))).toBe(true);
    expect(files.some(file => TEST_FILE.test(file) || isGeneratedData(file))).toBe(false);
  });

  it("has no tagged template containing non-ASCII text (write it with \\u escapes or drop the tag)", () => {
    const found = bundleInputCandidates().flatMap(file =>
      nonAsciiTaggedTemplates(file, readFileSync(path.join(repositoryRoot, file), "utf8")).map(line => `${file}:${line}`));
    expect(found, "use \\u escapes instead of non-ASCII text, or remove the tag").toEqual([]);
  }, 30_000);
});
