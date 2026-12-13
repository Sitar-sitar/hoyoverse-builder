# 全データ共通の原則と依存マトリクス

3 スキル（`hoyoverse-character-audit` / `hoyoverse-character-update` / `hoyoverse-glossary-update`）で共通に使う原則と、更新の種類ごとに「どのファイルを最新化するか」の一覧。設計の根拠は `docs/提案書_データ更新ルールとスキル体系の再整理_2026-12-06.md`。

- 行番号・件数は書かない。ファイルを編集する前に必ず現物を検索して確認する。
- 公開リポジトリなので、スキル本文にローカルの絶対パス・OS ユーザー名・個人データを書かない（`node scripts/check-skill-drift.mjs` が絶対パスと存在しないパス・script を検出する）。
- サイトのコードを変えたときの見直し先は `AGENTS.md` の「サイト改修時のスキル影響確認表」を見る。

## 1. 共通の必須ルール

### 1.1 出典確認方針（全データ共通と種別ごとの規則）

**全データ共通**

- 出典の無い推測・未確認リークは登録しない。
- `HoYoWiki` はドメインやプラットフォーム名だけで公式一次情報とみなさず、掲載内容と発信元を確認する。
- ゲーム内での直接確認は基本的に行わず、完了条件にしない。

**種別ごとの規則（それぞれの正本を変更しない）**

| 種別 | 正本 | 要点 |
| --- | --- | --- |
| 用語集 | `docs/修正設計書_用語集の出典確認方針_2026-11-21.md` | 公開済み公式資料を優先する。公式で裏付けられない説明は、信頼できる補助資料がある場合に限り本文へ未確認注記を付け、照合チェックへ記録して確認完了とする |
| キャラのビルド・目標値・凸・推奨 PT | `docs/party-recommendation-source-policy.md` | 公式は実装済みか・属性・役割・バージョンの一次情報に限る。推奨ビルド・目標値・凸効果・推奨編成は**更新日付きの専門ガイド（Game8・GameWith・Prydwen・KQM 等）を主根拠**とする。更新日が確認できないページは主根拠にしない。SNS は単独採用せず補助根拠のみ |

### 1.2 更新履歴（`/updates`）は同一 PR で必須

公開データ（キャラ・PT・用語集・品質是正）を変更したら、**必ず同じ PR で更新履歴を記録する**。

- キャラ更新: `content/historyBatches.ts` ＋ `content/ja/guides/guideUpdateHistory.ts` ＋ `content/translations/{en,zh-CN}/guideUpdateHistory.ts`。サイト全体の告知イベント（`scope: "site"`）を別途出す場合（PT 共有化のみのバッチ等）は `content/historyRecords.ts` にも 1 件追記する（通常のキャラ追加バッチでの既存キャラ PT 参照変更は `content/linkHistoryRecords.ts` で記録）。
- サイト全体（用語集・一括是正など）: `content/historyRecords.ts` の先頭に `scope: "site"` を追記し、日英中の `guideUpdateHistory.ts` を更新する（文言内の数字は `protectedTokens` へ）。
- 未翻訳の英中レコードは日本語原文を `legacy` / `pending` で置く（新規翻訳・承認は別工程）。

### 1.3 生成コマンドと手編集禁止ファイル

`pnpm` が PATH に無い環境では、右列の `node` 直接実行を使う（他のコマンドの代替は `content/glossary/README.md` §4）。

| コマンド | 代替コマンド | 生成・更新されるファイル（手編集禁止） |
| --- | --- | --- |
| `corepack pnpm content:catalog-index generate` | `node --import tsx scripts/content/catalogIndex.ts generate` | `content/catalog.ts` |
| `corepack pnpm content:generate` | `node --import tsx scripts/content/commands.ts generate` | `client/src/content/manifest.ts`、`client/src/content/ui.generated.ts`、`client/src/content/ui.admin.generated.ts`、`server/content/contentRevision.generated.ts` |
| `corepack pnpm glossary:sync` | `node --import tsx scripts/content/glossary.ts sync` | `content/ja/glossary/*.ts`、`content/translations/{en,zh-CN}/glossary_*.ts`。内部で `content/catalog.ts` と manifest・UI 生成物も同期する |
| `corepack pnpm content:baseline snapshot` | `node --import tsx scripts/content/baseline.ts snapshot` | `content/coverage/baseline.v1.json`。**意図した差分だけであることを確認してから、旧ファイル削除 → snapshot → compare PASS の順**で行う |

### 1.4 PR 前の検証ゲート（全データ更新共通）

- `corepack pnpm content:check`
- `corepack pnpm check`（TypeScript 型検査）
- `corepack pnpm test`（全 Vitest。`server/contentQualityRules.test.ts`、`server/content/equipmentNames.test.ts`、`server/parties/partyLinks.test.ts`、`server/parties/partyReplay.test.ts` を含む）
- `node scripts/check-skill-drift.mjs`（スキル・手順書を変えたとき。CI では常時実行）
- `pnpm` が PATH に無い環境の代替コマンド（`node --import tsx ...` / `node node_modules/...`、vitest は `--maxWorkers=4`）は `content/glossary/README.md` §4 にある。詳細な実行セットは [implementation-validation.md](implementation-validation.md)。
- 公開後: GitHub Actions `deploy-pages.yml` の成功確認と、本番サイト/API での表示・`/updates` の確認。

