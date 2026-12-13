# 実装レビュー：本番APIのメモリ不足（OOMKilled）対策 段階2

- **対象アプリ**: hoyoverse-builder
- **種別**: 実装レビュー（独立コンテキスト、reviewer）
- **対象**: ブランチ `fix/oom-stage2-api-translations-20261213`、差分 `314e690..a762e04`（実装 `5986ada`、文書 `a762e04`）
- **設計書（正本）**: [修正設計書_本番APIのメモリ不足OOMKilled対策_2026-12-13.md](修正設計書_本番APIのメモリ不足OOMKilled対策_2026-12-13.md)（§4.2・§5・§6 段階2・§7・§8.2、確定事項 D-5〜D-7）
- **関連**: [実装ログ.md](実装ログ.md) Phase 82 / [実装レビュー_本番APIのメモリ不足OOMKilled対策_段階1_2026-12-13.md](実装レビュー_本番APIのメモリ不足OOMKilled対策_段階1_2026-12-13.md) / [northflank-production.md](northflank-production.md)
- **ラウンド**: 1/3
- **判定**: **APPROVE**（Blocker 0 / Major 0 / Minor 2 / Nit 2）

---

## 1. 結論

段階2の実装は設計書 §4.2 と一致する。配備で API が起動できなくなる不具合や、古い `contentRevision` のまま配備される経路は見つからなかった。

- **bundle の中身**：変更前の esbuild CLI（同じオプション）で作った bundle と新しい `dist/index.js` を、モジュール単位（`// <path>` の区切り）で比べた。モジュール数は同じ 477。違いは用語集翻訳8ファイルが `empty-glossary-translation:` の仮想モジュールに置き換わった点だけで、残り 469 モジュールの本文は完全に一致した（`content/catalog.ts` を含む）。
- **翻訳キーの衝突**：用語集翻訳のキーは en・zh-CN とも 16,018 件で、すべて `term.*`。他の翻訳ファイル（各 7,371 件）とキーの重なりは 0 件だった。`canonicalTranslations` のスプレッドで用語集が後勝ちしている値は無い。外しても、他の翻訳の値は変わらない。
- **実行時の利用**：`server/` で翻訳を読むのは `coverage.ts`（実行時の呼び出し元なし。段階1で `adminSettings` は `publicSourceCount()` に替わった）、`catalog.ts` の検査、legacy texts の4モジュールだけ。`term.*` を `localized()` / `triple()` で引く箇所は無い。
- **`contentRevision` の経路**：`Dockerfile.northflank` は `pnpm build:api` を実行し、その中で先に `content:check` が走る。`check` は最初に生成ファイルと全データからの計算値を比べる。CI の `validate-api.yml` と `deploy-pages.yml` も `pnpm test` と `content:check` を先に実行する。`glossary:sync` は内部で `commands.ts generate` を呼ぶので、生成ファイルも一緒に更新される。`releaseManifest.ts` は生成値を読むが、`deploy-pages.yml` では `content:check` の後に実行されるので計算値と一致する。
- **Linux / Docker**：パターン判定は区切りを `/` にそろえ、大文字小文字を区別する。esbuild の metafile の `inputs` は OS によらず `/` 区切りで、`absWorkingDir` からの相対パスになる。`.dockerignore` が除外するのは `.git`・`node_modules`・`dist`・`tmp` 等だけで、`scripts/`・`content/`・`server/content/contentRevision.generated.ts` はビルドコンテキストに入る。`esbuild` は devDependencies だが、Docker の `pnpm install --frozen-lockfile` は `NODE_ENV=production` より前に実行されるので入る（変更前の CLI も同じ前提）。
- **失敗時**：検査が崩れたときも esbuild がエラーを返したときも `process.exitCode = 1` で終わる。`pnpm build:api` が失敗し、Docker のビルドが止まる（動いている pod はそのまま残る）。

必須の検証コマンドはすべて pass（§4）。Minor 2 件は、どちらも配備を止める理由にはならない（§3）。

---

## 2. 設計書突合表

