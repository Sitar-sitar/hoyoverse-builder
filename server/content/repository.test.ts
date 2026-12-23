import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { computeContentRevision, computeGeneratedContentValues, contentManifest, contentRepository, plannedSections, publicSourceCount } from "./repository";
import { reportCoverage } from "./coverage";
import { CONTENT_REVISION, PUBLIC_SOURCE_COUNT } from "./contentRevision.generated";
import { contentCommand, contentRevisionFileText, contentRevisionIssue } from "../../scripts/content/commands";
import { adoptModule } from "../../scripts/content/adopt";
import { createLegacyTexts } from "./legacyTexts";
import { sources as categorySources } from "../../content/ja/glossary/categories";
import { sources as genshinSources } from "../../content/ja/glossary/genshin";
import { sources as hsrSources } from "../../content/ja/glossary/hsr";
import { sources as zzzSources } from "../../content/ja/glossary/zzz";

describe("repository content maintenance", () => {
  it("memoizes the manifest and public source count for the process", () => {
    expect(contentManifest()).toBe(contentManifest());
    expect(publicSourceCount()).toBe(reportCoverage(contentRepository(), "public").sourceCount);
  }, 30_000);

  // 生成値が古いまま（content:generate 忘れ）なら失敗する。全カタログを走査するので期限を長めにする。
  it("serves the generated content revision that matches the full catalog", () => {
    expect(computeContentRevision()).toBe(CONTENT_REVISION);
    expect(contentManifest().contentRevision).toBe(CONTENT_REVISION);
  }, 60_000);

  // 公開原文数も生成値。API bundle の索引には用語集の原文が無いので、実行時には数えない（段階2b）。
  it("serves the generated public source count that matches the full catalog", () => {
    expect(computeGeneratedContentValues()).toEqual({ contentRevision: CONTENT_REVISION, publicSourceCount: PUBLIC_SOURCE_COUNT });
    expect(PUBLIC_SOURCE_COUNT).toBe(reportCoverage(contentRepository(), "public").sourceCount);
    expect(publicSourceCount()).toBe(PUBLIC_SOURCE_COUNT);
  }, 60_000);

  it("asks for content:generate when the generated revision file differs", () => {
    const revision = "a".repeat(64);
    const text = contentRevisionFileText(revision, 12345);
    expect(text).toBe(`export const CONTENT_REVISION = "${revision}";\nexport const PUBLIC_SOURCE_COUNT = 12345;\n`);
    expect(contentRevisionIssue(text, revision, 12345)).toBeUndefined();
    expect(contentRevisionIssue(text.replaceAll("\n", "\r\n"), revision, 12345)).toBeUndefined();
    expect(contentRevisionIssue(text, "b".repeat(64), 12345)).toBe("Content revision differs: run content:generate");
    expect(contentRevisionIssue(text, revision, 12346)).toBe("Content revision differs: run content:generate");
    expect(contentRevisionIssue(`export const CONTENT_REVISION = "${revision}";\n`, revision, 12345)).toBe("Content revision differs: run content:generate");
    expect(contentRevisionIssue(undefined, revision, 12345)).toBe("Content revision differs: run content:generate");
  });

  it("reports information gaps for all characters separately from untranslated source text", () => {
    const sections = plannedSections();
    expect(sections).toHaveLength(558);
    expect(sections.every(section => section.visibility === "planned" && section.section.status === "notCollected")).toBe(true);
    expect(new Set(sections.map(section => section.id)).size).toBe(558);
    expect(contentRepository().issues).toEqual([]);
    expect(contentManifest()).toMatchObject({ schemaVersion: 1, translationMode: "preparation", readyLanguages: ["ja"] });
  });

  it("checks generated files, exports candidates and returns 2 for unready languages without translation", () => {
    const output = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      expect(contentCommand(["check"])).toBe(0);
      expect(contentCommand(["report", "--", "--format", "json"])).toBe(0);
      const report = JSON.parse(output.mock.calls.at(-1)![0]);
      expect(report.information.notCollected).toHaveLength(1782);
      expect(report.unresolvedGuideFields).toHaveLength(306);
      expect(report.unresolvedTeamMembers.length).toBeGreaterThan(0);
      expect(report.externalNames.unresolvedCount).toBe(30);
      expect(report.externalNames.entries).toHaveLength(33);
      expect(contentCommand(["export", "--language", "en"])).toBe(0);
      const candidates = JSON.parse(output.mock.calls.at(-1)![0]);
      expect(candidates.length).toBeGreaterThan(5000);
      expect(candidates.every((entry: {state: string}) => entry.state !== "approved")).toBe(true);
      expect(contentCommand(["ready", "--language", "en", "--scope", "public"])).toBe(2);
      expect(contentCommand(["ready", "--language", "zh-CN", "--scope", "public"])).toBe(2);
      expect(JSON.parse(output.mock.calls.at(-1)![0]).unresolvedMembers.length).toBeGreaterThan(0);
      expect(JSON.parse(output.mock.calls.at(-1)![0]).unresolvedGuides).toHaveLength(306);
      expect(JSON.parse(output.mock.calls.at(-1)![0]).unresolvedExternalNames).toHaveLength(30);
      expect(contentCommand(["ready", "--language", "zh-CN", "--scope", "admin"])).toBe(2);
      expect(JSON.parse(output.mock.calls.at(-1)![0]).unresolvedMembers).toEqual([]);
      expect(JSON.parse(output.mock.calls.at(-1)![0]).unresolvedGuides).toEqual([]);
      expect(JSON.parse(output.mock.calls.at(-1)![0]).unresolvedExternalNames).toEqual([]);
      expect(() => contentCommand(["export", "--language", "zh-TW"])).toThrow();
    } finally { output.mockRestore(); }
  // 全コンテンツの検査・出力を同期で行うため約5秒かかる。vitest 4は同期テストの期限超過も失敗にする。
  }, 30_000);

  it("preserves typed history variables and rejects wrong values", () => {
    const result = adoptModule('const e={summary:(name,record)=>`${name}を${record.added.length}案更新`};', "historyTest");
    const source = result.sources[0]!;
    expect(source.placeholders).toEqual({ v0: "string", v1: "number" });
    const texts = createLegacyTexts(result.sources, {}, {});
    expect(texts.ja(source.id, { v0: "キャラ", v1: 2 })).toBe("キャラを2案更新");
    expect(() => texts.ja(source.id, { v0: "キャラ", v1: "2" })).toThrow("Invalid content variable");
  });
});

