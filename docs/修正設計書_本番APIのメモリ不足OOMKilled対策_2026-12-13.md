# 修正設計書：本番APIのメモリ不足（OOMKilled）対策

本番API（Northflank `hoyoverse-api`、512 MB）が常時上限近くで動いており、用語集の追加（PR #295）で OOMKilled が続いて停止した。毎回作り直しているコンテンツ索引をプロセス内で1回だけ作るようにし、用語集の翻訳生成物を API bundle から外して、待機時とピーク時のメモリを減らす。用語集を再投入できる余裕を取り戻すことが目的。

- **作成日**: 2026-12-13
- **対象アプリ**: hoyoverse-builder
- **種別**: 修正設計書
- **対象バージョン**: 採番なし（実装ログの次 Phase で採番）
- **前提コミット**: `bb26886`（origin/main、PR #296 で PR #295 を取り消した版、5,337語）。測定用の 5,937語データは `d871971`（ブランチ `feat/glossary-add-600-20261211`、PR #295 相当）
- **ステータス**: 設計レビュー待ち（2026-12-13、未確定事項 U-1〜U-8 は利用者が推奨案で確定。§9）
- **関連**: [修正設計書_セキュリティ残課題P2P3_2026-10-20.md](修正設計書_セキュリティ残課題P2P3_2026-10-20.md)（§5.2 最悪時メモリ予算・U-6）/ [実装ログ.md](実装ログ.md)（2026-10-21 U-6）/ [northflank-production.md](northflank-production.md) / [運用管理台帳_Northflank設定_2026-10-05.md](運用管理台帳_Northflank設定_2026-10-05.md) / [実装設計書_ゲーム内用語集の基盤_2026-11-15.md](実装設計書_ゲーム内用語集の基盤_2026-11-15.md) / [修正設計書_運用安定化と保守性改善_2026-10-19.md](修正設計書_運用安定化と保守性改善_2026-10-19.md)（公開版 descriptor・公開後検査）

---

## 1. 目的・背景

### 1.1 本番で起きていること（2026-12-13 確認）

本番の構成は Northflank `hoyoverse-api`、nf-compute-20（0.2 vCPU / 512 MB、上限は約488 MiB）、Node 22、`Dockerfile.northflank`、`API_ONLY=true`。`pnpm build:api` が作る esbuild bundle（`dist/index.js`）を実行している。

- 直近7日のメモリは常時約410〜480 MiB、直近1時間は450〜490 MiB。2026-10-21 の U-6 確認時（セキュリティ残課題P2P3 設計書の U-6。以下「P2P3 の U-6」）は約285〜297 MiB だった。
- 2026-12-12 15:30 UTC、PR #295（用語集を3ゲームに200件ずつ追加して5,937語）のデプロイで OOMKilled が7回起き、API が止まった。PR #296 で取り消した。
- 取り消した現行版（`bb26886`、5,337語）でも、起動から7時間後に OOMKilled による再起動が1回あった。
- P2P3 の U-6 の前提（待機時のメモリに上流本文の最悪時増分 約101 MiB を足しても488 MiB 未満）はもう成り立っていない。

### 1.2 ローカルでの実測（Windows・Node 24。本番と同じ esbuild bundle、DBなし、測定用に `getDisplaySettingRows` を空配列にした）

| 項目 | 10/21版（`52bb757`） | 現在 |
| --- | --- | --- |
| bundle | 12.4 MB | 38.1 MB |
| 起動後のRSS（GC後） | 約323 MiB / heapUsed 70 MiB | 約426 MiB / heapUsed 130 MiB |
| `languages.settings` 1回 | 約115 ms | 約300 ms |
| 操作を一巡した後のピークRSS（ヒープ上限なし） | 約397 MiB | 約951 MiB |
| 同（`--max-old-space-size=256`） | 約390 MiB | 約562 MiB |
| `languages.settings` 10並列の最大応答 | 約1.0 s | 約2.3〜2.6 s |

用語集の入力 `content/glossary/*.ts` は 3.4 MiB。生成物は `content/ja/glossary`（6.4 MiB）と `content/translations/{en,zh-CN}/glossary_*`（各3.8 MiB）。content 全体は 15.7 MiB（10/21）から 33.4 MiB に増えた。

### 1.3 原因（コードで確認したもの）

1. **主因：コンテンツ索引を呼び出しのたびに作り直している。** `server/content/repository.ts` の `contentRepository()` はキャッシュしない。呼ぶたびに次を全部実行する。
   - `validateExternalNameBoundaries()`、`validateCharacterRecords()`、`assertGlossaryValid()`（全用語の検査）
   - `plannedSections()`、`canonicalCatalog()` の組み立て
   - `indexCatalog()`（zod の `parseCatalog` でカタログ全体を検証し、**全原文と全翻訳を新しいオブジェクトへコピー**する）
   - `contentManifest()` はさらに `contentDigest()`（カタログ全体を `JSON.stringify` して SHA-256）を足す

   呼び出し元は次のとおり。
   | 呼び出し元 | 頻度 |
   | --- | --- |
   | `server/languageSettings.ts` `readLanguageSettings()` → `contentManifest()`（公開の `languages.settings`） | **全ページの読み込みごと**（`client/src/contexts/PublishedLanguageProvider.tsx`） |
   | 同 `publish` → `contentManifest()` | 管理者の保存時 |
   | 同 `adminSettings` → `reportCoverage(contentRepository(), "public")` | 管理画面の表示時。全原文×2言語で `sourceHash` も計算する |
   | `server/routers.ts` `publicGlossary()` → `contentManifest()` | ゲームごとに1回（`glossaryCache` 済み） |
   | `server/content/presentation.ts` → `contentManifest()` | モジュール変数 `revision` で1回だけ |
   | `server/_core/index.ts` → `contentRepository()` | 起動時に1回（構造が壊れていたら受け付け前に止める） |

   内容はデプロイ単位で変わらないので、1回作れば使い回せる。今はアクセスのたびに数十MiBの一時オブジェクトができ、並列で来るとそれが重なってピークが跳ねる（951 MiB）。