| 設計書節 | 実装ファイル:行 | 検証証拠 | 適合 |
| --- | --- | --- | --- |
| §4.2.1 対象はパターン `^content/translations/(en|zh-CN)/glossary_[^/]+\.ts$`、`\` を `/` に、大文字小文字を区別 | `scripts/build-api.mjs:18-23` | `server/buildApi.test.ts` の境界ケース（`\` 区切り・`Glossary_`・`_glossary1`・`content/ja/glossary`） | OK |
| §4.2.1 Node 標準と esbuild の JS API だけ。オプションは CLI と同じ（node / external / bundle / esm / outdir=dist）＋ plugin | `scripts/build-api.mjs:72-86` | 変更前 CLI の bundle とのモジュール単位比較で、469 モジュールが一致し、違いは8ファイルの置き換えだけ（§1） | OK |
| §4.2.1 `onResolve` は `glossary_` を含む指定子だけ。`resolve()` で実パスにし、再入しない指定で判定 | `scripts/build-api.mjs:53-70` | `pluginData` で再入を止める。解決エラーと external は通常の解決に任せる | OK |
| §4.2.1 当たったものだけを `export const records = {};` の仮想モジュール（別 namespace）へ。置き換えた実パスを記録 | `scripts/build-api.mjs:64-68` | `node scripts/build-api.mjs` の出力「8 glossary translation files left out」 | OK |
| §4.2.1 判定関数を export し、直接実行したときだけビルドする | `scripts/build-api.mjs:20-50, 96-101` | `releaseManifest.ts:61` と同じ判定。vitest からの import でビルドは走らない | OK（Minor m-1） |
| §4.2.1 `package.json` の `build` / `build:api` を替え、`content:check &&` の順序は不変 | `package.json:36-37` | 差分 | OK |
| §4.2.1 `Dockerfile.northflank`・workflow・`.dockerignore` は変えない | — | `git diff --stat` で変更なし | OK |
| §4.2.2 検査1：inputs にパターン一致が無い | `scripts/build-api.mjs:37-40` | テスト「fails when a target is still a bundle input」 | OK |
| §4.2.2 検査2：置き換えた集合とディスクの集合が一致、ディスク0件も失敗 | `scripts/build-api.mjs:41-45`、`:26-31` | テスト（置き換え漏れ・ディスク0件）、実ディスクは8ファイル | OK |
| §4.2.2 検査3：対象外を置き換えていない | `scripts/build-api.mjs:46-47` | テスト「fails when a file outside the pattern was replaced」 | OK |
| §4.2.3 生成ファイル `CONTENT_REVISION` | `server/content/contentRevision.generated.ts:1` | `content:check` pass（計算値と一致） | OK |
| §4.2.3 `computeContentRevision()` を export。キャッシュしない。実行時は呼ばない | `server/content/repository.ts:46-48` | 呼び出し元は `scripts/content/commands.ts` とテストだけ（grep） | OK |
| §4.2.3 `contentManifest().contentRevision` は生成値 | `server/content/repository.ts:53` | テスト `contentManifest().contentRevision === CONTENT_REVISION` | OK |
| §4.2.3 / M-2 `generatedManifestText()` の値の出どころは `computeContentRevision()` | `scripts/content/commands.ts:28-32` | 差分 | OK |
| §4.2.3 `generate` は1回の計算で生成ファイルと client manifest の両方を書く | `scripts/content/commands.ts:79-81` | 実装ログ（データを1件変えて generate → check pass） | OK |
| §4.2.3 `check` は最初に生成ファイルを照合し、`content:generate` を案内する | `scripts/content/commands.ts:87-91` | テスト `contentRevisionIssue`（一致・CRLF・不一致・ファイル無し） | OK |
| §4.2.4 起動時の `contentManifest()` は残る | `server/_core/index.ts`（段階1から不変） | 差分なし | OK |
| §4.2.5 テスト（判定境界、検査の失敗系、生成値＝計算値、照合関数） | `server/buildApi.test.ts`、`server/content/repository.test.ts:15-30` | vitest 全件 pass | OK（Nit N-1） |
| §5 応答本文が変わらない | — | 実装ログ：D==F・E==G（各285要求の SHA-256）。本レビューの bundle 比較（§1）とも合う | OK |
| §5 `contentRevision`・`catalogDigest`・`referenceDigest` が変わらない | — | 実装ログ：`releaseDescriptor()` が一致。`content:check` pass で生成値＝変更前と同じ計算式の値 | OK |
| §6 手順12 手順書の更新と `check-skill-drift` | `common-rules-and-matrix.md:41,140`、`content/glossary/README.md:19` | `node scripts/check-skill-drift.mjs` OK | OK |
| §8.2 F<D・G<E（bundle・待機時 RSS・heapUsed）、起動時ピーク（D-6） | — | 実装ログ Phase 82 の表（Windows・Node 22.24.0） | OK（ローカル。本番分は公開後） |
| §8.2 本番の定常メモリ 約450 MiB 未満・7日間 OOMKilled なし（D-6） | — | 未公開のため未実施（実装ログに明記） | 公開後 |
| §8.2 段階2b の要否の記録 | 実装ログ Phase 82 | 本番の値が無いため保留と記録。見積もりの性質も明記 | OK |

---

## 3. 指摘

### m-1（Minor）bundle が作られなかったことを検出する仕組みが無い

- **該当箇所**: `scripts/build-api.mjs:96`、`Dockerfile.northflank`、`.github/workflows/validate-api.yml:53-54`
- **事実**: ビルドは「直接実行されたか」の判定（`pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url`）が真のときだけ動く。判定が偽になると、何も出力せず終了コード 0 で終わる。偽になるのは、実行パスがシンボリックリンクを通る場合や、Windows でドライブ文字の大文字小文字が食い違う場合など。現在の Docker（`WORKDIR /app` は実ディレクトリ）と GitHub Actions のパスでは真になり、ローカル Windows でも動くことを確認した。ただ、`dist` は `.dockerignore` で除外されるので、もし判定が偽になると `dist/index.js` が無いイメージが成功扱いで作られる。そのイメージを配備すると API は起動しない。CI にも、bundle ができたことや起動できることを確かめる手順は無い。
- **推奨対応**: 今回の配備は止めない。確認として、Northflank のビルドログに `API bundle built: 8 glossary translation files left out` が出ていることを、配備時の確認項目に加える（運用）。恒久策を入れる場合は、`build-api.mjs` を実行専用の判定に頼らない形にする（例：判定が偽のとき、ファイル名が `build-api.mjs` なら警告して終了コード 1 にする）か、`build:api` の後に `dist/index.js` があることを確かめる。どちらも設計書（§4.2.1 は Dockerfile・workflow を変えない）の追記が要るので、段階3の設計で architect が判断する。

### m-2（Minor）一巡のピークの増分が段階1の基準（待機時＋64 MiB）を超えた。段階2以降の扱いが設計書に無い

- **該当箇所**: 設計書 §8.1・§8.2、実装ログ Phase 82「参考」
- **事実**: `--max-old-space-size=256` での「一巡のピーク − 待機時」は D ＋58.9・E ＋42.5 に対し、F ＋82.2・G ＋91.1 MiB だった。ピークの絶対値は F 324.0→301.5、G 319.6→317.5 MiB で、下がってはいる（G は −2.1 MiB だけ）。§8.2 にはピークの増分の基準が無く、§8.1 の＋64 MiB は段階1の基準なので、段階2の受入としては不合格にならない。実装ログは「参考」として正直に記録していて、原因の分解はしていない。本番の制約は待機時を含むピークの絶対値で決まり、それは下がっている（ヒープ上限なしでは −41 / −51 MiB）。このため、配備を止める理由にはならないと判断する。
- **推奨対応**: architect へ。段階3以降と §8.4（再投入の判断）で、ピークの基準を「絶対値が前段階より下がる」と「待機時からの増分」のどちらで見るかを決めて、設計書に書く。増分が広がった原因（待機時が下がって GC の起きる時点が変わっただけか）を段階3の測定で分けて見られるよう、手順にピーク時点の heapUsed も記録しておくとよい。

### N-1（Nit）plugin の解決処理そのものは vitest で確かめていない

- **該当箇所**: `server/buildApi.test.ts`
- **事実**: テストは純粋関数（判定と検査）だけで、`onResolve` と `resolve()` の動きは、`build:api` を実行したときの検査1〜3でしか確かめていない。CI の `validate-api.yml` と Docker のビルドは毎回 `build:api` を実行し、崩れればビルドが失敗する。このため、実害は無い。
- **推奨対応**: 対応不要。気になる場合は、小さな入口ファイルに対して plugin だけを使う esbuild のビルドを、テストで1回走らせる。

### N-2（Nit）Linux でのビルドはまだ実行していない

- **該当箇所**: 実装ログ Phase 82 の検証表（「Docker（Linux）での build・測定 … 未実施」）
- **事実**: ローカルは Windows だけ。コードを読む限り、Linux で動きが変わる箇所は無い（§1）。CI（ubuntu）の `validate-api.yml` が PR で `pnpm build:api` を実行する。
- **推奨対応**: マージ前に、PR の `validate-api` の `Build API` ステップが pass していて、ログに「8 glossary translation files left out」が出ていることを確かめる。

---

## 4. 再実行した検証（本レビュー、Windows・Node 24、`a762e04`）

| コマンド | 結果 |
| --- | --- |
| `node node_modules/typescript/bin/tsc --noEmit` | pass |
| `node node_modules/vitest/vitest.mjs run --maxWorkers=4` | pass（154 ファイル pass・1 skip、1057 テスト pass・3 skip） |
| `node node_modules/tsx/dist/cli.mjs scripts/content/commands.ts check` | pass（28497 sources, 3920 sections） |
| `node scripts/build-api.mjs` | pass（`dist/index.js` 26.1 MB、置き換え8ファイル、検査1〜3 OK） |
| `node scripts/check-skill-drift.mjs` | pass |
| 変更前の CLI（同じオプション）で作業用の一時フォルダへ作った bundle と `dist/index.js` のモジュール単位比較 | 違いは用語集翻訳8ファイルの置き換えだけ。残り 469 モジュールは一致 |
| 用語集翻訳のキーと他の翻訳のキーの重なり（en・zh-CN） | 0 件（用語集のキーは全件 `term.*`） |
| 秘密情報・絶対パス・不要ファイル（差分の追加行と `git status`） | 混入なし。作業ツリーは clean（`dist/` は gitignore 済み） |

実行しなかったもの：bundle の起動確認（本番モードは DB の URL が必須で、DB 接続を伴わない起動ができないため。実装ログには、測定用の一時変更をしたコピーで起動して応答が一致したという記録がある）、`node --test scripts/*.test.mjs`、Docker でのビルド、長時間の再測定、実 UID 照会。

---

## 5. 差し戻し先

なし（APPROVE）。m-1 の恒久策と m-2 の基準の決め直しは、段階3の設計の際に architect が判断する。実装ログ Phase 82 の残課題 (5)（D-7 の `heap_size_limit` と `--max-old-space-size` の対応）も architect への申し送りとして妥当。
