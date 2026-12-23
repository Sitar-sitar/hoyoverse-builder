import type { CharacterPartyEntry } from "./types";

/**
 * 各キャラの推奨PT参照（D1）と見送り記録（D6）。キーは `game:カタログ名`。
 * 書いていないキャラは自分起点の編成を保存順の先頭3件で既定参照する（D2）。
 * 初回登録時の採用参照は initialRefs.ts に固定する。
 * 以後の参照変更は自分起点を含め linkRecords.ts の PARTY_LINK_RECORDS に追記する。
 */
export const CHARACTER_PARTIES: Record<string, CharacterPartyEntry> = {
  "hsr:ホタル": { refs: [{"team":"team-hsr-ホタル-b26-1"},{"team":"team-hsr-ホタル-b26-2"},{"team":"team-hsr-ホタル-b26-3"}] },
  // 第23バッチ追補（2026-10-01）。旧・第23バッチ専用の既存PT追補定数と専用ループの置き換え。表示IDは互換のため固定（D7）。
  "genshin:ファルザン": { refs: [
    { team: "curated-genshin-ファルザン-1" },
    { team: "curated-genshin-ヴェスナ-1", viewId: "curated-genshin-ファルザン-batch23-ヴェスナ-1" },
    { team: "curated-genshin-ヴェスナ-2", viewId: "curated-genshin-ファルザン-batch23-ヴェスナ-2" },
  ] },
  "genshin:ディオナ": { refs: [
    { team: "curated-genshin-ディオナ-1" },
    { team: "curated-genshin-ディオナ-2" },
    { team: "curated-genshin-ヴェスナ-2", viewId: "curated-genshin-ディオナ-batch23-ヴェスナ-2" },
  ] },
  "genshin:スカーク": { refs: [
    { team: "curated-genshin-スカーク-1" },
    { team: "curated-genshin-スカーク-2" },
    { team: "curated-genshin-ヴォジャニーツァ-2", viewId: "curated-genshin-スカーク-batch23-ヴォジャニーツァ-2" },
  ] },
  "genshin:フリーナ": { refs: [
    { team: "curated-genshin-フリーナ-1" },
    { team: "curated-genshin-フリーナ-2" },
    { team: "curated-genshin-ヴォジャニーツァ-2", viewId: "curated-genshin-フリーナ-batch23-ヴォジャニーツァ-2" },
  ] },
  "genshin:エスコフィエ": { refs: [
    { team: "curated-genshin-エスコフィエ-1" },
    { team: "curated-genshin-エスコフィエ-2" },
    { team: "curated-genshin-ヴォジャニーツァ-2", viewId: "curated-genshin-エスコフィエ-batch23-ヴォジャニーツァ-2" },
  ] },
  // 第24バッチ（2026-10-03）。初期参照は固定したまま、変更をlinkRecordsへ追記。
  "hsr:パール": {"refs":[{"team":"team-hsr-パール-b24-1"},{"team":"team-hsr-パール-b24-2"}]},
  "hsr:アベンチュリン・波と戯れる夏": {"refs":[{"team":"team-hsr-アベンチュリン・波と戯れる夏-b24-1"},{"team":"team-hsr-アベンチュリン・波と戯れる夏-b24-2"}],"skipped":[{"team":"team-hsr-ロビン・夏空の歌-b27-1","reason":"本人ガイドの固定編成と既存の表示枠を照合。起点ガイドの構成差を保持し、今回は本人側の採用を見送る。共有編成は図鑑の別欄で確認できる。","sourceUrl":"https://gamewith.jp/houkaistarrail/article/show/565894","checkedAt":"2026-10-09"}]},
  "hsr:緋英": {"refs":[{"team":"team-hsr-パール-b24-2"}]},
  "hsr:火花": {"refs":[{"team":"curated-hsr-火花-1"},{"team":"curated-hsr-火花-2"},{"team":"team-hsr-パール-b24-1"}]},
  "hsr:爻光": {"refs":[{"team":"team-hsr-パール-b24-2"},{"team":"team-hsr-パール-b24-1"},{"team":"curated-hsr-爻光-3"}],"skipped":[{"team":"team-hsr-アベンチュリン・波と戯れる夏-b24-2","reason":"本人ガイドは銀狼・火花、緋英・主人公、アーチャーの3系統を掲載。新しいパール入り2案と既存のアーチャー案を優先し、本文に同じ4名構成がない夏アベンチュリン案は3枠制限で見送る。","sourceUrl":"https://game8.jp/houkaistarrail/754019","checkedAt":"2026-10-03"}]},
  "hsr:不死途": {"refs":[{"team":"team-hsr-千冶・刃-b25-1"},{"team":"team-hsr-不死途-b25-1"},{"team":"team-hsr-アベンチュリン・波と戯れる夏-b24-1"}],"skipped":[{"team":"team-hsr-ロビン・夏空の歌-b27-1","reason":"本人ガイドの固定編成と既存の表示枠を照合。起点ガイドの構成差を保持し、今回は本人側の採用を見送る。共有編成は図鑑の別欄で確認できる。","sourceUrl":"https://gamewith.jp/houkaistarrail/article/show/544454","checkedAt":"2026-10-09"}]},
  "hsr:千冶・刃": {"refs":[{"team":"team-hsr-千冶・刃-b25-1"},{"team":"team-hsr-千冶・刃-b25-2"},{"team":"team-hsr-アベンチュリン・波と戯れる夏-b24-1"}]},
  "hsr:ヒアンシー": {"refs":[{"team":"curated-hsr-ヒアンシー-1"},{"team":"curated-hsr-ヒアンシー-2"},{"team":"team-hsr-アベンチュリン・波と戯れる夏-b24-1"}],"skipped":[{"team":"team-hsr-アベンチュリン・波と戯れる夏-b24-2","reason":"本人ガイドのHP消費・記憶軸の第1・第2案を維持し、千冶・刃のHP支援とも合う追加攻撃案を第3枠に採用。本文に同じ4名構成がない愉悦キャリー案は3枠制限で見送る。","sourceUrl":"https://game8.jp/houkaistarrail/677023","checkedAt":"2026-10-03"},{"team":"team-hsr-千冶・刃-b25-1","reason":"本人ガイドの記憶2案と前回採用の夏アベンチュリン追加攻撃案を維持。千冶・刃とのHP相性は確認したが、4件目となる不死途・トリビー案は3枠制限で見送る。","sourceUrl":"https://game8.jp/houkaistarrail/677023","checkedAt":"2026-10-03"},{"team":"team-hsr-千冶・刃-b25-2","reason":"本人ガイドの記憶2案と夏アベンチュリン案を優先。黄泉との相性は確認したが、別の回転支援案は3枠制限で見送る。","sourceUrl":"https://game8.jp/houkaistarrail/677023","checkedAt":"2026-10-03"},{"team":"team-hsr-ロビン・夏空の歌-b27-1","reason":"本人ガイドの固定編成と既存の表示枠を照合。起点ガイドの構成差を保持し、今回は本人側の採用を見送る。共有編成は図鑑の別欄で確認できる。","sourceUrl":"https://gamewith.jp/houkaistarrail/article/show/490758","checkedAt":"2026-10-09"},{"team":"team-hsr-ロビン・夏空の歌-b27-3","reason":"本人ガイドの固定編成と既存の表示枠を照合。起点ガイドの構成差を保持し、今回は本人側の採用を見送る。共有編成は図鑑の別欄で確認できる。","sourceUrl":"https://gamewith.jp/houkaistarrail/article/show/490758","checkedAt":"2026-10-09"}]},
  "hsr:ロビン・夏空の歌": {"refs":[{"team":"team-hsr-ロビン・夏空の歌-b27-1"},{"team":"team-hsr-ロビン・夏空の歌-b27-2"},{"team":"team-hsr-ロビン・夏空の歌-b27-3"}],"skipped":[{"team":"team-hsr-姫子・旅立ち-b25-2","reason":"本人ガイドの記憶主力案と前回採用の夏アベンチュリン案を保持し、ヴェルトとの殲滅案を優先。姫子とのもう1案は3枠制限で見送る。","sourceUrl":"https://gamewith.jp/houkaistarrail/article/show/565891","checkedAt":"2026-10-03"},{"team":"team-hsr-アベンチュリン・波と戯れる夏-b24-2","reason":"本人ガイドの固定編成と既存の表示枠を照合。起点ガイドの構成差を保持し、今回は本人側の採用を見送る。共有編成は図鑑の別欄で確認できる。","sourceUrl":"https://gamewith.jp/houkaistarrail/article/show/565891","checkedAt":"2026-10-09"},{"team":"team-hsr-姫子・旅立ち-b25-1","reason":"本人ガイドの固定編成と既存の表示枠を照合。起点ガイドの構成差を保持し、今回は本人側の採用を見送る。共有編成は図鑑の別欄で確認できる。","sourceUrl":"https://gamewith.jp/houkaistarrail/article/show/565891","checkedAt":"2026-10-09"}]},
  "hsr:姫子・旅立ち": {"refs":[{"team":"team-hsr-姫子・旅立ち-b25-1"},{"team":"team-hsr-姫子・旅立ち-b25-2"},{"team":"team-hsr-姫子・旅立ち-b25-3"}],"skipped":[{"team":"team-hsr-千冶・刃-b25-3","reason":"殲滅・夏ロビン、裁決・サンデー、裁決・記憶主人公の3系統を優先。千冶・刃との殲滅案は同系統の追加候補として3枠制限で見送る。","sourceUrl":"https://game8.jp/houkaistarrail/784730","checkedAt":"2026-10-03"}]},
  "hsr:トリビー": {"refs":[{"team":"curated-hsr-トリビー-1"},{"team":"team-hsr-千冶・刃-b25-1"},{"team":"team-hsr-不死途-b25-1"}]},
  "hsr:黄泉": {"refs":[{"team":"curated-hsr-黄泉-1"},{"team":"team-hsr-千冶・刃-b25-2"},{"team":"curated-hsr-黄泉-3"}]},
  "hsr:サフェル": {"refs":[{"team":"curated-hsr-サフェル-1"},{"team":"team-hsr-千冶・刃-b25-2"},{"team":"curated-hsr-サフェル-3"}]},
  "hsr:ヴェルト": {"refs":[{"team":"team-hsr-千冶・刃-b25-3"},{"team":"team-hsr-姫子・旅立ち-b25-1"},{"team":"curated-hsr-ヴェルト-1"}]},
  "hsr:フォフォ": {"refs":[{"team":"curated-hsr-フォフォ-1"},{"team":"team-hsr-千冶・刃-b25-3"},{"team":"team-hsr-姫子・旅立ち-b25-1"}],"skipped":[{"team":"team-hsr-姫子・旅立ち-b25-3","reason":"回復とEP支援を確認。既存の愉悦案を保持し、殲滅のWアタッカー案と夏ロビン案を優先するため、裁決・記憶主人公案は3枠制限で見送る。","sourceUrl":"https://game8.jp/houkaistarrail/556584","checkedAt":"2026-10-03"},{"team":"team-hsr-ロビン・夏空の歌-b27-2","reason":"本人ガイドの固定編成と既存の表示枠を照合。起点ガイドの構成差を保持し、今回は本人側の採用を見送る。共有編成は図鑑の別欄で確認できる。","sourceUrl":"https://gamewith.jp/houkaistarrail/article/show/419762","checkedAt":"2026-10-09"}]},
  "hsr:サンデー": {"refs":[{"team":"curated-hsr-サンデー-1"},{"team":"team-hsr-姫子・旅立ち-b25-2"},{"team":"team-hsr-不死途-b25-1"}]},
  "hsr:丹恒・騰荒": {"refs":[{"team":"curated-hsr-丹恒・騰荒-1"},{"team":"team-hsr-姫子・旅立ち-b25-2"},{"team":"team-hsr-不死途-b25-1"}]},
  "hsr:ルアン・メェイ": {"refs":[{"team":"curated-hsr-ルアン・メェイ-1"},{"team":"curated-hsr-ルアン・メェイ-2"},{"team":"team-hsr-姫子・旅立ち-b25-3"}],"skipped":[{"team":"team-hsr-ホタル-b26-3","reason":"本人ガイドのホタル・流離人・ダリア案を第1枠に維持し、乱破案と姫子・旅立ち案を保持。ホタル側の代替支援案は今回のホタルのみ更新の範囲で追加表示を見送る。","sourceUrl":"https://game8.jp/houkaistarrail/573084","checkedAt":"2026-10-07"}]},
  "hsr:ギャラガー": {"skipped":[{"team":"team-hsr-ホタル-b26-3","reason":"ホタル側の代替編成として相性を確認したが、今回は利用者指定のホタルのみ更新。既存のダリア・流離人案、黄泉案、巡狩三月案の3枠を保持し、ギャラガー側の入れ替えは別途精査する。","sourceUrl":"https://gamewith.jp/houkaistarrail/article/show/434009","checkedAt":"2026-10-07"}]},
  "hsr:帰忘の流離人": {"skipped":[{"team":"team-hsr-ホタル-b26-2","reason":"ホタル側の耐久なし案として相性を確認したが、今回はホタルのみ更新。既存の霊砂入りホタル案、ブートヒル案、姫子案を維持し、本人側の3枠入れ替えを見送る。","sourceUrl":"https://game8.jp/houkaistarrail/643244","checkedAt":"2026-10-07"}]},
  "hsr:セイバー": {"refs":[{"team":"team-hsr-ロビン・夏空の歌-b27-2"},{"team":"curated-hsr-セイバー-1"},{"team":"curated-hsr-セイバー-2"}]},
  "hsr:ギルガメッシュ": {"refs":[{"team":"team-hsr-ロビン・夏空の歌-b27-2"},{"team":"curated-hsr-ギルガメッシュ-1"},{"team":"curated-hsr-ギルガメッシュ-2"}]},
  "hsr:アグライア": {"refs":[{"team":"team-hsr-ロビン・夏空の歌-b27-3"},{"team":"curated-hsr-アグライア-1"},{"team":"curated-hsr-アグライア-2"}]},
  "zzz:クレタ": {"refs":[{"team":"team-zzz-クラレッタ-b27-2"},{"team":"curated-zzz-クレタ-1"},{"team":"curated-zzz-クレタ-2"}]},
  "zzz:クラレッタ": {
  "refs": [
    {
      "team": "team-zzz-クラレッタ-b27-1"
    },
    {
      "team": "team-zzz-クラレッタ-b27-2"
    },
    {
      "team": "team-zzz-ロクシー-b29-1"
    }
  ],
  "skipped": []
},
  "hsr:キュレネ": {"skipped":[{"team":"team-hsr-ロビン・夏空の歌-b27-3","reason":"本人ガイドの固定編成と既存の表示枠を照合。起点ガイドの構成差を保持し、今回は本人側の採用を見送る。共有編成は図鑑の別欄で確認できる。","sourceUrl":"https://gamewith.jp/houkaistarrail/article/show/517829","checkedAt":"2026-10-09"}]},
  "zzz:ノルムー": {"skipped":[{"team":"team-zzz-クラレッタ-b27-1","reason":"本人ガイドの固定編成と既存の表示枠を照合。起点ガイドの構成差を保持し、今回は本人側の採用を見送る。共有編成は図鑑の別欄で確認できる。","sourceUrl":"https://game8.jp/zenless/760639","checkedAt":"2026-10-09"}]},
  "zzz:リナ": {
  "skipped": [
    {
      "team": "team-zzz-クラレッタ-b27-1",
      "reason": "本人ガイドの固定編成と既存の表示枠を照合。起点ガイドの構成差を保持し、今回は本人側の採用を見送る。共有編成は図鑑の別欄で確認できる。",
      "sourceUrl": "https://game8.jp/zenless/607799",
      "checkedAt": "2026-10-09"
    },
    {
      "team": "team-zzz-クラレッタ-b27-2",
      "reason": "本人ガイドの固定編成と既存の表示枠を照合。起点ガイドの構成差を保持し、今回は本人側の採用を見送る。共有編成は図鑑の別欄で確認できる。",
      "sourceUrl": "https://game8.jp/zenless/607799",
      "checkedAt": "2026-10-09"
    },
    {
      "team": "team-zzz-ロクシー-b29-1",
      "reason": "本人ガイドの編成本文を確認したが、この実名構成を固定案としては確認できないため既存の採用枠を保持する。共有編成は図鑑の別欄で表示し、同バージョン中に再確認する。",
      "sourceUrl": "https://game8.jp/zenless/607799",
      "checkedAt": "2026-10-26"
    }
  ]
},
  "zzz:アンビー": {"skipped":[{"team":"team-zzz-クラレッタ-b27-3","reason":"本人ガイドの固定編成と既存の表示枠を照合。起点ガイドの構成差を保持し、今回は本人側の採用を見送る。共有編成は図鑑の別欄で確認できる。","sourceUrl":"https://game8.jp/zenless/607757","checkedAt":"2026-10-09"}]},
  "zzz:ニコ": {"skipped":[{"team":"team-zzz-クラレッタ-b27-3","reason":"本人ガイドの固定編成と既存の表示枠を照合。起点ガイドの構成差を保持し、今回は本人側の採用を見送る。共有編成は図鑑の別欄で確認できる。","sourceUrl":"https://game8.jp/zenless/607758","checkedAt":"2026-10-09"}]},
  // 第28バッチ（2026-10-23）フィオニー起点の共有編成。参加者本人のガイドに同構成が無いため見送り。
  "zzz:ヴェリナ": {"skipped": [{"team": "team-zzz-フィオニー-b28-1", "reason": "本人ガイド（2026-10-23更新）の編成は柚葉・プロメイア、柚葉・2凸ジェーン、ルーシー・パイパーの3系統でフィオニー入りは未掲載。総合パーティ記事には同構成があるが、本人ガイドに載るまで既存3枠を保持する。共有編成は図鑑の別欄で確認できる。", "sourceUrl": "https://game8.jp/zenless/760640", "checkedAt": "2026-10-23"}, {"team": "team-zzz-フィオニー-b28-2", "reason": "本人ガイド（2026-10-23更新）の編成節にフィオニー・柚葉との同構成は未掲載。既存3枠を保持する。共有編成は図鑑の別欄で確認できる。", "sourceUrl": "https://game8.jp/zenless/760640", "checkedAt": "2026-10-23"}]},
  "zzz:レミエール": {"skipped": [{"team": "team-zzz-フィオニー-b28-1", "reason": "本人ガイド（2026-10-23更新）の編成はヴェリナ・アリア／プロメイア等の5案で、フィオニーは未実装扱いのまま掲載なし。既存3枠を保持する。共有編成は図鑑の別欄で確認できる。", "sourceUrl": "https://game8.jp/zenless/774128", "checkedAt": "2026-10-23"}]},
  "zzz:浮波柚葉": {"skipped": [{"team": "team-zzz-フィオニー-b28-2", "reason": "本人ガイド（2026-10-23更新）の編成は南宮羽・星見雅、アリス・ビビアン、パイパー・ルーシーでフィオニー・ヴェリナ入りは未掲載。既存3枠を保持する。共有編成は図鑑の別欄で確認できる。", "sourceUrl": "https://game8.jp/zenless/682694", "checkedAt": "2026-10-23"}]},
  "zzz:パイパー": {"skipped": [{"team": "team-zzz-フィオニー-b28-3", "reason": "本人の編成ガイド（2026-07-31更新）はアストラ・バーニス、アストラ・ジェーン、ルーシー・セスの3案でフィオニー入りは未掲載。既存3枠を保持する。共有編成は図鑑の別欄で確認できる。", "sourceUrl": "https://game8.jp/zenless/682651", "checkedAt": "2026-10-23"}]},
  "zzz:ルーシー": {"skipped": [{"team": "team-zzz-フィオニー-b28-3", "reason": "本人ガイド（2026-10-21更新）の初心者編成はパイパー・セスでフィオニー入りは未掲載。既存3枠を保持する。共有編成は図鑑の別欄で確認できる。", "sourceUrl": "https://game8.jp/zenless/622470", "checkedAt": "2026-10-23"}]},

  "genshin:サンドローネ": {
  "refs": [
    {
      "team": "team-genshin-サンドローネ-b29-1"
    },
    {
      "team": "team-genshin-アリョーシャ-b29-1"
    }
  ]
},
  "genshin:オデット": {
  "refs": [
    {
      "team": "team-genshin-サンドローネ-b29-1"
    },
    {
      "team": "team-genshin-アリョーシャ-b29-1"
    }
  ],
  "skipped": [
    {
      "team": "curated-genshin-ヴェスナ-1",
      "reason": "本人ガイドの編成本文を確認したが、この実名構成を固定案としては確認できないため既存の採用枠を保持する。共有編成は図鑑の別欄で表示し、同バージョン中に再確認する。",
      "sourceUrl": "https://game8.jp/genshin/793984",
      "checkedAt": "2026-10-26"
    },
    {
      "team": "curated-genshin-ヴェスナ-2",
      "reason": "本人ガイドの編成本文を確認したが、この実名構成を固定案としては確認できないため既存の採用枠を保持する。共有編成は図鑑の別欄で表示し、同バージョン中に再確認する。",
      "sourceUrl": "https://game8.jp/genshin/793984",
      "checkedAt": "2026-10-26"
    },
    {
      "team": "curated-genshin-ヴォジャニーツァ-1",
      "reason": "本人ガイドの編成本文を確認したが、この実名構成を固定案としては確認できないため既存の採用枠を保持する。共有編成は図鑑の別欄で表示し、同バージョン中に再確認する。",
      "sourceUrl": "https://game8.jp/genshin/793984",
      "checkedAt": "2026-10-26"
    }
  ]
},
  "genshin:ニコ": {
  "refs": [
    {
      "team": "team-genshin-サンドローネ-b29-1"
    },
    {
      "team": "team-genshin-プルーネ-b29-1"
    },
    {
      "team": "team-genshin-ローエン-b29-1"
    }
  ]
},
  "genshin:アリョーシャ": {
  "refs": [
    {
      "team": "team-genshin-アリョーシャ-b29-1"
    }
  ]
},
  "genshin:プルーネ": {
  "refs": [
    {
      "team": "team-genshin-プルーネ-b29-1"
    }
  ]
},
  "genshin:ローエン": {
  "refs": [
    {
      "team": "team-genshin-ローエン-b29-1"
    }
  ]
},
  "genshin:兹白": {
  "refs": [
    {
      "team": "team-genshin-リンネア-b29-1"
    }
  ]
},
  "genshin:リンネア": {
  "refs": [
    {
      "team": "team-genshin-リンネア-b29-1"
    }
  ]
},
  "genshin:イルーガ": {
  "refs": [
    {
      "team": "team-genshin-リンネア-b29-1"
    }
  ]
},
  "genshin:ファルカ": {
  "refs": [
    {
      "team": "team-genshin-ファルカ-b29-1"
    }
  ],
  "skipped": [
    {
      "team": "team-genshin-プルーネ-b29-1",
      "reason": "本人ガイドの編成本文を確認したが、この実名構成を固定案としては確認できないため既存の採用枠を保持する。共有編成は図鑑の別欄で表示し、同バージョン中に再確認する。",
      "sourceUrl": "https://game8.jp/genshin/366252",
      "checkedAt": "2026-10-26"
    }
  ]
},
  "zzz:ロクシー": {
  "refs": [
    {
      "team": "team-zzz-ロクシー-b29-1"
    }
  ]
},
  "genshin:八重神子": {
  "refs": [
    {
      "team": "curated-genshin-八重神子-1"
    },
    {
      "team": "curated-genshin-八重神子-2"
    },
    {
      "team": "team-genshin-サンドローネ-b29-1"
    }
  ],
  "skipped": [
    {
      "team": "team-genshin-アリョーシャ-b29-1",
      "reason": "本人ガイドの編成本文を確認したが、この実名構成を固定案としては確認できないため既存の採用枠を保持する。共有編成は図鑑の別欄で表示し、同バージョン中に再確認する。",
      "sourceUrl": "https://game8.jp/genshin/395523",
      "checkedAt": "2026-10-26"
    }
  ]
},
  "genshin:ドゥリン": {
  "refs": [
    {
      "team": "batch15-genshin-ドゥリン-1"
    },
    {
      "team": "batch15-genshin-ドゥリン-2"
    },
    {
      "team": "team-genshin-プルーネ-b29-1"
    }
  ],
  "skipped": [
    {
      "team": "team-genshin-ファルカ-b29-1",
      "reason": "本人ガイドの編成本文を確認したが、この実名構成を固定案としては確認できないため既存の採用枠を保持する。共有編成は図鑑の別欄で表示し、同バージョン中に再確認する。",
      "sourceUrl": "https://game8.jp/genshin/707122",
      "checkedAt": "2026-10-26"
    },
    {
      "team": "team-genshin-ローエン-b29-1",
      "reason": "本人ガイドの編成本文を確認したが、この実名構成を固定案としては確認できないため既存の採用枠を保持する。共有編成は図鑑の別欄で表示し、同バージョン中に再確認する。",
      "sourceUrl": "https://game8.jp/genshin/707122",
      "checkedAt": "2026-10-26"
    }
  ]
},
  "genshin:コロンビーナ": {
  "refs": [
    {
      "team": "curated-genshin-コロンビーナ-1"
    },
    {
      "team": "curated-genshin-コロンビーナ-3"
    },
    {
      "team": "team-genshin-リンネア-b29-1"
    }
  ]
},
  "genshin:ベネット": {
  "refs": [
    {
      "team": "curated-genshin-ベネット-1"
    },
    {
      "team": "curated-genshin-ベネット-2"
    },
    {
      "team": "team-genshin-ファルカ-b29-1"
    }
  ]
},
  "genshin:ウェンティ": {
  "skipped": [
    {
      "team": "team-genshin-ファルカ-b29-1",
      "reason": "本人ガイドの編成本文を確認したが、この実名構成を固定案としては確認できないため既存の採用枠を保持する。共有編成は図鑑の別欄で表示し、同バージョン中に再確認する。",
      "sourceUrl": "https://game8.jp/genshin/352607",
      "checkedAt": "2026-10-26"
    }
  ]
},
  "genshin:シロネン": {
  "skipped": [
    {
      "team": "team-genshin-ローエン-b29-1",
      "reason": "本人ガイドの編成本文を確認したが、この実名構成を固定案としては確認できないため既存の採用枠を保持する。共有編成は図鑑の別欄で表示し、同バージョン中に再確認する。",
      "sourceUrl": "https://game8.jp/genshin/624941",
      "checkedAt": "2026-10-26"
    }
  ]
},
};

