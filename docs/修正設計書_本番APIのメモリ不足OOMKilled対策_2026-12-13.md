# 修正設計書：本番APIのメモリ不足（OOMKilled）対策

本番API（Northflank `hoyoverse-api`、512 MB）が常時上限近くで動いており、用語集の追加（PR #295）で OOMKilled が続いて停止した。毎回作り直しているコンテンツ索引をプロセス内で1回だけ作るようにし、用語集の翻訳生成物を API bundle から外して、待機時とピーク時のメモリを減らす。用語集を再投入できる余裕を取り戻すことが目的。

- **作成日**: 2026-12-13
- **対象アプリ**: hoyoverse-builder
- **種別**: 修正設計書
- **対象バージョン**: 採番なし（実装ログの次 Phase で採番）
- **前提コミット**: `bb26886`（origin/main、PR #296 で PR #295 を取り消した版、5,337語）。測定用の 5,937語データは `08dd7e0`（PR #295 のマージコミット。2026-12-13 に `d871971` から訂正。`d871971` は 5,337語）
- **ステータス**: 完了（2026-12-15 利用者判断で締めた。段階1・2・2b・2c は本番反映済み、段階3は実施せず終了）。2026-12-13 追記の段階2b・2c（§1.6・§3.5・§4.5・§4.6・§6 PR 3・§7.2・§8.5・§9.1）は、U-9〜U-15 を利用者が推奨案で確定し、設計レビュー（[設計レビュー_本番APIのメモリ不足OOMKilled対策_段階2b・2c_2026-12-13.md](設計レビュー_本番APIのメモリ不足OOMKilled対策_段階2b・2c_2026-12-13.md)、APPROVE）の指摘 m-1〜m-4・N-1〜N-4 を全件反映した（段階1・2・3の承認済み内容は、段階3の測定版の定義〔§7.2 の H・I〕と PR 番号を除き変えていない）
- **関連**: 設計レビュー [設計レビュー_本番APIのメモリ不足OOMKilled対策_2026-12-13.md](設計レビュー_本番APIのメモリ不足OOMKilled対策_2026-12-13.md)（ラウンド1 REQUEST_CHANGES。指摘はすべて反映済み、変更履歴参照）/ [修正設計書_セキュリティ残課題P2P3_2026-10-20.md](修正設計書_セキュリティ残課題P2P3_2026-10-20.md)（§5.2 最悪時メモリ予算・U-6）/ [実装ログ.md](実装ログ.md)（2026-10-21 U-6）/ [northflank-production.md](northflank-production.md) / [運用管理台帳_Northflank設定_2026-10-05.md](運用管理台帳_Northflank設定_2026-10-05.md) / [実装設計書_ゲーム内用語集の基盤_2026-11-15.md](実装設計書_ゲーム内用語集の基盤_2026-11-15.md) / [修正設計書_運用安定化と保守性改善_2026-10-19.md](修正設計書_運用安定化と保守性改善_2026-10-19.md)（公開版 descriptor・公開後検査）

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
| 用語集の日本語原文生成物 `content/ja/glossary/*` | `canonicalSources` と用語集の section に入るだけ。用語集API は使わない | 技術的には外せる。段階2の測定で基準未達のときだけ行う（段階2b、§9 U-3）。→ 2026-12-13 に条件を満たし、§4.6 に追記（設計レビュー待ち） |

`contentRevision`（`contentDigest(index.catalog)`）は **翻訳を含むカタログ全体**のハッシュ。したがって、API のカタログから翻訳を外したまま実行時にハッシュを計算すると値が変わる。段階2ではこの値を実行時に計算せず、ビルド前の `content:generate` で計算した値を生成ファイルから読む（§4.2.3）。これで値は変わらない。

### 1.5 段階1の本番結果（2026-12-13 追記）

- PR #298（段階1）を `ca1a6cf` で配備した後、新しい pod のメモリは約465〜488 MiB（最大 488.07 MiB＝上限の 99.96%）。配備から約2〜8分後には平坦になった。配備前の約450 MiB より**高い**。その時点で再起動はない。
- 原因は**未検証の推定**。段階1では起動時に `contentManifest()` を作るため、索引を保持したまま `contentDigest`（カタログ全体の `JSON.stringify` と SHA-256）も計算する。これで起動時のピークが上がり、伸びたヒープが OS に返らないまま残っている可能性がある。Windows のローカル測定（30秒待機後に GC してから測る作業セット）では、この差は見えない。
- 段階2では `contentRevision` を生成値にするので、実行時の `contentDigest` が無くなる（§4.2.3）。このため段階2の受入に、起動時のピークと本番 pod の定常メモリの基準を加えた（§7.2 手順4a・§7.3・§8.2、決定 D-6）。

### 1.6 段階2の本番結果と、待機時の内訳の追加調査（2026-12-13 追記）

**段階2の本番**：PR #299 を `26f0f0c` で配備。pod は約390〜430 MiB（08:52 UTC に 397 MiB）で、段階1配備前の約450 MiB を下回った。OOMKilled・再起動は無し（詳細は [実装ログ](実装ログ.md) Phase 82「本番反映」）。ただし §8.4 の再投入基準（本番待機時 387 MiB 以下）にはまだ届いていない。U-3 の段階2bの発動条件（段階2で §8.4 に届かない）を満たした。

**追加調査**（Windows・Node 22.24.0。`26f0f0c` の bundle を `API_ONLY=true`・DB なしで起動。2回測って同じ値。測定用のコピーは削除済み）

- 待機時のヒープスナップショット（heapUsed 161 MiB）で、最大の単一オブジェクトは **bundle のソース文字列そのもの（52.1 MiB）**。V8 はスクリプトのソースを保持し続ける。
- bundle は 27.3 MB・27,324,496 文字。esbuild が文字列中の日本語を `\uXXXX` にするので、ほぼ ASCII。ただし非 ASCII が 976 文字残る。V8 の文字列は、1文字でも非 ASCII があると全体が2バイト形式になり、大きさが倍になる。
- 残っている非 ASCII は、正規表現リテラル4か所と、コメント約30行。正規表現は `GLOSSARY_READING_PATTERN`（`/^[ぁ-ゖー]+$/`、`shared/content/glossary.ts`）、段落分割の `[ \t　]`、`/^(?:キャラクター|エージェント|avatar)\s*#?\d+$/i`、`/時計|杯|冠/`。
- architect の確認（2026-12-13、esbuild 0.25.12、出力はメモリ上だけ）：
  - `charset: "ascii"` は 0.25.12 の既定値。明示しても出力は同じで、976 文字が残る。`legalComments: "none"` でも同じ（残るコメントは legal comment ではない）。
  - 小さな例で字句の種類ごとに見ると、esbuild がエスケープするのは文字列・通常のテンプレートリテラル・識別子（BMP 外は `\u{…}`）。**正規表現リテラル、タグ付きテンプレート（`String.raw` 等。raw 値を保つため）、残すコメントはエスケープしない**。
- **実験①**：bundle の非 ASCII をすべて `\uXXXX` に置き換えたコピー → 待機時 heapUsed 161.0 → 134.9 MiB、RSS 280 → 254 MiB。用語集を表示した後も同じ差（172.2 → 146.1）。
- bundle の内訳（metafile の `bytesInOutput`）：`content/ja/glossary`（用語集の日本語原文の生成物、SourceText 16,018件）7.97 MB、`content/glossary`（入力）5.74 MB、`content/ja/guides` 4.19 MB、他。
- API の実行時、用語集の画面（`build.glossaryIndex` / `glossaryEntry` / `glossary`）と検索索引（`searchIndex`）は `GLOSSARY_INPUTS`（`content/glossary` の入力）だけを使う。`content/ja/glossary` は `content/catalog.ts` の `canonicalSources` を通じて、次の2か所に入るだけ。
  - (a) `contentRepository()` の検査と、起動時の manifest・公開原文数の計算
  - (b) guides / teams / constellations / guideMetadata の旧形式テキスト索引（`createLegacyTexts`）
- **実験②**：①に加えて `content/ja/glossary/*` と用語集翻訳を空のモジュールにした bundle（19.3 MB）→ 待機時 heapUsed 98.4 MiB、RSS 207 MiB（①から −36.5 / −47）。起動は成功し、用語集の画面は 200。ただし公開原文数（`publicSourceCount()`）は変わるので、そのままでは管理画面の応答が変わる。
- ②の版の残りの内訳：string 33.3、object 28.3、code（バイトコード）25.2、array 14.8 MiB。

この結果を受けて、段階2b（用語集の日本語原文を API bundle から外す。§4.6）と、段階2c（bundle を全 ASCII にする。§4.5）を追加する。

## 2. スコープ

### 2.1 IN

- **段階1**：`contentManifest()` の結果と公開原文数だけをプロセス内で1回だけ作って使い回す（索引本体は保持しない）。起動時に manifest を作る。`adminSettings` の未翻訳原文数を、全件の翻訳状態判定をせずに返す。
- **段階2**：用語集の翻訳生成物（`content/translations/{en,zh-CN}/glossary_*` の4ファイル×2言語）を API bundle から外す。`contentRevision` はビルド前に計算した値を生成ファイルに書き、API はそれを返す。翻訳の検査は今までどおり `content:check`（tsx で全データを読む）で行う。
- **段階3**：`guides.ts` / `teams.ts` / `constellations.ts` / `guideMetadata.ts` が別々に作っている旧形式テキスト索引（全原文・全翻訳のコピー）を、1つの共有インスタンスにまとめる。段階2の後に別 PR で行う（§9 U-4）。
- **段階2c（2026-12-13 追記・設計レビュー待ち）**：`scripts/build-api.mjs` で、esbuild の出力に残る非 ASCII を `\uXXXX` に置き換え、`dist/index.js` を全 ASCII にする。V8 がソース文字列を1バイト形式で持つようになる。置き換えで意味が変わる箇所があればビルドを失敗させる（§4.5）。
- **段階2b（2026-12-13 に発動条件を満たした。詳細仕様は追記・設計レビュー待ち）**：用語集の日本語原文の生成物（`content/ja/glossary/*`）も API bundle で空にする。公開原文数はビルド前に計算した生成値を返し、管理画面の値を変えない（§4.6）。
- ~~条件付き：段階2b は、段階2の測定で基準に届かないときだけ行う（§9 U-3）。~~ → 段階2の本番値（§1.6）で条件を満たしたので、上の段階2bとして行う。段階4a（ヒープ上限）・用語集の件数を抑える案は、段階1〜3の後でも §8.4 に届かないときに改めて利用者が判断する（§9 U-5）。4b（プラン増強）は、無料プランのまま運用するという利用者の決定（2026-12-13、D-5）により候補から外した。
- 測定手順と受入基準（§7・§8）。用語集の再投入（5,937語）を判断する基準も含む。

### 2.2 OUT

- 用語集以外の翻訳 records は外さない（§1.4。応答本文と公開後検査のダイジェストが変わるため）。
- API の応答本文、tRPC の契約、DB スキーマ、`contentRevision` の値の定義、`release.json`（descriptor）の形式は変えない。
- 用語集データの追加（PR #295 の再投入）自体は本設計に含めない。§8 の基準を満たした後、別 PR で `hoyoverse-glossary-update` の手順に従って行う。
- Pages（クライアント）の bundle は変えない。

## 3. 採用方針・代替案との比較・トレードオフ

### 3.1 採用方針

