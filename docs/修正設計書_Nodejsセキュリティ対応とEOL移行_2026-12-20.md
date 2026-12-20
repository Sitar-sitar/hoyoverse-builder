# 修正設計書: Node.js セキュリティ対応と EOL 移行（P1〜P4・第 2 版）

- 作成日: 2026-12-20（第 2 版: 同日、独立レビュー指摘を全件反映）
- 対象リポジトリ: `Sitar-sitar/hoyoverse-builder`（public）
- 基準コミット: `origin/main` `7e365e3`
- 関連レビュー: [設計レビュー_Nodejsセキュリティ対応とEOL移行_2026-12-20.md](設計レビュー_Nodejsセキュリティ対応とEOL移行_2026-12-20.md)
- ステータス: レビュー反映済み（ローカル実装へ進行）

> **公開リポジトリ規約**: 本設計書および関連コミットには、ローカル絶対パス・OS ユーザー名・個人データ・秘密情報を記載しない。
> **承認境界（`AGENTS.md` §2）**: `git push`、PR 作成、`main` へのマージ（GitHub Pages / Northflank の本番配備を起動）はユーザーの明示承認後に行う。

---

## 1. 背景と目的

2026-12-20 時点での Node.js 脆弱性状況と本リポジトリの状態を精査した結果、以下の事実を確認した。

1. **最新（2026-12-17 発表）の `JSON.parse()` RCE / メモリ破壊（CVE-2026-143945, Critical）**
   - 影響対象は Node.js **26.x（〜26.15.0）および 27 alpha のみ**。
   - **22.x・24.x は非該当**（公式アドバイザリ確認済み）。
2. **`main` の現行対応状況**
   - `Dockerfile.northflank` および CI 3 ファイル（4 箇所）は PR #284（2026-12-10 マージ）で **`v22.24.0`**（2026-12-09 セキュリティリリース修正版）へ更新済み。
   - `vite` も PR #309 で `^7.3.8`（CVE-2026-140097 対応）へ更新済み。
3. **残っている課題**
   - **P1（作業環境乖離）**: 当初の作業クローンが `origin/main` 未取得・PR #284 以前のブランチを参照していた（本設計書作成時に `origin/main` 起点の `chore/node-security-eol-20261220` へ切替済み）。開発環境・VM の Node.js は `v22.23.5` のまま。
   - **P2（依存更新 PR の滞留）**: Dependabot の Open PR が多数滞留しており、一部（`#314`）は CI の `actions/setup-node` 行を編集するため P3 と競合しうる。
   - **P3（版管理の二重化・運用残課題）**: `Dockerfile.northflank` と CI 3 ファイル（4 箇所）に Node バージョンが直書きされており、過去（11 月の `22.23.5` 更新時）に CI が追従漏れした。また `main` 固定の `22.24.0-bookworm-slim` の digest は OS 層再ビルド（2026-12-19T02:45Z）前の値。さらに `hoyoverse-db-migrate-shared`（migration Job）の image 更新が残課題（registry token `hoyoverse-image-pull-2026-11-24` は **2026-12-24 頃期限**。2026-12-03 決定により次回 migration 前に再発行）。
   - **P4（22.x EOL への備え）**: Node.js 22.x は **2027-04-30** に EOL。期日までにサポート継続中の LTS へ移行する必要がある。

---

## 2. スコープと非スコープ

### 2.1 スコープ
- **P1**: `origin/main` の取得と最新基準からの作業ブランチ作成、現行 Node バージョン指定の検証。
- **P2**: Open Dependabot PR（`#234`、`#314`、`#315`、`#297`、`#235` 等）のトリアージ、競合分析、マージ順序の策定と承認待ち手順。
- **P3**: `.node-version` による単一ソース化、CI 3 ファイル（4 箇所）の `node-version-file: .node-version` 化、Node バージョン整合検査テスト `scripts/node-version.test.mjs` の追加と CI 組込、`.agents/skills/hoyoverse-character-update/references/implementation-validation.md` の同期更新、`22.24.0-bookworm-slim` の最新 digest 更新、`hoyoverse-db-migrate-shared` 運用確認事項の整理。
- **P4**: Node.js **24.x LTS（`24.24.0`）** への移行（P3 とは別コミット）。あわせて将来の Node.js 26.x 移行時の必須対応（Node 25+ の Corepack 同梱廃止、`26.15.1` 以上必須、Corepack 版固定検討）を文書化。