2. **待機時が増えた理由：用語集の生成物を API が常に抱えている。** `content/catalog.ts`（`content:catalog-index` の生成物）が `content/ja/glossary/*` と `content/translations/{en,zh-CN}/glossary_*` を import しているため、API bundle に入り、起動時から常駐する。さらに次の4モジュールが、それぞれ `createLegacyTexts(canonicalSources, canonicalTranslations.en, canonicalTranslations["zh-CN"])` を**モジュール読み込み時に**呼ぶ。中で `indexCatalog` → zod parse が走るので、全原文と全翻訳のコピーが4組常駐する。
   - `server/content/guides.ts` / `server/content/teams.ts` / `server/content/constellations.ts` / `server/content/guideMetadata.ts`
3. 用語集API本体（`routers.ts` の `glossaryCache` / `glossaryIndexCache`、検索索引）はキャッシュ済みで、影響は小さい。

### 1.4 翻訳 records を API が実行時に使っているか（調査結果）

| 翻訳 records | 実行時の使い道 | API から外せるか |
| --- | --- | --- |
| 用語集 `content/translations/{en,zh-CN}/glossary_{categories,hsr,genshin,zzz}.ts` | `content/catalog.ts` の `canonicalTranslations` に混ざるだけ。用語集API（`server/content/glossary.ts`）は入力 `content/glossary/*.ts` しか読まない。`createLegacyTexts` の `localized()` / `triple()` が用語ID（`term.*`）を引く箇所もない。中身は日本語原文の写し（`origin: "legacy"`, `review: "pending"`）で、翻訳としての価値はまだない | **外せる**（本設計の段階2） |
| 用語集以外（ガイド・PT・凸・履歴・UI 等の `content/translations/*`） | `server/batch17Parties.ts`、`server/buildAdvisor.ts`、`server/characterConstellations.ts`、`server/gameProviders.ts`、`server/content/history.ts`、`server/content/linkHistory.ts`、`server/content/teams.ts`、`server/content/constellations.ts` が `localized()` / `triple()` で `{ja, en, zh-CN}` の三つ組を作り、API 応答の旧形式フィールドに入る | **外せない**。外すと応答本文、`catalogDigest`・`referenceDigest`、画面の旧形式表示が変わる。今回は対象外（§2.2） |
| 用語集の日本語原文生成物 `content/ja/glossary/*` | `canonicalSources` と用語集の section に入るだけ。用語集API は使わない | 技術的には外せる。段階2の測定で基準未達のときだけ行う（段階2b、§9 U-3） |

`contentRevision`（`contentDigest(index.catalog)`）は **翻訳を含むカタログ全体**のハッシュ。したがって、API のカタログから翻訳を外したまま実行時にハッシュを計算すると値が変わる。段階2ではこの値を実行時に計算せず、ビルド前の `content:generate` で計算した値を生成ファイルから読む（§4.2.3）。これで値は変わらない。

## 2. スコープ

### 2.1 IN

- **段階1**：`contentRepository()` / `contentManifest()` の結果をプロセス内で1回だけ作って使い回す。`adminSettings` の未翻訳原文数を、全件の翻訳状態判定をせずに数える。
- **段階2**：用語集の翻訳生成物（`content/translations/{en,zh-CN}/glossary_*` の4ファイル×2言語）を API bundle から外す。`contentRevision` はビルド前に計算した値を生成ファイルに書き、API はそれを返す。翻訳の検査は今までどおり `content:check`（tsx で全データを読む）で行う。
- **段階3**：`guides.ts` / `teams.ts` / `constellations.ts` / `guideMetadata.ts` が別々に作っている旧形式テキスト索引（全原文・全翻訳のコピー）を、1つの共有インスタンスにまとめる。段階2の後に別 PR で行う（§9 U-4）。
- 条件付き：段階2b（用語集の日本語原文生成物も API bundle から外す）は、段階2の測定で基準に届かないときだけ行う（§9 U-3）。段階4a（ヒープ上限）・4b（プラン増強）・用語集の件数を抑える案は、段階1〜3の後でも §8.4 に届かないときに改めて利用者が判断する（§9 U-5）。4b の費用は事前に確認しておく（§7.5）。
- 測定手順と受入基準（§7・§8）。用語集の再投入（5,937語）を判断する基準も含む。

### 2.2 OUT

- 用語集以外の翻訳 records は外さない（§1.4。応答本文と公開後検査のダイジェストが変わるため）。
- API の応答本文、tRPC の契約、DB スキーマ、`contentRevision` の値の定義、`release.json`（descriptor）の形式は変えない。
- 用語集データの追加（PR #295 の再投入）自体は本設計に含めない。§8 の基準を満たした後、別 PR で `hoyoverse-glossary-update` の手順に従って行う。
- Pages（クライアント）の bundle は変えない。

## 3. 採用方針・代替案との比較・トレードオフ

### 3.1 採用方針

