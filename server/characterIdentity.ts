import { BATCH29_CHARACTER_METADATA, BATCH29_ZZZ_CHARACTER } from "../content/characterBatch29";
import { BATCH30_CHARACTER_METADATA } from "../content/characterBatch30";
import { BATCH34_CHARACTER_METADATA } from "../content/characterBatch34";
import { BATCH23_GENSHIN_CHARACTERS } from "./batch23GenshinData";

export type CharacterGameId = "hsr" | "genshin" | "zzz";

export type CharacterIdentity = {
  game: CharacterGameId;
  sourceId: string;
  key: `${CharacterGameId}:${string}`;
  displayName: string;
  /** 基礎キャラクターとは別の実装・形態である場合だけ設定する。 */
  variantOf: string | null;
  /** 公式／取得元の名称を解決できたか。未解決時に別キャラクター名へ推測置換しない。 */
  resolved: boolean;
  resolution: "provider" | "curated-id-map" | "unresolved";
};

type CuratedIdentity = Pick<CharacterIdentity, "displayName" | "variantOf">;

/**
 * 取得元カタログの欠落を補う、確認済みの最小IDマッピング。
 * 表示名をIDに逆引きしてはいけない。派生・別バージョンを基礎名へ統合しないためである。
 */
const CURATED_IDENTITIES: Partial<Record<CharacterGameId, Record<string, CuratedIdentity>>> = {
  hsr: {
    "1511": { displayName: "星神★アッハ", variantOf: null },
    "1514": { displayName: "エレン", variantOf: null },
    "1515": { displayName: "アストラ・ヤオ", variantOf: null },
    "1014": { displayName: "セイバー", variantOf: null },
    "1310": { displayName: "ホタル", variantOf: null },
    "1407": { displayName: "キャストリス", variantOf: null },
    // Enka HSR の 1506 は「銀狼」の基礎実装（1006）とは別IDの独立キャラクター（愉悦・虚数、第33バッチで独立登録）。
    // 属性・運命・ガイド・凸・編成は銀狼から継承せず、1506 専用のデータだけを使う。
    "1506": { displayName: "銀狼Lv.999", variantOf: null },
    "1508": { displayName: "遠坂凛", variantOf: null },
    "1509": { displayName: "ギルガメッシュ", variantOf: null },
    // 取得元の {NICKNAME} はユーザー名マクロであり、キャラクター名としては表示しない。
    "8001": { displayName: "開拓者（物理・壊滅）", variantOf: "開拓者" },
    "8002": { displayName: "開拓者（物理・壊滅）", variantOf: "開拓者" },
    "8003": { displayName: "開拓者（炎・存護）", variantOf: "開拓者" },
    "8004": { displayName: "開拓者（炎・存護）", variantOf: "開拓者" },
    "8005": { displayName: "開拓者（虚数・調和）", variantOf: "開拓者" },
    "8006": { displayName: "開拓者（虚数・調和）", variantOf: "開拓者" },
    "8007": { displayName: "開拓者（氷・記憶）", variantOf: "開拓者" },
    "8008": { displayName: "開拓者（氷・記憶）", variantOf: "開拓者" },
    "8009": { displayName: "開拓者（雷・歓楽）", variantOf: "開拓者" },
    "8010": { displayName: "開拓者（雷・歓楽）", variantOf: "開拓者" },
  },
  zzz: {
    [BATCH29_ZZZ_CHARACTER.id]: { displayName: BATCH29_ZZZ_CHARACTER.name, variantOf: null },
    "1631": { displayName: "セヴェリアン", variantOf: null },
    "1601": { displayName: "サンブリンガー", variantOf: null },
    "1661": { displayName: "ロビン", variantOf: null },
  },
  genshin: {
    ...Object.fromEntries(Object.entries(BATCH34_CHARACTER_METADATA).map(([id, entry]) => [id, { displayName: entry.name, variantOf: null }])),
    ...Object.fromEntries(Object.entries(BATCH30_CHARACTER_METADATA).map(([id, entry]) => [id, { displayName: entry.name, variantOf: null }])),
    ...Object.fromEntries(Object.entries(BATCH29_CHARACTER_METADATA).map(([id, entry]) => [id, { displayName: entry.name, variantOf: null }])),
    ...Object.fromEntries(Object.entries(BATCH23_GENSHIN_CHARACTERS).map(([id, entry]) => [id, { displayName: entry.name, variantOf: null }])),
    // HoYoVerse 公開のキャラクターID一覧に基づく現在の表示名。
    "10000125": { displayName: "コロンビーナ", variantOf: null },
  },
};

function isUsableProviderName(value: string) {
  const normalized = value.trim();
  return Boolean(normalized)
    && !/^#?\d+$/.test(normalized)
    && !/^(?:キャラクター|エージェント|avatar)\s*#?\d+$/i.test(normalized)
    && !/^\{[A-Z_]+\}$/.test(normalized)
    && !/^unknown$/i.test(normalized);
}

export function resolveCharacterIdentity(game: CharacterGameId, sourceId: string | number, providerName?: string | null): CharacterIdentity {
  const id = String(sourceId).trim() || "unknown";
  const curated = CURATED_IDENTITIES[game]?.[id];
  const rawName = providerName?.trim() ?? "";
  // これらのキャラは正式版で照合したIDからのみ個別データへ接続する。
  const conflictsWithBatch31 = (game === "hsr" && rawName === CURATED_IDENTITIES.hsr?.["1511"]?.displayName && id !== "1511")
    || (game === "zzz" && rawName === CURATED_IDENTITIES.zzz?.["1631"]?.displayName && id !== "1631")
    || (game === "zzz" && rawName === CURATED_IDENTITIES.zzz?.["1601"]?.displayName && id !== "1601")
    || (game === "zzz" && rawName === CURATED_IDENTITIES.zzz?.["1661"]?.displayName && id !== "1661");
  const usableName = !conflictsWithBatch31 && isUsableProviderName(rawName);
  const displayName = curated?.displayName ?? (usableName ? rawName : `未解決のキャラクター（ID ${id}）`);
  return {
    game,
    sourceId: id,
    key: `${game}:${id}`,
    displayName,
    variantOf: curated?.variantOf ?? null,
    resolved: Boolean(curated || usableName),
    resolution: curated ? "curated-id-map" : usableName ? "provider" : "unresolved",
  };
}

export function unresolvedCharacterName(game: CharacterGameId, sourceId: string | number) {
  return resolveCharacterIdentity(game, sourceId).displayName;
}