### 2.2 非スコープ
- ユーザーの承認なしに行う `git push` / `gh pr create` / `gh pr merge` / 本番配備。
- 失敗中かつ破壊的変更を含むメジャー更新 PR（`#233` `lucide-react`、`#164` `pnpm`、`#158` `esbuild`、`#154` `dotenv`、`#153` `cookie`）の修正・取り込み。
- `package.json` の `engines.node` 追加（§5.1 参照。Dependabot PR との競合ゼロと Node 22 開発環境の不要な警告回避のため今回は見送る）。
- 本番 Northflank の環境設定・migration Job・registry API token の直接操作（画面/管理権限が必要なため手順提示のみ）。
- Node.js 26.x への即時移行（§6.1 参照）。
- アプリケーションの業務ロジック・公開データ・`/updates` の変更。

---

## 3. P1: 作業ブランチ同期と基準確認（ローカル完了）

### 3.1 実施内容
1. `origin/main` を fetch できるよう remote tracking を追加し、`origin/main`（`7e365e3`）を取得。
2. 既存ブランチ（`claude/quirky-hawking-w9ezbp`）に未マージコミットが無いことを確認（`git log origin/main..HEAD` が空）。
3. `origin/main` 起点の作業ブランチ `chore/node-security-eol-20261220` を作成済み。
4. `Dockerfile.northflank` および `.github/workflows/*.yml` の Node 指定がすべて `22.24.0` であることを確認済み。

### 3.2 確認事項（手動・環境依存）
- ローカル開発端末の Node.js を `v22.24.0`（P4 本番反映後は `v24.24.0`）へ揃える。
- GitHub の **Security → Dependabot alerts** を目視確認する（連携トークンでは HTTP 403 のため自動取得不可）。

---

## 4. P2: Dependabot Open PR のトリアージとマージ方針（承認待ち）

### 4.1 現状一覧（2026-12-20 確認時点）

| 分類 | PR | 対象 | 変更ファイル | CI（`validate`） | `mergeStateStatus` | 方針 |
| --- | --- | --- | --- | --- | --- | --- |
| 優先マージ | `#234` | `api-backend`（`@trpc/*` 11.19→11.36/11.28、`jose` 6.2.12→6.3.1、`superjson` 2.2.6→2.2.7） | `package.json`, `pnpm-lock.yaml` | SUCCESS | CLEAN | 承認後 1 番目にマージ |
| 優先マージ | `#314` | `github-actions`（`actions/setup-node` 7.1.0→7.2.0、`actions/upload-pages-artifact` 5.0.0→5.0.1） | `.github/workflows/*.yml` 3 ファイル | SUCCESS | CLEAN | 承認後 2 番目にマージ（P3 と隣接行で競合注意） |
| 優先マージ | `#315` | `tooling`（`@tailwindcss/vite`, `tailwindcss`, `postcss`, `autoprefixer`, `prettier`, `tsx`, `@types/react`, `tw-animate-css`） | `package.json`, `pnpm-lock.yaml` | SUCCESS | CLEAN | 承認後 3 番目にマージ（`#234` 後 rebase 確認） |
| 優先マージ | `#297` | `frontend-ui`（`@radix-ui/*` 5 件, `tailwind-merge`） | `package.json`, `pnpm-lock.yaml` | SUCCESS | CLEAN | 承認後 4 番目にマージ（rebase 確認） |
| 様子見 | `#235` | `@tanstack/react-query` 5.104.5→5.108.4 | `package.json`, `pnpm-lock.yaml` | SUCCESS | UNKNOWN | `#234` マージ後に rebase して CI 再確認 |
| 保留 | `#166` | `@types/node` 24.19.2→26.6.6 | `package.json`, `pnpm-lock.yaml` | SUCCESS | UNKNOWN | P4 が **24.x** のため **見送り（クローズ候補）**。26.x 移行時に再評価 |
| 別タスク | `#233` | `lucide-react` 0.453→1.80 | `package.json`, `pnpm-lock.yaml` | FAILURE | UNKNOWN | メジャー更新のため個別調査 |
| 別タスク | `#164` | `pnpm` 10.34.7→12.20.0 | `package.json`, `pnpm-lock.yaml` | FAILURE | UNKNOWN | `packageManager`・lockfile 形式変更を伴うため個別調査 |
| 別タスク | `#158` | `esbuild` 0.25.12→0.28.2 | `package.json`, `pnpm-lock.yaml` | FAILURE | UNKNOWN | `build:api` の互換検証が必要なため個別調査 |
| 別タスク | `#154` | `dotenv` 17.4.2→18.0.8 | `package.json`, `pnpm-lock.yaml` | FAILURE | UNKNOWN | メジャー更新のため個別調査 |
| 別タスク | `#153` | `cookie` 1.1.1→2.0.1 | `package.json`, `pnpm-lock.yaml` | FAILURE | UNKNOWN | 破壊的変更（`parse`/`stringify` リネーム）のため個別調査 |

