# 第35バッチ 個別ガイド調査記録（HSR Ver.4.8 ゼンレスゾーンゼロコラボ）

- 2026-12-23、`Sitar-sitar/hoyoverse-builder` の main（`f30583f`）から着手。登録対象は 277→279 名（HSR 88→90 名）。次回採番 36。
- 対象: HSR Ver.4.8「フィルムから来た旅人」（2026-12-23 実装）の新規限定星5キャラクター **エレン**（`hsr:1514`・氷・壊滅）と **アストラ・ヤオ**（`hsr:1515`・量子・調和）。
- 星魂12段（各6段）とキャラ名の英中レコードは公開ゲームデータ（`sr.yatta.moe/api/v2/{jp,en,cn}/avatar/{1514,1515}?vh=48F0`）から取得し、すべて `review: "pending"`（`sourceHash: null`）。攻略本文・編成文の英中は日本語原文の `pending` レコードとして登録（未翻訳 56 件中、英中公式名・星魂以外は日本語原文）。

## 識別 ID の確定

- `Mar-7th/StarRailRes`（`index_new/jp/characters.json`）は Ver.4.8 未更新（最大 ID `1513`）。
- そのため `https://sr.yatta.moe/api/v2/jp/avatar?vh=48F0`（および `en`・`cn`）で確定し、Enka 画像配信の HTTP 200 を確認した。
  - `hsr:1514`: エレン（EN: Ellen / CN: 艾莲）、星5・氷・`Warrior`（壊滅）、`https://enka.network/ui/hsr/SpriteOutput/AvatarRoundIcon/Avatar/1514.png`（HTTP/2 200）
  - `hsr:1515`: アストラ・ヤオ（EN: Astra Yao / CN: 耀嘉音）、星5・量子・`Shaman`（調和）、`https://enka.network/ui/hsr/SpriteOutput/AvatarRoundIcon/Avatar/1515.png`（HTTP/2 200）
- `server/fixtures/identityCatalogSnapshot.ts` へ対象 2 行のみを手で追記した（`--write` 未使用）。
- `ZZZ` 側の既存キャラ「エレン」「アストラ」とはゲームスコープ（`hsr:` vs `zzz:`）および `GUIDE_OVERRIDES_BY_SOURCE_ID` によって分離される。

## HSR エレン（`hsr:1514`）

