import { errorMessage } from "./content/errors";
import {createLegacyTexts as createproviderComparisonTexts} from "./content/legacyTexts";
import {sources as providerComparisonSources} from "../content/ja/guides/enkaFallback_providerComparison";
const _providerComparison = createproviderComparisonTexts(providerComparisonSources, {}, {});
import {createLegacyTexts as createProviderDisplayTexts} from "./content/legacyTexts";
import {sources as providerDisplaySources} from "../content/ja/guides/enkaFallback_providerDisplay";
const _providerDisplay = createProviderDisplayTexts(providerDisplaySources, {}, {});
import { TRPCError } from "@trpc/server";
import { equipmentActionsFor, guideFor, meetsTarget, priorityRecommendations, type BuildLookupResult, type CharacterProfile, type StatComparison, type StatKey, type TargetStatDefinition } from "./buildAdvisor";
import { partyRecommendationsFor } from "./partyRecommendations";
import { resolveCharacterIdentity } from "./characterIdentity";
import { constellationProfileFor } from "./characterConstellations";
import { HSR_PATH_LABELS } from "./characterGuideCatalog";
import { BodyLimitError, createByteBudget, HSR_STATIC_BUNDLE_LIMIT_BYTES, HSR_STATIC_FILE_LIMIT_BYTES, readBoundedText, UID_BODY_LIMIT_BYTES, type ByteBudget } from "./_core/boundedBody";

type RawRecord = Record<string, unknown>;
type LookupData = Omit<BuildLookupResult, "cached" | "cacheExpiresAt" | "fetchedAt">;

export type StaticIndex = {
  characters: Record<string, RawRecord>;
  lightCones: Record<string, RawRecord>;
  relicSets: Record<string, RawRecord>;
  characterPromotions: Record<string, RawRecord>;
  characterSkillTrees: Record<string, RawRecord>;
  lightConePromotions: Record<string, RawRecord>;
  lightConeRanks: Record<string, RawRecord>;
  properties: Record<string, RawRecord>;
};

const STATIC_ENDPOINTS: Record<keyof StaticIndex, string> = {
  characters: "characters",
  lightCones: "light_cones",
  relicSets: "relic_sets",
  characterPromotions: "character_promotions",
  characterSkillTrees: "character_skill_trees",
  lightConePromotions: "light_cone_promotions",
  lightConeRanks: "light_cone_ranks",
  properties: "properties",
};

export const EMPTY_STATIC_INDEX: StaticIndex = { characters: {}, lightCones: {}, relicSets: {}, characterPromotions: {}, characterSkillTrees: {}, lightConePromotions: {}, lightConeRanks: {}, properties: {} };

const STATIC_BASE = "https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/index_new/jp";
const STATIC_TTL_MS = 24 * 60 * 60 * 1000;
const STATIC_FETCH_TIMEOUT_MS = 5_000;
const LAST_KNOWN_GOOD_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
// 取得に失敗したあと、この時間は外部へ再取得しに行かない（設計:
// docs/修正設計書_公開API保護と外部API耐障害性_2026-09-19.md §4 Phase 44）。
// 原神・ZZZ の createTimedLoader と同じ値にそろえる。
const STATIC_RETRY_SUPPRESSION_MS = 60 * 1000;

let staticCache: { value: StaticIndex; expiresAt: number } | null = null;
let lastKnownGoodStatic: { value: StaticIndex; savedAt: number } | null = null;
let staticNextRetryAt = 0;
let staticPending: Promise<StaticIndex> | null = null;

const FALLBACK_META: Record<string, { name: string; element?: string; path?: string }> = {
  "1511": { name: "", element: "Quantum", path: "Elation" },
  "1014": { name: _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00001") }, "1310": { name: _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00002") }, "1407": { name: _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00003") }, "1506": { name: _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00004") }, "1508": { name: _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00005") }, "1509": { name: _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00006") },
};
const ELEMENT_NAMES: Record<string, string> = { Fire: _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00007"), Ice: _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00008"), Imaginary: _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00009"), Physical: _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00010"), Quantum: _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00011"), Thunder: _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00012"), Wind: _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00013") };

const ENKA_FINAL_STATS_NOTE = _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00014");
const ENKA_UNAVAILABLE_NOTE = _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00015");

