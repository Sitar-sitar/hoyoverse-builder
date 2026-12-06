# HoYoverse Builder

崩壊：スターレイル・原神・ゼンレスゾーンゼロ ビルド支援サイト。

- [本番サイト](https://sitar-sitar.github.io/hoyoverse-builder/app/)
- API: [Northflank health](https://http--hoyoverse-api--s48krvgv8tjs.code.run/api/health)
- 公開版descriptor: https://sitar-sitar.github.io/hoyoverse-builder/release.json （Pages公開ごとに生成）
- 構成: フロントエンドはGitHub Pages、APIはNorthflank（API_ONLY=true）、DBはNorthflank MySQL（Private / TLS）。旧入口の既知ルートは対応するappルートへ転送します。

## 開発・検証

ゲーム情報の今後の追加・更新では、公開された公式資料を優先して確認します。公式資料で裏付けられない記述は、信頼できる補助資料に基づく場合に限り、未確認範囲を注記して確認対象として記録します。注記と根拠の記録をもって確認完了とし、ゲーム内での直接確認は基本的に行いません。用語集での具体的な扱いは[出典確認方針](docs/修正設計書_用語集の出典確認方針_2026-11-21.md)を参照してください。

`pnpm install --frozen-lockfile` で依存関係を導入します。

| コマンド | 内容 |
| --- | --- |
| `pnpm dev` | 開発サーバー（DATABASE_URL未設定ならDBなしで起動） |
| `pnpm check` | 型検査 |
| `pnpm test` | テスト（Vitest） |
| `pnpm content:check` | 日本語正本・UI文言gateの構造検査 |
| `pnpm content:backlog --format json\|md [--baseline <file>]` | 情報不足・外部名称境界の作業一覧（読み取り専用） |
| `pnpm glossary:sync` / `pnpm glossary:report` | 用語集の検査・生成物の同期／警告と件数の表示（手順は[用語集の更新手順](content/glossary/README.md)） |
| `pnpm build:api` | APIビルド |

[環境変数例](.env.api.example)は本番APIの雛形です。productionではDATABASE_URLにqueryを付けず、DATABASE_SSL_CA_FILEが必須です（不備はHTTP受付前に起動を止めます）。資格情報はNorthflankの秘密設定で管理し、Gitへ保存しません。

## データ更新と更新履歴（必須ルール）

公開データ（キャラクターのビルド・凸・推奨PT、用語集など）を追加・更新したら、**同じPRで更新履歴（`/updates`）にも記録します**（2026-11-29 制定）。更新履歴の無いデータ更新はマージしません。

- キャラクター単位の更新: `hoyoverse-character-update` の締め手順どおり、そのキャラクターの更新履歴とバッチ記録を追加します。
- サイト全体の更新（用語集の追加など）: `content/historyRecords.ts` の先頭に `"scope": "site"` のレコードを1件追加し、文言を `content/ja/guides/guideUpdateHistory.ts`（日本語原文）と `content/translations/{en,zh-CN}/guideUpdateHistory.ts`（翻訳。未翻訳なら日本語原文を `legacy` / `pending` で置く）へ追加します。表示はファイルの記載順なので、新しいものを先頭に置きます。文言の数字は `protectedTokens` に入れます。
- 同じ日に複数のPRで更新した場合は、1日1件にまとめてもかまいません。件数は追加件数と更新後の収録数を書きます。
- 追加後は `pnpm content:generate` → `pnpm content:check` を実行し、`server/content/history.test.ts` の件数も合わせます。履歴が変わると `content/coverage/baseline.v1.json` の `history` digest も変わるため、差分が履歴だけであることを確かめてから baseline を作り直します（ファイルを削除 → `pnpm content:baseline snapshot` → `compare` が PASS）。

## エージェント向けの運用スキル

データ更新（キャラクター・PT・用語集・品質是正）を AI エージェントで進めるための手順書は、本リポジトリ内にあります。入口は [AGENTS.md](AGENTS.md)、スキルの正本は `.agents/skills/`（監査・キャラクター更新・用語集更新の 3 本）です。更新種別ごとに触るファイルの一覧は [共通原則と依存マトリクス](.agents/skills/hoyoverse-character-update/references/common-rules-and-matrix.md) を見てください。スキルや手順書を変えたら `node scripts/check-skill-drift.mjs` で記載のパス・コマンドの実在を検査します（CI でも実行されます）。

## デプロイ

手順の正本は[本番運用ガイド](docs/northflank-production.md)です（現行運用・通常更新・migrationを伴う更新・切戻し）。

文書上の最終受入（2026-10-09 Phase 57）では、mainへのマージでNorthflank APIが自動配備され、deploy-pages.ymlがAPIの対象SHA一致を待ってからPagesを公開します。現在の設定値は運用ガイドの「現行運用」表で確認日と未確認項目を区別しています。PRはvalidate-api.ymlで検証します。

関連: [設計書インデックス](docs/設計書インデックス.md)、[実装ログ](docs/実装ログ.md)、[設定台帳](docs/運用管理台帳_Northflank設定_2026-10-05.md)、[管理者認証](docs/github-admin-auth.md)、[Northflank移行完了判定](docs/移行完了判定_Northflank_2026-10-08.md)。

## 移行履歴

RailwayからNorthflankへ移行しました（2026-10-08 完了判定、24時間連続観察は未達・追加免除の明示例外あり）。過去の検証記録は履歴として保持します。railway.toml と Railway 互換コード（IP判定の railway モード、revision の予備参照）は Phase 68 で削除しました。

本リポジトリはSitar-sitar/Webのhoyoversebuilderブランチを履歴ごと分離したものです。旧URL https://sitar-sitar.github.io/Web/hoyoverse/ はWeb側で本リポジトリへ転送されます。