### 4.2 PR `#314` と P3 の競合対策
- PR `#314` は 3 つのワークフローすべてで `uses: actions/setup-node@...` 行（`node-version:` の直上行）を更新する。
- **推奨マージ順**:
  1. ユーザー承認後、GitHub 上で `#234` → `#314` → `#315` → `#297` を順にマージ（都度 rebase / `validate` 通過を確認）。
  2. 本ブランチ（P3/P4）を最新の `origin/main` へ rebase し、`validate-api.yml` 等の隣接行競合を解消した上で PR を作成する。
  - P3/P4 のローカルコミットには `#314` の SHA 変更を含めない（責務分離）。

---

## 5. P3: Node.js バージョンの単一ソース化と整合検査

### 5.1 設計（第 2 版で解析仕様を確定）
- **単一ソース**: リポジトリ直下に `.node-version` を追加し、改行付き 1 行で厳密バージョン（P3 時点: `22.24.0`）を記述する。
- **`package.json` `engines.node`**: 今回 **追加しない**。
  - 理由: `.npmrc` が存在せず `engine-strict` は既定の警告のみであり、`>=24.24.0 <25` は既存の Node 22 開発環境すべてで警告を出し、`>=22.24.0 <25` は本 VM（`v22.23.5`）ですら警告が出る一方 24.x 強制にもならない。また `package.json` を触らないことで Dependabot PR（`#234`, `#315`, `#297`, `#235`）との競合をゼロにできる。
- **CI ワークフロー更新（3 ファイル・4 箇所）**:
  - `.github/workflows/deploy-pages.yml`（`build`・`deploy` ジョブ）
  - `.github/workflows/monitor-production.yml`（`health` ジョブ）
  - `.github/workflows/validate-api.yml`（`validate` ジョブ）
  - すべて `node-version: 22.24.0` を `node-version-file: .node-version` へ置換。
- **整合検査テスト**: `scripts/node-version.test.mjs`（依存ゼロ、`node:test` + `node:assert/strict`）を追加し、単一ファイル内に純粋ヘルパー `checkNodeVersionConsistency(root)` と正系・負系テストを同居させる。
  - **厳密な検証ルール**:
    1. `.node-version` が存在し、CRLF を LF へ正規化・trim 後が `^\d+\.\d+\.\d+$` の厳密 semver（先頭 `v` なし・1 行のみ）であること。
    2. `Dockerfile.northflank` の全行からコメント行（先頭 `#`）と空行を除き、`^FROM\s+node:(\S+)` に一致する**すべての行**（複数ステージ対応、末尾 `AS <stage>` は除去して解析）を検査:
       - タグが `<ver>-bookworm-slim@sha256:<64桁hex>` 形式であること（digest 欠落・別ベースを拒否）。
       - `<ver>` が `.node-version` と完全一致すること。
       - 1 行以上存在すること。
    3. `.github/workflows/` 配下の `*.yml` および `*.yaml` すべてを走査し、CRLF を LF 正規化・行末コメント（`#` 以降、クォート外）を除去した上で、**`actions/setup-node@` ステップ単位**に解析する:
       - `uses: actions/setup-node@` を含むステップのインデント位置（`- ` 開始または `uses:` 行）を起点に、同レベル以下の次ステップ／次ジョブ開始までを 1 ステップとして切り出す。
       - そのステップの `with:` ブロック内に、`node-version-file:` の値（クォート無し／`'...'`／`"..."`、`./.node-version` 不可、厳密に `.node-version`）がちょうど 1 回存在すること。
       - 同ステップに直書き `node-version:` が存在しないこと（併用も禁止）。
       - 対象ワークフロー全体で `actions/setup-node@` が 1 件以上検出されること。
  - **テストケース**:
    - 実リポジトリに対する正系 1 件（現在の `.node-version`・`Dockerfile.northflank`・`.github/workflows/*.{yml,yaml}` が完全一致）。
    - 一時ディレクトリによる負系: `.node-version` 欠落/不正形式（`v22.24.0`・複数行）、`Dockerfile.northflank` の版不一致・digest 欠落・複数ステージの片方不一致・`AS builder` 付き不一致、ワークフローの片側 `setup-node` だけ直書き `node-version:`、`node-version-file` と `node-version` 併用、コメントアウト外 `node-version-file: ./other`、CRLF 改行の正常系、`.yaml` 拡張子の不正検出、クォート付き `node-version-file: '.node-version'` 正常系。
