---
name: hoyoverse-character-update
description: Sitar-sitar/hoyoverse-builder の HoYoverse Builder で、装備名マスタ・品質ラチェットの是正を含め、指定キャラクターの最新ビルド・全6段階の凸（星魂／命ノ星座／心象映画）・推奨PTを更新日付きの公開ガイドから調査し、content 正本（日本語原文・英中レコード・authoring レコード）・共有編成マスタ・根拠メモ・回帰テスト・進捗台帳まで反映するスキル。新キャラクター追加時は本人の登録に加えて、共有編成の参加者全員の参照/見送り（連動ゲート）を必ず埋め、任意人数のリリース締めと公開前検証まで担当する。「◯◯のビルドを調べて更新して」「このキャラの詳細を調査してデータベースに反映して」「洗い出したキャラを更新して」「新キャラを追加して」「◯◯の実装に合わせてPTを見直して」「推奨PTを共有化して」「リリースを締めて」「第Nバッチを実施して」「精査の続きをやって」と依頼されたら使う。要更新キャラの一括洗い出しは hoyoverse-character-audit、用語集の更新は hoyoverse-glossary-update、公開反映は github-pages-publish が担当する。
---

# キャラクター個別調査・データ更新（HoYoverse Builder）

**根拠が無い数値は登録しない**が最上位のルール。埋まらない項目は空のまま残し、`preparing` や `targets: []` として公開する。
戦闘中・編成依存・凸依存の補正は、公開プロフィールの比較値へ絶対に混ぜない。

## 対象と前提

- リポジトリ: `Sitar-sitar/hoyoverse-builder` の `main`。着手時に最新 main を取得し、`docs/実装ログ.md` 先頭の Phase で前提が変わっていないか確認する。コマンドはすべてリポジトリ直下で実行する
- 母集団は `content/ja/characters/*.ts` の実数（HSR・原神・ZZZ）。**全員の初回精査は完了済み**で、作業は「新キャラ追加」「出典・バージョン更新の差分」「PTのみの更新・共有化」「装備名・品質是正」のいずれか。次回採番は `REVIEWED_BATCHES` と `PARTY_LINK_RECORDS` の最大値の大きい方+1（PTのみのバッチも番号を消費する）。件数は固定値を信用せず現物で数える
- **表示文章の正本は `content/`**（Phase 59）。`server/` の各ファイルは content からの互換投影で、表示文章を `server/` へ直接書くと `content:check` が落ちる。数値・ID・順序・日付は authoring レコード側に持つ
- **推奨PTは編成マスタ（1編成1件）＋キャラ別参照**（Phase 52〜57）。新しい編成はすべて共有編成として登録し、参加者全員の「参照／見送り」を記録する
- 公開は main への push で Northflank の API が自動 build され、Pages workflow が同じ SHA の API を待ってから公開する（Railway は廃止済み）。`main` へのマージは Pages 公開を起動するため、push・PR・マージはユーザー承認後
- キャラクター情報は DB に入っていない（MySQL は利用者・フィードバック・分析・表示/言語設定のみ）
- **全データ共通の原則（出典方針・更新履歴の同一 PR 必須・依存マトリクス・生成コマンド・PR 前検証）は [references/common-rules-and-matrix.md](references/common-rules-and-matrix.md) に集約**している。更新の種類が決まったら、まずそのマトリクスで触るファイルを洗い出す

## 使用モデル

調査・出典採否・未確認注記の要否・数値の採否・別実装（衣装・お試し・派生ID）の識別・PT の参照/見送り判断・P0 相当の確定判断は、**判断を伴うため上位モデル（そのセッションで利用可能な最上位モデル）で行い、低ティアへ委任しない**。出典採否を伴う更新（用語の追加、装備名の追加など）は、規模が小さくても上位モデルで行う。判断を伴わない誤記・表記の修正だけは、標準モデルで完結してよい。