### 1.5 定常データ更新のモデル選定と独立監査

親リポ運用の 3 ロール workflow（設計 → 承認 → 実装 → レビュー）の対象外。`hoyoverse-character-update` の「使用モデル」節に従う。要点は次のとおり。

| 工程 | 担当 | 階層 | 委任 |
| --- | --- | --- | --- |
| 調査・出典採否・未確認注記の要否・数値採否・別実装識別・PT 参照/見送り判断・P0 相当の確定 | メインセッション | 上位 | 不可 |
| URL・更新日の機械的抽出、一覧整形、確定済み仕様に基づく定型登録、件数テスト合わせ | メインまたはサブエージェント | 標準 | 可（採否確定後の定型作業のみ） |
| 中規模以上（新キャラ追加、用語 10 件以上、大型バージョン追従）の最終品質監査 | 別コンテキストのサブエージェント | 上位 | 結果を研究メモまたは PR 本文の「独立監査」節へ記録。P0 相当が 0 件になるまで修正 |

小規模（用語 1〜10 件、誤記修正、装備名 1 件追加）はシングルセッションで完結してよいが、**出典採否を伴う場合は上位モデルで行う**。判断を伴わない誤記・表記の修正だけは標準モデルで完結してよい。

## 2. 依存マトリクス（更新の種類ごとの必須変更）

凡例: 更新の種類は A 新キャラ追加（バッチ）／B 既存キャラ・PT 更新／C 用語集更新／D 装備名・品質是正。層ごとに、該当する種類の列だけを見る。

### 層 1. 一次データ正本・実行時登録点

**A 新キャラ追加**

- カタログ・識別: `server/characterGuideCatalog.ts`、`server/characterIdentity.ts`（独立化時は `CURATED_IDENTITIES` も更新）、`server/characterBatches.ts`、`server/characterConstellations.ts`
- 実行時読込（新バッチごとに必須）:
  - `server/buildAdvisor.ts`（import と `projectGuideRegistry`）
  - `server/gameProviders.ts`（import と `projectGuideRegistry`、sourceId 別の補完行 `ElementTypes` / `ProfessionType` / `Image`。新属性・新特性が出たときは `content/ja/guides/gameProviders.ts` へ表示文言も足す）
- 既存の別実装・除外キャラを独立化する場合（Batch 33 型・条件付き）:
  - `server/auditRules.ts`（`EXCLUDED_METADATA_NAMES` から削除）と `server/auditRules.test.ts`
  - `server/partyMemberAliases.ts`（`NON_CATALOG_PARTY_MEMBERS` から削除、名前正規化の変更）
- コンテンツ正本: `content/ja/characters/{hsr,genshin,zzz}.ts`、`content/translations/{en,zh-CN}/characters_{hsr,genshin,zzz}.ts`、`content/guideDefinitions_batchNN.ts`（と `content/guides.ts`）、`content/constellationBatchNN.ts`（と `content/constellations.ts`）、`content/teamBatchNN.ts`（と `content/teams.ts`）、`content/ja/guides/batchNN.ts`、`content/translations/{en,zh-CN}/batchNN.ts`

**B 既存キャラ / PT 更新**

- 該当する `content/guideDefinitions_*.ts` と `content/ja/guides/*.ts`
- 日本語のガイド本文を直したら、`content/translations/{en,zh-CN}/` の同名ファイルの原文も差し替える（未翻訳なら `legacy` / `pending` のまま）
- 該当する `content/team*.ts`、`server/parties/sharedTeams.ts`、`server/parties/characterParties.ts`

**C 用語集更新**

- `content/glossary/{hsr,genshin,zzz}.ts`（カテゴリ追加時のみ `content/glossary/categories.ts`）。手順の正本は `content/glossary/README.md`

**D 装備名・品質是正**

- `content/equipmentNames.ts`、該当ガイド正本の `content/ja/guides/*.ts`、`server/contentQualityBaseline.ts`（違反を解消したら**必ず削減**。新しい違反を足さない）

### 層 2. PT 連動・再生整合

**A**: `server/parties/sharedTeams.ts`、`server/parties/characterParties.ts`、`server/parties/initialRefs.ts`（末尾追記のみ）、`server/partyMemberAliases.ts`（実装済みキャラを `UPCOMING_PARTY_MEMBERS` から削除）。既存キャラの参照を変えた場合は、次の 4 点にも追記する。

- `server/parties/linkRecords.ts`
- `content/linkHistoryRecords.ts`
- `content/ja/guides/parties_linkRecords.ts`
- `content/translations/{en,zh-CN}/parties_linkRecords.ts`

あわせて `scripts/audit/party-links.mjs` で未対応 0 件、`scripts/audit/party-impact.mjs` で影響を確認する。