function record(value: unknown): RawRecord { return value && typeof value === "object" && !Array.isArray(value) ? value as RawRecord : {}; }
function array(value: unknown): unknown[] { return Array.isArray(value) ? value : []; }
function str(value: unknown, fallback = ""): string { return typeof value === "string" ? value : typeof value === "number" ? String(value) : fallback; }
function num(value: unknown): number | null { return typeof value === "number" && Number.isFinite(value) ? value : null; }
function map(value: unknown): Record<string, RawRecord> { const source = record(value); return Object.fromEntries(Object.entries(source).map(([key, item]) => [key, record(item)])); }

async function fetchStaticMap(endpoint: string, signal: AbortSignal, budget: ByteBudget): Promise<Record<string, RawRecord> | null> {
  try {
    const response = await fetch(`${STATIC_BASE}/${endpoint}.json`, { headers: { "User-Agent": "Star-Rail-Build-Advisor/1.0 (personal-use)" }, signal });
    if (!response.ok) return null;
    // 上限超過・本文不正はcatchでnullとなり、静的取得の失敗（LKG/EMPTY＋再試行抑止）になる。
    const json: unknown = JSON.parse(await readBoundedText(response, { maxBytes: HSR_STATIC_FILE_LIMIT_BYTES, budget }));
    if (!json || typeof json !== "object" || Array.isArray(json)) return null;
    const parsed = map(json);
    return Object.keys(parsed).length ? parsed : null;
  } catch {
    return null;
  }
}