- 実装確認: [Game8](https://game8.jp/houkaistarrail/836870)（2026-12-23 19:22 更新）、[GameWith](https://gamewith.jp/houkaistarrail/article/show/584641)（2026-12-23 11:47 更新）、[Prydwen](https://www.prydwen.gg/star-rail/characters/ellen)（2026-12-23 更新）。
- 遺物: `禁断の果実を貪る異端者` ×4（次点: `昼夜の狭間を翔ける鷹` ×4、代用: `草の穂ガンマン` ×4）。オーナメント: `星々の競技場` ×2（候補: `奇想天外のバナダイス` ×2、`千の星が集う街` ×2）。いずれも `content/equipmentNames.ts` 既存登録済み。
- 主ステ: 胴体 会心率 / 脚部 速度（代替: 攻撃力） / オーブ 氷属性与ダメージ（代替: 攻撃力） / 縄 攻撃力・EP回復効率。
- 光円錐: 最適「雨の日はシフトに入れないで」、代替「陽光より輝くもの」「燃え盛る黎明のように」「在るがままの我」「古より受け継がれる血」「とある星神の殞落を記す」。
- 目標ステータス: 3水準が揃わず、GameWith で編成別の攻撃力目安が割れる（水着ロビン編成 2600 / 千冶・刃編成 2000）ため比較表は空（`targetDefinitions: []`）。戦闘前画面の目安と「漫遊モード」等の戦闘中補正を加算しない旨を `targetContext` に記録。
- 星魂 E1〜E6: Game8・GameWith・`sr.yatta.moe`（JP/EN/CN）で本文照合済み。全段で公開値補正なし。

## HSR アストラ・ヤオ（`hsr:1515`）

- 実装確認: [Game8](https://game8.jp/houkaistarrail/837101)（2026-12-23 11:58 更新）、[GameWith](https://gamewith.jp/houkaistarrail/article/show/585637)（2026-12-23 11:46 更新）、[Prydwen](https://www.prydwen.gg/star-rail/characters/astra-yao)（2026-12-23 更新）。Ver.4.8 で無料配布あり。
- 遺物: `禁断の果実を貪る異端者` ×4（次点: `昼夜の狭間を翔ける鷹` ×4、代用: `草の穂ガンマン` ×4）。オーナメント: `海に沈んだルサカ` ×2（候補: `生命のウェンワーク` ×2、`折れた竜骨` ×2）。いずれも `content/equipmentNames.ts` 既存登録済み。
- 主ステ: 胴体 会心率 / 攻撃力% / 脚部 速度 / オーブ 攻撃力% / 縄 EP回復効率。
- 光円錐: 最適「彼女のように耀いて」、代替「ダンス！ダンス！ダンス！」。
- 目標ステータス: 出典間で速度（Game8: 135+ / GameWith: 144 / Prydwen: 160+）と胴体メイン（会心率 vs 攻撃力%）が割れ、3水準が揃わないため比較表は空（`targetDefinitions: []`）。戦闘中の自己会心率+50%・攻撃力変換を加算しない旨を `targetContext` に記録。
- 星魂 E1〜E6: Game8・GameWith・`sr.yatta.moe`（JP/EN/CN）で本文照合済み。全段で公開値補正なし。

## 主根拠と出典差（共有編成 4 件）

| 編成ID | メンバー | 主根拠 | 補助確認・出典差 |
| --- | --- | --- | --- |
| `team-hsr-エレン-b35-1` | エレン / アストラ・ヤオ / ロビン・夏空の歌 / フォフォ | Game8 エレン・アストラ（2026-12-23） | GameWith（2026-12-23）・Prydwen（2026-12-23）とも同一4名構成（`crossChecked`）。アストラ・ヤオ側からは重複登録せず参照で採用。 |
| `team-hsr-エレン-b35-2` | エレン / アストラ・ヤオ / 千冶・刃 / フォフォ | Game8 エレン（2026-12-23） | GameWith エレン（2026-12-23）でも同一4名構成（`crossChecked`）。 |
| `team-hsr-アストラ・ヤオ-b35-1` | 丹恒・飲月 / アストラ・ヤオ / 花火 / フォフォ | Game8 アストラ（2026-12-23） | GameWith アストラ（2026-12-23）でも同一4名構成（`crossChecked`）。 |
| `team-hsr-アストラ・ヤオ-b35-2` | アグライア / アストラ・ヤオ / キュレネ / フォフォ | Game8 アストラ（2026-12-23） | GameWith（2026-12-23）はエレン編成・飲月編成の2案のみ掲載（`watching`）。 |

## 推奨PT連動レビュー

`party-links.mjs --strict` の対象となった既存参加者 7 名について、2026-12-23 に各本人ガイドの編成節を本文確認した。いずれの本人ガイドにも Ver.4.8 コラボ関連編成が未掲載のため、全員を見送り（`skipped`）とし、既存の表示3枠は変更していない（共有編成は図鑑の別欄「このキャラが入るほかの編成」で表示される）。

| 参加者 | 本人出典（URL） | 更新日 | 判断 | 理由 |
| --- | --- | --- | --- | --- |
| `hsr:ロビン・夏空の歌` | https://gamewith.jp/houkaistarrail/article/show/565891 | 2026-12-23 | 見送り（`b35-1`） | 編成節は追加攻撃・セイバーギルガメッシュ・アグライアの3案で、エレン・アストラ編成は未掲載。 |
| `hsr:千冶・刃` | https://game8.jp/houkaistarrail/776920 | 2026-12-23 | 見送り（`b35-2`） | 編成節は不死途・黄泉とのWアタッカー2案で、エレン・アストラ編成は未掲載。 |
| `hsr:フォフォ` | https://game8.jp/houkaistarrail/556584 | 2026-12-15 | 見送り（4件すべて） | 編成節は銀狼Lv.999・火花・爻光との1案で、Ver.4.8コラボ編成は未掲載。 |
| `hsr:丹恒・飲月` | https://game8.jp/houkaistarrail/539586 | 2026-12-17 | 見送り（アストラ`b35-1`） | 編成節は花火・ロビン・夏空の歌・丹恒・騰荒の構成で、アストラ・ヤオ入りは未掲載。 |
| `hsr:花火` | https://game8.jp/houkaistarrail/582378 | 2026-12-15 | 見送り（アストラ`b35-1`） | 編成節はアーチャー・火花中心の2案で、アストラ・ヤオ入りは未掲載。 |
| `hsr:アグライア` | https://game8.jp/houkaistarrail/654563 | 2026-12-15 | 見送り（アストラ`b35-2`） | 編成節はキュレネ・ロビン・夏空の歌・フォフォの理想編成で、アストラ・ヤオ入りは未掲載。 |
| `hsr:キュレネ` | https://game8.jp/houkaistarrail/717664 | 2026-12-23 | 見送り（アストラ`b35-2`） | 編成節は黄金裔7案（アグライア案はサンデー・丹恒・騰荒）で、アストラ・ヤオ入りは未掲載。 |
| `hsr:アストラ・ヤオ` | https://game8.jp/houkaistarrail/837101 | 2026-12-23 | 見送り（エレン`b35-2`） | 編成節はエレン・水着ロビン、丹恒・飲月、アグライアの3案で、千冶・刃入りは未掲載のため3枠制限で見送る。 |

- 表示PT・PT履歴が変わるキャラ: `hsr:エレン`・`hsr:アストラ・ヤオ`（新規初回登録のため `initialRefs.ts` のみ。`PARTY_LINK_RECORDS` / `linkHistoryRecords` は変更なし）。
- 共有編成の `targetChanges` は全4件で空。

## 独立監査

- 品質ゲート是正: `server/contentQualityRules.test.ts` で検出されたエレン `headline` の「BITE！」（→「固有スタック」）、アストラ・ヤオ `targetContext` の「Prydwen」（→「海外ガイド」）、両名の `planarSet` 余剰文言（代替候補を `targetContext` へ移動）を修正し、12/12 pass。
- `party-links.mjs --strict`: 未対応 0件（見送り記録11件を確認）。
- `golden-snapshot.mjs compare --allow hsr:エレン,hsr:アストラ・ヤオ`: 差分は `ledger` / `history` / `referenceCatalog` / `metadata` と、共有編成に追加された既存参加者7名（`hsr:アグライア`, `hsr:キュレネ`, `hsr:フォフォ`, `hsr:ロビン・夏空の歌`, `hsr:花火`, `hsr:千冶・刃`, `hsr:丹恒・飲月`）の `referenceCore` のみ。
- `content/coverage/baseline.v1.json`: 再生成・`compare` 成功（279名。既存7名は `reference` ハッシュのみ変更、`guide` / `constellations` ハッシュは不変）。
- `content:catalog-index check` / `content:check`（28,682 sources, 3,972 sections）/ `tsc --noEmit` / `check-skill-drift.mjs` / `git diff --check`: すべて成功。
- テスト: Vitest 156ファイル・1,117テスト成功（1ファイル・3テスト skip。`server/content/migration.test.ts` は4並列時の5秒タイムアウトのため単独再実行 3.84s で5/5成功）。`node --test`（8ファイル）102/102成功。
- ビルド: `build:api` 成功（`dist/index.js` 18.7mb・ASCIIエスケープ済み）、Pages ビルド（`VITE_API_BASE_URL=https://api.example.invalid`）成功（11.75s）。
- `audit-characters.mjs --offline`: 精査済み 279/279（HSR 90・原神 125・ZZZ 64）、P0/P1/P3 0名、P2 2名（アーロイ・ピュロイス）、経路一致不一致 0件、整合性警告なし。
- 公開リポジトリ衛生確認: 追加・変更行に絶対パス・ユーザー名・秘密情報なし。
- PR 作成後レビュー・本番反映: PR #320（Antigravity レビュー: 高 0・中 0・低 2）を `main` へマージ（`a3c5136`）。`Deploy HoYoverse Builder to GitHub Pages` run `51368007953` 成功、API `/api/health`・Pages `release.json` の一致、新2名の `build.reference`・`build.guideHistory`、ZZZ の同名 `エレン`・`アストラ` との分離を確認済み。
- 未実施: 実UIDでの照会、ローカル／本番画面の目視確認。