1. **段階1（最小変更・最優先）**：`repository.ts` に、作った結果を入れておくモジュール変数を置く。2回目以降はそれを返す。起動時の1回目で検査も済むので、検査の網羅性は今と同じ。
2. **段階2（待機時の削減）**：API のビルドを esbuild の CLI から小さなビルドスクリプトに替える。esbuild の plugin で、用語集翻訳の8ファイル（4モジュール×2言語）だけを空の `records` に置き換える。データファイル、生成器、tsx での実行・テストは変えない。`contentRevision` は `content:generate` が生成ファイルへ書き、`content:check` が全データで計算し直して一致を確かめる（クライアント用の `client/src/content/manifest.ts` と同じ仕組み）。現行値を保つ（§9 U-2）。
3. **段階3（待機時の削減・挙動不変）**：4モジュールが別々に作っている旧形式テキスト索引を、新しいファイル `server/content/canonicalLegacyTexts.ts` で1回だけ作り、共有する。
4. **進め方（§9 U-1・U-4 で確定）**：段階1 → 段階2 → 段階3 の順に、それぞれ別 PR・別デプロイにする。段階1だけでもピークと応答時間が大きく下がる見込みで、すぐ効く。段階2は bundle の作り方を変えるので、段階1の効果を本番で確かめてから入れる。段階3は小さいが、効果を分けて測るため段階2の後に入れる。各段階の後に §7 の手順で測る。

### 3.2 代替案との比較

| 案 | 内容 | 評価 |
| --- | --- | --- |
| 段階1：メモ化（採用） | 結果をモジュール変数に入れる | 変更は1ファイル。値は変わらない。ピークと応答時間の主因を取り除く |
| 段階1：起動時に manifest を作り、各所へ引数で渡す | 依存を明示できる | 呼び出し元を5か所以上直す。効果はメモ化と同じ。不採用 |
| 段階2：esbuild plugin で API bundle だけ差し替える（採用） | 用語集翻訳8ファイル→空 | データと生成器はそのまま。差し替える対象が狭く、ビルド時に確かめられる（§4.2.2） |
| 段階2：`content:catalog-index` の生成器を変え、用語集翻訳を別ファイルに分ける | API 用とスクリプト用で別のカタログを import | 生成器・`content:check`・スキル手順書（`common-rules-and-matrix.md`）への影響が大きい。不採用 |
| 段階2：`contentRevision` の定義を「日本語原文だけのハッシュ」に変える | 生成ファイルは要らない | 値が一度変わり、定義を変える影響（クライアント manifest、`sampleBuilds`、過去の記録との比較）が出る。値を保つ案で足りるので不採用（§9 U-2 で確定） |
| 段階2：`contentRevision` を esbuild の `define` で埋め込む | 追跡ファイルが増えない | ビルドスクリプトが TS のコンテンツを読む必要があり、tsx 実行やテストで値の出どころが2つになる。生成ファイル案の方が既存の仕組みと揃う。不採用 |
| `--max-old-space-size` だけで抑える | Dockerfile の CMD に指定 | 現在でも256指定でピーク562 MiBで、上限を超える。ヒープ外（bundle のソース文字列・コード領域）が大きく、これだけでは足りない。また OOMKilled が「JS heap out of memory」による停止に変わるだけのおそれがある。段階4の補助として比較（§3.3） |
| プランを増やす（例：1 GB） | Northflank の設定変更だけ | コードは変わらず確実に効くが、費用が増える。原因（索引の作り直し）が残るので、データが増えるたびに同じことが起きる。段階1〜3の後でも基準に届かないときの選択肢（§9 U-5） |
| 段階3：共有インスタンスを `legacyTexts.ts` の中に置く | ファイルが増えない | `legacyTexts.ts` は `createLegacyTexts` を使う他のモジュールや `scripts/content/adopt.ts` 系からも import される。そこに `content/catalog.ts` の import を足すと、カタログ全体が不要な場所でも読み込まれる。不採用（別ファイルにする） |
| 段階3：初回呼び出し時に作る（遅延） | 起動が少し速い | 今は4モジュールが読み込み時に作り、壊れた原文があれば起動時に失敗する。遅延にすると失敗が最初の要求まで遅れる。不採用（読み込み時に作る） |

### 3.3 条件付きの追加段階（§9 U-3・U-5 で扱いを確定）

| 段階 | 内容 | 効果の見込み | リスク・費用 | 扱い |
| --- | --- | --- | --- | --- |
| 2b | 用語集の日本語原文生成物 `content/ja/glossary/*` も API bundle で空にする | bundle から約6.4 MiB 減る。カタログの用語集 section は生成器の `s.length ? … : []` で自動的に消える | API 内の `reportCoverage` の原文数が変わる（管理画面の「未翻訳の原文」数が用語集の分だけ減る）。API と `content:check` でカタログの中身がさらに離れる | 段階2の測定（§7.2 の F・G）で §8.4 の基準に届かないときだけ行う。行う場合は、管理画面の原文数の扱い（減ることを許容するか、件数も生成ファイルに書くか）を設計書に追記し、利用者の承認を得てから実装する |
| 4a | `node --max-old-space-size=<値>` を Dockerfile の CMD に足す | ヒープの伸びを早めに GC で抑える | ヒープ外は抑えられない。値が小さすぎると JS heap OOM で落ちる | 段階1〜3の後でも §8.4 に届かないとき、測定値を添えて利用者が改めて判断する |
| 4b | プラン増強（1 GB 等） | 確実 | 月額費用の増加。Recreate 配備で短い受付停止 | 同上。費用は段階1の公開までに確認しておく（§7.5） |
| 件数抑制 | 用語集の追加件数を抑える・分ける | データ量に比例して効く | 用語集の拡充計画が遅れる | 同上 |

### 3.4 トレードオフ・ロールバック