// 第30バッチ（2026-11-05）。新キャラ2名の参照と、既存参加者の見送り記録を既存項目へ追記する。
const BATCH30_PARTY_REFS: Record<string, CharacterPartyEntry> = {
  "genshin:ミティヤ": {
    "refs": [
      {
        "team": "team-genshin-ミティヤ-b30-1"
      },
      {
        "team": "team-genshin-ミティヤ-b30-2"
      },
      {
        "team": "team-genshin-ミティヤ-b30-3"
      }
    ]
  },
  "genshin:バレリー": {
    "refs": [
      {
        "team": "team-genshin-バレリー-b30-1"
      },
      {
        "team": "team-genshin-バレリー-b30-2"
      },
      {
        "team": "team-genshin-ミティヤ-b30-1"
      }
    ]
  }
};
const BATCH30_PARTY_SKIPS: Record<string, NonNullable<CharacterPartyEntry["skipped"]>> = {
  "genshin:八重神子": [
    {
      "team": "team-genshin-ミティヤ-b30-1",
      "reason": "新規キャラ起点の編成として起点本人のガイドで実名構成を確認した。参加者本人のガイドとの照合は今回未実施のため既存の採用枠を保持する。共有編成は図鑑の別欄で表示し、同バージョン中に再確認する。",
      "sourceUrl": "https://game8.jp/genshin/794011",
      "checkedAt": "2026-11-05"
    }
  ],
  "genshin:オデット": [
    {
      "team": "team-genshin-ミティヤ-b30-1",
      "reason": "新規キャラ起点の編成として起点本人のガイドで実名構成を確認した。参加者本人のガイドとの照合は今回未実施のため既存の採用枠を保持する。共有編成は図鑑の別欄で表示し、同バージョン中に再確認する。",
      "sourceUrl": "https://game8.jp/genshin/794011",
      "checkedAt": "2026-11-05"
    },
    {
      "team": "team-genshin-ミティヤ-b30-2",
      "reason": "新規キャラ起点の編成として起点本人のガイドで実名構成を確認した。参加者本人のガイドとの照合は今回未実施のため既存の採用枠を保持する。共有編成は図鑑の別欄で表示し、同バージョン中に再確認する。",
      "sourceUrl": "https://game8.jp/genshin/794011",
      "checkedAt": "2026-11-05"
    },
    {
      "team": "team-genshin-ミティヤ-b30-3",
      "reason": "新規キャラ起点の編成として起点本人のガイドで実名構成を確認した。参加者本人のガイドとの照合は今回未実施のため既存の採用枠を保持する。共有編成は図鑑の別欄で表示し、同バージョン中に再確認する。",
      "sourceUrl": "https://game8.jp/genshin/794011",
      "checkedAt": "2026-11-05"
    }
  ],
  "genshin:サンドローネ": [
    {
      "team": "team-genshin-ミティヤ-b30-2",
      "reason": "新規キャラ起点の編成として起点本人のガイドで実名構成を確認した。参加者本人のガイドとの照合は今回未実施のため既存の採用枠を保持する。共有編成は図鑑の別欄で表示し、同バージョン中に再確認する。",
      "sourceUrl": "https://game8.jp/genshin/794011",
      "checkedAt": "2026-11-05"
    }
  ],
  "genshin:エスコフィエ": [
    {
      "team": "team-genshin-ミティヤ-b30-2",
      "reason": "新規キャラ起点の編成として起点本人のガイドで実名構成を確認した。参加者本人のガイドとの照合は今回未実施のため既存の採用枠を保持する。共有編成は図鑑の別欄で表示し、同バージョン中に再確認する。",
      "sourceUrl": "https://game8.jp/genshin/794011",
      "checkedAt": "2026-11-05"
    }
  ],
  "genshin:セノ": [
    {
      "team": "team-genshin-ミティヤ-b30-3",
      "reason": "新規キャラ起点の編成として起点本人のガイドで実名構成を確認した。参加者本人のガイドとの照合は今回未実施のため既存の採用枠を保持する。共有編成は図鑑の別欄で表示し、同バージョン中に再確認する。",
      "sourceUrl": "https://game8.jp/genshin/794011",
      "checkedAt": "2026-11-05"
    }
  ],
  "genshin:ヴァレサ": [
    {
      "team": "team-genshin-バレリー-b30-1",
      "reason": "新規キャラ起点の編成として起点本人のガイドで実名構成を確認した。参加者本人のガイドとの照合は今回未実施のため既存の採用枠を保持する。共有編成は図鑑の別欄で表示し、同バージョン中に再確認する。",
      "sourceUrl": "https://game8.jp/genshin/793988",
      "checkedAt": "2026-11-05"
    }
  ],
  "genshin:ドゥリン": [
    {
      "team": "team-genshin-バレリー-b30-1",
      "reason": "新規キャラ起点の編成として起点本人のガイドで実名構成を確認した。参加者本人のガイドとの照合は今回未実施のため既存の採用枠を保持する。共有編成は図鑑の別欄で表示し、同バージョン中に再確認する。",
      "sourceUrl": "https://game8.jp/genshin/793988",
      "checkedAt": "2026-11-05"
    }
  ],
  "genshin:ニコ": [
    {
      "team": "team-genshin-バレリー-b30-1",
      "reason": "新規キャラ起点の編成として起点本人のガイドで実名構成を確認した。参加者本人のガイドとの照合は今回未実施のため既存の採用枠を保持する。共有編成は図鑑の別欄で表示し、同バージョン中に再確認する。",
      "sourceUrl": "https://game8.jp/genshin/793988",
      "checkedAt": "2026-11-05"
    }
  ],
  "genshin:フリンズ": [
    {
      "team": "team-genshin-バレリー-b30-2",
      "reason": "新規キャラ起点の編成として起点本人のガイドで実名構成を確認した。参加者本人のガイドとの照合は今回未実施のため既存の採用枠を保持する。共有編成は図鑑の別欄で表示し、同バージョン中に再確認する。",
      "sourceUrl": "https://game8.jp/genshin/793988",
      "checkedAt": "2026-11-05"
    }
  ],
  "genshin:コロンビーナ": [
    {
      "team": "team-genshin-バレリー-b30-2",
      "reason": "新規キャラ起点の編成として起点本人のガイドで実名構成を確認した。参加者本人のガイドとの照合は今回未実施のため既存の採用枠を保持する。共有編成は図鑑の別欄で表示し、同バージョン中に再確認する。",
      "sourceUrl": "https://game8.jp/genshin/793988",
      "checkedAt": "2026-11-05"
    }
  ],
  "genshin:イネファ": [
    {
      "team": "team-genshin-バレリー-b30-2",
      "reason": "新規キャラ起点の編成として起点本人のガイドで実名構成を確認した。参加者本人のガイドとの照合は今回未実施のため既存の採用枠を保持する。共有編成は図鑑の別欄で表示し、同バージョン中に再確認する。",
      "sourceUrl": "https://game8.jp/genshin/793988",
      "checkedAt": "2026-11-05"
    }
  ],
  "genshin:バレリー": [
    {
      "team": "team-genshin-ミティヤ-b30-3",
      "reason": "本人ガイドの編成本文（2026-11-05更新）はミティヤ星電導・ヴァレサ過負荷・フリンズ月反応の3案で、セノ入りは未掲載。本人起点の採用枠を保持する。共有編成は図鑑の別欄で確認できる。",
      "sourceUrl": "https://game8.jp/genshin/793988",
      "checkedAt": "2026-11-05"
    }
  ]
};
for (const [key, entry] of Object.entries(BATCH30_PARTY_REFS)) {
  if (CHARACTER_PARTIES[key]) throw new Error(`第30バッチの参照が既存項目と重複: ${key}`);
  CHARACTER_PARTIES[key] = entry;
}
for (const [key, skipped] of Object.entries(BATCH30_PARTY_SKIPS)) {
  const entry = CHARACTER_PARTIES[key] ?? (CHARACTER_PARTIES[key] = {});
  entry.skipped = [...(entry.skipped ?? []), ...skipped];
}

