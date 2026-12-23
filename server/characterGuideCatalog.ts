import { characterNames } from "../content/characters";
/**
 * 2026-08-18にEnka公開メタデータから取得したキャラクター一覧。
 * 既存の精密ガイドまたは個別ビルドプロファイルを必ず割り当てる対象である。
 * 2026-09-11（第18バッチ）に、実装済みの独立★5である HSR 3名（千冶・刃 hsr:1507 / 姫子・旅立ち hsr:1510 / ロビン・夏空の歌 hsr:1512）を追加した。
 * 2026-09-24（第20バッチ）に、Ver.4.5後半（2026-09-12）で実装された HSR「アベンチュリン・波と戯れる夏」（hsr:1513）を追加した。
 * 2026-09-28（第21バッチ）に、Ver.4.6で実装された HSR「パール」（hsr:1503・歓楽）を追加した。
 * 2026-10-01（第23バッチ）に原神 Ver.7.1 の実装済み2名（ヴェスナ・ヴォジャニーツァ）を追加した。
 * `dataAsOf` は全体の基準日のまま据え置く（追加分の日付は characterGuideMetadata.ts が持つ）。
 */
export const CHARACTER_GUIDE_CATALOG = {
  dataAsOf: "2026-08-18",
  source: "Enka公開メタデータ（HSR・原神・ZZZ）",
  hsr: characterNames("hsr"),
  genshin: characterNames("genshin"),
  zzz: characterNames("zzz"),
} as const;

export type CatalogGameId = "hsr" | "genshin" | "zzz";

/** HSR公開メタデータの運命。名称が同じ派生形態は照会結果側の運命を優先する。 */
export const HSR_RUNTIME_PATHS: Record<string, string> = {
  "エレン": "Warrior",
  "アストラ・ヤオ": "Shaman",
  "星神★アッハ": "Elation",
  "銀狼Lv.999": "Elation",
  "Dr.レイシオ": "Rogue", "アーチャー": "Rogue", "アーラン": "Warrior", "アグライア": "Memory", "アスター": "Shaman", "アナイクス": "Mage", "アベンチュリン": "Knight", "アベンチュリン・波と戯れる夏": "Elation", "アルジェンティ": "Mage", "ヴェルト": "Warlock", "カフカ": "Warlock", "キャストリス": "Memory", "ギャラガー": "Priest", "キュレネ": "Memory", "ギルガメッシュ": "Warrior", "クラーラ": "Warrior", "ケリュドラ": "Shaman", "サフェル": "Warlock", "サンデー": "Shaman", "サンポ": "Warlock", "ジェイド": "Mage", "ジェパード": "Knight", "セイバー": "Warrior", "セイレンス": "Warlock", "セーバル": "Mage", "ゼーレ": "Rogue", "ダリア": "Warlock", "トパーズ&カブ": "Rogue", "トリビー": "Shaman", "ナターシャ": "Priest", "パール": "Elation", "ヒアンシー": "Memory", "ファイノン": "Warrior", "ブートヒル": "Rogue", "フォフォ": "Priest", "フック": "Warrior", "ブラックスワン": "Warlock", "ブローニャ": "Shaman", "ペラ": "Warlock", "ヘルタ": "Mage", "ホタル": "Warrior", "マダム・ヘルタ": "Mage", "ミーシャ": "Warrior", "モーディス": "Warrior", "モゼ": "Rogue", "リンクス": "Priest", "ルアン・メェイ": "Shaman", "ルカ": "Warlock", "ロビン": "Shaman", "ロビン・夏空の歌": "Memory", "雲璃": "Warrior", "遠坂凛": "Mage", "黄泉": "Warlock", "火花": "Elation", "花火": "Shaman", "寒鴉": "Shaman", "帰忘の流離人": "Warlock", "鏡流": "Warrior", "銀狼": "Warlock", "景元": "Mage", "桂乃芬": "Warlock", "御空": "Shaman", "三月なのか": "Knight", "刃": "Warrior", "青雀": "Mage", "雪衣": "Warrior", "千冶・刃": "Warlock", "素裳": "Rogue", "丹恒": "Rogue", "丹恒・飲月": "Warrior", "丹恒・騰荒": "Knight", "長夜月": "Memory", "停雲": "Shaman", "白露": "Priest", "緋英": "Elation", "飛霄": "Rogue", "彦卿": "Rogue", "姫子": "Mage", "姫子・旅立ち": "Mage", "不死途": "Rogue", "符玄": "Knight", "羅刹": "Priest", "乱破": "Mage", "霊砂": "Priest", "椒丘": "Warlock", "爻光": "Elation",
};

/** ZZZ公開メタデータの特性。 */
export const ZZZ_RUNTIME_PROFESSIONS: Record<string, string> = {
  "セヴェリアン": "Attack",
  "サンブリンガー": "Armorer",
  "ロビン": "Defense",
  "アンビー": "Stun", "猫又": "Attack", "ニコ": "Support", "「11号」": "Attack", "イドリー": "Rupture", "カリン": "Attack", "シーザー": "Defense", "ビリー": "Attack", "星見雅": "Anomaly", "クレタ": "Stun", "アンドー": "Attack", "ベン": "Defense", "蒼角": "Support", "ライカン": "Stun", "ルーシー": "Support", "ライト": "Stun", "バーニス": "Anomaly", "グレース": "Anomaly", "エレン": "Attack", "浅羽悠真": "Attack", "リナ": "Support", "月城柳": "Anomaly", "朱鳶": "Attack", "青衣": "Stun", "ジェーン": "Anomaly", "セス": "Defense", "パイパー": "Anomaly", "ヒューゴ": "Attack", "オルペウス&「鬼火」": "Attack", "アストラ": "Support", "イヴリン": "Attack", "ビビアン": "Anomaly", "照": "Defense", "プルクラ": "Stun", "「トリガー」": "Stun", "儀玄": "Rupture", "0号・アンビー": "Attack", "橘福福": "Stun", "アリス": "Anomaly", "浮波柚葉": "Support", "潘引壺": "Defense", "葉瞬光": "Attack", "狛野真斗": "Rupture", "リュシア": "Support", "「シード」": "Attack", "盤岳": "Rupture", "ダイアリン": "Stun", "千夏": "Support", "アリア": "Anomaly", "南宮羽": "Stun", "シーシィア": "Attack", "スターライト･ビリー": "Rupture", "プロメイア": "Anomaly", "ピュロイス": "Attack", "ヴェリナ": "Anomaly", "クラレッタ": "Armorer", "フィオニー": "Anomaly", "ロクシー": "Stun", "ノルムー": "Stun", "レミエール": "Anomaly", "シグリッド": "Attack",
};

/** HSR 運命の英語キー→日本語ラベル。MiHoMo/Enka の `path` 表記を UI・ガイドの表記へ揃える唯一の表。 */
export const HSR_PATH_LABELS: Record<string, string> = { Warrior: "壊滅", Rogue: "巡狩", Mage: "知恵", Shaman: "調和", Knight: "存護", Warlock: "虚無", Priest: "豊穣", Memory: "記憶", Elation: "歓楽" };
