import { ALL_EQUIPMENT_NAMES, EQUIPMENT_NAME_MASTER } from "../content/equipmentNames";
import { AUDIT_GAMES, resolvedGuideFor } from "./auditRules";
import { CHARACTER_GUIDE_CATALOG, HSR_RUNTIME_PATHS, ZZZ_RUNTIME_PROFESSIONS, type CatalogGameId } from "./characterGuideCatalog";
import { expectedProfileFor } from "./expectedGuideProfiles";
import { resolvePartyMember } from "./partyMemberAliases";
import { partyRecommendationsFor } from "./partyRecommendations";

/**
 * 日本語正本のデータ品質ゲート（設計書 §4.5 Phase E）。
 * 判定は純粋関数に集約し、server/contentQualityRules.test.ts が
 *   1) 不正な入力を渡して検出できること（ルールの単体テスト）
 *   2) 全274キャラの実データが基準を満たすこと（ゲート）
 * を検査する。是正が終わっていない項目は server/contentQualityBaseline.ts の「既知の違反」として固定し、
 * 新規の違反は即 fail、解消した違反は一覧から外さないと fail（減る方向にだけ更新できる）にする。
 */

export type Finding = { key: string; detail: string };

// ---- 1. 公式装備名 -----------------------------------------------------------------

