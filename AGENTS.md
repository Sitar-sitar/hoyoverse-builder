# AGENTS.md（HoYoverse Builder）

Antigravity・Claude Code・Codex など、AI エージェントが共通で読む入口です。人間向けの概要は `README.md` を読んでください。

- 親リポジトリの規約: ローカルで親リポジトリ配下に置いている環境では `../AGENTS.md`（存在する場合）を併用する。クラウドの単体クローン環境では、本リポジトリの内容だけで完結する。
- 本リポジトリは **public** です。スキル・手順書・設計書・コミットに、ローカルの絶対パス（ドライブパス・ホームディレクトリ）、OS ユーザー名、個人データ、秘密情報（token・API キー・実 UID など）を書かない。個人用の Claude Code 許可設定ファイルは `.gitignore` 済みなので、コミットしない。

## 1. 作業種別とスキルのルーティング

スキルの正本は `.agents/skills/` です。Claude Code 用の `.claude/skills/` は正本を指す薄いアダプタなので、編集は常に `.agents/skills/` で行います。

| 作業種別 | 使うスキル | 補足 |
| --- | --- | --- |
| 全件監査・更新対象の優先度判定 | `hoyoverse-character-audit` | **読み取り専用**。ファイル編集や `--write` を行わない |
| 新キャラ追加、既存キャラのビルド・凸・PT 更新、装備名マスタ・品質ラチェットの是正 | `hoyoverse-character-update` | 編集可。勢力連動があるときは `hoyoverse-glossary-update` も参照する。更新種別ごとの触るファイルは `.agents/skills/hoyoverse-character-update/references/common-rules-and-matrix.md` |
| 用語集の追加・修正・ID変更・削除・勢力関係者の更新 | `hoyoverse-glossary-update` | 手順の正本は `content/glossary/README.md` |
| サイト機能・スキーマ・品質ゲート・CI の改修 | スキルではなく、親リポジトリの設計 → 人間承認 → 実装 → 独立レビューの流れ | 親リポジトリが無い環境では、設計書を `docs/` に置き、レビューを受けてから実装する |

## 2. データ更新の必須ルール

- 公開データ（キャラ・PT・用語集・品質是正）を変更したら、**同じ PR で更新履歴（`/updates`）を記録する**。手順は `README.md` の「データ更新と更新履歴」と上記 `common-rules-and-matrix.md` §1.2。
- 出典方針は、全データ共通の規則と種別ごとの規則に分かれている。詳細は `common-rules-and-matrix.md` §1.1。
- 調査・出典採否・数値採否は上位モデルで行い、低ティアへ委任しない。
- push・PR 作成・`main` へのマージは、ユーザーの承認後に行う。`main` へのマージは GitHub Pages の公開を起動する。

## 3. サイト改修時のスキル影響確認表

次のコードを変えたときは、右列のスキル・文書の見直し要否を確認し、PR 本文に結果を書く。通常のデータファイルの更新は対象外です。

| 変更したサイト側コード | 見直す対象 |
| --- | --- |
| `shared/content/glossary.ts`、`server/content/glossary.ts`、`scripts/content/glossary.ts` | `content/glossary/README.md`、`hoyoverse-glossary-update` |
| `server/contentQualityRules.ts`（新規ルール追加・契約変更） | `hoyoverse-character-update`、`hoyoverse-character-audit` |
| `server/auditRules.ts`（`EXCLUDED_METADATA_NAMES` などデータ除外表だけの更新は対象外）、`server/parties/linkStatus.ts`、`scripts/audit/*.mjs` | `hoyoverse-character-audit`、`hoyoverse-character-update` |
| `scripts/content/commands.ts`、`scripts/content/catalogIndex.ts`、`scripts/content/baseline.ts`、`package.json` の `content:*` / `glossary:*` | `common-rules-and-matrix.md` |
| `.github/workflows/validate-api.yml`、`scripts/pages.mjs` | `implementation-validation.md` |

## 4. PR 本文の規約

`.github/pull_request_template.md` のチェック 2 項目を、PR 本文に必ず含める。**`gh pr create` で `--body` または `--body-file` を指定して PR を作成する場合も、この 2 項目を本文へ含める**（テンプレートは自動で適用されないため）。

- `[ ] 公開データ更新を含む場合、更新履歴（/updates）を同一 PR で更新した`
- `[ ] スキーマ・検査・生成コマンド・CI を変更した場合、該当スキル/手順書の見直し要否を確認した`

## 5. 検証

- スキル・手順書を変えたら `node scripts/check-skill-drift.mjs` を実行する（コード片のパス・`pnpm` コマンドの実在、絶対パス禁止、アダプタの正本参照を検査する。CI でも常時実行される）。
- データ更新の検証ゲートは `common-rules-and-matrix.md` §1.4。`pnpm` が PATH に無い環境の代替コマンドは `content/glossary/README.md` §4。

## 6. PR 作成後のレビュー

Codex の自動レビューは使わない（2026-12-17〜）。PR を作成したら、マージ前に Antigravity で差分レビューを行う。レビューの観点と出力形式の正本は `.agents/rules/code-review.md`。

- 起動: PR 作成後、ユーザーが Antigravity でこのリポジトリを開き、PR 番号を指定してレビューを依頼する。Antigravity は `gh pr view <番号>` と `gh pr diff <番号>` で本文と差分を読む。
- 結果の置き場: Antigravity がレビュー結果を `gh pr comment <番号>` で PR コメントとして投稿する。
- マージの目安: CI が成功しており、重要度「高」の指摘が残っていないこと。「中」「低」は、同じ PR で直すか後続 PR に回すかを PR コメントに書く。マージを決めるのはユーザー。
- 指摘への対応: 実装した AI が修正コミットを同じ PR に追加する。「高」を直した場合は再レビューを依頼する。
- 記録: `docs/実装ログ.md` の反映コミット欄に「Antigravity レビュー: 指摘なし」または「高 0・中 n 件（対応済み／後続 PR #xx）」と書く。レビューせずにマージした場合は「Antigravity レビュー未実施」と理由を書く。
- §1 のサイト改修で親リポジトリの reviewer ロールがレビュー文書を作っていても、PR 後のこのレビューは省略しない。