- 段階1：キャッシュした索引を呼び出し側が書き換えると、以後の呼び出しにも影響する。現行の呼び出し元（§1.3 の表と `scripts/content/*`）は読み取りだけであることを実装時に確かめる（§4.1.3）。ロールバックは PR の revert だけ。
- 段階3：4モジュールが同じインスタンスを共有する。`createLegacyTexts` の戻り値は関数だけで、状態を持つのは移行専用の `beginLegacyTextCapture()`（通常の API 実行では無効）だけなので、共有しても結果は変わらない。ロールバックは revert だけ。
- 段階2：tsx で動かす開発・テストの API と、本番 bundle の API で、カタログの翻訳の中身が異なる。差は用語集翻訳8ファイルだけで、実行時に誰も読まないことをビルド時の検査（§4.2.2）と起動確認で保証する。ロールバックは revert で、`contentRevision` の値は変わらないので公開後検査に影響しない。
- 起動後の毎回の検査がなくなる：今は `languages.settings` を呼ぶたびに `assertGlossaryValid(today)` が走り、日付に依存する検査（`dataAsOf` が未来の日付）も毎回評価される。段階1以降は起動時の1回だけになる。検査は `content:check`・CI でも行うので許容する。

## 4. 詳細仕様・契約変更

### 4.1 段階1：索引と manifest のメモ化

#### 4.1.1 `server/content/repository.ts`

- 今の `contentRepository()` の本体を `buildContentRepository()` に名前を変え、export する（テストやスクリプトで作り直しが要るとき用）。
- `contentRepository()` はモジュール変数 `cachedRepository` が未設定なら `buildContentRepository()` を呼んで入れ、設定済みならそれを返す。例外が出たときは何も入れず、例外をそのまま投げる（次の呼び出しで作り直す。今と同じ挙動）。
- `contentManifest()` も同じように、作った結果を `cachedManifest` に入れて返す。`contentRevision` の計算（`contentDigest`）も1回だけになる。
- 返り値の型・値は変えない。
- 凍結（`Object.freeze`）はしない。深い凍結は全オブジェクトを走査して遅くなり、浅い凍結は効果が薄いため。代わりに「戻り値を書き換えない」ことを関数の JSDoc に書く。

#### 4.1.2 `server/languageSettings.ts`

- `adminSettings` の `reportCoverage(contentRepository(), "public").sourceCount` は、公開原文の件数しか使っていない。全原文×2言語の翻訳状態判定（`sourceHash` の計算を含む）をやめ、`contentRepository().sources` のうち `audience === "public"` の件数を数える。値は今と同じになる（`reportCoverage` の `sourceCount` は同じ条件で数えている）。
- `readLanguageSettings()` と `publish` の `contentManifest().readyLanguages` は変えない（メモ化で軽くなる）。

#### 4.1.3 テストへの影響と扱い

- vitest はテストファイルごとにモジュールを読み込み直すので、ファイルをまたいでキャッシュは残らない。`server/glossaryRouter.test.ts` の `vi.mock("../content/glossary/hsr", …)` は、そのファイルの中ではモックされた入力で1回作られ、使い回される。今と同じ結果になる。
- 同じファイルの中で入力を差し替えてから `contentRepository()` を呼び直すテストがあれば、`buildContentRepository()` を直接呼ぶ形に直す。2026-12-13 時点で確認した呼び出し元テスト（`repository.test.ts`、`catalogAcceptance.test.ts`、`characters.test.ts`、`improvementBacklog.test.ts`、`adoptUi.test.ts`、`glossaryRouter.test.ts`）には、入力の差し替えや戻り値の書き換えは見当たらなかった。実装時に `contentRepository()` / `contentManifest()` を呼ぶ全テスト・全スクリプトを grep して、もう一度確かめる。
- キャッシュのリセット関数は作らない（必要になったら `buildContentRepository()` を使う）。
- 追加するテスト（`server/content/repository.test.ts`）：
  - `contentRepository()` を2回呼ぶと同じオブジェクトが返る。`contentManifest()` も同じ。
  - `contentManifest().contentRevision` が `client/src/content/manifest.ts` の `CONTENT_MANIFEST.contentRevision` と一致する（今は `content:check` だけが見ている）。
- `server/languageSettings.test.ts`：`adminSettings` の `unavailableSources` が、変更前の `reportCoverage(...).sourceCount` と同じ値になること。

### 4.2 段階2：用語集の翻訳生成物を API bundle から外す

#### 4.2.1 外す対象と外し方

- 対象は、パスが `content/translations/en/glossary_<name>.ts` と `content/translations/zh-CN/glossary_<name>.ts`（`<name>` は `categories` / `hsr` / `genshin` / `zzz`）の **8ファイルだけ**。`content/translations/*/ui_components_SiteHeader_glossary1.ts` のような、名前に `glossary` を含む UI 翻訳は対象外（パターンは `^glossary_` の先頭一致に限る）。
- 新しく `scripts/build-api.mjs` を置く（Node 標準と esbuild の JS API だけを使う）。中身は今の CLI と同じ設定（`server/_core/index.ts` を入口、`--platform=node --packages=external --bundle --format=esm --outdir=dist`）に plugin を1つ足したもの。
  - plugin は `onResolve` で、解決後のパスが上の8ファイルに当たる import を、`export const records = {};` だけを返す仮想モジュールへ置き換える。
- `package.json` の `build` / `build:api` の esbuild 部分を `node scripts/build-api.mjs` に替える。`pnpm content:check &&` を先に実行する順序は変えない。`Dockerfile.northflank`、`.github/workflows/*.yml`（`pnpm build:api` を呼ぶだけ）は変えない。
- 開発時の tsx 実行、vitest、`content:*` スクリプトは今までどおり全データを読む。翻訳の検査（`unknown-translation`、`report` / `export` / `ready`）は `content:check` と CI で行う。

#### 4.2.2 ビルド時の検査（`scripts/build-api.mjs` の中で行う）

- esbuild の `metafile` を有効にし、出力の `inputs` に次が成り立たなければビルドを失敗させる。
  - 上の8ファイルが1つも含まれていない（置き換えが効いている）。
  - 仮想モジュールへの置き換えがちょうど8件起きた（対象のファイル名が変わったり増えたりしたのに気づかずに通らない）。生成ファイルの名前が変わったときはここで失敗し、スクリプトの対象一覧を直す。