const BATCH31_PARTY_SKIPS: Record<string, NonNullable<CharacterPartyEntry["skipped"]>> = {
  "hsr:爻光": [
    {
      "team": "team-hsr-星神★アッハ-b31-1",
      "reason": "新キャラ起点の編成。参加者本人の個別ガイドとの照合まで既存の採用枠を保持する。",
      "sourceUrl": "https://game8.jp/houkaistarrail/816234",
      "checkedAt": "2026-11-11"
    }
  ],
  "hsr:パール": [
    {
      "team": "team-hsr-星神★アッハ-b31-1",
      "reason": "新キャラ起点の編成。参加者本人の個別ガイドとの照合まで既存の採用枠を保持する。",
      "sourceUrl": "https://game8.jp/houkaistarrail/816234",
      "checkedAt": "2026-11-11"
    }
  ],
  "zzz:ダイアリン": [
    {
      "team": "team-zzz-セヴェリアン-b31-1",
      "reason": "新キャラ起点の編成。参加者本人の個別ガイドとの照合まで既存の採用枠を保持する。",
      "sourceUrl": "https://gamewith.jp/zenless/560560",
      "checkedAt": "2026-11-11"
    }
  ],
  "zzz:千夏": [
    {
      "team": "team-zzz-セヴェリアン-b31-1",
      "reason": "新キャラ起点の編成。参加者本人の個別ガイドとの照合まで既存の採用枠を保持する。",
      "sourceUrl": "https://gamewith.jp/zenless/560560",
      "checkedAt": "2026-11-11"
    }
  ],
  "zzz:ノルムー": [
    {
      "team": "team-zzz-セヴェリアン-b31-2",
      "reason": "新キャラ起点の編成。参加者本人の個別ガイドとの照合まで既存の採用枠を保持する。",
      "sourceUrl": "https://gamewith.jp/zenless/560560",
      "checkedAt": "2026-11-11"
    }
  ],
  "zzz:アストラ": [
    {
      "team": "team-zzz-セヴェリアン-b31-2",
      "reason": "新キャラ起点の編成。参加者本人の個別ガイドとの照合まで既存の採用枠を保持する。",
      "sourceUrl": "https://gamewith.jp/zenless/560560",
      "checkedAt": "2026-11-11"
    },
    {
      "team": "team-zzz-セヴェリアン-b31-3",
      "reason": "新キャラ起点の編成。参加者本人の個別ガイドとの照合まで既存の採用枠を保持する。",
      "sourceUrl": "https://gamewith.jp/zenless/560560",
      "checkedAt": "2026-11-11"
    }
  ],
  "zzz:ロクシー": [
    {
      "team": "team-zzz-セヴェリアン-b31-3",
      "reason": "新キャラ起点の編成。参加者本人の個別ガイドとの照合まで既存の採用枠を保持する。",
      "sourceUrl": "https://gamewith.jp/zenless/560560",
      "checkedAt": "2026-11-11"
    }
  ]
};
for (const [key, skipped] of Object.entries(BATCH31_PARTY_SKIPS)) {
  const entry = CHARACTER_PARTIES[key] ?? (CHARACTER_PARTIES[key] = {});
  entry.skipped = [...(entry.skipped ?? []), ...skipped];
}