確定後の定型登録（SourceText / 英中レコード / TeamAuthoring の書き起こし、件数テスト合わせ）と URL・更新日の機械的な抽出は、標準モデルのサブエージェントへ委任してよい。数値採否・見送り理由・精査完了の最終判断は委任しない。中規模以上（新キャラ追加、用語 10 件以上、大型バージョン追従）の最終品質監査は、作成者とは別コンテキストの上位モデルのサブエージェントで行い、結果は研究メモまたは PR 本文の「独立監査」節へ記録する。P0 相当（出典根拠不備・公開サイトの誤情報・品質ゲート/PT 連動違反）が 0 件になるまで直して完了とする。

サイト機能・スキーマ・品質ゲート・CI の改修は本スキルの対象外で、リポジトリ共通の設計→承認→実装→独立レビューの流れ（`AGENTS.md` 参照）に従う。

## 正本（毎回まず読む）

1. `docs/all-character-update-ledger.md` の「1バッチの必須完了条件」5項目 — 完了の定義（4番に連動ゲートを含む）
2. `docs/party-recommendation-source-policy.md` — 出典の優先順位、SNS の扱い、**「共有編成と連動」節**（既存キャラ側で表示してよい条件・見送り基準・3枠入れ替え・初回登録と後日変更）
3. 直近の研究メモ: 新キャラ追加は `docs/batch-28-research-notes.md`（content 正本での初の追加。登録点の一覧つき）、PT共有化は `docs/batch-27-research-notes.md` を書式の手本にする
0. [references/common-rules-and-matrix.md](references/common-rules-and-matrix.md) — 全データ共通の原則と依存マトリクス（更新の種類ごとの必須変更）
4. 編集先は [references/batch-workflow.md](references/batch-workflow.md)、PT の登録と連動は [references/party-linkage.md](references/party-linkage.md)
5. 出典の選び方は [references/research-sources.md](references/research-sources.md)、根拠の契約は [references/research-contract.md](references/research-contract.md)、検証と公開は [references/implementation-validation.md](references/implementation-validation.md)

## モード

- **A 個別更新**（1〜N名）: 調査 → content 正本へ反映 → 根拠メモ → 検証 → commit。台帳（`REVIEWED_BATCHES`）は触らない
- **B リリース締め**（人数不問）: バッチ表・メタデータ・履歴・台帳・回帰テスト・content 生成物・baseline を揃える（[batch-workflow.md §6](references/batch-workflow.md)）
- **C 新キャラクター追加**（必須ゲート付き）: 下の「モード C の手順」。**連動ゲートを飛ばして締めない**
- **E 装備名マスタ・品質ラチェット是正**: `content/equipmentNames.ts` への追記、ガイド本文の装備表記統一、`server/contentQualityBaseline.ts` の違反解消（解消したら一覧から**必ず削減**。新しい違反を足さない）。マトリクス D 列に従い、`content:generate` と baseline の差分確認まで行う
- **D PTのみ更新・共有化**（第24〜27バッチ型）: [party-linkage.md](references/party-linkage.md) の手順だけを実施。ビルド・凸・数値目標・`REVIEWED_BATCHES` は変えず、PT変更記録でバッチ番号を消費する

## Procedure（モード A/B 共通）

1. **対象確定**: 指定が無ければ `hoyoverse-character-audit` の出力から提案し、ユーザーの承認を得る。
2. **source ID 照合**: `server/fixtures/identityCatalogSnapshot.ts` で `${game}:${sourceId}` を確認する。**名前や近接IDから推測しない**。
3. **調査**: 1名につき、更新日付きの公開ガイドを主根拠に、装備・主ステ・3水準目標と条件注記・全6段階の凸・本人を含む最大3案の実名PT・根拠URL/記事更新日/確認日を収集する。取れない項目は「未取得」と記録する。
4. **反映**: [batch-workflow.md](references/batch-workflow.md) の表に従い、`content/ja/guides/<module>.ts` に日本語原文、`content/translations/{en,zh-CN}/<module>.ts` に英中レコード、`content/*.ts` に authoring レコードを書く。モジュールを足したら `content:catalog-index generate`、内容を変えたら `content:generate` を必ず実行する。
5. **記録**: `docs/batch-NN-research-notes.md` へキャラ単位で根拠・数値・装備・実名PT・凸・source ID・PT連動レビューを追記する。
6. **検証**: [implementation-validation.md](references/implementation-validation.md) の「最低限の実行セット」を全部通す。落ちたテストの期待値を実装に合わせて機械的に書き換えない（データが正しいか先に確認する）。
7. **締め（モード B）**: 台帳・更新履歴（`/updates`、**同一 PR で必須**）・公開ドキュメント・回帰テスト・baseline を更新し、完了条件5項目を確認する。マトリクスの A〜D 列と照合して漏れを確認する。
8. **反映と公開**: 作業ブランチ → PR → `main`。PR 本文には `.github/pull_request_template.md` のチェック 2 項目（更新履歴の同一 PR 更新、スキル/手順書の見直し要否）を含める。push・PR作成・マージはユーザー承認後。公開確認は API health と Pages `release.json` の SHA 一致、および対象キャラの実データで行う。