- 用語集以外の `content/translations/*` は置き換えていない（置き換え件数で担保する）。

#### 4.2.3 `contentRevision` の扱い（値は変えない）

- 新しい生成ファイル `server/content/contentRevision.generated.ts` を置く。中身は `export const CONTENT_REVISION = "<64桁hex>";` だけ。
- `scripts/content/commands.ts`
  - `generate`：`computeContentRevision()`（＝ 今の `contentDigest(contentRepository().catalog)`。全データを読む tsx 上で計算）の値を、`client/src/content/manifest.ts` と `server/content/contentRevision.generated.ts` の両方に書く。
  - `check`：`server/content/contentRevision.generated.ts` の値が `computeContentRevision()` と一致しなければ失敗する（`Content revision differs`）。クライアント manifest の照合は今のまま。
- `server/content/repository.ts`
  - `computeContentRevision()` を export する（全カタログのハッシュ。スクリプト専用）。
  - `contentManifest().contentRevision` は `CONTENT_REVISION`（生成ファイルの値）を返す。API の実行時にはハッシュを計算しない。
- この結果、次の値はすべて今と同じになる。
  - API が返す `presentation.contentRevision`、用語集 DTO の `contentRevision`
  - `client/src/content/manifest.ts` の `contentRevision`（クライアントの `validPreparationManifest` と DTO の照合）
  - `scripts/content/releaseManifest.ts` が書く `release.json` の `contentRevision`・`catalogDigest`・`probes[].referenceDigest`
  - `scripts/monitor-production.mjs` の比較（descriptor と API 応答のダイジェスト）
- 生成ファイルが古いままの場合（データを変えたのに `content:generate` を忘れた場合）は、`content:check` が失敗する。`build:api` と CI（`validate-api.yml`、`deploy-pages.yml`）は `content:check` を先に実行するので、古い値のまま配備されない。データ更新の手順は今と同じ（`content:generate` が1ファイル多く書くだけ）。

#### 4.2.4 API 実行時の検査

- 起動時の `contentRepository()` は残す。API bundle では用語集翻訳が空のカタログを検査することになる。翻訳が無いことはエラーにならない（`indexCatalog` は「原文の無い翻訳」だけを issue にする）ので、起動は今までどおり通る。
- 段階2の後は、API の `contentRepository().catalog.translations` に用語集の翻訳が入らない。API の中でこれを読むのは `adminSettings` だけで、段階1で原文数だけを数える形にしたため、表示値は変わらない。

### 4.3 段階3：旧形式テキスト索引の共有

#### 4.3.1 現状（前提 `bb26886` で確認）

次の4モジュールは、どれもモジュール読み込み時に同じ引数で `createLegacyTexts` を呼んでいる。

```ts
createLegacyTexts(canonicalSources, canonicalTranslations.en, canonicalTranslations["zh-CN"])
```

- `server/content/guides.ts`（`texts.ja`）
- `server/content/teams.ts`（`texts.localized`）
- `server/content/constellations.ts`（`texts.localized`）
- `server/content/guideMetadata.ts`（`texts.ja`）

`createLegacyTexts` は中で `indexCatalog()` → zod の `parseCatalog()` を呼ぶため、全原文と全翻訳の検証済みコピーと、原文 ID の Map が呼び出しごとにできる。これが4組常駐している。

他の `createLegacyTexts` 呼び出し（`server/batch17Parties.ts`、`server/buildAdvisor.ts`、`server/characterConstellations.ts`、`server/gameProviders.ts`、`server/batch23GenshinData.ts`、`server/content/history.ts`、`server/content/linkHistory.ts`）は、モジュールごとの小さな原文・翻訳だけを渡しているので対象外。

#### 4.3.2 変更

- 新しいファイル `server/content/canonicalLegacyTexts.ts` を置く。中身は次の1つの export だけ。
  - `export const canonicalLegacyTexts = createLegacyTexts(canonicalSources, canonicalTranslations.en, canonicalTranslations["zh-CN"]);`
  - モジュール読み込み時に1回だけ作る（ES モジュールは1プロセスで1回だけ評価される）。壊れた原文があれば今と同じく読み込み時に例外になる。
- 4モジュールは自前の `createLegacyTexts(...)` をやめ、`canonicalLegacyTexts` を import して使う。それぞれの `canonicalSources` / `canonicalTranslations` の import は、他で使っていなければ外す（`guides.ts` は `knownSources` で `canonicalSources` を使うので残す）。
- `legacyTexts.ts` は変えない。
- 段階2の後に入れるので、API bundle では共有インスタンスも用語集翻訳が空のカタログから作られる（段階2と矛盾しない）。

#### 4.3.3 値・契約

- `ja()` / `localized()` / `triple()` の結果は、同じ入力から作るので変わらない。API 応答本文、`contentRevision`、`catalogDigest`、`referenceDigest` は変わらない。
- 移行専用の取り込み（`beginLegacyTextCapture()` / `capturedLegacyTextRef()`）は、`legacyTexts.ts` のモジュール変数で全インスタンス共通なので、共有しても挙動は変わらない。

#### 4.3.4 テスト

- 追加：`server/content/canonicalLegacyTexts.test.ts`
  - `server/` 配下（テストを除く）で `createLegacyTexts(` に `canonicalSources` を渡している箇所が、`canonicalLegacyTexts.ts` の1か所だけであることを、ソースの文字列を読んで確かめる。
  - 4モジュールの公開関数で作った結果（ガイド・PT・凸・ガイドメタデータ）が、変更前と同じであることは既存のテストと golden-snapshot で確かめる（新しいテストは作らない）。