const BATCH32_PARTY_SKIPS: Record<string, NonNullable<CharacterPartyEntry["skipped"]>> = {
  "zzz:ロクシー": [
    {
      "team": "team-zzz-サンブリンガー-b32-1",
      "reason": "新キャラ起点の編成。参加者本人の個別ガイドとの照合まで既存の採用枠を保持する。",
      "sourceUrl": "https://game8.jp/zenless/783042",
      "checkedAt": "2026-12-04"
    },
    {
      "team": "team-zzz-ロビン-b32-2",
      "reason": "新キャラ起点の編成。参加者本人の個別ガイドとの照合まで既存の採用枠を保持する。",
      "sourceUrl": "https://gamewith.jp/zenless/article/show/582696",
      "checkedAt": "2026-12-04"
    },
    {
      "team": "team-zzz-ロビン-b32-3",
      "reason": "新キャラ起点の編成。参加者本人の個別ガイドとの照合まで既存の採用枠を保持する。",
      "sourceUrl": "https://gamewith.jp/zenless/article/show/582696",
      "checkedAt": "2026-12-04"
    }
  ],
  "zzz:ノルムー": [
    {
      "team": "team-zzz-サンブリンガー-b32-2",
      "reason": "新キャラ起点の編成。参加者本人の個別ガイドとの照合まで既存の採用枠を保持する。",
      "sourceUrl": "https://gamewith.jp/zenless/article/show/560579",
      "checkedAt": "2026-12-04"
    }
  ],
  "zzz:クラレッタ": [
    {
      "team": "team-zzz-ロビン-b32-1",
      "reason": "新キャラ起点の編成。参加者本人の個別ガイドとの照合まで既存の採用枠を保持する。",
      "sourceUrl": "https://gamewith.jp/zenless/article/show/560579",
      "checkedAt": "2026-12-04"
    },
    {
      "team": "team-zzz-ロビン-b32-2",
      "reason": "新キャラ起点の編成。参加者本人の個別ガイドとの照合まで既存の採用枠を保持する。",
      "sourceUrl": "https://gamewith.jp/zenless/article/show/582696",
      "checkedAt": "2026-12-04"
    }
  ],
  "zzz:「トリガー」": [
    {
      "team": "team-zzz-サンブリンガー-b32-3",
      "reason": "新キャラ起点の編成。参加者本人の個別ガイドとの照合まで既存の採用枠を保持する。",
      "sourceUrl": "https://game8.jp/zenless/783042",
      "checkedAt": "2026-12-04"
    }
  ],
  "zzz:ヴェリナ": [
    {
      "team": "team-zzz-ロビン-b32-3",
      "reason": "新キャラ起点の編成。参加者本人の個別ガイドとの照合まで既存の採用枠を保持する。",
      "sourceUrl": "https://gamewith.jp/zenless/article/show/582696",
      "checkedAt": "2026-12-04"
    }
  ],
  "zzz:ロビン": [
    {
      "team": "team-zzz-サンブリンガー-b32-1",
      "reason": "新キャラ起点の編成。参加者本人の個別ガイドとの照合まで既存の採用枠を保持する。",
      "sourceUrl": "https://game8.jp/zenless/783042",
      "checkedAt": "2026-12-04"
    },
    {
      "team": "team-zzz-サンブリンガー-b32-2",
      "reason": "新キャラ起点の編成。参加者本人の個別ガイドとの照合まで既存の採用枠を保持する。",
      "sourceUrl": "https://gamewith.jp/zenless/article/show/560579",
      "checkedAt": "2026-12-04"
    },
    {
      "team": "team-zzz-サンブリンガー-b32-3",
      "reason": "新キャラ起点の編成。参加者本人の個別ガイドとの照合まで既存の採用枠を保持する。",
      "sourceUrl": "https://game8.jp/zenless/783042",
      "checkedAt": "2026-12-04"
    }
  ],
  "zzz:サンブリンガー": [
    {
      "team": "team-zzz-ロビン-b32-1",
      "reason": "新キャラ起点の編成。参加者本人の個別ガイドとの照合まで既存の採用枠を保持する。",
      "sourceUrl": "https://gamewith.jp/zenless/article/show/560579",
      "checkedAt": "2026-12-04"
    }
  ]
};
for (const [key, skipped] of Object.entries(BATCH32_PARTY_SKIPS)) {
  const entry = CHARACTER_PARTIES[key] ?? (CHARACTER_PARTIES[key] = {});
  entry.skipped = [...(entry.skipped ?? []), ...skipped];
}