async function loadStaticIndex(): Promise<StaticIndex | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), STATIC_FETCH_TIMEOUT_MS);
  try {
    const keys = Object.keys(STATIC_ENDPOINTS) as (keyof StaticIndex)[];
    const budget = createByteBudget(HSR_STATIC_BUNDLE_LIMIT_BYTES);
    const results = await Promise.all(keys.map((key) => fetchStaticMap(STATIC_ENDPOINTS[key], controller.signal, budget)));
    const value = {} as StaticIndex;
    for (let i = 0; i < keys.length; i++) {
      const result = results[i];
      if (!result) return null;
      value[keys[i]] = result;
    }
    return value;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function staticIndexWithoutFetch(now: number): StaticIndex {
  if (lastKnownGoodStatic && now - lastKnownGoodStatic.savedAt <= LAST_KNOWN_GOOD_MAX_AGE_MS) {
    console.warn(`[hsr-enka-fallback] 静的データの取得に失敗したため、直近正常バンドル（保存: ${new Date(lastKnownGoodStatic.savedAt).toISOString()}）を使用します。`);
    return lastKnownGoodStatic.value;
  }
  console.warn("[hsr-enka-fallback] 静的データを取得できず、直近正常バンドルも利用できません。戦闘外最終値の算出を保留します。");
  return EMPTY_STATIC_INDEX;
}

export async function getStaticIndex(): Promise<StaticIndex> {
  const now = Date.now();
  if (staticCache && staticCache.expiresAt > now) return staticCache.value;
  // 失敗直後は外部へ行かない。8 エンドポイントを 5 秒のタイムアウトで毎回叩き直すと、
  // 障害中は照会のたびにその分だけ待たされる。
  if (now < staticNextRetryAt) return staticIndexWithoutFetch(now);
  // 同時のcold取得は1回にまとめ、結果（fresh / LKG / EMPTY）を全待機者で共有する。
  // cache・LKG・再試行抑止の更新まで含めて共有し、完了後は共有を解く（失敗Promiseを再利用しない）。
  if (staticPending) return staticPending;
  staticPending = (async () => {
    const fresh = await loadStaticIndex();
    if (fresh) {
      staticCache = { value: fresh, expiresAt: now + STATIC_TTL_MS };
      lastKnownGoodStatic = { value: fresh, savedAt: now };
      staticNextRetryAt = 0;
      return fresh;
    }
    staticNextRetryAt = Date.now() + STATIC_RETRY_SUPPRESSION_MS;
    return staticIndexWithoutFetch(now);
  })().finally(() => { staticPending = null; });
  return staticPending;
}

/** テスト専用。モジュール内の静的データ状態を初期化する。 */
export function resetStaticIndexForTests() {
  staticCache = null;
  lastKnownGoodStatic = null;
  staticNextRetryAt = 0;
  staticPending = null;
}

// ---- プロパティ分類（properties.json のメタデータ駆動） ----

type Component = "hp" | "attack" | "defense" | "speed";
type Contribution = { type: string; value: number };

/** MiHoMo/StarRailRes の `field` と比較キーの対応。MiHoMo 経路（buildAdvisor）と共有し、表を二重に持たない。 */
export const FIELD_TO_COMPONENT: Record<string, Component> = { hp: "hp", atk: "attack", def: "defense", spd: "speed" };
export const FIELD_TO_STAT_KEY: Record<string, StatKey> = { crit_rate: "critRate", crit_dmg: "critDmg", break_dmg: "breakEffect", effect_hit: "effectHitRate", effect_res: "effectRes", sp_rate: "energyRecharge" };

/**
 * Enka の `_flat.props` は、メインに `Base` 付きの型を、サブに `Base` なしの型を使う。
 * StarRailRes の properties.json は後者の `field` を "" にしているため `FIELD_TO_STAT_KEY` を引けず、
 * 会心率・会心ダメージ・効果命中・効果抵抗・撃破特効・EP回復効率のサブが合算から丸ごと落ちていた。
 * 型名で対応付けて救う。値は `Base` 付きと同じ比率（例: CriticalChance 0.09072 = 9.072%）で、
 * properties.json の `percent` は `Base` 付きと食い違うため参照しない。
 */
const SUB_AFFIX_TYPE_TO_STAT_KEY: Record<string, StatKey> = {
  CriticalChance: "critRate", CriticalDamage: "critDmg", StatusProbability: "effectHitRate",
  StatusResistance: "effectRes", BreakDamageAddedRatio: "breakEffect", SPRatio: "energyRecharge",
};

function propertyMeta(properties: Record<string, RawRecord>, type: string) {
  const raw = properties[type];
  const found = Boolean(raw);
  const entry = record(raw);
  return {
    found,
    name: str(entry.name),
    field: str(entry.field),
    ratio: Boolean(entry.ratio),
    percent: Boolean(entry.percent),
    order: num(entry.order) ?? 999,
  };
}

function propertyDisplay(properties: Record<string, RawRecord>, source: RawRecord): { name: string; display: string } {
  const type = str(source.type);
  const value = num(source.value);
  const meta = propertyMeta(properties, type);
  const name = meta.name || type || _providerComparison.ja("guide.providerComparison.enkaFallback.b00001");
  if (value === null) return { name, display: "—" };
  // Base なしの型は properties.json の percent が Base 付きと食い違う（例: CriticalChance は false）。
  // 実際は比率なので、対応表に載っている型は百分率で表示する。
  const percent = meta.percent || Boolean(SUB_AFFIX_TYPE_TO_STAT_KEY[type]);
  const display = percent ? `${(value * 100).toFixed(1)}%` : value.toFixed(type === "SpeedDelta" || type === "BaseSpeed" ? 1 : 0);
  return { name, display };
}

type Classified =
  | { kind: "base"; component: Component; value: number }
  | { kind: "ratio"; component: Component; value: number }
  | { kind: "flat"; component: Component; value: number }
  | { kind: "stat"; key: StatKey; value: number }
  | { kind: "other"; found: boolean; name: string; value: number; percent: boolean; order: number }
  | { kind: "ignored" };

function classify(properties: Record<string, RawRecord>, contribution: Contribution): Classified {
  const meta = propertyMeta(properties, contribution.type);
  const component = meta.field ? FIELD_TO_COMPONENT[meta.field] : undefined;
  if (component) {
    if (contribution.type.startsWith("Base")) return { kind: "base", component, value: contribution.value };
    return meta.ratio ? { kind: "ratio", component, value: contribution.value } : { kind: "flat", component, value: contribution.value };
  }
  const statKey = (meta.field ? FIELD_TO_STAT_KEY[meta.field] : undefined) ?? SUB_AFFIX_TYPE_TO_STAT_KEY[contribution.type];
  if (statKey) return { kind: "stat", key: statKey, value: contribution.value };
  // field="" の型（MaxHP/CriticalChance/StatusProbability等）はStarRailRes上「集計済み表示専用」の予約名であり、
  // 遺物・軌跡・光円錐ランクからの個別加算値ではない。0埋めの重複行として一般画面へ出さない。
  if (!meta.field) return { kind: "ignored" };
  return { kind: "other", found: meta.found, name: meta.name || contribution.type, value: meta.percent ? contribution.value * 100 : contribution.value, percent: meta.percent, order: meta.order };
}

function collectContributions(properties: unknown): Contribution[] {
  const list: Contribution[] = [];
  for (const raw of array(properties)) {
    const prop = record(raw);
    const type = str(prop.type);
    const value = num(prop.value);
    if (type && value !== null) list.push({ type, value });
  }
  return list;
}

// ---- レベル別基礎値 ----

function levelValue(stage: RawRecord, field: string, level: number): number | null {
  const entry = record(stage[field]);
  const base = num(entry.base);
  if (base === null) return null;
  const step = num(entry.step) ?? 0;
  return base + step * (level - 1);
}

type CharacterBaseline = { hp: number; attack: number; defense: number; speed: number; critRateBase: number; critDmgBase: number };

function characterBaseline(avatarId: string, promotion: number | null, level: number | null, staticData: StaticIndex): CharacterBaseline | null {
  const resolvedPromotion = promotion ?? 0;
  if (!Number.isInteger(resolvedPromotion) || resolvedPromotion < 0) return null;
  if (level === null || !Number.isInteger(level) || level < 1 || level > 80) return null;
  const promotionData = staticData.characterPromotions[avatarId];
  if (!promotionData) return null;
  const stages = array(promotionData.values).map(record);
  if (resolvedPromotion >= stages.length) return null;
  const stage = stages[resolvedPromotion];
  const hp = levelValue(stage, "hp", level);
  const attack = levelValue(stage, "atk", level);
  const defense = levelValue(stage, "def", level);
  const speed = levelValue(stage, "spd", level);
  if (hp === null || attack === null || defense === null || speed === null) return null;
  const critRateBase = num(record(stage.crit_rate).base) ?? 0.05;
  const critDmgBase = num(record(stage.crit_dmg).base) ?? 0.5;
  return { hp, attack, defense, speed, critRateBase, critDmgBase };
}

type LightConeBaseline = { hp: number; attack: number; defense: number; speedBonus: number };

function lightConeBaseline(coneId: string, promotion: number | null, level: number | null, staticData: StaticIndex, flatContributions: Contribution[]): LightConeBaseline | null {
  let hp: number | null = null;
  let attack: number | null = null;
  let defense: number | null = null;
  let speedBonus = 0;
  for (const item of flatContributions) {
    if (item.type === "BaseHP") hp = item.value;
    else if (item.type === "BaseAttack") attack = item.value;
    else if (item.type === "BaseDefence") defense = item.value;
    else if (item.type === "BaseSpeed") speedBonus += item.value;
  }
  if (hp === null || attack === null || defense === null) {
    const resolvedPromotion = promotion ?? 0;
    if (!Number.isInteger(resolvedPromotion) || resolvedPromotion < 0) return null;
    if (level === null || !Number.isInteger(level) || level < 1 || level > 80) return null;
    const promotionData = staticData.lightConePromotions[coneId];
    if (!promotionData) return null;
    const stages = array(promotionData.values).map(record);
    if (resolvedPromotion >= stages.length) return null;
    const stage = stages[resolvedPromotion];
    hp = hp ?? levelValue(stage, "hp", level);
    attack = attack ?? levelValue(stage, "atk", level);
    defense = defense ?? levelValue(stage, "def", level);
  }
  if (hp === null || attack === null || defense === null) return null;
  return { hp, attack, defense, speedBonus };
}

// ---- 解放済み軌跡・光円錐重畳ランク ----

type ContributionResult = { list: Contribution[]; ok: boolean };

function traceContributions(avatar: RawRecord, staticData: StaticIndex): ContributionResult {
  const promotion = num(avatar.promotion) ?? 0;
  const level = num(avatar.level) ?? 0;
  const list: Contribution[] = [];
  for (const rawNode of array(avatar.skillTreeList)) {
    const node = record(rawNode);
    const pointId = str(node.pointId);
    if (!pointId) continue;
    const tree = staticData.characterSkillTrees[pointId];
    if (!tree) return { list: [], ok: false };
    const levels = array(tree.levels).map(record);
    const rankIndex = Math.max(1, num(node.level) ?? 1) - 1;
    if (rankIndex < 0 || rankIndex >= levels.length) return { list: [], ok: false };
    const entry = levels[rankIndex];
    const requiredPromotion = num(entry.promotion) ?? 0;
    const requiredLevel = num(entry.level) ?? 0;
    if (promotion < requiredPromotion || level < requiredLevel) continue;
    list.push(...collectContributions(entry.properties));
  }
  return { list, ok: true };
}

/**
 * 遺物セット効果（2セット・4セット）の無条件分を集める。
 * relic_sets.json の `properties` は段階別の配列で、条件付き効果は `desc` にしか無いため自然に除かれる。
 * MiHoMo の statistics もこの範囲（戦闘外・無条件）を含むので、両経路の値が揃う。
 */
function relicSetContributions(avatar: RawRecord, staticData: StaticIndex): ContributionResult {
  const counts = new Map<string, number>();
  for (const raw of array(avatar.relicList)) {
    const setId = str(record(record(raw)._flat).setID);
    if (!setId) continue;
    counts.set(setId, (counts.get(setId) ?? 0) + 1);
  }
  const list: Contribution[] = [];
  for (const [setId, count] of counts) {
    const meta = staticData.relicSets[setId];
    if (!meta) return { list: [], ok: false }; // セットを解決できないなら欠けた合算値で比較しない
    const byTier = array(meta.properties);
    // 4セットが成立するときは2セット分も乗る（ゲーム内と同じ累積）。値の符号はそのまま使う（負の効果もある）。
    for (let tier = 0; tier < byTier.length; tier++) {
      if (count < (tier + 1) * 2) break;
      list.push(...collectContributions(byTier[tier]));
    }
  }
  return { list, ok: true };
}

function lightConeRankContributions(cone: RawRecord, staticData: StaticIndex): ContributionResult {
  const coneId = str(cone.tid);
  if (!coneId) return { list: [], ok: true };
  const rankData = staticData.lightConeRanks[coneId];
  if (!rankData) return { list: [], ok: false };
  const rank = num(cone.rank) ?? 1;
  const rankIndex = Math.max(1, Math.min(5, rank)) - 1;
  const byRank = array(rankData.properties);
  if (rankIndex < 0 || rankIndex >= byRank.length) return { list: [], ok: false };
  return { list: collectContributions(byRank[rankIndex]), ok: true };
}

// ---- 最終値の合成 ----

type OtherStat = { name: string; value: number; percent: boolean; order: number };
type FinalStats =
  | { status: "final"; map: Partial<Record<StatKey, number>>; other: OtherStat[] }
  | { status: "unavailable" };

function computeFinalStats(avatar: RawRecord, staticData: StaticIndex, relicContributions: Contribution[]): FinalStats {
  const avatarId = str(avatar.avatarId);
  const charBaseline = characterBaseline(avatarId, num(avatar.promotion), num(avatar.level), staticData);
  if (!charBaseline) return { status: "unavailable" };

  const cone = record(avatar.equipment);
  const coneEquipped = Object.keys(cone).length > 0;
  const coneId = str(cone.tid);
  const coneFlatContributions = collectContributions(record(cone._flat).props);

  let lcBaseline: LightConeBaseline = { hp: 0, attack: 0, defense: 0, speedBonus: 0 };
  if (coneEquipped) {
    const resolved = lightConeBaseline(coneId, num(cone.promotion), num(cone.level), staticData, coneFlatContributions);
    if (!resolved) return { status: "unavailable" };
    lcBaseline = resolved;
  }

  const traces = traceContributions(avatar, staticData);
  if (!traces.ok) return { status: "unavailable" };

  const relicSets = relicSetContributions(avatar, staticData);
  if (!relicSets.ok) return { status: "unavailable" };

  let rankContributions: Contribution[] = [];
  if (coneEquipped) {
    const rankResult = lightConeRankContributions(cone, staticData);
    if (!rankResult.ok) return { status: "unavailable" };
    rankContributions = rankResult.list;
  }

  const totals: Record<Component, { ratio: number; flat: number }> = {
    hp: { ratio: 0, flat: 0 }, attack: { ratio: 0, flat: 0 }, defense: { ratio: 0, flat: 0 }, speed: { ratio: 0, flat: 0 },
  };
  const statTotals: Partial<Record<StatKey, number>> = {};
  const other: OtherStat[] = [];

  for (const contribution of [...relicContributions, ...relicSets.list, ...traces.list, ...rankContributions]) {
    const classified = classify(staticData.properties, contribution);
    if (classified.kind === "base") continue; // 基礎値は別に合成し、加算・倍率の集計から除く
    if (classified.kind === "ratio") { totals[classified.component].ratio += classified.value; continue; }
    if (classified.kind === "flat") { totals[classified.component].flat += classified.value; continue; }
    if (classified.kind === "stat") { statTotals[classified.key] = (statTotals[classified.key] ?? 0) + classified.value; continue; }
    if (classified.kind === "ignored") continue;
    if (!classified.found || !classified.name) {
      console.warn(`[hsr-enka-fallback] 未知のプロパティ種別を検出しました: ${contribution.type}`);
      continue;
    }
    other.push({ name: classified.name, value: classified.value, percent: classified.percent, order: classified.order });
  }

  const baseHP = charBaseline.hp + lcBaseline.hp;
  const baseAttack = charBaseline.attack + lcBaseline.attack;
  const baseDefense = charBaseline.defense + lcBaseline.defense;
  // Enka の光円錐 props に基礎速度がある場合は、同じ重畳効果を加算済みとして扱う。
  const coneBaseSpeed = coneFlatContributions.some(item => item.type === "BaseSpeed")
    ? lcBaseline.speedBonus
    : rankContributions.filter(item => item.type === "BaseSpeed").reduce((sum, item) => sum + item.value, 0);
  const baseSpeed = charBaseline.speed + coneBaseSpeed;

  const map: Partial<Record<StatKey, number>> = {
    hp: baseHP * (1 + totals.hp.ratio) + totals.hp.flat,
    attack: baseAttack * (1 + totals.attack.ratio) + totals.attack.flat,
    defense: baseDefense * (1 + totals.defense.ratio) + totals.defense.flat,
    speed: baseSpeed * (1 + totals.speed.ratio) + totals.speed.flat,
    hpPercent: totals.hp.ratio * 100,
    attackPercent: totals.attack.ratio * 100,
    defPercent: totals.defense.ratio * 100,
    critRate: (charBaseline.critRateBase + (statTotals.critRate ?? 0)) * 100,
    critDmg: (charBaseline.critDmgBase + (statTotals.critDmg ?? 0)) * 100,
    breakEffect: (statTotals.breakEffect ?? 0) * 100,
    effectHitRate: (statTotals.effectHitRate ?? 0) * 100,
    effectRes: (statTotals.effectRes ?? 0) * 100,
    energyRecharge: (1 + (statTotals.energyRecharge ?? 0)) * 100,
  };

  if (Object.values(map).some((value) => value === undefined || !Number.isFinite(value))) return { status: "unavailable" };

  return { status: "final", map, other };
}

const CORE_STAT_ORDER: StatKey[] = ["hp", "attack", "defense", "speed", "critRate", "critDmg", "breakEffect", "effectHitRate", "effectRes", "energyRecharge"];
const CORE_STAT_LABELS: Record<string, string> = { hp: _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00016"), attack: _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00017"), defense: _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00018"), speed: _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00019"), critRate: _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00020"), critDmg: _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00021"), breakEffect: _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00022"), effectHitRate: _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00023"), effectRes: _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00024"), energyRecharge: _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00025") };

