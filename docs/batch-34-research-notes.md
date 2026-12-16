# 第34バッチ 個別キャラクター調査記録

- 開始日 / 確認日: 2026-12-17（JST）
- 対象: `Sitar-sitar/hoyoverse-builder`、起点 main `2f49549`、ブランチ `data/batch34-genshin-73`。Phase 85。
- 利用者依頼: 原神の最新実装の2キャラのキャラ情報を追加する。
- 開始時: 275名（HSR88 / 原神123 / ZZZ64）、reviewed275 / pending0、次回34。登録後は277名（88 / 125 / 64）、次回35。
- 日本語正本を更新。英中は日本語原文を保持して `review: pending` / `sourceHash: null`。翻訳確認済みとは扱わず、公開言語は日本語のみを維持する（英中未確認 98件: batch34 92件・履歴4件・キャラ名2件）。

## 最新実装状況の確認（2026-12-17）

| ゲーム | 最新バージョン | 実装済み新キャラ | 本リポジトリ |
| --- | --- | --- | --- |
| 原神 | Ver.7.3「彼女が愛する世界」（2026-12-16配信、[配信告知の報道](https://appmedia.jp/news/80658010)） | ★5 アナスターシャ（氷・弓）、★5 ダニカ（雷・両手剣） | **未登録 → 今回追加** |
| 原神 | Ver.7.2（2026-11-04配信） | ミティヤ、バレリー | 第30バッチで登録済み |

Ver.7.3 後半（2027-01-06〜）はファルカ・ニコの復刻で、新キャラクターはない（Game8 記事の祈願欄で確認）。

## 根拠と境界

- **ID・属性・武器種**: [Enka公開store/gi/avatars.json](https://github.com/EnkaNetwork/API-docs/blob/master/store/gi/avatars.json)（2026-12-16更新 `6e70e46`「GI 7.3: restore base EM」）。`10000149`: `Element: Ice` / `WEAPON_BOW` / `QUALITY_ORANGE` / `UI_AvatarIcon_Side_Anastasya`。`10000147`: `Element: Electric` / `WEAPON_CLAYMORE` / `QUALITY_ORANGE` / `UI_AvatarIcon_Side_Danica`。
- **名前（日英中）**: 同じ store の `locs.json` で `NameTextMapHash` を引いた。618784050 = アナスターシャ / Anastasya / 安娜丝塔夏、2044438002 = ダニカ / Danica / 达妮卡。
- **genshin-db**: 確認時点の最新は `8e5badd`（2026-11-05「7.2 actual」）で Ver.7.3 未更新。前例（第23・29・30バッチ）の固定 revision による確認はできないため、Enka 公開 store を ID の根拠にし、`refresh-identity-snapshot.mjs --write` は実行せず対象2行だけを手で追加した。
- **ポートレートURL**: 既存行と同じ規則（サイドアイコン名から `Side_` を除いた `UI_AvatarIcon_<名前>.png`）で記載。実画像の取得確認はしていない（UID 照会の表示は `sideIcon` を使う）。
- **命ノ星座**: genshin-db が未更新のため、Game8 と GameWith の個別記事に掲載された全6段の名称・本文を照合し、両出典の本文一致で登録した（第28バッチの ZZZ 心象映画と同じ扱い）。差異は下表の1件のみ。
- **数値目標**: 2名とも比較表は空。アナスターシャの攻撃力2000は固有天賦の星反応基礎ダメージアップ（攻撃力100につき+0.7%、最大14%）を最大にする目安、ダニカの攻撃力4000は元素爆発の攻撃力支援を上限にする戦闘中の目安で、いずれも戦闘外の3水準を裏付けない。`targetContext` に文章で残した。

| ゲーム | 名前 | 確認済みID | 主根拠（本文確認 2026-12-17） | 記事更新日 | 照合 |
| --- | --- | --- | --- | --- | --- |
| genshin | アナスターシャ | `genshin:10000149` | [Game8 個別記事](https://game8.jp/genshin/793245)、[Game8 聖遺物記事](https://game8.jp/genshin/852784) | 2026-12-16 22:34 / 21:36 | [GameWith](https://gamewith.jp/genshin/article/show/565492)（2026-12-16 23:17） |
| genshin | ダニカ | `genshin:10000147` | [Game8 個別記事](https://game8.jp/genshin/794001)、[Game8 聖遺物記事](https://game8.jp/genshin/852840) | 2026-12-16 22:14 / 21:36 | [GameWith](https://gamewith.jp/genshin/article/show/565500)（2026-12-16 23:47） |

### 主根拠と出典差

| 項目 | Game8 | GameWith | 採用 |
| --- | --- | --- | --- |
| ダニカ2凸の状態名 | 「掃討の侍女」状態に切り替わる | 「侍女の掃討」状態に切り替わる | Game8（同じ本文内・他段の表記「掃討の侍女」と一致） |
| ダニカのメインアタッカー編成 | ダニカ・アナスターシャ・オデット・バレリー | ダニカ・オデット・八重神子・バレリー | Game8（`watching` で GameWith の差を記録） |
| アナスターシャの空の杯 | 攻撃力／元素熟知 | （聖遺物節は形態別、杯の明示なし） | Game8 |
| アナスターシャの編成 | 3案（下表） | 星電導アタッカー型・サンドローネ主力のサポート型・星拡散 | Game8 の3案。サンドローネ案は Game8 に無いため登録しない |

## 個別の採用内容

### genshin — アナスターシャ（`genshin:10000149`）

- 身元: アナスターシャ / 氷 / 弓 / ★5。Enka store で確認。
- ビルド前提: 元素スキルの一回押し（慈愛）でサブ・サポート、長押し（栄光）でメイン火力。元素爆発で味方の封印と会心ダメージ支援を切り替える。
- 装備: 創始の遺物 ×4（メイン・サブ共通の無難な選択）。星電導編成は影に沈む幻 ×4、一回押しのサポート運用は炉炎溶錬の心 ×4。
- 武器・優先順: 白銀の夜明け（アタッカー運用）、終焉を嘆く詩（サポート運用）。妥協枠はチェーンブレイカー／王の近侍。会心ダメージ＞会心率＞攻撃力＞元素熟知＞元素チャージ効率。
- 主ステ: 時計/杯/冠 = 攻撃力%／元素熟知 / 攻撃力%／元素熟知 / 会心ダメージ／会心率（創始・影4セットで会心率を補えるため冠は会心ダメージ優先）。
- 実装: `profileId: curated:batch34:genshin:アナスターシャ`、`dataAsOf` 2026-12-16（記事更新日）、`updatedAt` 2026-12-17（実装日）。
- 命ノ星座: C1 往年へいまだ消えざる心へ / C2 厳冬へ共に苦寒を味わう者へ / C3 白夜よ死難の傷を燃やし照らせ / C4 圧制者に反抗の歌を捧げ給え / C5 進軍せよ朽ちた全てを灰と化せ / C6 仰ぎ見よ無垢なる黎明の時が来た。数値・条件・継続時間・発動間隔は省略せず `content/ja/guides/batch34.ts` に保存。`activeTargetChanges` は空。

### genshin — ダニカ（`genshin:10000147`）

- 身元: ダニカ / 雷 / 両手剣 / ★5。Enka store で確認。
- ビルド前提: 元素スキルの雷の錨で雷・氷元素耐性を下げ、控えの「護衛の侍女」でシールドと攻撃力支援、出場の「掃討の侍女」で星電導の主力も担う。
- 装備: 千岩牢固 ×4（サポート運用）。他に炉炎溶錬の心 ×4の装備者がいない編成は炉炎溶錬の心 ×4、千岩・炉炎が他キャラと重なる編成は旧貴族のしつけ ×4。メイン運用は影に沈む幻 ×4。
- 武器・優先順: 春の水。妥協枠は救済の剣。攻撃力＞元素チャージ効率＞会心ダメージ＞会心率＞元素熟知。
- 主ステ: 時計/杯/冠 = 攻撃力% / 攻撃力% / 攻撃力%（メイン運用は会心率／会心ダメージ）。
- 実装: `profileId: curated:batch34:genshin:ダニカ`、日付はアナスターシャと同じ。
- 命ノ星座: C1 氷の宮殿の侍女 / C2 熱砂に佇む静寂 / C3 刃の森を巡る影 / C4 苦寒の地の加護 / C5 不協和音の調停 / C6 暁に目覚める星。`activeTargetChanges` は空。

### 装備名マスタ

- `content/equipmentNames.ts` の原神へ新聖遺物「創始の遺物」を追加し、出典（[Game8 聖遺物一覧](https://game8.jp/genshin/350089)、2026-12-16 22:35 更新で掲載を確認）の確認日を 2026-12-17 に更新。武器名はマスタの対象外。

## 推奨PTと参加者連動

新規共有編成4件。2人の新キャラのページに同じ構成がある編成は1件にまとめ、もう1人は参照で持つ。`targetChanges` はすべて空。

| 共有編成ID | 実名メンバー | 採用元 / 照合 |
| --- | --- | --- |
| `team-genshin-アナスターシャ-b34-1` | アナスターシャ・八重神子・オデット・ダニカ | [Game8](https://game8.jp/genshin/793245)。Game8 ダニカ記事・GameWith 両記事でも同構成（crossChecked） |
| `team-genshin-アナスターシャ-b34-2` | ヴェスナ・アナスターシャ・オデット・ヴォジャニーツァ | [Game8](https://game8.jp/genshin/793245)。GameWith でも同構成（crossChecked） |
| `team-genshin-アナスターシャ-b34-3` | ミティヤ・アナスターシャ・オデット・ダニカ | [Game8](https://game8.jp/genshin/793245)。Game8 ダニカ記事でも同構成（crossChecked） |
| `team-genshin-ダニカ-b34-1` | ダニカ・アナスターシャ・オデット・バレリー | [Game8](https://game8.jp/genshin/794001)。GameWith は八重神子入りで構成差あり（watching） |

- 初回採用参照（`initialRefs.ts`）: アナスターシャ = b34-1・b34-2・b34-3（自分起点の既定参照）。ダニカ = アナスターシャ-b34-1・アナスターシャ-b34-3・ダニカ-b34-1（本人ガイドの掲載順。他起点を含むため `characterParties.ts` に明示参照）。
- 既存キャラの参照変更（`linkRecords.ts`）は無し。PT変更記録の履歴も無し。

### 推奨PT連動レビュー

`scripts/audit/party-links.mjs` の対象行（参加しているのに参照も見送りも無いキャラ）すべてについて、本人の個別ガイド（いずれも 2026-12-16 更新）の編成節を本文確認した。結果は全件見送り。`party-links.mjs --strict` は未対応0件。

| 参加者 | 編成 | 本人出典 | 判断 |
| --- | --- | --- | --- |
| genshin:アナスターシャ | ダニカ-b34-1 | [Game8 793245](https://game8.jp/genshin/793245) | 見送り。本人ガイドはアナスターシャ主力星電導・ヴェスナ星拡散・ミティヤ星電導の3案で、ダニカ主力・バレリー入りは未掲載 |
| genshin:八重神子 | アナスターシャ-b34-1 | [Game8 395523](https://game8.jp/genshin/395523) | 見送り。サンドローネ星電導・サンドローネ星電導＋月感電・ヴァレサ過負荷の3案 |
| genshin:オデット | アナスターシャ-b34-1・-2・-3、ダニカ-b34-1 | [Game8 793984](https://game8.jp/genshin/793984) | 見送り。サンドローネ星電導・ヴェスナ星拡散（ファルザン入り）・ミティヤ星電導の3案 |
| genshin:ヴェスナ | アナスターシャ-b34-2 | [Game8 793989](https://game8.jp/genshin/793989) | 見送り。ファルザン入り星拡散の2案（ヴォジャニーツァ有無） |
| genshin:ヴォジャニーツァ | アナスターシャ-b34-2 | [Game8 793983](https://game8.jp/genshin/793983) | 見送り。ヴェスナ星拡散・スカーク凍結・サンドローネ星電導の3案 |
| genshin:ミティヤ | アナスターシャ-b34-3 | [Game8 794011](https://game8.jp/genshin/794011) | 見送り。バレリー入り主力・サンドローネ入りサブ・セノ入りサブの3案 |
| genshin:バレリー | ダニカ-b34-1 | [Game8 793988](https://game8.jp/genshin/793988) | 見送り。ミティヤ星電導・ヴァレサ過負荷など。新2名入りは未掲載 |

- 表示PT・PT履歴が変わるキャラ: アナスターシャ・ダニカ（新規）のみ。
- 派生変更（図鑑の別欄「このキャラが入るほかの編成」）: 八重神子・オデット・ヴェスナ・ヴォジャニーツァ・ミティヤ・バレリー・アナスターシャに見送った共有編成が加わる。別欄は更新日の新しい順に最大6件のため、オデットは第30バッチの見送り分の一部が押し出される（仕様どおり）。図鑑の別欄を持つキャラは46→50名、カードは77→84件。
- 既存キャラのビルド・装備・数値目標・凸・表示PTは変更していない。
- `team-genshin-ダニカ-b34-1` の相性文「掃討の侍女ではシールドを張れないためバレリーが支える」は、GameWith 565500 の同系統編成の解説（アタッカー形態のダニカはシールドを付与できないため耐久キャラ1名が必要）と Game8 の4凸解説に基づく。

## 実装先と検証

- データ: `content/characterBatch34.ts`、`content/guideDefinitions_batch34.ts`、`content/constellationBatch34.ts`、`content/teamBatch34.ts`、`content/ja/guides/batch34.ts`（英中は `content/translations/*/batch34.ts` に pending）。カタログ名・メタデータ（出典ラベルは既存の「Game8・GameWithの個別ガイド」を共有）・履歴・装備名マスタ・カタログ索引・manifest・基準JSONを同期。
- サーバー: `server/batch34GenshinData.ts` を確認済みID補完経路（`curatedGenshinCharacters.ts`・`characterIdentity.ts`）へ追加。凸は `characterConstellations.ts` の `CURATED` と別ID・派生の適用防止に追加。同名別ID・派生・別ゲームには適用しない。
- 回帰: `server/batch34Characters.test.ts`（2名の最終 lookup/reference/history 一致、誤ID・派生・別ゲーム拒否、凸本文の数値・条件、PT参照順、277名台帳と連動漏れ0）。既存テストの件数期待値を277名・共有編成54件・履歴29件などへ更新（いずれも実データで値を確認してから更新）。
- baseline: `content/coverage/baseline.v1.json` を削除→`content:baseline snapshot`→`compare` PASS。差分は characterCount・catalog・ledger・history セクション、新2名の追加、参加者6名（八重神子・オデット・ヴェスナ・ヴォジャニーツァ・ミティヤ・バレリー）の reference digest（図鑑の別欄）のみ。参加者のガイド・PT・凸 digest は不変。
- ローカル検証（2026-12-17）: `content:catalog-index check`・`content:generate`・`content:check`（28,595 sources / 3,946 sections）成功、tsc 成功、Vitest 1113成功・3skip（156ファイル）、`node --test` 96成功、`check-skill-drift` OK、`build-api` 成功、Pages ビルド成功、`party-links --strict` 未対応0件、`audit-characters --offline` は P0 0名・P2 は既存のアーロイ・ピュロイスのみ、`git diff --check` 問題なし。
- 未実施: ローカル画面（Chrome）での図鑑表示確認、実UID照会。本番反映は下節のとおり完了。

## 独立監査（2026-12-17）

作成者とは別コンテキストの上位モデル（reviewer サブエージェント、Opus）で監査。出典6ページ・Enka store・参加者6名の本人ガイドを自分で取得し直して照合し、全検証コマンドを再実行した。

- P0（出典根拠不備・公開サイトの誤情報・品質ゲート/PT連動違反）: **0件**。命ノ星座12段は Game8 と全文一致、GameWith との差はダニカC2の状態名1件のみ（上表）。装備・主ステ・武器・編成・ID・見送り理由はすべて出典と一致。
- P1 1件（解消済み）: 英中 `characters_genshin.ts` に新2名のキャラ名レコードが無かった（依存マトリクス層1の必須変更）。日本語原文・pending で2件ずつ追加。
- P2: (1) 本節の記録 → 本節で対応。(2) ダニカ編成のシールドの記述 → GameWith の解説に基づくことを上に明記。(3) ダニカ装備文の炉炎溶錬の心に条件が無い → 「他に炉炎溶錬の心 ×4の装備者がいない編成」を明記。(4) ポートレートURL（`UI_AvatarIcon_<名前>.png`）が404 → 既存のミティヤ・オデット等も同じで本バッチの範囲外。UID照会の表示はサイドアイコンを使う。

## 本番反映（2026-12-17）

- PR [#307](https://github.com/Sitar-sitar/hoyoverse-builder/pull/307)（実装コミット `d932352`、58ファイル）。CI（validate / CodeQL / Analyze）全 pass のうえ main へマージ（merge commit `50fb874087037216b081cf91b2792e407566c8ae`）。
- デプロイ: Actions run `49840710461`（Deploy HoYoverse Builder to GitHub Pages）Success。CodeQL on main の run `49840706995` も Success。
- 公開後検査: API `/api/health` の revision と Pages `release.json` の revision が `50fb874` で一致。`/api/trpc/build.reference` で両名のガイド・推奨PT4件・命ノ星座6段が返ることを確認し、`build.guideHistory` の characters・updateLedger にも両名の記録を確認（latestUpdatedAt 2026-12-17）。
- 未検証のまま残るもの: ローカル／本番画面の目視確認、実UIDでの照会。