// 第33バッチ：銀狼Lv.999（hsr:1506）。自分起点の編成に加え、同じ4名構成のアッハ起点編成と、GameWith・Game8が挙げる火花入りのパール起点編成を表示する。
CHARACTER_PARTIES["hsr:銀狼Lv.999"] = {
  refs: [{ team: "team-hsr-星神★アッハ-b31-1" }, { team: "team-hsr-銀狼Lv.999-b33-1" }, { team: "team-hsr-パール-b24-1" }],
};
const BATCH33_SKIP_REASON = "新キャラ起点の編成。参加者本人の個別ガイドとの照合まで既存の採用枠を保持する。";
const BATCH33_PARTY_SKIPS: Record<string, NonNullable<CharacterPartyEntry["skipped"]>> = Object.fromEntries(
  ["パール", "爻光", "緋英"].map((owner) => [`hsr:${owner}`, [{
    team: "team-hsr-銀狼Lv.999-b33-1",
    reason: BATCH33_SKIP_REASON,
    sourceUrl: "https://gamewith.jp/houkaistarrail/article/show/572184",
    checkedAt: "2026-12-06",
  }]]),
);
for (const [key, skipped] of Object.entries(BATCH33_PARTY_SKIPS)) {
  const entry = CHARACTER_PARTIES[key] ?? (CHARACTER_PARTIES[key] = {});
  entry.skipped = [...(entry.skipped ?? []), ...skipped];
}

