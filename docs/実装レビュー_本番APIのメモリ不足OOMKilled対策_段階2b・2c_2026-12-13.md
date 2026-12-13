# 実装レビュー：本番APIのメモリ不足（OOMKilled）対策 段階2b・2c

- **対象アプリ**: hoyoverse-builder
- **種別**: 実装レビュー（独立コンテキスト、reviewer）
- **対象**: ブランチ `fix/oom-stage2bc-api-glossary-ja-ascii-20261213`、差分 `a316cee..42c7814`（段階2c `bb10d62`、段階2b `f71c51b`、文書 `42c7814`）
- **設計書（正本）**: [修正設計書_本番APIのメモリ不足OOMKilled対策_2026-12-13.md](修正設計書_本番APIのメモリ不足OOMKilled対策_2026-12-13.md)（§4.4〜§4.6・§5〜§8・§8.5・§9.1）
- **関連**: [設計レビュー（段階2b・2c）](設計レビュー_本番APIのメモリ不足OOMKilled対策_段階2b・2c_2026-12-13.md) / [実装ログ.md](実装ログ.md) Phase 83 / [実装レビュー（段階2）](実装レビュー_本番APIのメモリ不足OOMKilled対策_段階2_2026-12-13.md) / [northflank-production.md](northflank-production.md)
- **ラウンド**: 1/3
- **判定**: **APPROVE**（Blocker 0 / Major 0 / Minor 1 / Nit 2）

---

## 1. 結論

段階2b・2c の実装は設計書 §4.5・§4.6 と一致する。配備で API が起動できなくなる不具合、壊れた bundle が出る経路、全 ASCII 化で意味が変わる箇所、古い生成値のまま配備される経路は見つからなかった。