1. **段階1（最小変更・最優先）**：`repository.ts` で、**小さな派生値だけ**をモジュール変数に入れて使い回す。入れるのは `contentManifest()` の結果（数 KB）と、`adminSettings` 用の公開原文数（数値1つ）。索引本体（`contentRepository()` の戻り値）はキャッシュせず、作ったら捨てる。起動時に `contentManifest()` を呼び、検査と manifest・原文数の計算を受け付け前に済ませる。検査の網羅性は今と同じ（設計レビュー M-1・m-4）。
2. **段階2（待機時の削減）**：API のビルドを esbuild の CLI から小さなビルドスクリプトに替える。esbuild の plugin で、用語集翻訳の8ファイル（4モジュール×2言語）だけを空の `records` に置き換える。データファイル、生成器、tsx での実行・テストは変えない。`contentRevision` は `content:generate` が生成ファイルへ書き、`content:check` が全データで計算し直して一致を確かめる（クライアント用の `client/src/content/manifest.ts` と同じ仕組み）。現行値を保つ（§9 U-2）。
3. **段階3（待機時の削減・挙動不変）**：4モジュールが別々に作っている旧形式テキスト索引を、新しいファイル `server/content/canonicalLegacyTexts.ts` で1回だけ作り、共有する。
4. **進め方（§9 U-1・U-4 で確定）**：段階1 → 段階2 → 段階3 の順に、それぞれ別 PR・別デプロイにする。段階1だけでもピークと応答時間が大きく下がる見込みで、すぐ効く。段階2は bundle の作り方を変えるので、段階1の効果を本番で確かめてから入れる。段階3は小さいが、効果を分けて測るため段階2の後に入れる。各段階の後に §7 の手順で測る。
5. **段階2c（2026-12-13 追記）**：esbuild の出力（メモリ上）を後処理し、非 ASCII の UTF-16 コード単位をすべて `\uXXXX` に置き換えてから書き出す。置き換えで意味が変わりうる3つの場合（直前に奇数個の `\` がある、U+2028/U+2029、非 ASCII を含むタグ付きテンプレート）は、置き換えずにビルドまたはテストを失敗させる（§4.5.3）。ソースの正規表現とコメントは日本語のまま残す。
6. **段階2b（2026-12-13 追記）**：段階2の plugin を「置き換え規則の一覧」に広げ、`content/ja/glossary/*.ts` を `export const sources = [];` に置き換える。`publicSourceCount()` は、`content:generate` が `contentRevision.generated.ts` に書く `PUBLIC_SOURCE_COUNT` を返す（`contentRevision` と同じ仕組み）。
7. **進め方（追記分。§9.1 U-9 で確定）**：段階2c と段階2b を**1つの PR（PR 3）**にし、段階3を PR 4 にする。2つとも `scripts/build-api.mjs` の変更が中心で、ローカル測定では版を分けて（§7.2 の J・L）効果を分けて測れる。

### 3.2 代替案との比較

| 案 | 内容 | 評価 |
| --- | --- | --- |
| 段階1：派生値（manifest・公開原文数）だけのメモ化（採用） | 小さな値だけをモジュール変数に入れ、索引本体は捨てる | 値は変わらない。ピークと応答時間の主因（要求ごとの作り直し）を取り除き、常駐量は増えない |
| 段階1：索引全体のメモ化 | `contentRepository()` の戻り値をキャッシュする | ピーク対策の効果は同じだが、zod parse 済みのカタログ全体が常駐する。設計レビューの補助測定（Node 24・tsx・5,337語）で GC 後の heapUsed が約 +16 MiB、RSS が約 +13 MiB 増えた。本番の待機時がすでに目標を超えているため不採用（M-1） |
| 段階1：起動時に manifest を作り、各所へ引数で渡す | 依存を明示できる | 呼び出し元を5か所以上直す。効果はメモ化と同じ。不採用 |
| 段階2：esbuild plugin で API bundle だけ差し替える（採用） | 用語集翻訳8ファイル→空 | データと生成器はそのまま。差し替える対象が狭く、ビルド時に確かめられる（§4.2.2） |
| 段階2：`content:catalog-index` の生成器を変え、用語集翻訳を別ファイルに分ける | API 用とスクリプト用で別のカタログを import | 生成器・`content:check`・スキル手順書（`common-rules-and-matrix.md`）への影響が大きい。不採用 |
| 段階2：`contentRevision` の定義を「日本語原文だけのハッシュ」に変える | 生成ファイルは要らない | 値が一度変わり、定義を変える影響（クライアント manifest、`sampleBuilds`、過去の記録との比較）が出る。値を保つ案で足りるので不採用（§9 U-2 で確定） |
| 段階2：`contentRevision` を esbuild の `define` で埋め込む | 追跡ファイルが増えない | ビルドスクリプトが TS のコンテンツを読む必要があり、tsx 実行やテストで値の出どころが2つになる。生成ファイル案の方が既存の仕組みと揃う。不採用 |
| `--max-old-space-size` だけで抑える | Dockerfile の CMD に指定 | 現在でも256指定でピーク562 MiBで、上限を超える。ヒープ外（bundle のソース文字列・コード領域）が大きく、これだけでは足りない。また OOMKilled が「JS heap out of memory」による停止に変わるだけのおそれがある。段階4の補助として比較（§3.3） |
| プランを増やす（例：1 GB） | Northflank の設定変更だけ | コードは変わらず確実に効くが、費用が増える。原因（索引の作り直し）が残るので、データが増えるたびに同じことが起きる。**2026-12-13 の利用者決定で候補から外した（無料プランのまま運用。D-5）** |
| 段階3：共有インスタンスを `legacyTexts.ts` の中に置く | ファイルが増えない | `legacyTexts.ts` は `createLegacyTexts` を使う他のモジュールや `scripts/content/adopt.ts` 系からも import される。そこに `content/catalog.ts` の import を足すと、カタログ全体が不要な場所でも読み込まれる。不採用（別ファイルにする） |
| 段階3：初回呼び出し時に作る（遅延） | 起動が少し速い | 今は4モジュールが読み込み時に作り、壊れた原文があれば起動時に失敗する。遅延にすると失敗が最初の要求まで遅れる。不採用（読み込み時に作る） |

### 3.3 条件付きの追加段階（§9 U-3・U-5 で扱いを確定）

| 段階 | 内容 | 効果の見込み | リスク・費用 | 扱い |
| --- | --- | --- | --- | --- |
| 2b | 用語集の日本語原文生成物 `content/ja/glossary/*` も API bundle で空にする | bundle から約6.4 MiB 減る。カタログの用語集 section は生成器の `s.length ? … : []` で自動的に消える | API 内の `reportCoverage` の原文数が変わる（管理画面の「未翻訳の原文」数が用語集の分だけ減る）。API と `content:check` でカタログの中身がさらに離れる | 段階2の測定（§7.2 の F・G）で §8.4 の基準に届かないときだけ行う。行う場合は、管理画面の原文数の扱い（減ることを許容するか、件数も生成ファイルに書くか）を設計書に追記し、利用者の承認を得てから実装する。**2026-12-13：段階2の本番値で条件を満たした。件数は生成ファイルに書く方式で §4.6 に追記した（設計レビュー待ち）。実測の効果は bundle 約 −8 MB、待機時 RSS −47 MiB（§1.6 実験②）** |
| 4a | `node --max-old-space-size=<値>` を Dockerfile の CMD に足す | ヒープの伸びを早めに GC で抑える | ヒープ外は抑えられない。値が小さすぎると JS heap OOM で落ちる | 段階1〜3の後でも §8.4 に届かないとき、測定値を添えて利用者が改めて判断する |
| 4b | プラン増強（1 GB 等） | 確実 | 月額費用の増加。Recreate 配備で短い受付停止 | **候補から外す**（2026-12-13 利用者決定 D-5。無料プランのまま運用） |
| 件数抑制 | 用語集の追加件数を抑える・分ける | データ量に比例して効く | 用語集の拡充計画が遅れる | 同上 |

### 3.4 トレードオフ・ロールバック

- 段階1：キャッシュするのは manifest と原文数だけで、索引本体は今と同じく呼ぶたびに新しく作るため、戻り値の書き換えによる波及は起きない。manifest の戻り値（配列を含む）は書き換えないことを JSDoc に書く。待機時の常駐量は増えない見込みで、§8.1 の非悪化基準で確かめる。起動時に manifest を作る分、起動がわずかに遅くなる（設計レビューの補助測定で `contentDigest` 約 350 ms）。ロールバックは PR の revert だけ。
- **ロールバック先も OOM が起きやすい（N-3）**：revert で戻る先（`bb26886` 相当）でも OOMKilled が起きている。どの段階の公開後でも、メモリが悪化して OOMKilled・再起動が続く場合の緊急策（4a のヒープ上限の一時指定、問題の段階の revert）の採否と範囲は、**利用者が判断する**。プラン増強（4b）は無料プランのまま運用する決定（D-5）により緊急策にも含めない。AI・実装者は、その時点のメトリクス（メモリ推移・OOMKilled 回数）を提示するところまで行い、利用者の明示の承認を得てから設定変更・revert を行う。
- 段階3：4モジュールが同じインスタンスを共有する。`createLegacyTexts` の戻り値は関数だけで、状態を持つのは移行専用の `beginLegacyTextCapture()`（通常の API 実行では無効）だけなので、共有しても結果は変わらない。ロールバックは revert だけ。
- 段階2：tsx で動かす開発・テストの API と、本番 bundle の API で、カタログの翻訳の中身が異なる。差は用語集翻訳8ファイルだけで、実行時に誰も読まないことをビルド時の検査（§4.2.2）と起動確認で保証する。ロールバックは revert で、`contentRevision` の値は変わらないので公開後検査に影響しない。
- 起動後の毎回の検査がなくなる：今は `languages.settings` を呼ぶたびに `assertGlossaryValid(today)` が走り、日付に依存する検査（`dataAsOf` が未来の日付）も毎回評価される。段階1以降は起動時の1回だけになる。検査は `content:check`・CI でも行うので許容する。
- 段階2c：エラーのスタックトレースの列番号が、非 ASCII を置き換えた行で少しずれる（行番号は変わらない。本番は source map を使っていない）。置き換えた正規表現を含む関数の `Function.prototype.toString()` の結果が変わるが、API のコードはこれを使っていない。ロールバックは revert だけで、データ・生成値に影響しない。
- 段階2b：API bundle の索引には用語集の原文（`term.*`）が入らない。このため起動時の索引検査（`indexCatalog` の issue・`sourceIssues`）が用語集の原文を見なくなる。この検査は `content:check` が全データで行い、`build:api`（Docker のビルドを含む）と CI（`validate-api.yml`）は `content:check` を先に実行するので、壊れた原文のまま配備されることは無い（§4.6.4）。用語集の入力の検査（`assertGlossaryValid()`）は入力を読むので、API の起動時にも今までどおり全件行う。ロールバックは revert だけ。`contentRevision` の値は変わらない。revert で生成ファイルも1行（`CONTENT_REVISION` だけ）に戻る。revert までの間にデータを変えていた場合は、revert の後に `content:generate` を実行してから `content:check` を通す。

### 3.5 段階2b・2c の方式の比較（2026-12-13 追記）

**bundle を全 ASCII にする方法（段階2c）**

| 案 | 内容 | 評価 |
| --- | --- | --- |
| esbuild の `charset: "ascii"` | esbuild の設定だけ | 0.25.12 では既定値で、明示しても出力は同じ（976 文字が残る。§1.6）。esbuild は正規表現・タグ付きテンプレート・コメントをエスケープしない。**足りない** |
| `legalComments: "none"` | 残るコメントを消す | 出力は同じ（残るコメントは legal comment ではない）。**効かない** |
| `minify` / `minifyWhitespace` | 空白とコメントを消す | コメントは消えるが、正規表現は残る。出力全体の形が変わり、本番ログのスタックトレースが読みにくくなる。不採用 |
| ソースの正規表現を `\uXXXX` に書き直す | ソース4か所を直す | コメント（約30行）は esbuild が残すので解決しない。正規表現が読みにくくなる。今後、日本語を含む正規表現を足すたびに同じことが起きる。不採用（ただし後処理で失敗した箇所は、その箇所だけソースを直す） |
| **出力の後処理（採用）** | `build-api.mjs` で esbuild の出力（`write: false`）の非 ASCII を `\uXXXX` に置き換え、意味が変わりうる場合は失敗させる | ソースは今のまま。残りうる字句は正規表現・タグ付きテンプレート・コメントだけで、それぞれの安全性を §4.5.3 で確かめた。今後、日本語の正規表現を足しても自動で ASCII になる |

**用語集の日本語原文を外したときの公開原文数（段階2b）**

| 案 | 評価 |
| --- | --- |
| 減ることを許容する | 管理画面の「未翻訳の原文」数が約16,000減り、§2.2（応答を変えない）に反する。不採用 |
| **`contentRevision.generated.ts` に `PUBLIC_SOURCE_COUNT` を足す（採用）** | 段階2の `contentRevision` と同じ仕組み（`content:generate` が書き、`content:check` が全データで照合）。データを変えれば `contentRevision` も変わるので、`content:generate` を実行する手順は今と同じ。生成ファイルの一覧（手順書）も変わらない。ファイル名と中身が少しずれる（名前は `contentRevision` だが件数も入る）のは JSDoc で補う |
| 件数用の生成ファイルを別に作る | 名前は正確になるが、照合・手順書の列挙・ロールバック対象が1つ増える。不採用 |
| ファイル名を `contentSnapshot.generated.ts` 等へ変える | 名前は正確になるが、手順書・README・テスト・import の書き換えが増える。不採用 |

**さらに減らす候補：データを JSON にして `JSON.parse` で読み込む（今回は採らない）**

| 案 | 減るもの | 費用・リスク | 判断 |
| --- | --- | --- | --- |
| データモジュール（`content/ja/*`・`content/translations/*`・`content/glossary/*` 等）を JSON ファイルにし、API が実行時に `readFileSync` ＋ `JSON.parse` で読む | そのデータ分のソース文字列とバイトコード（②の版で code 25.2 MiB・string 33.3 MiB の一部）。作られるオブジェクトの量は変わらない | 生成器・`content:catalog-index`・型・tsx 実行・テスト・Docker 内のファイルの置き場所・esbuild の扱いが全面的に変わる。手順書への影響も大きい | **採らない** |
| ビルド時に大きなデータモジュールを `export const x = JSON.parse("…")` の形に変える（esbuild plugin） | オブジェクトリテラルのバイトコードと定数の雛形が減る見込み。ソース文字列は残る（段階2c の後は1バイト形式） | plugin がビルド時に TS のデータを評価する必要がある。関数・`undefined` 等を含むモジュールを外す判定が要る。効果は未測定 | **今回は採らない**。段階2b・2c・3の後も §8.4 に届かないとき、4a・件数抑制と並ぶ候補として、まず効果を測るところから利用者が判断する（§9.1 U-15 で確定） |

## 4. 詳細仕様・契約変更

### 4.1 段階1：manifest と公開原文数のメモ化（索引本体は保持しない）

#### 4.1.1 `server/content/repository.ts`

- `contentRepository()` は今のまま（呼ぶたびに作り直し、キャッシュしない）。スクリプト（`scripts/content/*`）とテストの挙動は変わらない。
- 内部に、1回だけ作る小さなスナップショット `{ manifest, publicSourceCount }` を置く（モジュール変数 `cachedSnapshot`）。
  - 未設定なら `contentRepository()` を1回呼んで索引を作り、そこから manifest（今の `contentManifest()` と同じ値。`contentRevision` は `contentDigest(index.catalog)`）と公開原文数を計算して入れる。**索引そのものはモジュール変数に入れず、関数を抜けたら GC の対象になる**（M-1）。
  - 例外が出たときは何も入れず、例外をそのまま投げる（次の呼び出しで作り直す。今と同じ挙動）。
- `contentManifest()` はスナップショットの `manifest` を返す。戻り値の型・値は変えない。戻り値を書き換えないことを JSDoc に書く（凍結はしない。値は小さいが、呼び出し元はすべて読み取りだけのため）。
- 新しく `publicSourceCount()` を export し、スナップショットの値を返す。数え方は、索引の `sources`（**`index.sources` の Map の値。`catalog.sources` の配列ではない**）のうち `audience === "public"` の件数（N-1）。`reportCoverage(index, "public").sourceCount` と同じ条件（`coverage.ts` は `index.sources.values()` を audience で絞って数えている）。

#### 4.1.2 `server/languageSettings.ts`

- `adminSettings` の `reportCoverage(contentRepository(), "public").sourceCount` を `publicSourceCount()` に替える。全原文×2言語の翻訳状態判定（`sourceHash` の計算を含む）と索引の作り直しが無くなる。表示値は変わらない。
- `reportCoverage` と `contentRepository` の import は、他で使っていなければ外す。
- `readLanguageSettings()` と `publish` の `contentManifest().readyLanguages` は変えない（メモ化で軽くなる）。

#### 4.1.3 `server/_core/index.ts`（起動時の検査）

- 起動時の `contentRepository();` を `contentManifest();` に替える（m-4）。中で索引を作って検査するので、構造が壊れていれば今と同じく受け付け前に止まる。あわせて manifest（`contentDigest` を含む）と公開原文数の計算もここで済み、デプロイ後の最初の `languages.settings` の要求に重い計算が残らない。
- 段階2の後は `contentRevision` が生成値になるので `contentDigest` の計算は無くなるが、検査と原文数の計算のために、起動時の呼び出しはそのまま残す。

#### 4.1.4 テストへの影響と扱い

- `contentRepository()` は挙動を変えないので、これを呼ぶ既存テスト・スクリプトへの影響は無い。
- キャッシュするのは `contentManifest()` / `publicSourceCount()` だけ。vitest はテストファイルごとにモジュールを読み込み直すので、ファイルをまたいでキャッシュは残らない。`server/glossaryRouter.test.ts` の `vi.mock("../content/glossary/hsr", …)` は、そのファイルの中ではモックされた入力で1回作られ、使い回される。今と同じ結果になる。
- キャッシュのリセット関数は作らない。
- 追加するテスト（`server/content/repository.test.ts`）：
  - `contentManifest()` を2回呼ぶと同じオブジェクトが返る。
  - `publicSourceCount()` が `reportCoverage(contentRepository(), "public").sourceCount` と一致する。
  - `contentManifest().contentRevision` が `client/src/content/manifest.ts` の `CONTENT_MANIFEST.contentRevision` と一致する（今は `content:check` だけが見ている）。段階2でこのテストは `computeContentRevision() === CONTENT_REVISION` に置き換える（§4.2.3、M-2）。
- `server/languageSettings.test.ts`：`adminSettings` の `unavailableSources` が `reportCoverage(contentRepository(), "public").sourceCount` と同じ値になること。

### 4.2 段階2：用語集の翻訳生成物を API bundle から外す

#### 4.2.1 外す対象と外し方

- 対象は、**パターン**で決める（固定の一覧は持たない。m-1）。
  - 判定するパス：リポジトリ直下からの相対パスで、区切りを `/` にそろえたもの（Windows の `\` も `/` に直す）。
  - パターン：`^content/translations/(en|zh-CN)/glossary_[^/]+\.ts$`。**大文字小文字を区別する**。
  - 2026-12-13 時点で当たるのは、`<name>` が `categories` / `hsr` / `genshin` / `zzz` の **8ファイル**（4モジュール×2言語）。用語集のゲームが増えて `glossary_<新>.ts` ができれば、自動的に対象に入る。
  - `ui_components_SiteHeader_glossary1.ts`・`ui_pages_Glossary*.ts` のような、名前の途中に `glossary` / `Glossary` を含む UI 翻訳は対象外（ファイル名の先頭一致かつ大文字小文字を区別するため）。
- 新しく `scripts/build-api.mjs` を置く（Node 標準と esbuild の JS API だけを使う）。中身は今の CLI と同じ設定（`server/_core/index.ts` を入口、`--platform=node --packages=external --bundle --format=esm --outdir=dist`）に plugin を1つ足したもの。
  - plugin の `onResolve` は、指定子が `glossary_` を含む import だけを受け取る（`filter`）。esbuild が `onResolve` に渡すのは解決前の指定子（例：`./translations/en/glossary_hsr`）なので、`build.resolve()`（plugin 自身を再帰させない指定で）を使って実ファイルのパスに解決し、上のパターンで判定する。当たったものだけを、`export const records = {};` だけを返す仮想モジュール（namespace を分ける）へ置き換え、置き換えた実ファイルのパスを記録する。当たらなければ何もしない（esbuild の通常の解決に任せる）。
  - 判定に使う関数（パスの正規化とパターン判定、§4.2.2 の検査）は `scripts/build-api.mjs` から export する。ビルドは、直接実行したときだけ動かす（`releaseManifest.ts` と同じく、import されても副作用を持たない）。
- `package.json` の `build` / `build:api` の esbuild 部分を `node scripts/build-api.mjs` に替える。`pnpm content:check &&` を先に実行する順序は変えない。`Dockerfile.northflank`、`.github/workflows/*.yml`（`pnpm build:api` を呼ぶだけ）は変えない（テストは vitest で走らせるので workflow の追加も要らない。§4.2.5）。
- 開発時の tsx 実行、vitest、`content:*` スクリプトは今までどおり全データを読む。翻訳の検査（`unknown-translation`、`report` / `export` / `ready`）は `content:check` と CI で行う。

#### 4.2.2 ビルド時の検査（`scripts/build-api.mjs` の中で行う）

esbuild の `metafile` を有効にし、次のどれかが成り立たなければビルドを失敗させる（終了コード1、どの検査で落ちたかを出力）。

1. metafile の `inputs` のパスを正規化してパターンに当てたとき、**当たるものが1つも無い**（置き換えが効いている。新しく増えたファイルが黙って入ることも防ぐ）。
2. ディスク上の `content/translations/en/` と `content/translations/zh-CN/` を読み、パターンに当たるファイルの集合を作る。plugin が置き換えたファイルの集合が、**これとちょうど一致する**（件数と中身の両方。ディスクの対象が0件のときも失敗させる）。
3. 置き換えたファイルはすべてパターンに当たる（用語集以外の `content/translations/*` を置き換えていない）。

#### 4.2.3 `contentRevision` の扱い（値は変えない）

- 新しい生成ファイル `server/content/contentRevision.generated.ts` を置く。中身は `export const CONTENT_REVISION = "<64桁hex>";` だけ。
- `server/content/repository.ts`
  - `computeContentRevision()` を export する。中身は `contentDigest(contentRepository().catalog)`（全カタログのハッシュ）で、呼ぶたびに計算する（キャッシュしない）。スクリプトとテスト専用で、API の実行時には呼ばない。
  - `contentManifest().contentRevision` は `CONTENT_REVISION`（生成ファイルを読み込んだ時点の値）を返す。API の実行時にはハッシュを計算しない。
- `scripts/content/commands.ts`（値の出どころを `computeContentRevision()` に固定する。M-2）
  - `generatedManifestText()`：client manifest の `contentRevision` は、`contentManifest()` ではなく **`computeContentRevision()` から取る**。`contentManifest()` は生成ファイルを読み込んだ時点の古い値を返しうるため、生成器では使わない。その他の項目（`schemaVersion`・`translationMode`・`readyLanguages`・`glossaryGames`）は今のまま。
  - `generate`：`computeContentRevision()` を1回計算し、その値で `server/content/contentRevision.generated.ts` と `client/src/content/manifest.ts` の両方を書く。1回の `generate` で両方が新しい値になる。
  - `check`：**最初に** `server/content/contentRevision.generated.ts` の本文と、`computeContentRevision()` から作った本文を比べる。違えば `Content revision differs: run content:generate` で失敗する。続けて client manifest を、同じ `computeContentRevision()` の値から作った本文と比べる（今の照合と同じ形。全データでの計算値と直接比べる）。
  - 照合と本文の生成は、文字列を受け取る純粋関数に切り出してテストする（§4.2.5）。
- この結果、次の値はすべて今と同じになる。
  - API が返す `presentation.contentRevision`、用語集 DTO の `contentRevision`
  - `client/src/content/manifest.ts` の `contentRevision`（クライアントの `validPreparationManifest` と DTO の照合）
  - `scripts/content/releaseManifest.ts` が書く `release.json` の `contentRevision`・`catalogDigest`・`probes[].referenceDigest`
  - `scripts/monitor-production.mjs` の比較（descriptor と API 応答のダイジェスト）
- 生成ファイルが古いままの場合（データを変えたのに `content:generate` を忘れた場合）は、`content:check` が失敗する。`build:api` と CI（`validate-api.yml`、`deploy-pages.yml`）は `content:check` を先に実行するので、古い値のまま配備されない。データ更新の手順は今と同じで、`content:generate` を1回実行してから `content:check` を実行すれば通る（`generate` が1ファイル多く書くだけ）。`pnpm test` でも `computeContentRevision() === CONTENT_REVISION` のテストで気づける。

#### 4.2.4 API 実行時の検査

- 起動時の `contentManifest()`（段階1、§4.1.3）は残す。中で索引を作り、検査と公開原文数の計算を行う。API bundle では用語集翻訳が空のカタログを検査することになる。翻訳が無いことはエラーにならない（`indexCatalog` は「原文の無い翻訳」だけを issue にする）ので、起動は今までどおり通る。
- 段階2の後は、API の索引の `catalog.translations` に用語集の翻訳が入らない。公開原文数は `index.sources`（原文）だけから数えるので、翻訳を外しても値は変わらない。

#### 4.2.5 テスト（段階2。vitest で実行し、CI の `pnpm test` に乗せる。m-2）

vitest の `include` は `server/**` と `client/src/**` なので、テストは `server/` 配下に置き、`scripts/` のモジュールを import する。

- `server/buildApi.test.ts`（新規）：`scripts/build-api.mjs` から export した判定関数を import して確かめる。
  - パスの正規化とパターン判定：`content/translations/en/glossary_hsr.ts`・`content\translations\zh-CN\glossary_zzz.ts`（`\` 区切り）・`glossary_categories.ts` に当たり、`ui_components_SiteHeader_glossary1.ts`・`ui_pages_Glossary.ts`・`content/translations/en/Glossary_hsr.ts`（大文字）・`content/ja/glossary/hsr.ts` には当たらない。
  - §4.2.2 の検査関数：入力（metafile の `inputs` のパス一覧、置き換えた集合、ディスク上の集合）を受け取る純粋関数として、正常系と、1〜3のそれぞれが崩れたとき（入力に残っている、ディスクにあるのに置き換えていない、対象外を置き換えた、ディスクの対象が0件）に失敗を返すこと。
  - ディスク上の実際の対象が今は8ファイルであること（生成物の名前が変わったら気づけるように）。
- `server/content/repository.test.ts`（段階1のテストを置き換え・追加）：
  - `computeContentRevision() === CONTENT_REVISION`（生成値が古いと `pnpm test` でも失敗する。全カタログを走査するので期限を長めにする）。
  - `contentManifest().contentRevision === CONTENT_REVISION`。
- `scripts/content/commands.ts` の照合は、文字列を受け取る純粋関数（例：生成ファイルの本文を作る関数と、本文と計算値を比べてエラー文を返す関数）に切り出し、`server/content/repository.test.ts` または既存の `commands` を使うテストから、ファイルを書き換えずに確かめる：一致なら問題なし、不一致なら `content:generate` の実行を案内するエラー文になること。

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

他の `createLegacyTexts` 呼び出し（`server/batch17Parties.ts`、`server/buildAdvisor.ts`、`server/characterConstellations.ts`、`server/gameProviders.ts`、`server/batch23GenshinData.ts`、`server/content/history.ts`、`server/content/linkHistory.ts`）は、モジュールごとの小さな原文・翻訳だけを渡しているので対象外。別名で import して呼んでいる箇所（`server/buildAdvisor.ts`・`server/enkaFallback.ts`・`server/gameProviders.ts` の `createLegacyTexts as createXxxTexts` 形式）も、小さな原文か `{}` を渡しているだけなので対象外（m-6）。`canonicalTranslations` を import しているのは、今は上の4モジュールだけ。

#### 4.3.2 変更

- 新しいファイル `server/content/canonicalLegacyTexts.ts` を置く。中身は次の1つの export だけ。
  - `export const canonicalLegacyTexts = createLegacyTexts(canonicalSources, canonicalTranslations.en, canonicalTranslations["zh-CN"]);`
  - モジュール読み込み時に1回だけ作る（ES モジュールは1プロセスで1回だけ評価される）。壊れた原文があれば今と同じく読み込み時に例外になる。
- 4モジュールは自前の `createLegacyTexts(...)` をやめ、`canonicalLegacyTexts` を import して使う。それぞれの `canonicalSources` / `canonicalTranslations` の import は、他で使っていなければ外す（`guides.ts` は `knownSources` で `canonicalSources` を使うので残す）。
- `legacyTexts.ts` は変えない。
- 起動時の検査の順序がわずかに変わる（N-4）：`guideMetadata.ts` は今、`validateGuideMetadata()` を `createLegacyTexts` より先に実行している。共有モジュールを import すると、ES モジュールの import が先に評価されるため、共有インスタンスの作成（`createLegacyTexts`）が先になる。両方が壊れている場合に先に出るエラーが変わるだけで、どちらかが壊れていれば起動時に失敗することは変わらない。許容する。
- 段階2の後に入れるので、API bundle では共有インスタンスも用語集翻訳が空のカタログから作られる（段階2と矛盾しない）。

#### 4.3.3 値・契約

- `ja()` / `localized()` / `triple()` の結果は、同じ入力から作るので変わらない。API 応答本文、`contentRevision`、`catalogDigest`、`referenceDigest` は変わらない。
- 移行専用の取り込み（`beginLegacyTextCapture()` / `capturedLegacyTextRef()`）は、`legacyTexts.ts` のモジュール変数で全インスタンス共通なので、共有しても挙動は変わらない。

#### 4.3.4 テスト

- 追加：`server/content/canonicalLegacyTexts.test.ts`
  - `server/` 配下（`*.test.ts` を除く）で `canonicalTranslations` を import しているファイルが `server/content/canonicalLegacyTexts.ts` だけであることを、ソースの文字列を読んで確かめる（m-6。`createLegacyTexts(` の呼び出しを探す方法は、別名 import と複数行の呼び出しを取りこぼすため使わない）。
  - 4モジュールの公開関数で作った結果（ガイド・PT・凸・ガイドメタデータ）が、変更前と同じであることは既存のテストと golden-snapshot で確かめる（新しいテストは作らない）。
- 既存の `guides.test.ts` / `teams.test.ts` / `constellations.test.ts` / `guideMetadata.test.ts` / `presentation.test.ts` はそのまま通ること。

### 4.4 データ・インターフェース契約

- DB スキーマ：変更なし。
- tRPC：入出力の形・値は変更なし（`languages.settings` / `languages.adminSettings` / `languages.publish` / 用語集 / カタログ / 照会）。
- `server/content/repository.ts` の export が増える（段階1で `publicSourceCount()`、段階2で `computeContentRevision()`）。`contentRepository()` / `contentManifest()` の型・値は変わらない。
- 生成ファイルが1つ増える（`server/content/contentRevision.generated.ts`。`content:generate` が書き、`content:check` が照合する）。
- ビルドコマンドの中身が変わる（`build` / `build:api`）。出力先 `dist/index.js` と起動コマンドは同じ。
- 段階2b：`server/content/contentRevision.generated.ts` に `PUBLIC_SOURCE_COUNT` が増える。`server/content/repository.ts` の export が増える（`computeGeneratedContentValues()`）。`publicSourceCount()` の型・値は変わらない（§4.6.3）。
- 段階2c：`dist/index.js` が全 ASCII になる。実行時の挙動・応答は変わらない（§4.5）。

### 4.5 段階2c：API bundle を全 ASCII にする（2026-12-13 追記・設計レビュー待ち）

#### 4.5.1 変更の概要

- `scripts/build-api.mjs` の esbuild 呼び出しを `write: false` にし、出力（`result.outputFiles`）をメモリ上で受け取る。出力は `dist/index.js` の1つだけであることを確かめる（2つ以上・0個なら失敗）。
- 出力の本文に `toAsciiSource(text)`（新しく export する純粋関数）をかけ、結果を `dist/index.js` に書き出す。`dist/` の作成と書き出しは `build-api.mjs` が行う（esbuild に任せない）。
- 置き換えた本文はまず `dist/` の一時ファイル（例：`dist/index.js.tmp`）に書き、`node --check <一時ファイル>` を子プロセス（`process.execPath`）で実行して構文として読めることを確かめる。通ったら `dist/index.js` へ名前を変える。失敗したら一時ファイルを消してビルドを失敗させる（壊れた `dist/index.js` を残さない。設計レビュー N-1）。
- 標準出力に1行出す：`API bundle is ASCII: <n> non-ASCII code units escaped`（Northflank のビルドログで確かめられるようにする）。

#### 4.5.2 `toAsciiSource(text)` の仕様

- 入力の UTF-16 コード単位を先頭から見て、0x7F を超えるものを `\u` ＋大文字4桁の16進に置き換える。BMP 外の文字（サロゲートペア）は、上位・下位それぞれを `\uHHHH\uLLLL` にする。
- 次のどれかがあれば、置き換えずに失敗を返す（例外。メッセージに、出力の行番号・列番号と前後40文字を ASCII にした抜粋を入れる）。
  1. 直前に連続する `\` が奇数個の非 ASCII（例：正規表現の `\あ`、文字列の `\あ`）。`\` ＋ `あ` になって意味が変わるため。
  2. U+2028・U+2029。行終端なので、コメント中にあれば置き換えで次の行がコメントに入ってしまうため。
- 戻り値は `{ text, escaped }`（`escaped` は置き換えたコード単位の数）。結果に 0x7F を超える文字が無いことを関数の最後で確かめる。

#### 4.5.3 置き換えの安全性（字句ごと）

esbuild は出力をすべて印字し直すので、トークンの間の空白・改行は ASCII になる。非 ASCII が残りうるのは次の字句だけ。

| 字句 | esbuild 0.25.12 の出力 | 置き換えの影響 | 扱い |
| --- | --- | --- | --- |
| 文字列リテラル | エスケープ済み | 対象が無い | — |
| 通常のテンプレートリテラル | エスケープ済み | 対象が無い | — |
| 識別子 | エスケープ済み（BMP 外は `\u{…}`） | 対象が無い | — |
| 正規表現リテラル（フラグなし・`i` 等） | そのまま | コード単位で照合するので `\uXXXX` と同じ。文字クラスの範囲（`[ぁ-ゖ]` → `[ぁ-ゖ]`）も同じ | 置き換える |
| 正規表現リテラル（`u` / `v` フラグ） | そのまま | BMP の文字は同じ。サロゲートペアは `\uHHHH\uLLLL` が1つのコードポイントとして解釈されるので同じ（文字クラスの範囲も同じ） | 置き換える |
| `\` ＋非 ASCII（恒等エスケープ） | そのまま | 意味が変わる | **ビルドを失敗させる**（§4.5.2 の1）。見つかったらソースのその箇所を直す |
| コメント | 一部残る | 実行に影響しない | 置き換える。U+2028・U+2029 は失敗（§4.5.2 の2） |
| タグ付きテンプレート（`String.raw` 等） | そのまま（raw 値を保つため） | raw 値（`strings.raw`）が変わる | 出力からは見分けられないので、**ソース側の検査で禁止する**（vitest。§4.5.4）。2026-12-13 時点の残り976文字は正規表現とコメントだけで、該当は無い |

2026-12-13 時点では、正規表現4か所に `u` フラグも `\` ＋非 ASCII も無い（§1.6）。

#### 4.5.4 テスト（vitest。`server/buildApi.test.ts` に追加）

- `toAsciiSource`：
  - 正規表現 `/^[ぁ-ゖー]+$/`・`/[😀-😂]/u`・コメント・文字列を含む小さな本文を置き換えた結果が全 ASCII で、置き換え前後の正規表現が同じ文字列に同じ結果を返す。比べ方は2つ：`new RegExp` で作り直したもの、と、置き換えた `/…/flags` の文字列をリテラルとして評価したもの（`new Function("return " + s)()` 等。bundle の中ではリテラルとして読まれるため）。入力はひらがな・カタカナ・全角空白・BMP 外の文字・孤立サロゲート・空文字列。`v` フラグの例（例：`/[ぁ-ゖ]/v`）も1つ入れる（設計レビュー N-2）。
  - `\あ` を含む本文と、U+2028 を含む本文で失敗し、メッセージに行番号が入る。
  - ASCII だけの本文は変わらず、`escaped` が 0。
- ソースの検査（タグ付きテンプレート）：API bundle の入力になりうるファイル、すなわち `server/`・`shared/`・`content/`・`drizzle/` とリポジトリ直下の `*.ts`・`*.tsx`・`*.mts`（2026-12-13 時点の bundle の inputs には `drizzle/` の1ファイルとルートの `vite.config.ts` も入る。設計レビュー m-1）（テストを除く。生成器が `JSON.stringify` で書くデータ生成物 `content/ja/**`・`content/translations/**` は除く）を TypeScript の `createSourceFile` で読み、タグ付きテンプレートのうち本文に非 ASCII を含むものが無いことを確かめる。見つかったときは、ファイルと行と「`\u` で書くか、タグを外す」の案内を出す。
- 既存の検査（段階2の §4.2.5）は変えない。

#### 4.5.5 応答が変わらないことの確認

- §5 の bundle 比較（段階2c の前後の `dist/index.js` に同じ要求を送り、応答本文の SHA-256 を比べる）。用語集3ゲーム（全文と索引）は `GLOSSARY_READING_PATTERN` を、更新履歴・参照は段落分割の正規表現を通る。
- 置き換えた正規表現を含む関数を直接確かめるため、測定時に段階2c の bundle で用語集の読みの検査（`GLOSSARY_READING_PATTERN`）が今と同じ結果になることを、用語集3ゲームの全文応答の一致で見る。

### 4.6 段階2b：用語集の日本語原文の生成物を API bundle から外す（2026-12-13 追記・設計レビュー待ち）

#### 4.6.1 外す対象と plugin の拡張

- 対象はパターン `^content/ja/glossary/[^/]+\.ts$`（判定の前に `\` を `/` に直す。大文字小文字を区別する）。2026-12-13 時点で当たるのは `categories` / `genshin` / `hsr` / `zzz` の4ファイル。入力 `content/glossary/*.ts` には当たらない（API の用語集が使うので外してはいけない）。
- `scripts/build-api.mjs` の plugin を、置き換え規則の一覧で動くように広げる。規則は次の2つ。

| 規則 | パターン | 置き換え後の本文 | ディスク上の対象の探し方 |
| --- | --- | --- | --- |
| 用語集の翻訳（段階2） | `^content/translations/(en\|zh-CN)/glossary_[^/]+\.ts$` | `export const records = {};` | `content/translations/{en,zh-CN}/` |
| 用語集の日本語原文（段階2b） | `^content/ja/glossary/[^/]+\.ts$` | `export const sources = [];` | `content/ja/glossary/` |

- `onResolve` の `filter` は、指定子に `glossary` を含むものを受け取る（今の `glossary_` を広げる）。今と同じく `build.resolve()` で実ファイルに解決し、パスがどちらかの規則に当たったときだけ置き換える。当たらなければ何もしない。
- 段階2b は段階2を前提にする。日本語原文だけを外して翻訳を残すと、「原文の無い翻訳」が索引の issue になり、API の起動時検査で止まる。規則は常に両方とも有効にする。
- 既存の `isGlossaryTranslation` は残す（テストの互換のため）。新しく `isGlossaryJapaneseSource` を export する。

#### 4.6.2 ビルド時の検査の拡張（§4.2.2 に足す）

規則ごとに §4.2.2 の1〜3を行う（metafile の inputs に当たるものが無い / 置き換えた集合とディスク上の集合がちょうど一致し、0件なら失敗 / 置き換えたものはすべてその規則のパターンに当たる）。加えて次を確かめる。

4. 用語集の入力 `content/glossary/{categories,genshin,hsr,zzz}.ts` が metafile の inputs に**ある**（API の用語集が使う入力を、誤って外していない）。一覧は固定にせず、ディスク上の `content/glossary/*.ts` から作る（今は4ファイル）。

ビルドの最後に出す行を `API bundle built: <n> glossary translation files and <m> glossary Japanese source files left out` に改める（Northflank のビルドログで確かめる項目。段階2の実装レビュー m-1 の運用）。

#### 4.6.3 公開原文数の生成値

- `server/content/contentRevision.generated.ts` の本文を次の2行にする。
  ```ts
  export const CONTENT_REVISION = "<64桁hex>";
  export const PUBLIC_SOURCE_COUNT = <整数>;
  ```
- `server/content/repository.ts`
  - `computeGeneratedContentValues()` を export する。`contentRepository()` を1回呼び、`{ contentRevision: contentDigest(index.catalog), publicSourceCount: <今の buildSnapshot と同じ数え方> }` を返す。スクリプトとテスト専用で、API の実行時には呼ばない。
  - `computeContentRevision()` は残し、`computeGeneratedContentValues().contentRevision` を返す（既存のテスト・呼び出し元のため）。
  - `buildSnapshot()` は、公開原文数を数えるのをやめ、`PUBLIC_SOURCE_COUNT` を入れる。起動時の検査のための `contentRepository()` の呼び出しは残す（§4.1.3）。
  - `publicSourceCount()` の JSDoc に「全データで数えた生成値。API bundle の索引には用語集の原文が無いため、実行時には数えない」と書く。
- `scripts/content/commands.ts`
  - `contentRevisionFileText(revision, publicSourceCount)` と `contentRevisionIssue(text, revision, publicSourceCount)` に引数を足す。エラー文は今の `Content revision differs: run content:generate` のままにする（手順書・既存テストの文言を変えない）。
  - `generate` と `check` は `computeGeneratedContentValues()` を1回だけ呼び、その値で生成ファイルと client manifest を書く・照合する。
- データを変えれば `contentRevision` も変わるので、`content:generate` を実行する手順・タイミングは今と同じ。件数だけが古くなる経路は無い（同じ生成で両方を書き、同じ照合で両方を見る）。

#### 4.6.4 API bundle の索引が全データでなくなる点

- 起動時の `contentRepository()`（§4.1.3）は、API bundle では用語集の原文が無いカタログを検査する。`legacy.glossary_*` の section は `content/catalog.ts` の `s.length ? … : []` で消えるので、「原文の無い section」の issue にはならない。翻訳も段階2で空なので、「原文の無い翻訳」も出ない。
- 用語集の原文の検査（構造・`sourceIssues`・生成物と入力の一致〔`glossaryGeneratedIssues`〕）は `content:check` が全データで行う。`build:api`（`pnpm content:check && node scripts/build-api.mjs`。`Dockerfile.northflank` の `RUN pnpm build:api` もこれ）と `validate-api.yml`・`deploy-pages.yml` が `content:check` を先に実行することを、2026-12-13 に確かめた。この前提を `build-api.mjs` の先頭の JSDoc に書く。
- API の manifest（`contentManifest()`）の `activeSections` から、用語集の4つ（`legacy.glossary_*`）が消える。`plannedSections` はキャラクターデータから作るので変わらない。`contentManifest()` の値のうち API が使うのは `contentRevision` と `readyLanguages` だけで、`activeSections` / `plannedSections` を応答に出す箇所は無い（2026-12-13 に `server/` を確認）。`content:report` が出す manifest は tsx で全データを読むので変わらない。テストで、この前提が崩れたら気づけるようにする（§4.6.6）。

#### 4.6.5 旧形式テキスト索引の4モジュールが `term.*` を使わないことの確認

段階2b の後、API bundle の `canonicalSources` に `term.*` が無くなる。4モジュール（guides / teams / constellations / guideMetadata）が `term.*` を引くと、`ja()` は `Unknown content reference`、`localized()` / `triple()` は `Legacy translation missing` で例外になる（後者は段階2から既にそう）。次の3つで確かめる。

1. **静的（vitest、全データ）**：`content/ja/glossary` の原文の ID はすべて `term.` で始まり、それ以外の原文には `term.` で始まる ID が無い。カタログの section のうち `legacy.glossary_*` 以外が参照する `textRef` の ID に `term.` で始まるものが無い。あわせて、コードで ID を組み立てる変更に気づけるよう、`server/` のテスト以外のファイルで文字列 `term.` を含むのが `server/content/glossary.ts` だけであることを、ソースの文字列で確かめる（設計レビュー N-3）。
2. **起動（ローカル）**：段階2b の bundle が起動する（section が参照する ID が欠ければ、起動時の検査で止まる）。
3. **応答の一致（主な確認）**：§5 の bundle 比較。カタログに載っている全キャラの参照応答（3ゲーム全件）で、4モジュールの旧形式テキストをすべて通す。段階2の版（F）と段階2b の版で応答本文の SHA-256 が一致する。

#### 4.6.6 テスト（vitest）

- `server/buildApi.test.ts`：
  - `isGlossaryJapaneseSource`：`content/ja/glossary/hsr.ts`・`content\ja\glossary\categories.ts` に当たる。`content/glossary/hsr.ts`（入力）・`content/ja/guides/batch33.ts`・`content/ja/Glossary/hsr.ts`・`content/ja/glossary/sub/x.ts`・`content/translations/en/glossary_hsr.ts` には当たらない。
  - 検査関数：規則ごとの1〜3と、4（入力が inputs に無い）の失敗系。
  - ディスク上の実際の対象が4ファイル（`categories` / `genshin` / `hsr` / `zzz`）であること。
- `server/content/repository.test.ts`：
  - `computeGeneratedContentValues()` の値が `CONTENT_REVISION`・`PUBLIC_SOURCE_COUNT` と一致する。
  - `PUBLIC_SOURCE_COUNT === reportCoverage(contentRepository(), "public").sourceCount`、`publicSourceCount() === PUBLIC_SOURCE_COUNT`。
  - `contentRevisionIssue` が、件数だけ食い違う本文でも `content:generate` を案内して失敗する。
- §4.6.5 の1の静的テスト（置き場所は `server/content/repository.test.ts` か新しいテストファイル。実装時に決めてよい）。
- manifest の前提（設計レビュー m-2）：API の実行時に manifest から `contentRevision` と `readyLanguages` 以外を使わないことを確かめる。`server/` のテスト以外のファイル（`server/content/repository.ts` の定義は除く）で、`contentManifest()` の出現数と、`contentManifest\(\)\.(contentRevision|readyLanguages)\b` に当たる数が一致する（分割代入・スプレッド・変数への代入で使っていない）。`scripts/` は全データを読むので対象外。
- 既存の `server/languageSettings.test.ts`（`adminSettings` の値が `reportCoverage` と同じ）はそのまま通ること。

## 5. 既存機能の非破壊（チェックリスト）

- [ ] `contentRevision` の値が変更前のビルドと完全に一致する（同じデータで、変更前後の `release.json` 相当の `contentRevision`・`catalogDigest`・`referenceDigest` を比べる）。
- [ ] 公開後検査（`scripts/monitor-production.mjs`）が `reason=ok` で通る。
- [ ] クライアントの表示が「版不一致（revision）」の扱いに落ちない。
- [ ] API の応答本文が変更前と同じ。キャラクターデータ面は `scripts/golden-snapshot.mjs compare` で差分なし（tsx 実行で全データを読むため、段階2の bundle 差し替えは対象外）。bundle での確認として、§7.2 の測定時に変更前後の `dist/index.js` へ同じ要求を送り、応答本文の SHA-256 が一致することを確かめる（m-3）。送る要求は次のとおり。
  - カタログ（`monitor-production.mjs` の `catalogPath()` と同じ要求）
  - **カタログに載っている全キャラの参照応答（3ゲーム全件。`characterReference` の応答で、`monitor-production.mjs` の `referencePath(game, name)` と同じ形）**。PT（`teams.ts`）・凸（`constellations.ts`）の旧形式テキストをすべて通すため。ローカルなら数百件で済む
  - 用語集3ゲーム（全文と索引）、更新履歴、`languages.settings`
  - 外部 API が要る UID 照会は対象外（ここで言う「照会」は参照応答を指す）
- [ ] 管理画面の言語設定で「未翻訳の原文」数が変わらない（段階2b の後は生成値 `PUBLIC_SOURCE_COUNT`。§4.6.3）。
- [ ] 起動時に構造が壊れたコンテンツを読んだら、今までどおり受け付け前に止まる。
- [ ] `content:check` / `content:report` / `content:export` / `content:ready` / `content:backlog` の出力が変わらない（スクリプトは全データを読む）。

## 6. 変更ファイルと差分の粒度（1ファイル単位の実装順）

段階1（PR 1）

1. `server/content/repository.ts`：スナップショット（manifest・公開原文数）のメモ化、`publicSourceCount()` の追加、JSDoc（§4.1.1）。
2. `server/languageSettings.ts`：`adminSettings` を `publicSourceCount()` に替える（§4.1.2）。
3. `server/_core/index.ts`：起動時の呼び出しを `contentManifest()` に替える（§4.1.3）。
4. `server/content/repository.test.ts`、`server/languageSettings.test.ts`：§4.1.4 のテスト。

段階2（PR 2。生成ファイルを手で書かないよう、生成器を先に作る。m-5）

5. 5a `server/content/repository.ts`：`computeContentRevision()` の export だけを足す（`contentManifest()` はまだ変えない）。
6. `scripts/content/commands.ts`：`generatedManifestText()` の値の出どころ、`generate` / `check` の追加分、照合用の純粋関数（§4.2.3）。
7. `content:generate` を実行して `server/content/contentRevision.generated.ts`（新規・生成物）を作る。`content:check` が通ることと、client manifest に差分が無いことを確かめる。
8. 5b `server/content/repository.ts`：`contentManifest().contentRevision` が生成値を返すようにする。
9. `scripts/build-api.mjs`（新規）：esbuild 設定、置き換え plugin、判定関数の export、metafile の検査（§4.2.1・§4.2.2）。
10. `package.json`：`build` / `build:api` の esbuild 部分の置き換え。
11. テスト：§4.2.5（`server/buildApi.test.ts` 新規、`server/content/repository.test.ts` の置き換え・追加、照合関数のテスト）。
12. 手順書（必須。m-5）：`.agents/skills/hoyoverse-character-update/references/common-rules-and-matrix.md` の `content:generate` の行（生成物の列。2026-12-13 時点で41行目付近）に `server/content/contentRevision.generated.ts` を加え、A 列の説明（「`client/src/content/` の生成物」、140行目付近）も生成物が `server/content/` にも出ることがわかる書き方に直す。`content/glossary/README.md` の生成物の列挙（19行目付近、`client/src/content/manifest.ts` を挙げている箇所）にも同じファイルを加える。`node scripts/check-skill-drift.mjs` を必ず実行する。

段階2c・2b（PR 3、2026-12-13 追記・設計レビュー待ち。段階2の公開から24時間 OOMKilled・再起動が無く、定常メモリを記録した後にマージする〔U-10〕。まとめ方と順番は §9.1 U-9）

- 3-1 `scripts/build-api.mjs`（段階2c）：`write: false`、`toAsciiSource()` の export と書き出し、`node --check`、ログ行（§4.5.1・§4.5.2）。直接実行の判定の恒久策（§9.1 U-12）：引数 `--run` があるときだけビルドし、`package.json` の `build` / `build:api` の呼び出しを `node scripts/build-api.mjs --run` にする。あわせて、`process.argv[1]` のファイル名が `build-api.mjs` なのに `--run` が無いときは、使い方（`node scripts/build-api.mjs --run`）を出して終了コード1にする。vitest からの import では `argv[1]` が vitest 側なので当たらない（設計レビュー m-4）。
- 3-2 `server/buildApi.test.ts`（段階2c）：§4.5.4 の `toAsciiSource` のテストとタグ付きテンプレートのソース検査。ここまでで `build:api` を実行し、`dist/index.js` が全 ASCII になることと、置き換えた数（2026-12-13 の `26f0f0c` で 976）を実装ログに書く。**ここでコミットを分ける**（§7.2 の測定版 J・K は、このコミットまでを重ねて作る。設計レビュー N-4）。
- 3-3 `server/content/repository.ts`：`computeGeneratedContentValues()` を足し、`computeContentRevision()` をそれの包みにする（`buildSnapshot()` はまだ変えない）。
- 3-4 `scripts/content/commands.ts`：生成ファイルの本文と照合に `PUBLIC_SOURCE_COUNT` を足す（§4.6.3）。
- 3-5 `content:generate` を実行して `server/content/contentRevision.generated.ts` を2行にする。`content:check` が通ることと、`CONTENT_REVISION` と client manifest に差分が無いことを確かめる。
- 3-6 `server/content/repository.ts`：`buildSnapshot()` が `PUBLIC_SOURCE_COUNT` を使う。JSDoc（§4.6.3）。
- 3-7 `scripts/build-api.mjs`（段階2b）：置き換え規則の一覧、`isGlossaryJapaneseSource`、検査の拡張とログ行（§4.6.1・§4.6.2）、先頭の JSDoc に `content:check` が先に走る前提を書く（§4.6.4）。
- 3-8 テスト：§4.6.6。
- 3-9 文書：`docs/northflank-production.md`（段階2b・2c の効果、ビルドログで確かめる2行、非 ASCII を含むタグ付きテンプレートと `\` ＋非 ASCII がビルド・テストで止まること）。`docs/northflank-production.md` と本設計書の測定手順（§7.2 手順2）にある `node scripts/build-api.mjs` は `--run` 付きに直す（設計レビュー m-4）。手順書は §6 末尾の「手順書（段階2b・2c）」のとおり。

段階3（PR 4。当初の PR 3。段階2b・2c の公開から24時間 OOMKilled・再起動が無く、定常メモリを記録した後〔U-10〕。7日間の確認は並行して続ける）

> 2026-12-14 相互参照: 別の修正（[修正設計書_外部コードレビュー対応3件_2026-12-13.md](修正設計書_外部コードレビュー対応3件_2026-12-13.md) §9）を PR 4 と同時に配備しないため、24時間は直前の配備で API の pod が入れ替わった時点から数え直す。配備による pod の入れ替えは本書の「再起動」に数えない。7日間の OOMKilled の確認は配備をまたいで通算で続ける。

13. `server/content/canonicalLegacyTexts.ts`（新規）：共有インスタンス。
14. `server/content/guides.ts`：共有インスタンスを使う。
15. `server/content/teams.ts`：同上。
16. `server/content/constellations.ts`：同上。
17. `server/content/guideMetadata.ts`：同上。
18. `server/content/canonicalLegacyTexts.test.ts`（新規）：§4.3.4 のテスト。

文書（各 PR）

- `docs/実装ログ.md`（Phase の記録と締め）、`docs/設計書インデックス.md`（状態）、`docs/northflank-production.md`（メモリの現状と監視の見方を追記）。
- AGENTS.md §3 の影響確認を PR 本文に書く。段階2は `scripts/content/commands.ts` を変えるので、手順12の手順書更新を必須で行う（確認だけでは済ませない）。workflow（`.github/workflows/*.yml`）は変えないので、`implementation-validation.md` の見直しは対象外。

手順書（段階2b・2c、2026-12-13 追記）

- `.agents/skills/hoyoverse-character-update/references/common-rules-and-matrix.md`：**変更不要の見込み**。`content:generate` の生成物の一覧（41行目付近）と A 列の説明（140行目付近）は、ファイル名が変わらないのでそのまま正しい。データ更新の手順（`content:generate` → `content:check`）も変わらない。実装時に読み直して確かめる。
- `content/glossary/README.md`：生成物の列挙（16〜19行目付近）の後に、「`content/ja/glossary/*.ts` と翻訳レコードは API の bundle には入らない（API は入力 `content/glossary/*.ts` を直接読む）。生成物の検査は `content:check` が行う」の1行を足す（§9.1 U-14 で確定）。手順は変わらない。
- `node scripts/check-skill-drift.mjs` を実行する（変更が README だけでも実行する。手間は小さい）。
- workflow・Dockerfile は変えないので、`implementation-validation.md` の見直しは対象外。AGENTS.md §3 の影響確認は PR 本文に書く（`scripts/content/commands.ts`・`scripts/build-api.mjs` を変えるため）。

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
   - C：`08dd7e0`（5,937語、PR #295 のマージコミット）
   - D：B＋段階1、E：C＋段階1
   - F：B＋段階1＋2、G：C＋段階1＋2
   - J：F＋2c、K：G＋2c（2026-12-13 追記）
   - L：J＋2b、M：K＋2b（2026-12-13 追記）
   - J・K は PR 3 の 3-2 までのコミット、L・M は PR 3 の全コミットを重ねて作る（§6）。C（`08dd7e0`）を起点にする K・M は、段階2の G と同じく作業ツリーで `content:generate` を実行してから `build:api` を実行する（`contentRevision` と、M では `PUBLIC_SOURCE_COUNT` も変わる）。生成した値を実装ログに記録する（設計レビュー N-4）。
   - H：B＋段階1＋2＋2c＋2b＋3（＝L＋3）、I：C＋段階1＋2＋2c＋2b＋3（＝M＋3）。2026-12-13 に、段階2b・2c を段階3より先に入れる前提で定義を改めた（もとは B／C＋段階1＋2＋3）。（§9.1 U-9 で段階2b・2c を先にすることを確定）
   - ~~段階2b を行うことになった場合（§9 U-3）は、F・G にそれぞれ 2b を足したものも測る。~~ → 上の J〜M で測る。
   - 段階2c・2b の版（J〜M）では、bundle のサイズに加えて、`build-api.mjs` が出す置き換えた非 ASCII の数と、置き換えた用語集ファイルの数を記録する。待機時（手順5）の後にヒープスナップショットを1回取り、ソース文字列の大きさ（§1.6 の 52.1 MiB に当たるもの）を記録する（J・L の各1回でよい）。
   - 作り方の記録（N-2）：D〜I は、B（`bb26886`）または C（`08dd7e0`）を起点に各段階の実装コミットを重ねて作る。版ごとに、使った作業ツリー（`git worktree` 等。一時的なものでよい）、起点のコミット、重ねたコミット（cherry-pick した hash、または段階の PR のマージ後コミット）、衝突の有無と解消内容を実装ログに記録し、同じ版を作り直せるようにする。起点が `08dd7e0` の版は、B との間に用語集データ以外の差分が無いことを `git diff --stat` で確かめる。
2. **ビルド**：各版で `build:api` と同じ手順で `dist/index.js` を作る（段階2以降は `scripts/build-api.mjs`。段階2c・2b の版〔J〜M〕以降は `node scripts/build-api.mjs --run`）。bundle のサイズを記録する。
3. **測定用の一時変更**：`server/db.ts` の `getDisplaySettingRows` を空配列を返すようにする。DB が無いと、`readLanguageSettings()` が `contentManifest()` に届く前に例外になり、測りたい処理が走らないため。測定が終わったら戻し、`git status` で差分が無いことを確かめる。
4. **起動**：`API_ONLY=true`、DB 接続なし。その他の環境変数は 10/21 の隔離測定と同じ名前のものを使い、値（秘密値は除く）と Node の版を記録する。Node 22 の `node.exe --expose-gc` に、`process.memoryUsage()` を100 ms ごとに読んで最大値を記録する測定用 preload（`--import`）を付けて起動する。ポートはローカルの空きポートを使い、記録する。
4a. **起動時のピーク**（段階2以降で必須。D-6）：要求を1つも送らずに、起動直後（`/api/health` が最初に 200 を返した時点）の maxRSS（`process.resourceUsage().maxRSS`、または preload が記録した最大 RSS）と、起動から30秒後の **GC をしない** RSS を記録する。手順5の `gc()` より前に読む。Windows の作業セットは待機中に OS が縮めるので、maxRSS を主に見る。Docker（本番と同じイメージ・`--memory=512000000b`）が使えるなら Linux でも測り、こちらを優先する。
5. **待機時**：起動から30秒待ち、`gc()` の後の RSS と heapUsed を記録する。
6. **単発の応答時間**：`languages.settings` を1回呼んで捨て、続けて10回呼んだ中央値を記録する（段階1以降は1回目と2回目以降で分けて書く）。
7. **操作の一巡とピーク**：次を順に1回ずつ呼び、測定中の RSS の最大値を記録する（J〜M・H・I では、ピーク時点の heapUsed もあわせて記録する。段階2の実装レビュー m-2）。カタログ（`monitor-production.mjs` の `catalogPath()` と同じ要求）→ 3ゲームの参照（descriptor の probes と同じ要求）→ 用語集3ゲーム（全文と索引）→ 更新履歴 → `languages.settings` を20回続けて。ヒープ上限なしと `--max-old-space-size=256` の2通りで測る。**判定には `--max-old-space-size=256`（本番に近い条件）の値を使い**、ヒープ上限なしの値は参考として記録する（2026-12-13 決定 D-2）。本番の Node が実際に使うヒープ上限は §7.3 で確かめ、256 MiB と大きく違えば、その値でも測って記録する。
8. **並列**：`languages.settings` を10並列で3回送り、最大の応答時間とその間のピーク RSS を記録する。
9. 各版3回測り、中央値を表にする。前回（§1.2）の「一巡」と手順が違う可能性があるため、A・B も同じ手順で測り直して基準にする。

### 7.3 本番の確認（公開後）

- 段階ごとに、マージ後のデプロイで `/api/health` の revision の一致と公開後検査 `reason=ok` を確かめる。
- Northflank の `hoyoverse-api` のメトリクスを読み取りだけで確認する（設定は変えない）。公開直後、24時間後、7日後に、メモリの推移（最小・最大）、再起動回数、OOMKilled の有無を記録する。**各段階の最終判断は、この7日間に OOMKilled が無いこと**とする（ローカルのピーク基準より優先。D-2）。段階2以降は、配備から30分以上たった後の定常メモリが段階1の配備前（約450 MiB）を下回ることもあわせて確かめる（D-6、§1.5）。
- **本番の Node が実際に使うヒープ上限（`heap_size_limit`）の確認**（段階1の公開後に1回。D-2）。
  - 主な手段：Northflank の `hoyoverse-api` の実行中コンテナへ、Northflank のシェル機能（コンソールの Shell、または Northflank CLI の exec）で入り、`node -e "const v8=require('v8');console.log(Math.round(v8.getHeapStatistics().heap_size_limit/1048576))"` を実行して MiB 単位の値を読む。あわせて `printenv NODE_OPTIONS` で上限を指定するフラグが無いことを確かめる。新しい node プロセスの値だが、本番の CMD（`node dist/index.js`）にもフラグは無いので、同じコンテナ・同じ Node・同じメモリ制限なら同じ既定値になる。読み取りだけで、設定は変えない。本番コンテナへ入る操作なので、利用者の承認を得てから行う。
  - 代替1（シェルが使えない・承認が得られない場合）：本番と同じイメージ（`Dockerfile.northflank` の `FROM` の digest）をローカルの Docker で、本番と同じメモリ制限（`--memory=512000000b`＝512 MB≒488 MiB、あわせて `--cpus=0.2`。Docker の `512m` は 512 MiB で本番より約24 MiB 大きく、V8 の既定ヒープ上限が上振れするため使わない。実装レビュー N-2）を付けて起動し、同じ `node -e` を実行する。コンテナのメモリ制限から既定値が決まることを使った推定値として記録する。
  - 代替2（代替1もできない場合）：起動時に `heap_size_limit` を1行だけ固定形式でログへ出す変更を、後続の段階の PR に含める案を、設計書に追記して利用者の承認を得てから行う（本設計の段階1〜3には含めない）。
  - 結果が 256 MiB と大きく違う場合は、§7.2 のピーク測定をその値でも行い、記録する。
  - 「大きく違う」の定義と扱い（実装レビュー m-3、D-7）：確かめた値が **256 MiB 未満、または 256 MiB より 32 MiB を超えて大きい（288 MiB 超）**とき、その値を `--max-old-space-size` に指定して §7.2 の手順7・8 を測り直し、**以後の段階の判定にはその値を使う**（256 MiB の値は参考として残す）。範囲内（256〜288 MiB）なら 256 MiB の値で判定を続ける。
  - **2026-12-13 改訂（§9.1 U-13）**：`heap_size_limit` は young 世代を含み、ローカルの Node 22 で `--max-old-space-size=256` を付けても 304 MiB になるため、256 MiB とは比べない。本番で確かめた `heap_size_limit` と同じ値になる `--max-old-space-size` をローカルで探し、その値で §7.2 の手順7・8 を測って判定する。本番値が 304 MiB と ±32 MiB 以内なら 256 のままでよい。上の行の「256 MiB 未満・288 MiB 超」の判定はこれに置き換える。

### 7.4 実機確認

- 段階1〜3とも画面の変更はないため、Chrome での確認は公開後に主要ページ（トップ、図鑑、用語集、管理画面の言語設定）を開いて、表示と言語設定の値が変わらないことを見るだけでよい。

### 7.5 プラン増強（4b）の費用の事前確認 — 廃止（2026-12-13、D-5）

無料プランのまま運用する利用者の決定（D-5）により、4b を候補から外したため、この確認は行わない。

- 段階1〜3の後でも §8.4 に届かないときは、§7.2 の測定値を添えて、4a / 件数抑制の採否を利用者に判断してもらう（§9 U-5）。
- どの段階の公開後でも OOMKilled・再起動が続く緊急時は、§3.4（N-3）のとおり、その時点のメトリクスを利用者に提示し、利用者の判断と明示の承認を得てから、4a・revert のいずれかを行う。

## 8. 受け入れ条件

### 8.1 段階1

- [ ] §5 のチェックリストをすべて満たす（特に `contentRevision`・`catalogDigest`・`referenceDigest` が変更前と同じ）。
- [ ] **待機時が悪化しない（M-1）**：ローカル測定（Node 22）で、D の待機時（GC後）の heapUsed が B＋4 MiB 以下かつ RSS が B＋8 MiB 以下。E と C の比較も同じ基準。許容幅は測定のばらつき分で、索引全体を常駐させた場合の増加（補助測定で heapUsed 約 +16 MiB）は検出できる幅にしてある。
- [ ] 起動時に manifest を作る（§4.1.3）ので、起動直後の最初の `languages.settings` の応答で manifest を作り直していない（m-4、2026-12-13 決定 D-1）。目安は 50 ms 以下（変更前の B は約490 ms）。最初の応答には tRPC 等のウォームアップ分（数 ms〜十数 ms）が入るため、2回目以降の基準（20 ms）とは分ける。
- [ ] ローカル測定（Node 22、D・E）で、`languages.settings` の2回目以降の応答が 20 ms 以下。
- [ ] ローカル測定（Node 22、D・E）で、一巡後のピーク RSS が待機時＋64 MiB 以下。**判定は `--max-old-space-size=256` で起動した値で行う**（本番に近い条件。2026-12-13 決定 D-2）。ヒープ上限なしの値は参考として実装ログに記録する。
- [ ] 本番の Node が実際に使うヒープ上限（`heap_size_limit`）を §7.3 の手段で確かめ、実装ログに記録する。
- [ ] ローカル測定（Node 22、D・E）で、10並列の最大応答が A（10/21版）の値を下回る。
- [ ] 本番で公開から7日間、OOMKilled と予期しない再起動が無い。**ローカルのピーク基準より、この本番メトリクスでの確認を最終判断とする**（D-2）。
- [ ] ~~4b の費用の事前確認（§7.5）が済んでいる。~~（2026-12-13 D-5 で 4b を候補から外したため不要）

（数値は 2026-12-13 に利用者が確定。§9 U-6）

### 8.2 段階2

- [ ] §5 のチェックリストをすべて満たす。
- [ ] `scripts/build-api.mjs` の metafile 検査（§4.2.2 の1〜3）が通り、パターンに当たる用語集翻訳（2026-12-13 時点で8ファイル）が API bundle に含まれない。
- [ ] §4.2.5 のテストが vitest で通る（パス判定の境界、検査関数の失敗系、生成値と計算値の一致、照合関数のエラー文）。
- [ ] `content:generate` を1回実行した直後に `content:check` が通る（データを1件変えて試し、試した変更は戻す。M-2）。
- [ ] `content:check` が、生成値と計算値が食い違うと `content:generate` の実行を案内して失敗する。
- [ ] 手順書（`common-rules-and-matrix.md`・`content/glossary/README.md`）を更新し、`node scripts/check-skill-drift.mjs` が通る（m-5）。
- [ ] ローカル測定（Node 22）で、F の bundle サイズと待機時 RSS（GC後）・heapUsed が D より下がり、G が E より下がる。削減量を実装ログに記録する。
- [ ] 本番で公開から7日間、OOMKilled と予期しない再起動が無い。
- [ ] G の値と §8.4 の基準を照らし、段階2b の要否（§9 U-3）を実装ログに記録する。
- [ ] **起動時のピークが段階1の版より下がる**（D-6）：§7.2 手順4a の起動直後の maxRSS と GC なしの RSS が、F は D より、G は E より下がる。
- [ ] **公開後の本番 pod の定常メモリが、段階1の配備前（約450 MiB）を下回る**（D-6）：配備から30分以上たって平坦になった後の値を、§7.3 の時点（公開直後・24時間後・7日後）で記録する。

### 8.3 段階3

- [ ] §5 のチェックリストをすべて満たす（golden-snapshot で差分なし、bundle への同じ要求で応答本文の SHA-256 が一致、`contentRevision`・`catalogDigest`・`referenceDigest` が変更前と同じ）。
- [ ] §4.3.4 のテストが通り、`server/` 配下（テスト以外）で `canonicalTranslations` を import しているのが `canonicalLegacyTexts.ts` だけになっている。
- [ ] ローカル測定（Node 22）で、H の待機時 RSS（GC後）・heapUsed が F より下がり、I が G より下がる。削減量を実装ログに記録する。（2026-12-13 追記：段階2b・2c を先に入れた場合は、比べる相手を F → L、G → M に読み替える。§7.2）
- [ ] 起動時間（プロセス開始から `/api/health` が 200 を返すまで）が F より長くならない。（同上、F → L）
- [ ] （2026-12-13 追記・設計レビュー待ち。§9.1 U-11 で確定）一巡後のピーク RSS（`--max-old-space-size=256`）の絶対値が、比べる相手の版（L・M）以下。
- [ ] 本番で公開から7日間、OOMKilled と予期しない再起動が無い。

### 8.4 用語集の再投入（PR #295 相当、5,937語）を判断する基準

P2P3 の U-6 と同じ考え方で決める。**本番の待機時メモリに上流本文の最悪時増分（約101 MiB）を足しても、上限488 MiB を下回る**こと。

- 本番：段階1〜3を公開した後の待機時メモリ（7日間の最大）が **約387 MiB 以下**（488 − 101）。
- 増える分の見込み：ローカル測定（Node 22）の I − H（5,937語と5,337語の待機時の差）を本番の待機時に足しても、上の基準を満たす。
  - 注記（N-2）：これは、ローカルの GC 後の値の差を、本番メトリクスの7日間の最大値（GC の時点を選べない値）に足すもので、性質の違う値を組み合わせた見積もりである。差は語数によって増える分の目安として使い、余裕がわずかなら安全側に判断する。Docker が使えるなら、本番と同じイメージ（Linux）で測った I − H を優先する。
- 段階2の時点で G が基準に届かない見込みなら、段階3の前後で段階2b を行う（§9 U-3）。→ 2026-12-13：段階2の本番（約390〜430 MiB、08:52 UTC に 397 MiB）が基準を超えたので、段階2b・2c を追加した（§1.6）。
- 「段階1〜3を公開した後」は、段階2b・2c を含めて「段階1・2・2c・2b・3を公開した後」と読む（2026-12-13 追記）。見込み：段階2の本番の待機時（約390〜430 MiB。実装ログ Phase 82）に、ローカルの削減量（2c で RSS 約 −26、2b で約 −47 MiB。§1.6）をそのまま当てると約317〜357 MiB。性質の違う値を組み合わせた見積もりなので、判断は公開後の本番の7日間の最大で行う。
- 段階1〜3（と、行った場合は 2b・2c）でも満たさない場合は、測定値を添えて、4a / 件数抑制 / JSON.parse 化の効果測定（§3.5）を利用者が改めて判断する（§9 U-5・§9.1 U-15。4b は D-5 で候補外）。

### 8.5 段階2b・2c（2026-12-13 追記・設計レビュー待ち）

- [ ] §5 のチェックリストをすべて満たす。bundle の比較は、F と J（2c の効果）、J と L（2b の効果）の両方で、応答本文の SHA-256 が一致する。`contentRevision`・`catalogDigest`・`referenceDigest` と管理画面の「未翻訳の原文」数が変わらない。
- [ ] `build:api` の出力 `dist/index.js` に非 ASCII が無く、ログに置き換えた数が出る。`node --check` が通る。`--run` なしで `node scripts/build-api.mjs` を実行すると終了コード1になる。
- [ ] metafile の検査（規則ごとの1〜3と4）が通り、用語集の翻訳8ファイルと日本語原文4ファイルが bundle に含まれず、入力4ファイルは含まれる。
- [ ] §4.5.4・§4.6.6 のテストが vitest で通る（`toAsciiSource` の失敗系とリテラル評価での比較、タグ付きテンプレートの検査〔`drizzle/`・直下の `*.ts` を含む〕、パス判定の境界、`PUBLIC_SOURCE_COUNT` の一致と照合、`term.*` の静的確認〔データと `server/` のコード〕、manifest の前提〔`contentManifest()` の使い方〕）。
- [ ] `content:generate` を1回実行した直後に `content:check` が通り、件数だけ食い違っても `content:generate` を案内して失敗する。
- [ ] ローカル測定（Node 22、`--max-old-space-size=256`）で、待機時（GC後）の RSS と heapUsed が J は F より、K は G より、L は J より、M は K より下がる。削減量を実装ログに記録する（目安は §1.6：2c で heapUsed 約 −26 MiB、2b で約 −36 MiB。目安に届かなくても不合格にはしないが、理由を調べて記録する）。
- [ ] 起動時のピーク（§7.2 手順4a の maxRSS）が、L は F より、M は G より下がる。起動時間が F・G より長くならない。
- [ ] 一巡後のピーク RSS（`--max-old-space-size=256`）の絶対値が、L は F 以下、M は G 以下（§9.1 U-11）。ピーク時点の heapUsed も記録する。
- [ ] Northflank のビルドログに、ASCII 化の行と、置き換えた用語集ファイル数の行（翻訳8・日本語原文4）が出ている。
- [ ] 本番で公開から7日間、OOMKilled と予期しない再起動が無い。配備から30分以上たった後の定常メモリの最大が **397 MiB**（段階2の本番の 08:52 UTC の値。実装ログ Phase 82）を下回る。公開直後・24時間後・7日後に記録する（設計レビュー m-3）。
- [ ] 手順書（`content/glossary/README.md` の1行。§6 末尾）を更新し、`node scripts/check-skill-drift.mjs` が通る。

## 9. 確定事項（2026-12-13 利用者決定）

ドラフト時点の未確定事項 U-1〜U-8 は、2026-12-13 に利用者がすべて推奨案で確定した。

| ID | 論点 | 決定内容 |
| --- | --- | --- |
| U-1 | 段階1と段階2を別 PR・別デプロイにするか | **別 PR・別デプロイ**にする。段階1を先に公開して本番の効果を確かめてから段階2を入れる |
| U-2 | `contentRevision` の扱い | **ビルド前に計算した生成値で現行値を保つ**（§4.2.3）。定義を日本語原文だけのハッシュに変える案は採らない |
| U-3 | 段階2b（`content/ja/glossary/*` も API bundle から外す）を行うか | **段階2の測定で §8.4 の基準に届かないときだけ**行う。行う場合は、管理画面の原文数の扱いを設計書に追記し、承認を得てから実装する |
| U-4 | 段階3（旧形式テキスト索引の共有）を行うか、行う時期 | **段階2の後に別 PR で行う**。詳細仕様は §4.3、受入は §8.3 |
| U-5 | 段階1〜3でも §8.4 に届かないとき | **4a / 4b / 件数抑制を改めて利用者が判断**する。4b の費用は段階1の公開までに確認しておく（§7.5）。※2026-12-13 の D-5 で 4b を候補から外したため、現在は **4a / 件数抑制**から判断し、§7.5 の費用確認は廃止 |
| U-6 | 受入の数値 | **§8.1 の 20 ms・待機時＋64 MiB、§8.4 の 387 MiB を採用**（20 ms は2回目以降の応答。最初の応答とピークの判定条件は D-1・D-2 で改訂）。387 MiB は P2P3 の U-6 と同じ「最悪時増分 約101 MiB」から出した値 |
| U-7 | ローカル測定の Node の版 | **判断は Node 22 での測定値**で行う。用意の方法は §7.2 手順0 |
| U-8 | 本設計書を置くブランチ | **main から切った別ブランチへ移してからコミット**する（用語集データの PR と分ける）。移動とコミットはメインセッションが行う |

設計レビュー ラウンド1 の指摘（M-1・M-2・m-1〜m-6・N-1〜N-4）は、2026-12-13 に利用者の判断ですべて反映した。そのうち判断を伴うものは次のとおり。

| ID | 論点 | 決定内容 |
| --- | --- | --- |
| R1-M-1 | 段階1でキャッシュする対象 | **manifest と公開原文数だけを保持し、索引本体は捨てる**（レビューの推奨案）。あわせて待機時が悪化しない基準を §8.1 に加える |
| R1-N-3 | 公開後に悪化したときの緊急策の判断者 | **利用者**。AI・実装者は費用とメトリクスを提示し、利用者の明示の承認後に 4b の一時適用・4a・revert を行う（§3.4・§7.5）。※D-5 により 4b の一時適用は除外し、4a・revert のみ |

段階1の実測（2026-12-13、Node 22.24.0、3回の中央値。詳細は [実装ログ](実装ログ.md) の Phase 81）を受けて、利用者が次を決めた（2026-12-13）。実測：起動直後の最初の応答は B 約490 ms → D 24.7 ms、一巡後のピーク（待機時からの増分）はヒープ上限なしで B ＋442 MiB → D ＋94.5 MiB、`--max-old-space-size=256` で D ＋59.9 MiB・E ＋43.4 MiB。

| ID | 論点 | 決定内容 |
| --- | --- | --- |
| D-1 | 起動直後の最初の応答の基準（§8.1） | 「20 ms 以下」を **「manifest を作り直していないこと（目安 50 ms 以下）」** に改める。2回目以降の 20 ms 以下は変えない。D 24.7 ms・E 24.0 ms の超過分はウォームアップによるもので、manifest の作成ではないため |
| D-2 | ピーク基準（待機時＋64 MiB）の判定条件（§7.2・§8.1） | **`--max-old-space-size=256`（本番に近い条件）の値で判定**し、ヒープ上限なしの値は参考として記録する。公開後に本番の Node が実際に使うヒープ上限（`heap_size_limit`）を確かめる（§7.3）。**最終判断は本番メトリクス（7日間 OOMKilled なし）** |
| D-3 | 5,937語の版のコミット | **`08dd7e0`**（PR #295 のマージコミット）に訂正する。それまで書いていた `d871971` は 5,337語 |

段階1の本番配備（§1.5）と実装レビュー（[実装レビュー_本番APIのメモリ不足OOMKilled対策_段階1_2026-12-13.md](実装レビュー_本番APIのメモリ不足OOMKilled対策_段階1_2026-12-13.md)）を受けて、段階2の開始にあたり次を決めた（2026-12-13）。段階2の設計内容（§4.2）は変えない。

| ID | 論点 | 決定内容 |
| --- | --- | --- |
| D-5 | プラン増強（4b） | **無料プランのまま運用し、4b は候補から外す**（利用者決定）。§7.5 の費用確認は廃止。基準未達・緊急時の選択肢は 4a・件数抑制・revert |
| D-6 | 段階1の本番で定常メモリが上がったこと（約450 → 約465〜488 MiB）への対応 | 原因は未検証の推定（起動時の `contentDigest` によるピークでヒープが返らない可能性）。段階2の受入・測定に「起動時のピーク RSS（起動直後の maxRSS と GC なしの RSS）が段階1の版より下がること」と「公開後の本番 pod の定常メモリが段階1の配備前（約450 MiB）を下回ること」を加える（§7.2 手順4a・§7.3・§8.2） |
| D-7 | 本番の `heap_size_limit` が想定と違う場合（実装レビュー m-3・N-2） | 256 MiB 未満または 288 MiB 超なら、その値で測り直して以後の判定に使う。Docker で推定するときは `--memory=512000000b` を使う（§7.3） |

新しい未確定事項はない。段階2b を行うことになった場合と、§8.4 未達で 4a / 件数抑制を選ぶ場合は、そのときに本設計書へ追記して利用者の判断を得る。

### 9.1 段階2b・2c の確定事項（2026-12-13 追記。利用者が推奨案で確定、設計レビュー待ち）

段階2の本番値（§1.6）で U-3 の条件を満たしたため、段階2b の詳細（管理画面の原文数は生成値で保つ。§4.6.3）を追記した。利用者の指示で段階2c（§4.5）も追加した。次の U-9〜U-15 は、2026-12-13 に利用者がすべて推奨案で確定した（「推奨案でレビューへ」）。確定した案は「決定」の列の太字。

| ID | 論点 | 選択肢 | 決定 |
| --- | --- | --- | --- |
| U-9 | 段階2b・2c と段階3のまとめ方・順番 | (a) 2c＋2b を1つの PR（PR 3）、段階3を PR 4 / (b) 2c・2b・3 をそれぞれ別 PR / (c) 予定どおり段階3を先にし、その後に 2c・2b | **(a)**。2c と 2b はどちらも `build-api.mjs` が中心で、ローカル測定は版を分けて（J・L）効果を分けられる。削減の大きい2つを先に入れる。段階3は 2b の後だと共有する索引が小さくなり効果は縮むが、挙動不変で小さいので予定どおり行う |
| U-10 | 次の PR をマージしてよい時期 | (a) 前の段階の公開から7日間の確認が終わってから / (b) 24時間 OOMKilled・再起動が無く、30分以上たった後の定常メモリを記録したら（7日間の確認は並行して続ける） | **(b)**。メモリはどの段階でも下がる方向で、7日ずつ待つと再投入の判断が数週間遅れる。悪化したときは §3.4（N-3）のとおり利用者が判断する |
| U-11 | 段階2以降のピークの基準（段階2の実装レビュー m-2） | (a) 待機時＋64 MiB（段階1の基準）を段階2以降にも使う / (b) 一巡後のピーク RSS（`--max-old-space-size=256`）の絶対値が前の版以下。増分とピーク時点の heapUsed は記録だけ | **(b)**。本番の制約はピークの絶対値で決まる。待機時が下がると増分は大きく見えやすい（段階2で F ＋82.2・G ＋91.1 MiB、絶対値は下がった）。§8.3・§8.5 に (b) で書いた |
| U-12 | `build-api.mjs` の「直接実行したときだけビルドする」判定の恒久策（段階2の実装レビュー m-1。判定が偽だと bundle を作らずに成功扱いになる） | (a) 運用（ビルドログの確認）だけ / (b) PR 3 で、`package.json` の呼び出しを `node scripts/build-api.mjs --run` にし、引数 `--run` があるときだけビルドする（vitest からの import では付かない） / (c) `realpathSync` と、Windows では大文字小文字を無視した比較に直す | **(b)**。判定が単純で、パスの表記に左右されない。段階2c でこのファイルを変えるので同じ PR に入れる。あわせて、§8.5 のビルドログの確認は続ける |
| U-13 | 本番の `heap_size_limit` と比べる値（D-7。実装ログ Phase 82 の残課題(5)：`heap_size_limit` は young 世代を含み、ローカルの Node 22 で `--max-old-space-size=256` を付けても 304 MiB になる） | (a) D-7 のまま（256 MiB と比べる） / (b) 本番で確かめた `heap_size_limit` と同じ値になる `--max-old-space-size` をローカルで探し、その値で判定する（256 を付けたときの 304 MiB と ±32 MiB 以内なら 256 のままでよい） | **(b)**。比べる量をそろえる。確かめる手段は §7.3 のまま。§7.3 の「大きく違う」の判定はこれに改めた |
| U-14 | 手順書の更新 | (a) 更新しない（手順は変わらない） / (b) `content/glossary/README.md` に「生成物は API bundle に入らず、検査は `content:check`」の1行を足す | **(b)**。API のコードから生成物を使おうとする変更を防ぐ。`common-rules-and-matrix.md` は変えない見込み（§6 末尾） |
| U-15 | データを JSON にして `JSON.parse` で読む案（§3.5） | (a) 今回採る / (b) 今回は採らず、2b・2c・3の後も §8.4 に届かないとき、4a・件数抑制と並ぶ候補として効果の測定から判断する | **(b)**。影響範囲が大きく、効果が未測定。2b・2c で本番の待機時は約317〜357 MiB の見込み（§8.4） |

---

## 変更履歴

| 日付 | 内容 |
| --- | --- |
| 2026-12-13 | 新規作成（ドラフト）。本番の OOMKilled（PR #295 デプロイ時と現行版）とローカル実測をもとに、段階1（索引のメモ化）・段階2（用語集翻訳生成物を API bundle から外し、`contentRevision` はビルド前に計算した値を使う）を対象とし、段階3以降を比較した。 |
| 2026-12-13 | 利用者が U-1〜U-8 を推奨案で確定。§9 を「確定事項」に改め、ステータスを「設計レビュー待ち」に変更。段階3（旧形式テキスト索引の共有）を対象に加え、詳細仕様（§4.3、新規 `server/content/canonicalLegacyTexts.ts`）・実装順（§6）・測定ビルド H/I（§7.2）・受入（§8.3）を追加。段階2b は段階2の測定で基準未達のときだけ、4a/4b/件数抑制は段階1〜3で未達のときに改めて判断とした（§3.3）。Node 22 の用意方法（§7.2 手順0）と 4b 費用の事前確認手順（§7.5）を追加。再投入の判断基準を §8.4 へ移し、段階1〜3後の値（I − H）で判断するよう改めた。旧設計書の U-6 を「P2P3 の U-6」と表記して本書の U-6 と区別した。 |
| 2026-12-13 | **設計レビュー ラウンド1 指摘反映**（[設計レビュー](設計レビュー_本番APIのメモリ不足OOMKilled対策_2026-12-13.md)、REQUEST_CHANGES。利用者の判断で全件反映）。M-1: 段階1は manifest と公開原文数だけを保持し、索引本体は捨てる方式に変更（§3.1・§3.2・§3.4・§4.1.1・§4.1.2）。待機時の非悪化基準（D・E の heapUsed が B・C＋4 MiB 以下、RSS が＋8 MiB 以下）を §8.1 に追加。M-2: `generatedManifestText()` と `check` の値の出どころを `computeContentRevision()` に固定し、`check` は生成ファイルを先に照合して `content:generate` を案内する。vitest に `computeContentRevision() === CONTENT_REVISION` を追加（§4.2.3・§4.2.5・§8.2）。m-1: 対象を固定一覧ではなくパターン（`/` に正規化・大文字小文字を区別）で決め、`build.resolve()` で解決後のパスを判定する。検査を「inputs にパターン一致が無い」「置き換えた集合とディスク上の集合が一致」「対象外を置き換えていない」の3つにした（§4.2.1・§4.2.2）。m-2: テストを vitest（`server/buildApi.test.ts` が `scripts/build-api.mjs` の export を import）で走らせ、workflow は変えない。照合は純粋関数にしてテストする（§4.2.5）。m-3: bundle の応答比較を、カタログに載っている全キャラの参照応答（3ゲーム全件）に広げ、UID 照会は対象外と明記（§5）。m-4: 起動時の呼び出しを `contentManifest()` に替え、manifest と原文数を受け付け前に作る（§4.1.3・§8.1）。m-5: 段階2の実装順を 5a → 6 → `content:generate` → 5b に改め、手順書（`common-rules-and-matrix.md`・`content/glossary/README.md`）の更新と `check-skill-drift` の実行を必須にした（§6）。m-6: 段階3のテストを「`canonicalTranslations` を import しているのは `canonicalLegacyTexts.ts` だけ」に変更し、別名 import の箇所も対象外であることを追記（§4.3.1・§4.3.4・§8.3）。N-1: 数える対象は `index.sources` の Map の値だと明記（§4.1.1）。N-2: 測定ビルド D〜I の作り方を記録すること、本番値とローカル差を足す見積もりの性質、Linux の値を優先することを追記（§7.2・§8.4）。N-3: 公開後に悪化したときの緊急策の判断者を利用者と定め、手順を §3.4・§7.5 に追記。N-4: 段階3で `guideMetadata.ts` の検査の順序が変わることを追記（§4.3.2）。§9 に R1-M-1・R1-N-3 の決定を追加。ステータスを「承認済み（2026-12-13 利用者承認、段階1から実装）」に変更。 |
| 2026-12-13 | 段階1の実測（実装ログ Phase 81）を受けた利用者決定 D-1〜D-3 を反映。D-1: §8.1 の起動直後の最初の応答の基準を「manifest を作り直していないこと（目安 50 ms 以下）」に改訂（2回目以降の 20 ms は不変）。D-2: ピーク基準（待機時＋64 MiB）の判定を `--max-old-space-size=256` の値で行い、ヒープ上限なしは参考記録とした（§7.2 手順7・§8.1）。§7.3 と §8.1 に本番の `heap_size_limit` の確認（Northflank のシェル、代替としてローカル Docker の 512 MB 制限、さらに代替として後続 PR での起動時ログ）を追加し、各段階の最終判断を本番メトリクス（7日間 OOMKilled なし）と明記。§8.2〜§8.4 はピーク基準を参照していないため変更なし。D-3: 5,937語の版のコミットを `d871971` から `08dd7e0` に訂正（前提コミット欄・§7.2）。§9 に D-1〜D-3 を追加し、U-6 の行に改訂の注記を付けた。 |
| 2026-12-13 | 段階2の開始にあたり追記（段階2の設計内容は不変）。§1.5 に段階1の本番結果（PR #298・`ca1a6cf` 配備後の新 pod 約465〜488 MiB、配備前約450 MiB より高い、原因は未検証の推定）を追加。D-5: 無料プランのまま運用し 4b を候補から外した（§2.1・§3.2・§3.3・§3.4・§7.5〔廃止〕・§8.1・§8.4・§9 U-5／R1-N-3 の注記）。D-6: 段階2の受入に起動時のピーク RSS（§7.2 手順4a）と本番 pod の定常メモリ（§7.3・§8.2）の基準を追加。D-7: 実装レビュー m-3（`heap_size_limit` が 256 MiB 未満または 288 MiB 超ならその値で測り直して判定に使う）と N-2（Docker の推定は `--memory=512000000b`）を §7.3 に反映。§9 に D-5〜D-7 を追加。 |
| 2026-12-13 | **段階2b・2c を追記（設計レビュー待ち。利用者の指示）**。§1.6 に段階2の本番結果（PR #299・`26f0f0c`、約397〜411 MiB、OOMKilled なし、§8.4 の 387 MiB には未達）と追加調査（bundle のソース文字列 52.1 MiB が2バイト形式で常駐、非 ASCII 976 文字は正規表現4か所とコメント、esbuild 0.25.12 は `charset: "ascii"` を明示しても同じ、実験①②の効果）を追加。段階2c（`build-api.mjs` で出力の非 ASCII を `\uXXXX` に置き換え、`\` ＋非 ASCII と U+2028/2029 はビルド失敗、非 ASCII を含むタグ付きテンプレートは vitest のソース検査で禁止、`node --check`。§4.5）と、段階2b（U-3 の条件成立。plugin を置き換え規則の一覧に広げて `content/ja/glossary/*` を空にし、入力 `content/glossary/*` が inputs にあることも検査、`PUBLIC_SOURCE_COUNT` を `contentRevision.generated.ts` に生成して管理画面の値を保つ、manifest の `activeSections` の差は応答に出ないことをテストで固定、`term.*` 非参照の確認は静的テスト・起動・全キャラ応答の一致。§4.6）を追加。§2.1・§3.1・§3.3・§3.4・§3.5（方式の比較、JSON.parse 案は今回採らない）・§4.4・§5・§6（PR 3 を段階2c・2b、段階3を PR 4 に、手順書）・§7.2（測定版 J〜M、H・I の定義の改訂、ピーク時点の heapUsed）・§8.3・§8.4・§8.5（新設）を更新。§9.1 に U-9〜U-15（まとめ方、次の PR の時期、ピーク基準〔段階2の実装レビュー m-2〕、直接実行の判定〔同 m-1〕、`heap_size_limit` の比較値〔Phase 82 残課題(5)〕、README、JSON.parse 案）を推奨案付きで追加。承認済みの段階1・2・3の仕様は変えていない。 |
| 2026-12-13 | 利用者が §9.1 の U-9〜U-15 をすべて推奨案で確定（「推奨案でレビューへ」）。§9.1 を確定事項に改め（列名「推奨」→「決定」）、本文の表記を確定に合わせた（§3.1 の7、§3.5、§6 の PR 3・PR 4 の着手条件〔U-10：前の段階の公開から24時間 OOMKilled・再起動なし、定常メモリを記録した後。7日間の確認は並行〕・3-1〔U-12：`--run` 引数〕・README〔U-14〕、§7.2 の H・I〔U-9〕、§7.3〔U-13：本番の `heap_size_limit` と同じ値になる `--max-old-space-size` で判定〕、§8.3・§8.4・§8.5〔U-11・U-15〕）。ステータスは追記分について設計レビュー待ちのまま。 |
| 2026-12-13 | **段階2b・2c の設計レビュー（APPROVE、[設計レビュー](設計レビュー_本番APIのメモリ不足OOMKilled対策_段階2b・2c_2026-12-13.md)）の指摘を全件反映**（利用者の指示「反映して実装へ」）。m-1: タグ付きテンプレートのソース検査の範囲に `drizzle/` とリポジトリ直下の `*.ts`・`*.tsx`・`*.mts` を加えた（§4.5.4）。m-2: manifest の前提のテストを「`server/` で `contentManifest()` の後に続くのは `.contentRevision` か `.readyLanguages` だけ」に改めた（§4.6.6）。m-3: 段階2の本番値を実装ログ Phase 82 の値（約390〜430 MiB、08:52 UTC に 397 MiB）にそろえ、§8.5 の判定を「定常メモリの最大が 397 MiB を下回る」の1つにした。§8.4 と U-15 の見込みを約317〜357 MiB に直した。m-4: `--run` なしで直接実行したら終了コード1にし（§6 の 3-1）、`northflank-production.md` と測定手順の呼び出しを `--run` 付きにする（3-9・§7.2 手順2）、§8.5 に確認を追加。N-1: 一時ファイルに書いて `node --check` 後に名前を変える（§4.5.1）。N-2: 正規表現をリテラルとしても評価して比べ、`v` フラグの例を足した（§4.5.4）。N-3: `server/` で `term.` を含むのは `glossary.ts` だけ、の静的確認を足した（§4.6.5）。N-4: 3-2 の後でコミットを分け、K・M は `content:generate` を実行して値を記録する（§6・§7.2）。ステータスを「承認済み（2026-12-13 利用者承認、段階2b・2c から実装）」に変更。 |
| 2026-12-15 | 利用者判断でメモリ軽量化を完了として締めた。本番（revision `f17173a`）のメモリは 300.35 MiB（上限 488.28 MiB に対して 61.51%）、直近24時間の平均 299.79 MiB・最大 407.63 MiB、再起動・OOMKilled なし。段階3（PR 4）は実施せず終了し、本番の `heap_size_limit` 確認（U-13）と Linux（Docker）での測定も実施しない。詳細は [実装ログ.md](実装ログ.md) Phase 83 の「完了の締め（2026-12-15）」。 |