- 既存の `guides.test.ts` / `teams.test.ts` / `constellations.test.ts` / `guideMetadata.test.ts` / `presentation.test.ts` はそのまま通ること。

### 4.4 データ・インターフェース契約

- DB スキーマ：変更なし。
- tRPC：入出力の形・値は変更なし（`languages.settings` / `languages.adminSettings` / `languages.publish` / 用語集 / カタログ / 照会）。
- 生成ファイルが1つ増える（`server/content/contentRevision.generated.ts`。`content:generate` が書き、`content:check` が照合する）。
- ビルドコマンドの中身が変わる（`build` / `build:api`）。出力先 `dist/index.js` と起動コマンドは同じ。

## 5. 既存機能の非破壊（チェックリスト）

- [ ] `contentRevision` の値が変更前のビルドと完全に一致する（同じデータで、変更前後の `release.json` 相当の `contentRevision`・`catalogDigest`・`referenceDigest` を比べる）。
- [ ] 公開後検査（`scripts/monitor-production.mjs`）が `reason=ok` で通る。
- [ ] クライアントの表示が「版不一致（revision）」の扱いに落ちない。
- [ ] API の応答本文が変更前と同じ。キャラクターデータ面は `scripts/golden-snapshot.mjs compare` で差分なし（tsx 実行で全データを読むため、段階2の bundle 差し替えは対象外）。bundle での確認として、§7.2 の測定時に変更前後の `dist/index.js` へ同じ要求（カタログ、照会3ゲーム、用語集3ゲーム＋索引、更新履歴、`languages.settings`）を送り、応答本文の SHA-256 が一致することを確かめる。
- [ ] 管理画面の言語設定で「未翻訳の原文」数が変わらない。
- [ ] 起動時に構造が壊れたコンテンツを読んだら、今までどおり受け付け前に止まる。
- [ ] `content:check` / `content:report` / `content:export` / `content:ready` / `content:backlog` の出力が変わらない（スクリプトは全データを読む）。

## 6. 変更ファイルと差分の粒度（1ファイル単位の実装順）

段階1（PR 1）

1. `server/content/repository.ts`：`buildContentRepository()` の切り出し、`contentRepository()` / `contentManifest()` のメモ化、JSDoc。
2. `server/languageSettings.ts`：`adminSettings` の原文数の数え方。
3. `server/content/repository.test.ts`、`server/languageSettings.test.ts`：§4.1.3 のテスト。

段階2（PR 2）

4. `server/content/contentRevision.generated.ts`（新規・生成物）。
5. `server/content/repository.ts`：`computeContentRevision()`、`contentManifest()` が生成値を返す。
6. `scripts/content/commands.ts`：`generate` / `check` の追加分。
7. `scripts/build-api.mjs`（新規）：esbuild 設定、置き換え plugin、metafile の検査。
8. `package.json`：`build` / `build:api` の esbuild 部分の置き換え。
9. テスト：`content:check` が生成値の不一致で失敗すること、`scripts/build-api.mjs` の対象判定（8ファイルに当たり、`ui_components_SiteHeader_glossary1` には当たらない）。

段階3（PR 3、段階2の本番確認の後）

10. `server/content/canonicalLegacyTexts.ts`（新規）：共有インスタンス。
11. `server/content/guides.ts`：共有インスタンスを使う。
12. `server/content/teams.ts`：同上。
13. `server/content/constellations.ts`：同上。
14. `server/content/guideMetadata.ts`：同上。
15. `server/content/canonicalLegacyTexts.test.ts`（新規）：§4.3.4 のテスト。

文書（各 PR）

- `docs/実装ログ.md`（Phase の記録と締め）、`docs/設計書インデックス.md`（状態）、`docs/northflank-production.md`（メモリの現状と監視の見方を追記）。
- AGENTS.md §3 の影響確認：`scripts/content/commands.ts` を変えるので `.agents/skills/hoyoverse-character-update/references/common-rules-and-matrix.md` の見直し要否を確認し、PR 本文に書く。`content:generate` が書くファイルが増えることを、手順書（`content/glossary/README.md` を含む）に書く必要があるか確認する。スキル・手順書を変えたら `node scripts/check-skill-drift.mjs` を実行する。

## 7. テスト・検証計画

### 7.1 実行コマンド（各段階）

- 型チェック、vitest（全件。pnpm が PATH に無い環境は node で直接、`--maxWorkers=4`）、`content:check`、`build:api`、`node --test`（`scripts/*.test.mjs`）、`node scripts/check-skill-drift.mjs`（スキル・手順書を変えた場合）。
- `scripts/golden-snapshot.mjs` で API 応答に差分が無いこと。
- 変更前後の `release.json` 相当の値の比較（§5 の1項目め）。`releaseDescriptor()` をローカルで同じ SHA を渡して呼び、`contentRevision`・`catalogDigest`・`probes` を比べる。

### 7.2 メモリと応答時間のローカル隔離測定（受入の主手順）

§1.2 の表と同じ条件で比べる。測定のための変更・スクリプトはコミットしない。

判断は **Node 22 での測定値**で行う（§9 U-7）。