## モード C の手順（新キャラクター追加）

1. **ID 確定**: `corepack pnpm exec tsx scripts/audit/refresh-identity-snapshot.mjs`（`--write` なし。差分確認のみ）で `game:sourceId` を確認する。派生・お試し ID は追加しない。Enka に ID が無い原神キャラは genshin-db の**固定 revision** で確認し、スナップショットの補完コメントに revision を残す（第23バッチの前例）。確認できなければ追加しない。作業環境から `api.enka.network` に届かない場合は、Enka が公開している同じストアファイル（GitHub `EnkaNetwork/API-docs` の `store/`）で確認してよい（第28バッチの前例。研究メモに取得元を書く）。**`--write` は未実装の新 ID まで書き込むため無条件には実行しない**。`server/fixtures/identityCatalogSnapshot.ts` へは、確認済みの対象キャラ 1 行だけを手で追加する。
2. **カタログ登録**: `content/ja/characters/<game>.ts` に `character.<game>.<sourceId>.name` の SourceText と CharacterContent（`order` はそのゲームの末尾+1、`elementKey`/`roleKey` は null、introduction/skills は既存行と同じ `notCollected`）を追加する。HSR は `HSR_RUNTIME_PATHS`、ZZZ は `ZZZ_RUNTIME_PROFESSIONS`（`server/characterGuideCatalog.ts`）へ役割を足す。`CHARACTER_GUIDE_CATALOG` の名前リストは content からの投影なので書かない。識別スナップショットは手順 1 のとおり対象 1 行だけを手で追加する。
3. **ガイド・凸・メタデータ**: モード A と同じ。ガイドは `GuideAuthoringRecord`。ZZZ・原神・HSR の通常キャラはレジストリが**名前で引く**ため `lookupKind: "name"`（`sourceId` は HSR の同名複数実装と原神の Enka 欠落補完だけ）。凸は `ConstellationAuthoring`（`identities: ["<game>:<sourceId>"]`）、メタデータは `content/guideMetadata.ts`。**新モジュールは content の集約ファイルだけでなく実行時の読込先にも登録する**（[batch-workflow.md §2〜4](references/batch-workflow.md) の「登録点」）。
4. **推奨PT（本人）**: 本人の編成を共有編成として登録する（`id: team-<game>-<名前>-b<N>-<n>`、`origin` は新キャラ、全メンバーに確認済み `identityKey`）。本人の初回採用参照を `initialRefs.ts` 末尾へ1行固定する。根拠が無ければ専用編成を作らず初期参照は空配列（汎用案へフォールバック）とし、根拠メモに `selfStatus: generated` を残す。
5. **連動ゲート（必須）**:

   ```bash
   corepack pnpm exec tsx scripts/audit/party-links.mjs --out tmp/party-links-<name>.md
   ```

   出力の**全行**について、**そのキャラ側の個別ガイド**を本文確認し「参照する（外す案・変更記録）」か「見送る（理由・https URL・確認日）」を `characterParties.ts` / `linkRecords.ts` に記録する。手順と雛形は [party-linkage.md](references/party-linkage.md)。未対応が残る間は `partyLinks.test.ts` / `partyReplay.test.ts` が落ちる。