**B**: `server/parties/linkRecords.ts`（採用・除外・再採用は 1 行追記。過去行は不変）、`content/linkHistoryRecords.ts`（`batch: N` の履歴を 1 件追記）、`content/ja/guides/parties_linkRecords.ts` と `content/translations/{en,zh-CN}/parties_linkRecords.ts`（続き番号へ追記）。`scripts/audit/party-links.mjs` で未対応 0 件を確認する。

**C**: 対象外。

**D**: 非アタッカーの役割矛盾を直した場合は `server/contentQualityRules.test.ts` を確認する。

### 層 3. クロスドメイン連動

**A**

- ① 装備名マスタ: 新しい装備セットがあれば `content/equipmentNames.ts` へ追記する。
- ② 用語集の勢力連動: 該当 `faction` に `characters` を追加（旧 NPC なら `otherCharacters` から削除）して `glossary:sync` を実行する。
- ③ 識別スナップショット: `server/fixtures/identityCatalogSnapshot.ts` へ対象キャラの 1 行を**手で追加**する。`scripts/audit/refresh-identity-snapshot.mjs` は差分確認だけに使い、未実装 ID の混入を防ぐため `--write` は無条件に実行しない。

**B**: 新しい装備を採用したときは `content/equipmentNames.ts` を確認する。

**C**: プレイアブル実装済みの人物は `otherCharacters` ではなく `characters` に書く（`glossary:sync` が自動検証する）。

**D**: `content/equipmentNames.ts` を追加したら、関連ガイドの表記も統一する。

### 層 4. メタデータ・履歴

**A**: `content/guideMetadata.ts`、`content/ja/guides/metadataMaster.ts`、`content/translations/{en,zh-CN}/metadataMaster.ts`、`content/coverage/guideMetadata.baseline.json`、`content/historyBatches.ts`、`content/historyRecords.ts`（サイト全体の告知イベント `scope: "site"` を別途出す場合〔PT 共有化のみのバッチ等〕のみ 1 件追記）、`content/ja/guides/guideUpdateHistory.ts`、`content/translations/{en,zh-CN}/guideUpdateHistory.ts`

**B**: `content/guideMetadata.ts`（`dataAsOf` など）、`content/historyBatches.ts` または `content/historyRecords.ts`、日英中の `guideUpdateHistory.ts`

**C**: `content/historyRecords.ts`（先頭に `scope: "site"`）、`content/ja/guides/guideUpdateHistory.ts`、`content/translations/{en,zh-CN}/guideUpdateHistory.ts`（追加件数と更新後の収録数、`protectedTokens`）

**D**: `content/historyRecords.ts`（公開データを是正したとき）と日英中の `guideUpdateHistory.ts`

### 層 5. 自動生成物・baseline

**A**: `content:catalog-index generate`（`content/catalog.ts`）→ `content:generate`（`client/src/content/` と `server/content/contentRevision.generated.ts` の生成物）。勢力連動があれば `glossary:sync`。`content/coverage/baseline.v1.json` は差分確認後に削除 → `snapshot` → `compare`。

**B**: `content:generate`（新規ファイルを足したときは `content:catalog-index generate` も）。`content/coverage/baseline.v1.json` は差分確認後に再生成。

**C**: `glossary:sync` → `glossary:report`、`content:generate`。`content/coverage/baseline.v1.json` は history digest の差分だけを確認して再生成。

**D**: `content:generate`。`content/coverage/baseline.v1.json` は差分確認後に再生成。

### 層 6. テスト・監査・台帳・ログ

**A**

- `server/batchNNCharacters.test.ts` を新設する。
- 件数・整合テストを更新する: `server/buildAdvisor.test.ts`、`server/characterIdentity.test.ts`、`server/characterReference.test.ts`、`server/characterUpdateLedger.test.ts`、`server/characterConstellations.test.ts`、`server/batch6CuratedGuides.test.ts`、`server/batch29Characters.test.ts`、`server/batch30Characters.test.ts`、`server/content/*.test.ts`、`server/parties/*.test.ts`（値は実データで確認してから直す）。Batch 33 型（独立化）のときは `server/auditRules.test.ts` も。
- `scripts/content/improvementBacklog.ts`（`GUIDE_MODULES`）
- `scripts/audit/audit-characters.mjs --offline` で再監査する。
- `docs/batch-NN-research-notes.md`、`docs/all-character-update-ledger.md`、`docs/実装ログ.md`、必要に応じて `docs/設計書インデックス.md` と、進行中の該当する設計書（修正設計書など）

**B**: 該当テストと `server/content/history.test.ts`、`scripts/audit/audit-characters.mjs --offline`、`docs/batch-NN-research-notes.md`（必要時）、`docs/all-character-update-ledger.md`（必要時）、`docs/実装ログ.md`

**C**: `server/content/history.test.ts`（件数同期）、`docs/用語集_公式資料照合チェック_YYYY-MM-DD.md`（未照合があるとき）、`docs/実装ログ.md`

**D**: `server/contentQualityRules.test.ts`、`server/content/equipmentNames.test.ts`、`docs/実装ログ.md`（必要時 `docs/設計書インデックス.md`）