- **配備（Linux の Docker）**：`Dockerfile.northflank` は `pnpm install --frozen-lockfile`（`NODE_ENV=production` の前なので devDependencies の `esbuild` も入る）→ `COPY . .` → `RUN pnpm build:api` → `CMD node dist/index.js`。`.dockerignore` は `dist`・`tmp` 等を除くだけで、`scripts/`・`server/content/contentRevision.generated.ts` はビルドコンテキストに入る。`build:api` は `node scripts/build-api.mjs --run` を呼び、`argv[1]` の basename 判定と `--run` で確実にビルドする。`--run` なしは使い方を出して終了コード1（再実行で確認）。esbuild のエラー・metafile の検査・`toAsciiSource` の例外・`node --check` の失敗は、どれも `dist/index.js` を書き換える前に終わり、`process.exitCode = 1` で Docker のビルドが止まる（動いている pod は残る）。
- **一時ファイル→rename**：`write: false` で受けた出力を `dist/index.check.mjs` に書き、`process.execPath --check` を通してから `dist/index.js` へ rename する。拡張子 `.mjs` なので、`--check` は出力と同じ ESM として構文を検査する（設計の例 `index.js.tmp` では ESM として読まれない可能性があり、`.mjs` の方が正しい）。失敗時は一時ファイルを消す。`spawnSync` が起動できない場合も `status !== 0` で失敗側に倒れる。
- **全 ASCII 化の意味の不変**：置き換え前の esbuild 出力（同じ plugin・同じ設定で `toAsciiSource` だけ外したもの）と `dist/index.js` を比べた（§4）。`toAsciiSource(置き換え前) === dist/index.js`、行数は同じで、非 ASCII を含んでいた 34 行のうち 30 行はコメント、残り4行は正規表現（`u`/`v` フラグなし、`\`＋非 ASCII なし）。4行の正規表現9個をリテラルとして評価し、ひらがな・カタカナ・長音・全角空白・漢字・ASCII 等16入力で結果がすべて一致した。コメント以外で変わった行は 0。
- **値の不変**：`CONTENT_REVISION` は `215c5ada…` のまま、`PUBLIC_SOURCE_COUNT = 28363` は `computeGeneratedContentValues()` と `reportCoverage(...).sourceCount` に一致（vitest）。`publicSourceCount()` は生成値、`contentManifest().contentRevision` は生成値で、API の応答に出る値は変わらない。`activeSections` の差は `server/` で使われない（テストで固定）。
- **古い生成値の経路**：`build:api`（Docker・`validate-api.yml`・`deploy-pages.yml`）は先に `content:check` を実行し、`check` は生成ファイルの本文を全データからの `contentRevision` と公開原文数の両方で照合する。件数だけが古い本文でも失敗する（テストあり）。生成ファイルを読むのは `server/content/repository.ts` だけで、クライアントは読まない。
- **起動**：`dist/index.js` を `API_ONLY=true`・DB なしで起動し、`/api/health` が 200、`languages.settings` が応答することを確認した（起動時の `contentManifest()` の検査が用語集の原文なしのカタログで通る）。

必須の検証コマンドは pass（§4）。Minor 1 件は設計書の文言の補足で、配備を止める理由にはならない。

---

## 2. 設計書突合表

| 設計書節 | 実装ファイル:行 | 検証証拠 | 適合 |
| --- | --- | --- | --- |
| §4.5.1 `write: false`、出力は `dist/index.js` の1つだけ | `scripts/build-api.mjs:171,183-187` | 0個・2個以上で例外。再実行で 1 出力 | OK |
| §4.5.1 一時ファイル → `node --check`（`process.execPath`）→ rename、失敗時は一時ファイル削除 | `scripts/build-api.mjs:188-197` | 一時ファイルは `dist/index.check.mjs`（設計の「例」と違うが ESM として検査できる方が正しい） | OK |
| §4.5.1 ログ `API bundle is ASCII: <n> non-ASCII code units escaped` | `scripts/build-api.mjs:198` | 再実行で `976` | OK |
| §4.5.2 0x7F 超を大文字 `\uHHHH`、サロゲートはコード単位ごと、`\` 奇数個＋非 ASCII と U+2028/2029 は行・列・前後40文字（ASCII）つきで例外、最後に全 ASCII を確認 | `scripts/build-api.mjs:99-135` | `server/buildApi.test.ts` の失敗系・抜粋の ASCII 確認。実出力で `toAsciiSource(raw) === dist/index.js` | OK |
| §4.5.3 字句ごとの安全性 | — | 実出力で非 ASCII はコメント30行と正規表現4行だけ。正規表現の結果が一致（§4） | OK |
| §4.5.4 `toAsciiSource` のテスト（2通りの比較、入力の種類、`v` フラグ） | `server/buildApi.test.ts:122-184` | vitest pass | OK |
| §4.5.4 タグ付きテンプレートのソース検査（`server`・`shared`・`content`・`drizzle`・直下、テストと `content/ja`・`content/translations` を除く） | `server/buildApi.test.ts:186-250` | vitest pass。範囲のテストで `drizzle/`・`vite.config.ts` を含むことを確認 | OK |
| §9.1 U-12 `--run` があるときだけビルド、無ければ使い方と終了コード1、`package.json` を `--run` 付きに | `scripts/build-api.mjs:201-213`、`package.json:36-37` | 再実行で終了コード1。vitest の import では動かない | OK |
| §4.6.1 規則2つ（翻訳→`records = {}`、日本語原文→`sources = []`）、`filter` は `glossary`、解決後のパスで判定、`isGlossaryTranslation` は残す | `scripts/build-api.mjs:18-47,137-159` | `pluginData` で規則を onLoad に渡す。ログで 8・4 | OK |
| §4.6.2 規則ごとの検査1〜3、検査4（入力 `content/glossary/*.ts` が inputs にある、一覧はディスクから） | `scripts/build-api.mjs:76-97,176-182` | 失敗系は vitest、実ビルドで全検査 pass | OK |
| §4.6.2 ログ `API bundle built: <n> … and <m> …` | `scripts/build-api.mjs:199` | 再実行で `8 … and 4 …` | OK |
| §4.6.3 生成ファイル2行、`computeGeneratedContentValues()`、`computeContentRevision()` は包み、`buildSnapshot()` は生成値、JSDoc | `server/content/contentRevision.generated.ts`、`server/content/repository.ts:46-69,87-93` | vitest（値の一致） | OK（Nit n-1） |
| §4.6.3 `contentRevisionFileText` / `contentRevisionIssue` に件数、エラー文は不変、`generate`/`check` は1回だけ計算 | `scripts/content/commands.ts:20-25,79-80,87-88` | vitest（件数だけ食い違う本文で失敗） | OK |
| §4.6.4 `content:check` が先に走る前提を JSDoc に | `scripts/build-api.mjs:10-14` | 記述あり。Dockerfile・workflow で確認 | OK |
| §4.6.5(1) `term.*` の静的確認（データと `server/` のコード） | `server/content/repository.test.ts:105-121` | vitest pass | OK |
| §4.6.6 manifest の前提（`contentManifest()` の使い方） | `server/content/repository.test.ts:123-138` | vitest pass。起動時の単独呼び出しを許容（§3 m-1） | OK（Minor m-1） |
| §6 3-2 の後でコミットを分ける | `bb10d62`（`package.json`・`build-api.mjs`・`buildApi.test.ts`・実装ログ）／`f71c51b` | `git show --stat` | OK |
| §6 末尾 手順書（README の1行）、`check-skill-drift` | `content/glossary/README.md:20` | `check-skill-drift: OK` | OK |
| §4.4 tRPC・DB は不変、Dockerfile・workflow は不変 | — | `git diff --name-status` に含まれない | OK |
| §8.5 受入（ローカル） | 実装ログ Phase 83 | 測定表・SHA-256 一致（285 要求）は実装ログの記録。本レビューでは再測定していない（依頼により省略） | OK（記録上） |

---

## 3. 指摘

### m-1（Minor）manifest 前提テストの起動時呼び出しの許容は妥当。ただし設計書の文言が実装と食い違ったまま

- **該当箇所**: `server/content/repository.test.ts:123-138`、設計書 §4.6.6 の最後から2つめの項目
- **事実**: 設計書 §4.6.6 は「`contentManifest()` の出現数と、`contentManifest\(\)\.(contentRevision|readyLanguages)\b` に当たる数が一致する」と書くが、§4.1.3 が求める `server/_core/index.ts:86` の単独呼び出し `contentManifest();` があるため、この等式は成り立たない（段階2b・2c の設計レビュー m-2 でも指摘された点）。実装は `server/_core/index.ts` の文頭の `contentManifest();` だけを許容し、実装ログ Phase 83 に「設計書との差（architect へ）」として記録している。
  - 許容は妥当と判断する。単独の式文は戻り値を捨てるので、`activeSections` / `plannedSections` を応答に出す経路にならない。他のファイルでは設計どおり「呼び出しの直後は `.contentRevision` か `.readyLanguages`」だけを認める。
  - 細部：`server/_core/index.ts` では単独呼び出しの個数を制限していない（2つ以上でも通る）。また `&& (relative === "server/_core/index.ts" || startup(text) === 0)` は、他のファイルでは前半の等式で既に落ちるので冗長。どちらも検出力には影響しない。
- **推奨対応**: 設計書改訂（architect）。§4.6.6 の当該項目に「`server/_core/index.ts` の起動時の単独呼び出し `contentManifest();`（§4.1.3）は戻り値を使わないので除く」を補う。コードの修正は任意（行うなら、`server/_core/index.ts` の単独呼び出しを `=== 1` に固定）。

### n-1（Nit）`contentManifest()` の JSDoc の理由が段階2のまま

- **該当箇所**: `server/content/repository.ts:78-82`
- **事実**: 「API bundle のカタログは用語集の翻訳を含まないため」とあるが、段階2b の後は用語集の日本語原文も含まない。値・挙動への影響はない。
- **推奨対応**: コード修正（任意）。「用語集の翻訳と日本語原文を含まないため」に直す。

### n-2（Nit）生成器が自分の出力を import しているため、生成ファイルが欠けると `content:generate` で直せない

- **該当箇所**: `scripts/content/commands.ts:4`（`server/content/repository` を import）→ `server/content/repository.ts:5`（`PUBLIC_SOURCE_COUNT` を named import）
- **事実**: 生成ファイルから `PUBLIC_SOURCE_COUNT` の行が消えた状態（例：段階2b より前の1行の本文で merge を解消した場合）では、`content:generate` 自体が import で失敗する。実装ログ Phase 83 の版 M の作成でも、仮の行を足してから generate している。`CONTENT_REVISION` で段階2から同じ構造で、通常の運用（データ更新 → generate → check）では起きない。
- **推奨対応**: 対応不要（記録のみ）。手順書に書く場合は「生成ファイルが壊れたら、2行の形（値は仮でよい）に戻してから `content:generate`」。

---

## 4. 再実行した検証（reviewer、2026-12-13、Windows・Node 24）

| 項目 | 結果 |
| --- | --- |
| `node node_modules/pnpm/bin/pnpm.cjs build:api` | pass（`content structure checked: 28497 sources, 3920 sections`、`API bundle is ASCII: 976 non-ASCII code units escaped`、`8 glossary translation files and 4 glossary Japanese source files left out`、`dist/index.js` 19,358,454 バイト。実装ログの L は測定用の一時変更込みで 19,358,467） |
| `node scripts/build-api.mjs`（`--run` なし） | 使い方を出して終了コード1 |
| 置き換え前の出力との比較（`tmp/` に `toAsciiSource` だけ外した複製を置いてビルド） | `toAsciiSource(置き換え前) === dist/index.js`、`dist/index.js` に非 ASCII なし、行数同じ。非 ASCII を含む 34 行 = コメント30＋正規表現4行。正規表現9個（`/^[ぁ-ゖー]+$/`、`/\n[ \t　]*\n/`、`/^(?:キャラクター|エージェント|avatar)\s*#?\d+$/i`、`/時計|杯|冠/` ほか）をリテラル評価し、16入力で結果とフラグがすべて一致。コメント以外で変わった行 0 |
| `dist/index.js` の起動（`API_ONLY=true`、DB なし、ローカルの空きポート） | `/api/health` 200、`languages.settings` 応答あり。確認後に停止 |
| vitest（`server/buildApi.test.ts`・`server/content/repository.test.ts`・`server/languageSettings.test.ts`、`--maxWorkers=4`） | pass（3 ファイル、56 テスト） |
| `tsc --noEmit` | pass |
| `node --test scripts/*.test.mjs` | pass（100 / 100） |
| `node scripts/check-skill-drift.mjs` | pass |
| 差分の秘密情報・絶対パス・不要ファイル | 該当なし（追加行に drive パス・ユーザー名・token 類なし。変更ファイルは11件で、`dist/`・`tmp/` は gitignore 済み、`git status` clean） |
| vitest 全件、bundle の応答本文 SHA-256（285 要求）、ローカル隔離測定 | 未実施（依頼により長い再測定は省略。実装ログ Phase 83 の記録を確認した） |

---

## 5. 受入判定の妥当性

- §8.5 のローカルで判定できる項目は、実装ログの記録と本レビューの再実行で達成と確認した。測定値（J<F・L<J 等、ピークの絶対値 L≦F・M≦G、起動時間）は表の数値どうしで矛盾がない。版 M の `PUBLIC_SOURCE_COUNT = 30167` を記録している（設計レビュー N-4）。
- 未実施として正しく残っているもの：Northflank のビルドログの2行、本番7日間と定常メモリ 397 MiB 未満、本番の `heap_size_limit`（U-13）、Linux（Docker）での測定。いずれも公開後・利用者の承認後の項目で、実装ログ Phase 83 の残課題に記載がある。

---

## 6. 差し戻し先

- なし（APPROVE）。m-1 は architect が設計書 §4.6.6 の文言を補う（PR 前でも後でもよい）。n-1 は implementer の任意対応。