6. **参考候補**: `scripts/audit/party-impact.mjs --added <game>:<name>` は「既存の旧形式PTが新キャラに言及しているか」と同役割の候補を出す参考資料。必須ゲートではないが、研究メモの候補探索に使う。
7. **解決表の更新**: `server/partyMemberAliases.ts` の `UPCOMING_PARTY_MEMBERS` から対象名を削除する。`PARTY_MEMBER_ALIASES` で対象へ解決していた表記があれば正規名へ書き換えてから別名を削除する。
8. **再監査**: `corepack pnpm exec tsx scripts/audit/audit-characters.mjs --offline` で対象が P0/P2 から消え、経路不一致0件・「推奨PTの連動未対応」0件であることを確認する。
9. モード B の締めへ進む。研究メモに「推奨PT連動レビュー」節（`party-links.mjs` の出力と各行の結論）を必ず作る。

## 絶対にやらないこと

- 根拠に無い数値の補完・按分・他キャラクターからの流用
- 戦闘中バフ、編成条件、凸条件、モチーフ武器前提の数値を公開プロフィール目標へ加算すること
- 未実装・リーク情報の登録（ベータ・リーク系コミュニティの投稿も採用しない）
- 推奨PTを3案に届かせるための創作。根拠が足りなければ案を減らす
- 別実装（衣装・お試し・派生ID）を基礎キャラクターへ統合すること
- `initialRefs.ts` の既存行・`PARTY_LINK_RECORDS` の過去行の書き換え・削除（追記専用）
- 公開済み Team.id の変更。メンバーを変えるときは新しい ID の編成を作る
- 英中を日本語コピーで埋めて「翻訳済み」と扱うこと。新規の英中レコードは `review: "pending"`・`sourceHash: null`（承認は翻訳作業の別依頼）
- `content/coverage/baseline.v1.json` を差分の確認なしに作り直すこと

## Checks

- [ ] 各キャラクターの根拠URLと記事更新日・確認日を根拠メモに記録した
- [ ] source ID を `identityCatalogSnapshot.ts` で照合した（推測していない）。共有編成の全メンバーが `identityResolution: "confirmed"`
- [ ] 目標ステータスへ戦闘中・編成・凸の補正を混ぜていない。条件は `targetContext` に文章で残した
- [ ] 推奨PTは本人を含み、表示最大3案、HSR・原神4名／ZZZ 3名、`targetChanges` 空、`communitySources` 1件以上、`targetSummary` にメンバー名なし
- [ ] `party-links.mjs` の未対応0件。全行の結論を根拠メモの「推奨PT連動レビュー」節へ転記した
- [ ] 参照を変えたキャラごとに `PARTY_LINK_RECORDS` へ1行追記し、そのバッチの `linkHistoryRecords` を足した（初回登録は `initialRefs.ts` のみ）
- [ ] 凸は確認できた段階だけを登録し、未確認は `preparing` のまま残した
- [ ] `content:catalog-index check`・`content:generate` 後の `content:check`・`pnpm check`・`pnpm test` がすべて成功した
- [ ] （モードB）台帳・更新履歴・`docs/all-character-update-ledger.md`・回帰テスト・baseline を更新し、件数が一致した
- [ ] `partyMemberAliases.test.ts` が green、`audit-characters.mjs` の経路不一致0件
- [ ] 更新履歴（`/updates`）を同じ PR で更新した（公開データを変えた場合）
- [ ] `node scripts/check-skill-drift.mjs`（スキル・手順書を変えた場合）が成功した
- [ ] 中規模以上は独立監査の結果を研究メモまたは PR 本文へ記録し、P0 相当が 0 件になった
- [ ] push / PR / マージはユーザー承認後に実施した

## Project-specific rules

- 母集団は `content/ja/characters/*.ts`（`CHARACTER_GUIDE_CATALOG` はその投影）。ここに無いキャラクターを更新する場合は、先にカタログ追加の可否をユーザーへ確認する。
- オーバーライド形式（旧 `batch15*.ts`）は撤去済み。新たに作らない。
- 推薦は非対称でよい。起点キャラ側の順位・採否を参加者側へ自動で揃えない（参加者側はその本人ガイドで判断する）。見送った共有編成は図鑑の別欄「このキャラが入るほかの編成」に出る。
- 秘密情報・個人データ・UID・token は根拠メモにもコミットにも書かない。