0. **Node 22 の用意**（PC の Node（現在 24）と PATH は変えない）
   - 本番の `Dockerfile.northflank` のベースイメージと同じ版（`node:22.24.0-…` の 22.24.0。測定時に Dockerfile の版を確かめ、変わっていればそれに合わせる）の Windows x64 zip を、Node.js 公式の配布サイトから取得する。
   - 同じ配布ディレクトリの `SHASUMS256.txt` で zip の SHA-256 を照合してから、リポジトリの外の一時フォルダ（AI の作業用一時ディレクトリ等）へ展開する。
   - 測定の起動は、展開した `node.exe` をフルパスで直接実行する（`<展開先>\node.exe --version` が `v22.24.0` を返すことを先に確かめる）。ビルド（`content:check`・esbuild）は普段の Node のままでよい。bundle の中身は Node の版に依存しないため。
   - Docker が使える環境では、本番と同じイメージ（`Dockerfile.northflank` の `FROM` と同じ digest）の中で `dist/index.js` を起動して測ってもよい。その場合は、Linux での値として、Windows での値と分けて記録する。
   - 前回（§1.2）は Node 24 だったので、A・B は Node 22 で測り直して基準にする。参考として Node 24 の値も残してよいが、判定には使わない。

1. **測定対象のビルド**（同じPC・同じ Node 22 で、続けて測る）
   - A：10/21版 `52bb757`
   - B：現行 `bb26886`（5,337語）
   - C：`d871971`（5,937語、PR #295 相当）
   - D：B＋段階1、E：C＋段階1
   - F：B＋段階1＋2、G：C＋段階1＋2
   - H：B＋段階1＋2＋3、I：C＋段階1＋2＋3
   - 段階2b を行うことになった場合（§9 U-3）は、F・G にそれぞれ 2b を足したものも測る。
2. **ビルド**：各版で `build:api` と同じ手順で `dist/index.js` を作る（段階2以降は `scripts/build-api.mjs`）。bundle のサイズを記録する。
3. **測定用の一時変更**：`server/db.ts` の `getDisplaySettingRows` を空配列を返すようにする。DB が無いと、`readLanguageSettings()` が `contentManifest()` に届く前に例外になり、測りたい処理が走らないため。測定が終わったら戻し、`git status` で差分が無いことを確かめる。
4. **起動**：`API_ONLY=true`、DB 接続なし。その他の環境変数は 10/21 の隔離測定と同じ名前のものを使い、値（秘密値は除く）と Node の版を記録する。Node 22 の `node.exe --expose-gc` に、`process.memoryUsage()` を100 ms ごとに読んで最大値を記録する測定用 preload（`--import`）を付けて起動する。ポートはローカルの空きポートを使い、記録する。
5. **待機時**：起動から30秒待ち、`gc()` の後の RSS と heapUsed を記録する。
6. **単発の応答時間**：`languages.settings` を1回呼んで捨て、続けて10回呼んだ中央値を記録する（段階1以降は1回目と2回目以降で分けて書く）。
7. **操作の一巡とピーク**：次を順に1回ずつ呼び、測定中の RSS の最大値を記録する。カタログ（`monitor-production.mjs` の `catalogPath()` と同じ要求）→ 3ゲームの参照（descriptor の probes と同じ要求）→ 用語集3ゲーム（全文と索引）→ 更新履歴 → `languages.settings` を20回続けて。ヒープ上限なしと `--max-old-space-size=256` の2通りで測る。
8. **並列**：`languages.settings` を10並列で3回送り、最大の応答時間とその間のピーク RSS を記録する。
9. 各版3回測り、中央値を表にする。前回（§1.2）の「一巡」と手順が違う可能性があるため、A・B も同じ手順で測り直して基準にする。

### 7.3 本番の確認（公開後）

- 段階ごとに、マージ後のデプロイで `/api/health` の revision の一致と公開後検査 `reason=ok` を確かめる。
- Northflank の `hoyoverse-api` のメトリクスを読み取りだけで確認する（設定は変えない）。公開直後、24時間後、7日後に、メモリの推移（最小・最大）、再起動回数、OOMKilled の有無を記録する。

### 7.4 実機確認

- 段階1〜3とも画面の変更はないため、Chrome での確認は公開後に主要ページ（トップ、図鑑、用語集、管理画面の言語設定）を開いて、表示と言語設定の値が変わらないことを見るだけでよい。

### 7.5 プラン増強（4b）の費用の事前確認（§9 U-5）

段階1〜3で基準に届かなかったとき、すぐ判断できるように、**段階1の公開までに**次を確かめておく。設定は変えない。

1. Northflank の `hoyoverse-api` の Resources 画面と Northflank の料金表を読み取り、現行の nf-compute-20（0.2 vCPU / 512 MB）と、メモリが 1 GB 以上ある直近の上位プラン（1〜2段）について、プラン名、vCPU、メモリ、月額（または時間単価からの月額換算）を確かめる。
2. プランを替えるときの配備の挙動（Recreate による短い受付停止の有無）と、ビルド資源（nf-compute-400-16）に影響がないことを確かめる。
3. 結果を [運用管理台帳_Northflank設定_2026-10-05.md](運用管理台帳_Northflank設定_2026-10-05.md) に、確認日とともに追記する（秘密値・請求情報の詳細は書かない）。実装ログにも、確認したことを1行残す。
4. 段階1〜3の後でも §8.4 に届かないときは、§7.2 の測定値と上の費用を並べて、4a / 4b / 件数抑制の採否を利用者に判断してもらう。

## 8. 受け入れ条件

### 8.1 段階1

- [ ] §5 のチェックリストをすべて満たす（特に `contentRevision`・`catalogDigest`・`referenceDigest` が変更前と同じ）。
- [ ] ローカル測定（Node 22、D・E）で、`languages.settings` の2回目以降の応答が 20 ms 以下。
- [ ] ローカル測定（Node 22、D・E）で、一巡後のピーク RSS（ヒープ上限なし）が待機時＋64 MiB 以下。
- [ ] ローカル測定（Node 22、D・E）で、10並列の最大応答が A（10/21版）の値を下回る。
- [ ] 本番で公開から7日間、OOMKilled と予期しない再起動が無い。
- [ ] 4b の費用の事前確認（§7.5）が済んでいる。

（数値は 2026-12-13 に利用者が確定。§9 U-6）