function formatCoreStat(key: StatKey, value: number): string {
  if (key === "hp" || key === "attack" || key === "defense") return value.toFixed(0);
  if (key === "speed") return value.toFixed(1);
  return `${value.toFixed(1)}%`;
}

function buildAllStats(finalStats: FinalStats): Array<{ name: string; display: string; icon: string | null }> {
  if (finalStats.status !== "final") return [];
  const rows: Array<{ name: string; display: string; icon: string | null }> = [];
  for (const key of CORE_STAT_ORDER) {
    const value = finalStats.map[key];
    if (value === undefined) continue;
    rows.push({ name: CORE_STAT_LABELS[key], display: formatCoreStat(key, value), icon: null });
  }
  for (const item of [...finalStats.other].sort((left, right) => left.order - right.order)) {
    rows.push({ name: item.name, display: item.percent ? `${item.value.toFixed(1)}%` : item.value.toFixed(0), icon: null });
  }
  return rows;
}

function comparisonForKey(target: TargetStatDefinition, finalMap: Partial<Record<StatKey, number>> | null): StatComparison {
  const current = finalMap ? finalMap[target.key] ?? null : null;
  return {
    ...target,
    current,
    currentDisplay: current === null ? _providerComparison.ja("guide.providerComparison.enkaFallback.b00002") : _providerComparison.ja("guide.providerComparison.enkaFallback.b00003", {v0:target.key === "speed" ? String(Math.trunc(current)) : current.toFixed(target.unit === "%" ? 1 : 0),v1:String(target.unit)}),
    achieved: {
      "厳選": current === null ? null : meetsTarget(current, target.targets["厳選"]),
      "目標": current === null ? null : meetsTarget(current, target.targets["目標"]),
      "妥協": current === null ? null : meetsTarget(current, target.targets["妥協"]),
    },
  };
}