- **CI への組込（早期失敗優先）**:
  - `.github/workflows/validate-api.yml`: 依存を使わないため `pnpm install` の**前**（`Check skill drift` の直後）に `node --test scripts/node-version.test.mjs` ステップを追加。
  - `.github/workflows/deploy-pages.yml`: `build` ジョブの既存 `node --test` ステップ（55 行 `Test release descriptor and production monitor`）の末尾に `scripts/node-version.test.mjs` を追加。
- **base image digest リフレッシュ（P3 コミット内）**:
  - `registry-1.docker.io` の `Docker-Content-Digest`（2 回取得一致・`linux/amd64` あり・`NODE_VERSION=22.24.0`・`created=2026-12-19T02:45:41.565938886Z` 確認済み）へ更新:
    - `FROM node:22.24.0-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e`
  - （注: P3 を `git revert` すると 2026-12-19 再ビルド分の OS 層更新も元の `sha256:bb1bfa8e…` へ巻き戻る。）
- **運用手順メモ（正本反映）**:
  - `hoyoverse-db-migrate-shared` は次回 migration 時に最新の API build タグへ付け替える（`docs/northflank-production.md` 準拠）。
  - registry API token は [運用管理台帳_Northflank設定_2026-10-05.md](運用管理台帳_Northflank設定_2026-10-05.md) のとおり、2026-11-24 再発行の `hoyoverse-image-pull-2026-11-24`（30 日・**2026-12-24 頃期限**）。2026-12-03 決定に従い、期限切れのまま置き、次回 migration 前に再発行する。

### 5.2 `AGENTS.md` §3 スキル影響確認（確定事項）
- `.github/workflows/validate-api.yml` を変更するため、`.agents/skills/hoyoverse-character-update/references/implementation-validation.md`（最低限の実行セットの `node --test ...` 列挙行）へ `scripts/node-version.test.mjs` を**同一コミットで追記**し、`node scripts/check-skill-drift.mjs` で実在確認を通す。

### 5.3 検証とロールバック
- 検証: `node --test scripts/node-version.test.mjs`、既存 `node --test` 7 ファイル、`node scripts/check-skill-drift.mjs`、`git diff --check`。
- ロールバック: `main` は PR 必須のため、revert PR 経由で P3 コミットを取り消す（上記 OS 層 digest 巻き戻りに留意）。

---

## 6. P4: Node.js 24.x LTS（`24.24.0`）への移行

### 6.1 24.x 採用の理由（vs 26.x）

| 観点 | Node.js 24.x LTS（`24.24.0`） | Node.js 26.x Active LTS（`26.15.1`） |
| --- | --- | --- |
| EOL | 2028-04-30（22.x より +1 年） | 2029-04-30（+2 年） |
| Corepack 同梱 | **あり**（`corepack enable` がそのまま動く） | **なし**（Node 25+ で同梱廃止。`npm install -g corepack` 等が必要で版固定も要検討） |
| `@types/node` 整合 | 既存 `^24.19.2` と **メジャー一致**（24.20〜24.24 固有型は未収録） | `#166`（26 系）の同時取込が必要 |
| CVE-2026-143945 | 非該当 | `26.15.1` 以上が必須 |
| 移行ステップ幅 | 1 メジャー（リスク最小） | 2 メジャー（V8 14.6 / ABI 変更等） |