const SET_SEPARATOR = /(?<=×[24])\s*[・＋+/／]\s*|\s+\/\s+|\s*＋\s*/;
const SET_TOKEN = /^(.+?)\s*×\s*[24]\s*(?:[（(].*)?$/;
/** セット名ではない説明文の断片。 */
const NON_SET = /^(?:攻撃力\+?\d+%|繋ぎは.*)$|^(?:キャラクター適性に応じた属性セット|攻撃系オーナメント)$/;
const PROSE_PREFIX = /^(?:月感電では|他の装備者がいる場合は)/;

/** 「セット名 ×2」「セット名 ×4」形式の装備セット表記からセット名だけを取り出す。 */
export function setNames(text: string): string[] {
  if (!text.includes("×") || text.includes("。")) return [];
  const names: string[] = [];
  for (const segment of text.split(SET_SEPARATOR)) {
    const match = SET_TOKEN.exec(segment.trim());
    if (!match) continue;
    const name = match[1]!.trim().replace(PROSE_PREFIX, "");
    if (NON_SET.test(name)) continue;
    // 「遺物：セット名」のような見出し付き表記は見出しを除いた名前でも照合する。「ステージゼロ：パンクロード」は正式名称そのもの。
    const label = name.indexOf("：");
    names.push(label >= 0 && !ALL_EQUIPMENT_NAMES.has(name) ? name.slice(label + 1) : name);
  }
  return names;
}

/** マスタに無いセット名（造語・英語・中国語直訳・略称・表記ゆれ）を返す。 */
export function unknownEquipmentNames(text: string): string[] {
  return setNames(text).filter((name) => !ALL_EQUIPMENT_NAMES.has(name));
}

// ---- 2. 英語・内部ID混入 -----------------------------------------------------------

/** 本文に残してよい英字（ゲーム内の能力値略称・版表記・出典名）。 */
export const ALLOWED_ENGLISH = new Set([
  "HP", "ATK", "DEF", "SPD", "CRIT", "DMG", "EP", "ERR", "EHR", "BE", "SP", "ER", "EM", "EX", "DPS", "DoT", "PT", "Ver", "UID",
  "Dr", "Game", "GameWith", "Game8",
]);
const ENGLISH_WORD = /[A-Za-z][A-Za-z'’&]{2,}/g;
const MECHANICAL_ID = /(?:hsr|genshin|zzz):\d+|sourceId/;

export function englishWords(text: string): string[] {
  return (text.match(ENGLISH_WORD) ?? []).filter((word) => !ALLOWED_ENGLISH.has(word) && !/^[CEM][0-6]$/.test(word));
}
export const hasMechanicalId = (text: string) => MECHANICAL_ID.test(text);

// ---- 3. planarSet 項目ずれ ---------------------------------------------------------

const STAT_NOTE = /攻撃力|会心|HP|防御力|元素熟知|撃破特効|異常掌握|異常マスタリー|異常熟知|エネルギー自動回復|衝撃力|貫通率|属性ダメージ|[0-9]%|専用[:：]|光円錐/;

/** HSR はオーナメント名のみ（`名前 ×2` の並び）。GI/ZZZ は能力値や専用装備の注記を含めない。違反の理由を返す。 */
export function planarSetProblem(game: CatalogGameId, text: string): string | null {
  if (game !== "hsr") {
    // GI/ZZZ は「方針」欄。メインステータスの列挙・武器の注記は混入させない（メインステータスは mainStats、武器・運用メモは targetContext）。
    if (STAT_NOTE.test(text)) return "メイン能力値・注記が混入";
    // 「2セット候補：」形式を使う場合は、候補がすべて公式装備名であること。
    const body = /^2セット候補：(.+)$/.exec(text)?.[1];
    const bad = body?.split(" / ").filter((token) => !/^.+ ×2$/.test(token) || unknownEquipmentNames(token).length > 0) ?? [];
    return bad.length > 0 ? `セット名が不正: ${bad[0]}` : null;
  }
  const ornaments = new Set<string>(EQUIPMENT_NAME_MASTER.hsr.ornament);
  const tokens = text.split(SET_SEPARATOR).map((token) => token.trim()).filter(Boolean);
  const bad = tokens.filter((token) => {
    const match = /^(.+?)\s*×\s*2\s*(?:[（(].*[）)])?$/.exec(token);
    return !match || !ornaments.has(match[1]!.trim());
  });
  return bad.length > 0 ? `オーナメント名以外が混入: ${bad[0]}` : null;
}

// ---- 4. 推奨PTロール ---------------------------------------------------------------

/** 汎用テンプレートの役割文言（linkStatus.ts の D13 と同じ5種）。 */
export const GENERIC_ROLE_LABELS: ReadonlySet<string> = new Set(["主力・副火力", "支援・反応", "耐久・補助", "相性枠", "反応・火力支援"]);
const ATTACKER_ROLE = /^主力/;
const ZZZ_ATTACK_JOBS = new Set(["Attack", "Anomaly", "Rupture"]);
const HSR_NON_ATTACK_PATHS = new Set(["Shaman", "Priest", "Knight"]);
const NON_ATTACK_PROFILES = new Set(["support", "sustain", "stun", "tank"]);

/** 職能が非アタッカーのキャラクターか（ZZZ は許可側で判定。HSR/GI は運命・プロファイルで判定）。 */
export function isNonAttacker(game: CatalogGameId, name: string): boolean {
  if (game === "zzz") return !ZZZ_ATTACK_JOBS.has(ZZZ_RUNTIME_PROFESSIONS[name] ?? "Attack");
  const profile = expectedProfileFor(game, name);
  if (game === "hsr") return HSR_NON_ATTACK_PATHS.has(HSR_RUNTIME_PATHS[name] ?? "") || NON_ATTACK_PROFILES.has(profile);
  return NON_ATTACK_PROFILES.has(profile);
}
export const isAttackerRole = (role: string) => ATTACKER_ROLE.test(role);

// ---- 実データの走査 ------------------------------------------------------------------

export function forEachGuide(visit: (game: CatalogGameId, name: string, guide: Record<string, unknown>) => void) {
  for (const game of AUDIT_GAMES) for (const name of CHARACTER_GUIDE_CATALOG[game]) visit(game, name, resolvedGuideFor(game, name) as unknown as Record<string, unknown>);
}

/** `relicSet`（全ゲーム）と HSR の `planarSet` のセット名がマスタに無い箇所。 */
export function equipmentNameFindings(): Finding[] {
  const out: Finding[] = [];
  forEachGuide((game, name, guide) => {
    const fields = game === "hsr" ? (["relicSet", "planarSet"] as const) : (["relicSet"] as const);
    for (const field of fields) for (const bad of unknownEquipmentNames(String(guide[field] ?? ""))) out.push({ key: `${game}:${name}:${field}`, detail: bad });
  });
  return out;
}

/** 日本語本文に英単語・内部IDが残っている箇所（キー: ゲーム:キャラ:フィールド）。 */
export function englishFindings(): Finding[] {
  const out: Finding[] = [];
  forEachGuide((game, name, guide) => {
    for (const field of ["headline", "targetContext", "relicSet", "planarSet"]) {
      const text = String(guide[field] ?? "");
      const words = englishWords(text);
      if (words.length > 0 || hasMechanicalId(text)) out.push({ key: `${game}:${name}:${field}`, detail: [...new Set(words)].join("|") || "内部ID" });
    }
  });
  return out;
}

export function planarSetFindings(): Finding[] {
  const out: Finding[] = [];
  forEachGuide((game, name, guide) => {
    const problem = planarSetProblem(game, String(guide.planarSet ?? ""));
    if (problem) out.push({ key: `${game}:${name}`, detail: problem });
  });
  return out;
}

type PartyWalk = (game: CatalogGameId, owner: string, member: { name: string; canonical: string; role: string }) => void;
export function forEachPartyMember(visit: PartyWalk) {
  for (const game of AUDIT_GAMES) for (const owner of CHARACTER_GUIDE_CATALOG[game]) {
    for (const option of partyRecommendationsFor(game, owner).options) for (const member of option.members) {
      visit(game, owner, { name: member.name.ja, canonical: resolvePartyMember(game, member.name.ja).canonical, role: member.role.ja });
    }
  }
}

/** 非アタッカーの本人に `主力` 系の役割が付いている箇所（キー: ゲーム:キャラ）。 */
export function roleContradictionFindings(): Finding[] {
  const found = new Map<string, Finding>();
  forEachPartyMember((game, owner, member) => {
    if (!isAttackerRole(member.role) || !CHARACTER_GUIDE_CATALOG[game].includes(member.canonical) || !isNonAttacker(game, member.canonical)) return;
    const key = `${game}:${member.canonical}`;
    if (!found.has(key)) found.set(key, { key, detail: `${member.role}（${owner} の編成）` });
  });
  return [...found.values()];
}

/** 汎用ロールの残存数（ラベル別）。 */
export function genericRoleCounts(): Record<string, number> {
  const counts: Record<string, number> = Object.fromEntries([...GENERIC_ROLE_LABELS].map((label) => [label, 0]));
  forEachPartyMember((_game, _owner, member) => {
    if (GENERIC_ROLE_LABELS.has(member.role)) counts[member.role] = (counts[member.role] ?? 0) + 1;
  });
  return counts;
}

/** 実データの違反を既知の一覧と突き合わせる。新規は fail、解消済みの残りも fail（一覧から外す）。 */
export function ratchetDiff(found: Finding[], known: readonly string[]) {
  const keys = new Set(found.map((finding) => finding.key));
  return {
    added: found.filter((finding) => !known.includes(finding.key)).map((finding) => `${finding.key} — ${finding.detail}`),
    resolved: known.filter((key) => !keys.has(key)),
  };
}
