import { canonicalCatalog } from "../../content/catalog";
import type { CoverageSection } from "../../shared/content/types";
import { indexCatalog } from "./catalog";
import { contentDigest } from "./hash";
import { CONTENT_REVISION, PUBLIC_SOURCE_COUNT } from "./contentRevision.generated";
import { sourceIssues } from "./coverage";
import { characterRecords, characterSources, validateCharacterRecords } from "../../content/characters";
import { characterRefs } from "../../shared/content/walk";
import { historySections } from "../../content/history";
import {teamSections} from "../../content/teams";
import {constellationSections} from "../../content/constellations";
import {genericTeamSections} from "../../content/genericTeams";
import {linkHistorySections} from "../../content/linkHistory";
import {guideSections} from "../../content/guides";
import {guideMetadataSections} from "../../content/guideMetadataRegistry";
import {validateExternalNameBoundaries} from "../../content/externalNames";
import { assertGlossaryValid } from "./glossary";

export function plannedSections(): CoverageSection[] {
  return characterRecords.flatMap(record => {
    const { order: _order, ...character } = record;
    return (["introduction", "skills"] as const).map(key => {
      const value = character[key];
      const refs = characterRefs({ ...character,
        [key === "skills" ? "introduction" : "skills"]: { status: "notCollected", reason: "Separate coverage section", requiredKinds: ["separate"] },
      }).slice(1);
      return { id: `character.${record.game}.${record.identityKey.slice(record.game.length + 1)}.${key}`, audience: "public", visibility: "planned",
        section: value.status === "registered" ? { ...value, data: refs } : value } as CoverageSection;
    });
  });
}

export function contentRepository() {
  validateExternalNameBoundaries();
  validateCharacterRecords(characterRecords, characterSources);
  assertGlossaryValid();
  const planned = plannedSections();
  const names: CoverageSection[] = characterRecords.map(record => ({ id: `character.${record.game}.${record.identityKey.slice(record.game.length + 1)}.name`, audience: "public", visibility: "active", section: { status: "registered", data: [record.name], evidence: "confirmed catalog identity migration" } }));
  const catalog = canonicalCatalog([...planned, ...names, ...historySections(),...teamSections(),...linkHistorySections(),...constellationSections(),...genericTeamSections(),...guideSections(),...guideMetadataSections()]);
  const index = indexCatalog(catalog, planned);
  const issues = [...index.issues, ...catalog.sources.flatMap(sourceIssues)];
  if (issues.length) throw new Error(`Canonical content invalid: ${issues.map(issue => issue.code).join(", ")}`);
  return index;
}

/**
 * 全データのカタログから、content:generate が生成ファイルに書く値（contentRevision と公開原文数）を計算する。
 * 呼ぶたびに索引を作る。スクリプトとテスト専用で、API の実行時には呼ばない。
 */
export function computeGeneratedContentValues() {
  const index = contentRepository();
  // reportCoverage(index, "public").sourceCount と同じ条件（index.sources の Map の値を audience で絞る）。
  const publicSourceCount = [...index.sources.values()].filter(source => source.audience === "public").length;
  return { contentRevision: contentDigest(index.catalog), publicSourceCount };
}

/** 全データのカタログから contentRevision を計算する（呼ぶたびに索引を作る）。スクリプトとテスト専用で、API の実行時には呼ばない。 */
export function computeContentRevision() {
  return computeGeneratedContentValues().contentRevision;
}

function buildSnapshot() {
  const index = contentRepository();
  const manifest = { schemaVersion: 1 as const, contentRevision: CONTENT_REVISION,
    translationMode: "preparation" as const, readyLanguages: ["ja"] as const,
    activeSections: index.catalog.sections.filter(section => section.visibility === "active").map(section => section.id).sort(),
    plannedSections: index.catalog.sections.filter(section => section.visibility === "planned").map(section => section.id).sort() };
  return { manifest, publicSourceCount: PUBLIC_SOURCE_COUNT };
}

// 小さな派生値（manifest と公開原文数）だけを保持する。索引本体は保持せず、作ったら捨てる。
let cachedSnapshot: ReturnType<typeof buildSnapshot> | undefined;
function snapshot() {
  // 例外のときは何も入れない（次の呼び出しで作り直す）。
  return cachedSnapshot ??= buildSnapshot();
}

/**
 * プロセス内で1回だけ作る。戻り値（配列を含む）は共有されるため書き換えないこと。
 * contentRevision は content:generate が書いた生成値で、実行時にはハッシュを計算しない
 * （API bundle のカタログは用語集の翻訳を含まないため。scripts/build-api.mjs）。
 */
export function contentManifest() {
  return snapshot().manifest;
}

/**
 * 公開（audience が public）の原文数。管理画面の「未翻訳の原文」数に使う。
 * 全データで数えた生成値（PUBLIC_SOURCE_COUNT）。API bundle の索引には用語集の原文が無いため、実行時には数えない。
 */
export function publicSourceCount() {
  return snapshot().publicSourceCount;
}