export function normalizeEnkaPayload(payload: unknown, staticData: StaticIndex = EMPTY_STATIC_INDEX): LookupData {
  const root = record(payload); const detail = record(root.detailInfo);
  const characters = array(detail.avatarDetailList).map(record).map((avatar) => {
    const avatarId = str(avatar.avatarId); const avatarMeta = staticData.characters[avatarId] ?? {}; const fallbackMeta = FALLBACK_META[avatarId] ?? { name: "" };
    const rawName = str(avatarMeta.name); const identity = resolveCharacterIdentity("hsr", avatarId, rawName);
    const metaName = identity.displayName;

    const relicContributions: Contribution[] = [];
    const relics = array(avatar.relicList).map(record).map((relic, relicIndex) => {
      const flat = record(relic._flat);
      const rawProps = array(flat.props).map(record);
      relicContributions.push(...collectContributions(rawProps));
      const props = rawProps.map((prop) => propertyDisplay(staticData.properties, prop));
      const setId = str(flat.setID);
      const slots = [_providerDisplay.ja("guide.providerDisplay.enkaFallback.b00026"), _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00027"), _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00028"), _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00029"), _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00030"), _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00031")];
      // 部位は Enka の type（1=頭部〜6=連結縄）で決める。配列順だと欠けた部位があるときにずれる。範囲外は推測しない。
      const slotType = num(relic.type);
      const slot = slotType !== null && Number.isInteger(slotType) && slotType >= 1 && slotType <= 6 ? slots[slotType - 1] : undefined;
      return { id: `${str(relic.tid, "relic")}-${str(relic.type, String(relicIndex))}`, name: _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00032", {v0:String(relicIndex + 1)}), slot, setName: str(staticData.relicSets[setId]?.name) || _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00034", {v0:String(setId || _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00033"))}), level: num(relic.level), icon: null, main: props[0] ? { name: props[0].name, display: props[0].display } : null, subs: props.slice(1).map((item) => ({ name: item.name, display: item.display })) };
    });

    const finalStats = computeFinalStats(avatar, staticData, relicContributions);

    const cone = record(avatar.equipment); const coneId = str(cone.tid); const path = HSR_PATH_LABELS[str(avatarMeta.path)] ?? HSR_PATH_LABELS[fallbackMeta.path ?? ""] ?? _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00035"); const guide = guideFor(metaName, path, identity);

    const comparisons: StatComparison[] = guide.targets.map((target) => comparisonForKey(target, finalStats.status === "final" ? finalStats.map : null));
    const recommendations = priorityRecommendations(comparisons);
    return {
      id: identity.sourceId, identity, name: metaName, level: num(avatar.level), rank: num(avatar.rank),
      portrait: avatarId ? `https://enka.network/ui/hsr/SpriteOutput/AvatarRoundIcon/Avatar/${avatarId}.png` : null,
      element: ELEMENT_NAMES[str(avatarMeta.element)] ?? ELEMENT_NAMES[fallbackMeta.element ?? ""] ?? _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00036"), elementColor: null, path,
      lightCone: Object.keys(cone).length ? { name: str(staticData.lightCones[coneId]?.name) || _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00038", {v0:String(coneId || _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00037"))}), level: num(cone.level), rank: num(cone.rank), icon: null } : null,
      relics,
      allStats: buildAllStats(finalStats),
      statsStatus: finalStats.status,
      statsNote: finalStats.status === "final" ? ENKA_FINAL_STATS_NOTE : ENKA_UNAVAILABLE_NOTE,
      guide,
      comparisons,
      recommendations,
      equipmentActions: equipmentActionsFor(guide, relics, recommendations),
      partyRecommendations: partyRecommendationsFor("hsr", metaName),
      constellations: constellationProfileFor(identity, num(avatar.rank)),
    } satisfies CharacterProfile;
  });
  return { player: { uid: str(root.uid ?? detail.uid), name: str(detail.nickname, _providerDisplay.ja("guide.providerDisplay.enkaFallback.b00039")), level: num(detail.level) }, characters };
}

