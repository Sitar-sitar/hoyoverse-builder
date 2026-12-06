/**
 * データ品質ゲート（server/contentQualityRules.ts）の既知の違反。設計書 §4.5 Phase E。
 * 是正を終えた項目は一覧から外す（解消済みが残っていると fail）。新しい違反をここへ足してはならない（新規は常に fail）。
 * Phase C・バッチ更新で空へ向けて減らしていく。
 */
/** 日本語本文に英単語・内部IDが残っている箇所（ゲーム:キャラ:フィールド）。Phase C で 0 にした（新規は常に fail）。 */
export const KNOWN_ENGLISH_FINDINGS: readonly string[] = [];

/** `planarSet` に項目ずれが残っているキャラ（ゲーム:キャラ）。HSR は星神★アッハのみ。Phase C で 0 にした（新規は常に fail）。 */
export const KNOWN_PLANAR_SET_FINDINGS: readonly string[] = [];

/** 非アタッカーの本人に `主力` 系の役割が付いているキャラ（ゲーム:キャラ）。バッチ更新で役割を具体化したら外す。 */
export const KNOWN_ROLE_CONTRADICTIONS: readonly string[] = [
  "genshin:イアンサ",
  "genshin:ファルザン",
  "genshin:ベネット",
  "genshin:九条裟羅",
  "hsr:アスター",
  "hsr:ケリュドラ",
  "hsr:サンデー",
  "hsr:トリビー",
  "hsr:ブローニャ",
  "hsr:ルアン・メェイ",
  "hsr:ロビン",
  "hsr:花火",
  "hsr:御空",
  "hsr:三月なのか",
  "hsr:停雲",
  "zzz:「トリガー」",
  "zzz:アストラ",
  "zzz:アンビー",
  "zzz:シーザー",
  "zzz:セス",
  "zzz:ダイアリン",
  "zzz:ライカン",
  "zzz:ライト",
  "zzz:リナ",
  "zzz:リュシア",
  "zzz:ルーシー",
  "zzz:照",
  "zzz:青衣",
  "zzz:千夏",
  "zzz:蒼角",
  "zzz:潘引壺",
];

/** 推奨PTに残る汎用ロール文言の上限（ラベル別）。減る方向にだけ更新する。 */
export const GENERIC_ROLE_LIMITS: Readonly<Record<string, number>> = {
  "主力・副火力": 498,
  "支援・反応": 526,
  "耐久・補助": 375,
  "相性枠": 156,
  "反応・火力支援": 66
};