/** API bundle の索引には用語集の原文（term.*）が入らない。前提が崩れる変更に気づくための静的確認（設計 §4.6.4・§4.6.5）。 */
const repositoryRoot = path.resolve(import.meta.dirname, "../..");

function serverSourceFiles(directory = path.join(repositoryRoot, "server")): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) return serverSourceFiles(file);
    return /\.(ts|tsx|mts)$/.test(entry.name) && !/\.(test|spec)\./.test(entry.name) ? [file] : [];
  });
}

describe("API bundle without glossary Japanese sources", () => {
  it("keeps term.* ids inside the glossary sources only", () => {
    // 4ファイルを静的に import している。増えたら import を足す（件数で気づく）。
    expect(readdirSync(path.join(repositoryRoot, "content/ja/glossary")).filter(name => name.endsWith(".ts"))).toHaveLength(4);
    const glossaryIds = new Set([categorySources, genshinSources, hsrSources, zzzSources].flat().map(source => source.id));
    expect(glossaryIds.size).toBeGreaterThan(10_000);
    expect([...glossaryIds].every(id => id.startsWith("term."))).toBe(true);
    const { catalog } = contentRepository();
    expect(catalog.sources.filter(source => !glossaryIds.has(source.id)).filter(source => source.id.startsWith("term."))).toEqual([]);
    const referencing = catalog.sections.filter(section => !section.id.startsWith("legacy.glossary_"));
    expect(referencing.filter(section => JSON.stringify(section.section).includes('"id":"term.'))).toEqual([]);
  }, 60_000);

  it("builds ids with term. only in server/content/glossary.ts among server code", () => {
    const files = serverSourceFiles().filter(file => /term\./.test(readFileSync(file, "utf8")));
    expect(files.map(file => path.relative(repositoryRoot, file).replace(/\\/g, "/"))).toEqual(["server/content/glossary.ts"]);
  });

  // activeSections / plannedSections は API bundle では用語集の4 section が欠ける。応答に出さないことを使い方で固定する。
  it("uses only contentRevision and readyLanguages of the manifest in server code", () => {
    const calls = (text: string) => text.match(/contentManifest\(\)/g)?.length ?? 0;
    const properties = (text: string) => text.match(/contentManifest\(\)\.(contentRevision|readyLanguages)\b/g)?.length ?? 0;
    const startup = (text: string) => text.match(/^\s*contentManifest\(\);/gm)?.length ?? 0;
    const files = serverSourceFiles().filter(file => path.relative(repositoryRoot, file).replace(/\\/g, "/") !== "server/content/repository.ts");
    const offenders = files.flatMap(file => {
      const text = readFileSync(file, "utf8");
      const relative = path.relative(repositoryRoot, file).replace(/\\/g, "/");
      // 起動時の検査（server/_core/index.ts）だけは値を使わず呼ぶ。
      const allowedStartup = relative === "server/_core/index.ts" ? startup(text) : 0;
      return calls(text) === properties(text) + allowedStartup && (relative === "server/_core/index.ts" || startup(text) === 0) ? [] : [relative];
    });
    expect(offenders).toEqual([]);
    expect(files.reduce((sum, file) => sum + calls(readFileSync(file, "utf8")), 0)).toBeGreaterThan(0);
  });
});