export function isEnkaResultComplete(data: LookupData): boolean {
  return data.characters.every((character) => character.statsStatus !== "unavailable");
}

const ENKA_NOT_FOUND_MESSAGE = errorMessage("public.hsrNotFound");
const ENKA_TOO_MANY_REQUESTS_MESSAGE = errorMessage("public.busy");
const ENKA_UPSTREAM_DOWN_MESSAGE = errorMessage("public.serviceUnavailable");
const ENKA_UPSTREAM_BAD_MESSAGE = errorMessage("public.enkaBadResponse");
const ENKA_UNREACHABLE_MESSAGE = errorMessage("public.enkaUnreachable");

/** HTTP status からエラー種別を決める。文言は MiHoMo 経路（server/buildAdvisor.ts）と揃える。 */
function enkaStatusError(status: number): TRPCError {
  if (status === 404) return new TRPCError({ code: "NOT_FOUND", message: ENKA_NOT_FOUND_MESSAGE });
  if (status === 429) return new TRPCError({ code: "TOO_MANY_REQUESTS", message: ENKA_TOO_MANY_REQUESTS_MESSAGE });
  if (status >= 500) return new TRPCError({ code: "BAD_GATEWAY", message: ENKA_UPSTREAM_DOWN_MESSAGE });
  return new TRPCError({ code: "BAD_GATEWAY", message: ENKA_UPSTREAM_BAD_MESSAGE });
}

