# 設計レビュー: Node.js セキュリティ対応と EOL 移行（P1〜P4）

- 対象設計書: [修正設計書_Nodejsセキュリティ対応とEOL移行_2026-12-20.md](修正設計書_Nodejsセキュリティ対応とEOL移行_2026-12-20.md)
- レビュー日: 2026-12-20
- レビュー方式: 独立サブエージェント（読み取り専用）による `.agents/rules/code-review.md` 準拠レビュー

## 指摘事項と対応状況

### 重要度: 高
- 指摘なし

### 重要度: 中

1. **`scripts/node-version.test.mjs` の検査仕様・`engines.node` 契約・CI 配置が未確定**
   - 問題:
     - `.github/workflows/*.yml` で `deploy-pages.yml` に `setup-node` が 2 箇所あるため、ステップ単位の解析仕様（コメント除去・CRLF・クォート・`./`・`*.{yml,yaml}`・併用禁止）が未定義だった。
     - `Dockerfile.northflank` の複数 `FROM node:`・コメント・`AS <stage>`・digest 欠落の扱いが未定義だった。
     - `package.json` の `engines.node` が未確定だった。
     - 依存ゼロ検査を `validate-api.yml` の `pnpm install` 後に置く予定だったが、`check-skill-drift.mjs` と同様に `pnpm install` 前に置く方が早く失敗させられる。`deploy-pages.yml` の追加先（52 行 / 55 行）も曖昧だった。
   - 対応: 改訂版 §5.1 に厳密な解析仕様・負系テストケース一覧・CI 配置先を確定記載。`engines.node` は今回 **追加しない**（`package.json` への変更を避け Dependabot PR との競合をゼロにし、Node 22 開発環境の警告も回避）と確定。

2. **Registry API token の記録期限が古く、台帳正本と矛盾**
   - 問題: 旧記録 `2026-11-20` を参照していたが、[運用管理台帳_Northflank設定_2026-10-05.md](運用管理台帳_Northflank設定_2026-10-05.md) では 2026-11-24 に 30 日トークン `hoyoverse-image-pull-2026-11-24`（**2026-12-24 頃期限**）へ更新済みで、2026-12-03 決定により「期限切れのまま置き、次の migration 前に再発行」となっている。
   - 対応: 改訂版 §5.1・§1 で正本記載と既決方針へ修正。

3. **Node 24 本番移行時のメモリ（OOMKilled）合否基準とロールバック手順の具体性が不足**
   - 問題: 本番 API（上限 **488.28 MiB** / `nf-compute-20`、Phase 83 直近 24 時間最大 **407.63 MiB**）での配備後確認項目・切戻しトリガが未定義だった。また `main` は PR 必須（直接 push 禁止）のため、`git revert` は revert PR 経由で行うこと、および `docs/` のみの PR マージでも自動配備が走りうる点への言及がなかった。
   - 対応: 改訂版 §6.3 に配備後確認（30 分後・24 時間後の定常/最大メモリ、OOMKilled/再起動 0 件、`build:api` ログ確認）と切戻し基準、revert PR 手順を明記。

4. **`AGENTS.md` §3・§4 対応（`implementation-validation.md` 更新と PR 必須項目）が弱い**
   - 問題: `implementation-validation.md` の `node --test` 列挙行に `scripts/node-version.test.mjs` を同一コミットで追加する方針が曖昧だった。また §7 受入条件に `AGENTS.md` §4 の PR 本文必須 2 項目が抜けていた。
   - 対応: 改訂版 §5.2・§7 で同一コミット更新と PR 本文必須 2 項目を確定事項として明記。

5. **Node 24 の Corepack / `pnpm@10.34.7` 互換性と `fetch`（undici）確認観点が未記載**
   - 問題: Node 24 同梱 Corepack による `pnpm@10.34.7+sha512...` の取得・署名検証、および undici 更新に伴う `fetch` / `readBoundedText` 経路の CI 確認観点が未明記だった。Node 26 申し送りでの Corepack 版固定・Node 25+ 同梱廃止の補足も不足。
   - 対応: 改訂版 §6.1・§6.3 に反映。

### 重要度: 低

6. **`@types/node` 表現・P1 現状・digest 更新根拠・revert トレードオフ・`@napi-rs/lzma`**
   - 対応: 「メジャー一致」へ表現修正、P1 を実装済み状態に更新、`22.24.0` / `24.24.0` の `created` 日時（`2026-12-19T02:45Z`）を明記、P3 revert 時の OS 層更新巻き戻り・`@napi-rs/lzma` 未検証の注記を追加。

## 未検証の範囲（レビュー時点）
- Node `24.24.0` 上での `corepack enable`・`pnpm install --frozen-lockfile`・`pnpm test`・`pnpm check`・`pnpm build:api`・`vite build`・`pnpm content:check`・`pnpm audit --prod`・`@napi-rs/lzma-linux-x64-gnu` の動作（本 VM は Node `v22.23.5`・`node_modules` 未導入のため CI で必須検証）。
- Docker イメージの実際の pull / build / 起動、本番 Northflank の現行 `heap_size_limit`・メモリ推移・`hoyoverse-db-migrate-shared` / `hoyoverse-image-pull` の画面状態。

## 総評
重大指摘（高）なし。中 5 件・低 1 件を改訂版（第 2 版）へすべて反映してから P3・P4 のローカル実装へ進む。