### 8.2 段階2

- [ ] §5 のチェックリストをすべて満たす。
- [ ] `scripts/build-api.mjs` の metafile 検査が通り、用語集翻訳8ファイルが API bundle に含まれない。
- [ ] `content:check` が、生成値と計算値が食い違うと失敗する（テストで確かめる）。
- [ ] ローカル測定（Node 22）で、F の bundle サイズと待機時 RSS（GC後）・heapUsed が D より下がり、G が E より下がる。削減量を実装ログに記録する。
- [ ] 本番で公開から7日間、OOMKilled と予期しない再起動が無い。
- [ ] G の値と §8.4 の基準を照らし、段階2b の要否（§9 U-3）を実装ログに記録する。

### 8.3 段階3

- [ ] §5 のチェックリストをすべて満たす（golden-snapshot で差分なし、bundle への同じ要求で応答本文の SHA-256 が一致、`contentRevision`・`catalogDigest`・`referenceDigest` が変更前と同じ）。
- [ ] §4.3.4 のテストが通り、`server/` 配下で `canonicalSources` を渡す `createLegacyTexts` 呼び出しが1か所だけになっている。
- [ ] ローカル測定（Node 22）で、H の待機時 RSS（GC後）・heapUsed が F より下がり、I が G より下がる。削減量を実装ログに記録する。
- [ ] 起動時間（プロセス開始から `/api/health` が 200 を返すまで）が F より長くならない。
- [ ] 本番で公開から7日間、OOMKilled と予期しない再起動が無い。

### 8.4 用語集の再投入（PR #295 相当、5,937語）を判断する基準

P2P3 の U-6 と同じ考え方で決める。**本番の待機時メモリに上流本文の最悪時増分（約101 MiB）を足しても、上限488 MiB を下回る**こと。

- 本番：段階1〜3を公開した後の待機時メモリ（7日間の最大）が **約387 MiB 以下**（488 − 101）。
- 増える分の見込み：ローカル測定（Node 22）の I − H（5,937語と5,337語の待機時の差）を本番の待機時に足しても、上の基準を満たす。
- 段階2の時点で G が基準に届かない見込みなら、段階3の前後で段階2b を行う（§9 U-3）。
- 段階1〜3（と、行った場合は 2b）でも満たさない場合は、§7.5 で確かめた費用と測定値を添えて、4a / 4b / 件数抑制を利用者が改めて判断する（§9 U-5）。

## 9. 確定事項（2026-12-13 利用者決定）

ドラフト時点の未確定事項 U-1〜U-8 は、2026-12-13 に利用者がすべて推奨案で確定した。

| ID | 論点 | 決定内容 |
| --- | --- | --- |
| U-1 | 段階1と段階2を別 PR・別デプロイにするか | **別 PR・別デプロイ**にする。段階1を先に公開して本番の効果を確かめてから段階2を入れる |
| U-2 | `contentRevision` の扱い | **ビルド前に計算した生成値で現行値を保つ**（§4.2.3）。定義を日本語原文だけのハッシュに変える案は採らない |
| U-3 | 段階2b（`content/ja/glossary/*` も API bundle から外す）を行うか | **段階2の測定で §8.4 の基準に届かないときだけ**行う。行う場合は、管理画面の原文数の扱いを設計書に追記し、承認を得てから実装する |
| U-4 | 段階3（旧形式テキスト索引の共有）を行うか、行う時期 | **段階2の後に別 PR で行う**。詳細仕様は §4.3、受入は §8.3 |
| U-5 | 段階1〜3でも §8.4 に届かないとき | **4a / 4b / 件数抑制を改めて利用者が判断**する。4b の費用は段階1の公開までに確認しておく（§7.5） |
| U-6 | 受入の数値 | **§8.1 の 20 ms・待機時＋64 MiB、§8.4 の 387 MiB を採用**。387 MiB は P2P3 の U-6 と同じ「最悪時増分 約101 MiB」から出した値 |
| U-7 | ローカル測定の Node の版 | **判断は Node 22 での測定値**で行う。用意の方法は §7.2 手順0 |
| U-8 | 本設計書を置くブランチ | **main から切った別ブランチへ移してからコミット**する（用語集データの PR と分ける）。移動とコミットはメインセッションが行う |

新しい未確定事項はない。段階2b を行うことになった場合と、§8.4 未達で 4a / 4b / 件数抑制を選ぶ場合は、そのときに本設計書へ追記して利用者の判断を得る。

---

## 変更履歴

| 日付 | 内容 |
| --- | --- |
| 2026-12-13 | 新規作成（ドラフト）。本番の OOMKilled（PR #295 デプロイ時と現行版）とローカル実測をもとに、段階1（索引のメモ化）・段階2（用語集翻訳生成物を API bundle から外し、`contentRevision` はビルド前に計算した値を使う）を対象とし、段階3以降を比較した。 |
| 2026-12-13 | 利用者が U-1〜U-8 を推奨案で確定。§9 を「確定事項」に改め、ステータスを「設計レビュー待ち」に変更。段階3（旧形式テキスト索引の共有）を対象に加え、詳細仕様（§4.3、新規 `server/content/canonicalLegacyTexts.ts`）・実装順（§6）・測定ビルド H/I（§7.2）・受入（§8.3）を追加。段階2b は段階2の測定で基準未達のときだけ、4a/4b/件数抑制は段階1〜3で未達のときに改めて判断とした（§3.3）。Node 22 の用意方法（§7.2 手順0）と 4b 費用の事前確認手順（§7.5）を追加。再投入の判断基準を §8.4 へ移し、段階1〜3後の値（I − H）で判断するよう改めた。旧設計書の U-6 を「P2P3 の U-6」と表記して本書の U-6 と区別した。 |