/**
 * 設計: docs/修正設計書_公開API保護と外部API耐障害性_2026-09-19.md §4 Phase 45-1。
 * HTTP status を先に見て、失敗応答では静的カタログ（最大5秒）を取りに行かない。
 * Content-Type は必須条件にしない。200 の本文が正しい JSON なら Content-Type が
 * 欠落・誤設定でも従来どおり処理する（A-04）。
 */
export async function fetchEnkaPayload(uid: string, onlyAvatarId?: string): Promise<{ data: LookupData; ttlSeconds: number | null }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), onlyAvatarId ? 3_000 : 14_000);
  try {
    const response = await fetch(`https://enka.network/api/hsr/uid/${encodeURIComponent(uid)}/`, { headers: { "User-Agent": "Star-Rail-Build-Advisor/1.0 (personal-use)" }, signal: controller.signal });
    if (!response.ok) throw enkaStatusError(response.status);

    const raw = await readBoundedText(response, { maxBytes: UID_BODY_LIMIT_BYTES });
    let payload: unknown;
    try {
      payload = JSON.parse(raw || "{}");
    } catch {
      throw new TRPCError({ code: "BAD_GATEWAY", message: ENKA_UPSTREAM_DOWN_MESSAGE });
    }

    const root = record(payload);
    const detail = record(root.detailInfo);
    const avatars = array(detail.avatarDetailList);
    // ショーケースが空なら従来通り扱う。補完対象だけが不在なら静的データを取りに行かない。
    if (!avatars.length) throw new TRPCError({ code: "NOT_FOUND", message: ENKA_NOT_FOUND_MESSAGE });
    const selected = onlyAvatarId ? avatars.filter(avatar => str(record(avatar).avatarId) === onlyAvatarId) : avatars;
    const data = normalizeEnkaPayload(
      { ...root, detailInfo: { ...detail, avatarDetailList: selected } },
      selected.length ? await getStaticIndex() : EMPTY_STATIC_INDEX
    );
    return { data, ttlSeconds: num(root.ttl) };
  } catch (error) {
    if (error instanceof TRPCError) throw error;
    // UID応答の上限超過は上流障害として扱う。ここは既にfallback内なので再fallbackしない。
    if (error instanceof BodyLimitError) throw new TRPCError({ code: "BAD_GATEWAY", message: ENKA_UPSTREAM_DOWN_MESSAGE });
    throw new TRPCError({ code: "BAD_GATEWAY", message: ENKA_UNREACHABLE_MESSAGE, cause: error });
  } finally { clearTimeout(timeout); }
}