// 第34バッチ：アナスターシャ（genshin:10000149）・ダニカ（genshin:10000147）。
// ダニカは本人ガイドが挙げるアナスターシャ起点の2編成と自分起点の編成を表示する。参加者は本人ガイドの編成節を確認して見送り。
CHARACTER_PARTIES["genshin:ダニカ"] = {
  refs: [{ team: "team-genshin-アナスターシャ-b34-1" }, { team: "team-genshin-アナスターシャ-b34-3" }, { team: "team-genshin-ダニカ-b34-1" }],
};
const BATCH34_PARTY_SKIPS: Record<string, NonNullable<CharacterPartyEntry["skipped"]>> = {
  "genshin:アナスターシャ": [
    {
      "team": "team-genshin-ダニカ-b34-1",
      "reason": "本人ガイドの編成本文（2026-12-16更新）はアナスターシャ主力星電導・ヴェスナ星拡散・ミティヤ星電導の3案で、ダニカ主力・バレリー入りは未掲載。本人起点の採用枠を保持する。",
      "sourceUrl": "https://game8.jp/genshin/793245",
      "checkedAt": "2026-12-17"
    }
  ],
  "genshin:八重神子": [
    {
      "team": "team-genshin-アナスターシャ-b34-1",
      "reason": "本人ガイドの編成本文（2026-12-16更新）はサンドローネ星電導・サンドローネ星電導＋月感電・ヴァレサ過負荷の3案で、アナスターシャ・ダニカ入りは未掲載。既存の採用枠を保持する。",
      "sourceUrl": "https://game8.jp/genshin/395523",
      "checkedAt": "2026-12-17"
    }
  ],
  "genshin:オデット": [
    {
      "team": "team-genshin-アナスターシャ-b34-1",
      "reason": "本人ガイドの編成本文（2026-12-16更新）はサンドローネ星電導・ヴェスナ星拡散（ファルザン入り）・ミティヤ星電導の3案で、アナスターシャ・ダニカ入りは未掲載。既存の採用枠を保持する。",
      "sourceUrl": "https://game8.jp/genshin/793984",
      "checkedAt": "2026-12-17"
    },
    {
      "team": "team-genshin-アナスターシャ-b34-2",
      "reason": "本人ガイドの編成本文（2026-12-16更新）はサンドローネ星電導・ヴェスナ星拡散（ファルザン入り）・ミティヤ星電導の3案で、アナスターシャ・ダニカ入りは未掲載。既存の採用枠を保持する。",
      "sourceUrl": "https://game8.jp/genshin/793984",
      "checkedAt": "2026-12-17"
    },
    {
      "team": "team-genshin-アナスターシャ-b34-3",
      "reason": "本人ガイドの編成本文（2026-12-16更新）はサンドローネ星電導・ヴェスナ星拡散（ファルザン入り）・ミティヤ星電導の3案で、アナスターシャ・ダニカ入りは未掲載。既存の採用枠を保持する。",
      "sourceUrl": "https://game8.jp/genshin/793984",
      "checkedAt": "2026-12-17"
    },
    {
      "team": "team-genshin-ダニカ-b34-1",
      "reason": "本人ガイドの編成本文（2026-12-16更新）はサンドローネ星電導・ヴェスナ星拡散（ファルザン入り）・ミティヤ星電導の3案で、アナスターシャ・ダニカ入りは未掲載。既存の採用枠を保持する。",
      "sourceUrl": "https://game8.jp/genshin/793984",
      "checkedAt": "2026-12-17"
    }
  ],
  "genshin:ヴェスナ": [
    {
      "team": "team-genshin-アナスターシャ-b34-2",
      "reason": "本人ガイドの編成本文（2026-12-16更新）はファルザン入り星拡散の2案（ヴォジャニーツァ有無）で、アナスターシャ入りは未掲載。既存の採用枠を保持する。",
      "sourceUrl": "https://game8.jp/genshin/793989",
      "checkedAt": "2026-12-17"
    }
  ],
  "genshin:ヴォジャニーツァ": [
    {
      "team": "team-genshin-アナスターシャ-b34-2",
      "reason": "本人ガイドの編成本文（2026-12-16更新）はヴェスナ星拡散（ファルザン入り）・スカーク凍結・サンドローネ星電導の3案で、アナスターシャ入りは未掲載。既存の採用枠を保持する。",
      "sourceUrl": "https://game8.jp/genshin/793983",
      "checkedAt": "2026-12-17"
    }
  ],
  "genshin:ミティヤ": [
    {
      "team": "team-genshin-アナスターシャ-b34-3",
      "reason": "本人ガイドの編成本文（2026-12-16更新）はバレリー入り主力・サンドローネ入りサブ・セノ入りサブの3案で、アナスターシャ・ダニカ入りは未掲載。本人起点の採用枠を保持する。",
      "sourceUrl": "https://game8.jp/genshin/794011",
      "checkedAt": "2026-12-17"
    }
  ],
  "genshin:バレリー": [
    {
      "team": "team-genshin-ダニカ-b34-1",
      "reason": "本人ガイドの編成本文（2026-12-16更新）はミティヤ星電導・ヴァレサ過負荷などで、ダニカ・アナスターシャ入りは未掲載。本人起点の採用枠を保持する。",
      "sourceUrl": "https://game8.jp/genshin/793988",
      "checkedAt": "2026-12-17"
    }
  ]
};
for (const [key, skipped] of Object.entries(BATCH34_PARTY_SKIPS)) {
  const entry = CHARACTER_PARTIES[key] ?? (CHARACTER_PARTIES[key] = {});
  entry.skipped = [...(entry.skipped ?? []), ...skipped];
}