以上から、本フェーズの P4 では **変更最小・リスク最小の Node.js `24.24.0` LTS** を採用する。将来 26.x へ移行する際は、`26.15.1` 以上を選定し、Node 25+ の Corepack 同梱廃止に対応（バージョン固定した Corepack の導入または pnpm 直接導入）し、`@types/node` 26 系を同時更新することを申し送りとする。

### 6.2 実装内容（P3 とは別コミット）
1. `.node-version`: `22.24.0` → `24.24.0`
2. `Dockerfile.northflank`:
   - `FROM node:24.24.0-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202`
   - （`registry-1.docker.io` の `Docker-Content-Digest` を 2 回取得して一致、`linux/amd64` あり、`NODE_VERSION=24.24.0`、`created=2026-12-19T02:45:21.152950973Z` 確認済み）
   - `RUN corepack enable` は Node 24 同梱のため維持。
3. CI ワークフロー（3 ファイル・4 箇所）は P3 で `node-version-file: .node-version` 化済みのため **変更不要**。
4. `package.json` は変更しない（§5.1 の理由）。

### 6.3 検証・本番合否基準・ロールバック
- **ローカル検証**: `node --test scripts/node-version.test.mjs`、`node scripts/check-skill-drift.mjs`、`git diff --check`。
- **PR 上の CI（`validate-api.yml`）での必須確認（本 VM 未検証）**:
  - 本 VM は Node `v22.23.5` かつ `node_modules` 未導入のため、以下は Node `24.24.0` の CI で必須確認する:
    1. `corepack enable && pnpm install --frozen-lockfile`（`packageManager: pnpm@10.34.7+sha512...` の取得・署名検証含む）。
    2. `pnpm audit --prod --json` + `node scripts/audit-gate.mjs audit.json`。
    3. `pnpm test`（undici 7 更新に伴う `fetch` / `readBoundedText`・OAuth・Enka モックテストを含む）。
    4. `pnpm content:check`、`pnpm check`、`pnpm build:api`（2 行ログの異常なし）、`vite build --config vite.pages.config.ts`。
    5. プリビルドバイナリ（`@napi-rs/lzma-linux-x64-gnu`）を含む依存の動作異常なし。
- **本番配備後の確認項目と切戻し基準（`nf-compute-20` 上限 488.28 MiB）**:
  - 配備 30 分後・24 時間後に Northflank メトリクスを確認:
    - OOMKilled・再起動が **0 件**であること。
    - 定常メモリ・最大値が Phase 83 実績（稼働中 300.35 MiB、24 時間最大 407.63 MiB、参考目安 397 MiB）から大きく悪化していないこと（例: 定常 420 MiB 超または最大 460 MiB 超、あるいは OOMKilled 1 件以上で切戻し検討）。
    - `Monitor Northflank production`（`reason=ok`）が継続して成功していること。
- **ロールバック手順**:
  - `main` は ruleset で直接 push 禁止・PR 必須のため、**P4 コミットを `git revert` した revert PR** を作成・CI 通過後にマージして `22.24.0`（P3）へ戻す。
  - 復旧後は `wait-production-api.mjs` / `monitor-production.mjs` で API `health` と Pages `release.json` の SHA 一致を確認する（なお `docs/` のみの PR マージでも Northflank 自動配備が誘発され得る点に留意）。

---

## 7. 受入条件

1. `origin/main` 起点の作業ブランチに、設計文書・P3・P4 が責務ごとの独立コミットで分離されている。
2. `node --test scripts/node-version.test.mjs` および既存 `node --test` 7 ファイルが全件 pass する。
3. `.agents/skills/hoyoverse-character-update/references/implementation-validation.md` が同一 PR で更新され、`node scripts/check-skill-drift.mjs` がエラー 0 で pass する。
4. `git diff --check` で空白・改行エラーがない。
5. P2 のマージ順・競合注意、P3/P4 の未検証範囲、本番配備後のメモリ合否基準、承認境界（push/PR/merge 未実施）が明確に記録されている。
6. PR 作成時は本文に `AGENTS.md` §3 のスキル影響確認結果と、`AGENTS.md` §4 の必須チェック 2 項目を含める。
   - `[ ] 公開データ更新を含む場合、更新履歴（/updates）を同一 PR で更新した`
   - `[ ] スキーマ・検査・生成コマンド・CI を変更した場合、該当スキル/手順書の見直し要否を確認した`
7. 公開リポジトリ規約違反（絶対パス・OS ユーザー名・秘密情報）がない。