// 第35バッチ（2026-12-23）HSR Ver.4.8。アストラ・ヤオはエレン起点の共有編成を第1枠に参照する。
CHARACTER_PARTIES["hsr:アストラ・ヤオ"] = {
  refs: [
    { team: "team-hsr-エレン-b35-1" },
    { team: "team-hsr-アストラ・ヤオ-b35-1" },
    { team: "team-hsr-アストラ・ヤオ-b35-2" },
  ],
  skipped: [
    {
      team: "team-hsr-エレン-b35-2",
      reason: "本人ガイドの編成節（2026-12-23更新）はエレン・水着ロビン、丹恒・飲月、アグライアの3案で、千冶・刃入りは未掲載のため3枠制限で見送る。",
      sourceUrl: "https://game8.jp/houkaistarrail/837101",
      checkedAt: "2026-12-23",
    },
  ],
};

// 第35バッチ共有編成の既存参加者（全7名）の見送り理由。2026-12-23に各本人ガイドの編成節を本文確認済み。
const BATCH35_PARTY_SKIPS: Record<string, NonNullable<CharacterPartyEntry["skipped"]>> = {
  "hsr:ロビン・夏空の歌": [
    {
      team: "team-hsr-エレン-b35-1",
      reason: "本人ガイドの編成節（2026-12-23更新）は追加攻撃・セイバーギルガメッシュ・アグライアの3案で、エレン・アストラ編成は未掲載。既存の表示枠を保持する。",
      sourceUrl: "https://gamewith.jp/houkaistarrail/article/show/565891",
      checkedAt: "2026-12-23",
    },
  ],
  "hsr:千冶・刃": [
    {
      team: "team-hsr-エレン-b35-2",
      reason: "本人ガイドの編成節（2026-12-23更新）は不死途・黄泉とのWアタッカー2案で、エレン・アストラ編成は未掲載。既存の表示枠を保持する。",
      sourceUrl: "https://game8.jp/houkaistarrail/776920",
      checkedAt: "2026-12-23",
    },
  ],
  "hsr:フォフォ": [
    {
      team: "team-hsr-エレン-b35-1",
      reason: "本人ガイドの編成節（2026-12-15更新）は銀狼Lv.999・火花・爻光との1案で、Ver.4.8コラボ編成は未掲載。既存の表示枠を保持する。",
      sourceUrl: "https://game8.jp/houkaistarrail/556584",
      checkedAt: "2026-12-23",
    },
    {
      team: "team-hsr-エレン-b35-2",
      reason: "本人ガイドの編成節（2026-12-15更新）は銀狼Lv.999・火花・爻光との1案で、Ver.4.8コラボ編成は未掲載。既存の表示枠を保持する。",
      sourceUrl: "https://game8.jp/houkaistarrail/556584",
      checkedAt: "2026-12-23",
    },
    {
      team: "team-hsr-アストラ・ヤオ-b35-1",
      reason: "本人ガイドの編成節（2026-12-15更新）は銀狼Lv.999・火花・爻光との1案で、Ver.4.8コラボ編成は未掲載。既存の表示枠を保持する。",
      sourceUrl: "https://game8.jp/houkaistarrail/556584",
      checkedAt: "2026-12-23",
    },
    {
      team: "team-hsr-アストラ・ヤオ-b35-2",
      reason: "本人ガイドの編成節（2026-12-15更新）は銀狼Lv.999・火花・爻光との1案で、Ver.4.8コラボ編成は未掲載。既存の表示枠を保持する。",
      sourceUrl: "https://game8.jp/houkaistarrail/556584",
      checkedAt: "2026-12-23",
    },
  ],
  "hsr:丹恒・飲月": [
    {
      team: "team-hsr-アストラ・ヤオ-b35-1",
      reason: "本人ガイドの編成節（2026-12-17更新）は花火・ロビン・夏空の歌・丹恒・騰荒の構成で、アストラ・ヤオ入りは未掲載。既存の表示枠を保持する。",
      sourceUrl: "https://game8.jp/houkaistarrail/539586",
      checkedAt: "2026-12-23",
    },
  ],
  "hsr:花火": [
    {
      team: "team-hsr-アストラ・ヤオ-b35-1",
      reason: "本人ガイドの編成節（2026-12-15更新）はアーチャー・火花中心の2案で、アストラ・ヤオ入りは未掲載。既存の表示枠を保持する。",
      sourceUrl: "https://game8.jp/houkaistarrail/582378",
      checkedAt: "2026-12-23",
    },
  ],
  "hsr:アグライア": [
    {
      team: "team-hsr-アストラ・ヤオ-b35-2",
      reason: "本人ガイドの編成節（2026-12-15更新）はキュレネ・ロビン・夏空の歌・フォフォの理想編成で、アストラ・ヤオ入りは未掲載。既存の表示枠を保持する。",
      sourceUrl: "https://game8.jp/houkaistarrail/654563",
      checkedAt: "2026-12-23",
    },
  ],
  "hsr:キュレネ": [
    {
      team: "team-hsr-アストラ・ヤオ-b35-2",
      reason: "本人ガイドの編成節（2026-12-23更新）は黄金裔7案（アグライア案はサンデー・丹恒・騰荒）で、アストラ・ヤオ入りは未掲載。既存の表示枠を保持する。",
      sourceUrl: "https://game8.jp/houkaistarrail/717664",
      checkedAt: "2026-12-23",
    },
  ],
};
for (const [key, skipped] of Object.entries(BATCH35_PARTY_SKIPS)) {
  const entry = CHARACTER_PARTIES[key] ?? (CHARACTER_PARTIES[key] = {});
  entry.skipped = [...(entry.skipped ?? []), ...skipped];
}
