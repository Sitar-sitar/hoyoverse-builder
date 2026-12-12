# 設計レビュー: 本番APIのメモリ不足（OOMKilled）対策

- 作成日: 2026-12-13
- 対象アプリ: hoyoverse-builder
- 種別: 設計レビュー（ラウンド 1/3）
- 前提コミット: `67512e6`（ブランチ `docs/oom-memory-design-20261213`。設計書の前提は `bb26886`）
- ステータス: レビュー完了・**REQUEST_CHANGES**（差し戻し先 architect）
- 関連: レビュー対象 [修正設計書_本番APIのメモリ不足OOMKilled対策_2026-12-13.md](修正設計書_本番APIのメモリ不足OOMKilled対策_2026-12-13.md)
- 方法: 実装コンテキストとは別に、設計書の記述を次の実物と突き合わせた。
  - `server/content/repository.ts`・`catalog.ts`・`coverage.ts`・`legacyTexts.ts`・`presentation.ts`・`glossary.ts`、`server/languageSettings.ts`、`server/routers.ts`（`publicGlossary`）、`server/_core/index.ts`（起動時検査）、`server/db.ts`（`getDisplaySettingRows`）
  - `contentRepository(` / `contentManifest(` / `createLegacyTexts(`（別名 import を含む）/ `canonicalTranslations` / `term.` の全リポジトリ grep
  - `scripts/content/commands.ts`・`catalogIndex.ts`・`releaseManifest.ts`・`improvementBacklog.ts`、`scripts/monitor-production.mjs`
  - `package.json`、`Dockerfile.northflank`、`.dockerignore`、`vitest.config.ts`、`.github/workflows/validate-api.yml`・`deploy-pages.yml`
  - `content/catalog.ts` の用語集翻訳 import（8件）と `content/translations/{en,zh-CN}/` のファイル名
  - AGENTS.md §3、`.agents/skills/hoyoverse-character-update/references/common-rules-and-matrix.md`
- 補助測定（読み取りのみ・コミットなし）: 作業用一時ディレクトリのスクリプトで `node --expose-gc --import tsx`（Node 24、5,337語）を使い、`contentRepository()` の結果を捨てた場合と保持した場合の GC 後メモリを比べた（M-1 の根拠）。

---

## 0. 結論

**判定: REQUEST_CHANGES（Blocker 0 / Major 2 / Minor 6 / Nit 4）。差し戻し先は architect。**

方針（段階1 メモ化 → 段階2 用語集翻訳を bundle から外し `contentRevision` は生成値 → 段階3 旧形式テキスト索引の共有）は妥当で、主因の特定も現行コードと一致する。呼び出し元の表（§1.3）に漏れはなく、用語集翻訳 records を API が実行時に読む経路も見つからなかった。`release.json` の生成（tsx・全データ）と Docker ビルド内の `content:check` によって、古い生成値のまま配備される経路も無い。

ただし次の2点は設計書の改訂が要る。

- **M-1**: 段階1は索引全体を常駐させるので、待機時のメモリが増える（実測 heapUsed で約 +16 MiB）。設計書はこの増加を評価しておらず、受入基準にも待機時が悪化しないことの確認が無い。
- **M-2**: 段階2で `generatedManifestText()` が `contentManifest()` 経由で**読み込み時点の古い `CONTENT_REVISION`** を使い続けると、`content:generate` を1回実行しただけでは client manifest が古いまま残る。その結果、続く `content:check` が失敗する。「データ更新の手順は今と同じ」（§4.2.3）を成り立たせるには、生成元の関数を仕様で決める必要がある。

---

## 1. 設計書突合表

| 設計書節 | 突合先（実物） | 結果 |
| --- | --- | --- |
| §1.3 主因（毎回作り直し） | `server/content/repository.ts:32-51` にキャッシュは無い。`contentManifest()` が毎回 `contentDigest(index.catalog)` を計算している | OK |
| §1.3 呼び出し元表 | grep の結果、API 実行時の呼び出し元は `_core/index.ts:86`、`languageSettings.ts:15/30/40`、`routers.ts:81`、`presentation.ts:28` だけ。スクリプトは `commands.ts`、`improvementBacklog.ts`、`releaseManifest.ts`、`auditLegacyUi.ts` | OK（漏れなし） |
| §1.3 `languages.settings` は全ページで呼ばれる | `PublishedLanguageProvider.tsx:7-8`（`staleTime: 0`） | OK |
| §1.3-2 4モジュールが読み込み時に索引を作る | `guides.ts:10`、`teams.ts:10`、`constellations.ts:9`、`guideMetadata.ts:17`。引数はどれも canonical | OK |
| §1.4 用語集翻訳は実行時に使われない | `term.` を参照しているのは用語集のデータ・`server/content/glossary.ts`・テストだけ。`localized()` / `triple()` が `term.*` を引く箇所は無い | OK |
| §1.4 / §4.2.4 翻訳を外しても issue にならない | `catalog.ts:66-70` が見るのは「原文の無い翻訳」だけ | OK |
| §4.1.2 `sourceCount` の同値性 | `coverage.ts:50,64` は `index.sources.values()` を audience で絞った件数 | OK（Nit N-1） |
| §4.1.3 テストへの影響 | vitest はテストファイル単位で分離される（`vitest.config.ts` に既定値の変更なし）。`catalogAcceptance.test.ts` は読み取りとスプレッドだけで、戻り値を書き換えない（`JSON.stringify` での不変確認もある）。`glossaryRouter.test.ts` の `vi.mock` は `assertGlossaryValid` の入力に効くだけ | OK |
| §3.4 日付に依存する検査が起動時だけになる | `glossary.ts:159` は「未来の日付」だけを検査し、時間が経つと解消する方向にしか変わらない。起動後に新たに失敗が生じることはない | OK |
| §4.2.1 対象8ファイル | `content/catalog.ts` の `en/zh 107〜110`。`ui_components_SiteHeader_glossary1`・`ui_pages_Glossary` は先頭一致の対象外 | OK（Minor m-1） |
| §4.2.1 Dockerfile・workflow は変えない | `Dockerfile.northflank` の `RUN pnpm build:api` が `content:check` を先に実行する。`.dockerignore` は `scripts/` を除外していない | OK（Minor m-2 は workflow と矛盾する可能性） |
| §4.2.3 古い生成値は配備されない | Northflank の Docker ビルド・`validate-api.yml:42`・`deploy-pages.yml:49` がすべて `content:check` を先に実行する | OK（ただし M-2） |
| §4.2.3 `release.json` の値が変わらない | `releaseManifest.ts` は tsx（全データ）で動き、`contentManifest().contentRevision` は生成値になる。`catalogDigest`・`referenceDigest` は `characterReference*` の応答から作られ、用語集翻訳に依存しない | OK |
| §4.2.3 `monitor-production.mjs` | descriptor の値と API 応答のダイジェストを比べている（`monitor-production.mjs:151-162`） | OK |
| §4.3.1 その他の `createLegacyTexts` | 列挙は別名 import（`buildAdvisor.ts`・`enkaFallback.ts`・`gameProviders.ts` の `createXxxTexts`）を落としている。ただし、どれも小さな原文か `{}` を渡しているだけなので、結論は変わらない | 要修正（Minor m-6） |
| §7.2 Node 22 の版 | `Dockerfile.northflank:1` は `node:22.24.0-bookworm-slim@sha256:…` | OK |

---

## 2. 指摘

### M-1（Major）段階1で索引全体が常駐し、待機時のメモリが増える。評価と受入基準が無い

- **該当箇所**: 設計書 §3.1-1、§4.1.1、§8.1。`server/_core/index.ts:86`（今は起動時の `contentRepository()` の戻り値を捨てている）
- **事実**: 今は起動時の検査結果も、各要求で作った索引も GC で回収される。段階1では `cachedRepository` が zod parse 済みのカタログ全体（全原文・全翻訳のオブジェクトのコピー、`sources` の Map、`resolve` のクロージャ）を常に持ち続ける。補助測定（Node 24・tsx・5,337語）では、GC 後の heapUsed が捨てた場合の 152 MiB から保持した場合の 168 MiB に増え（約 +16 MiB）、RSS も約 +13 MiB だった。本番の待機時はすでに 410〜480 MiB で、§8.4 の目標 387 MiB を超えている。そのため、この増加は無視できない。§8.1 の「ピーク ≤ 待機時＋64 MiB」は待機時を基準にした相対値なので、待機時が上がっても見かけ上は通ってしまう。§3.2 でも、メモ化がピークを下げる一方で常駐量を増やすというトレードオフに触れていない。
- **推奨対応（設計書改訂）**: 次のどちらかを選び、§3.2・§3.4・§8.1 に書く。
  1. **（推奨）小さな派生値だけをキャッシュする**: `contentManifest()` の結果（数 KB）と、`adminSettings` 用の公開原文数（数値1つ）だけをモジュール変数に入れる。起動時の検査は今までどおり `buildContentRepository()` の結果を捨てる。スクリプト向けの `contentRepository()` のメモ化は任意とする。これなら常駐は増えず、ピーク対策の効果は同じになる。
  2. 索引全体をキャッシュするなら、§8.1 に「D の待機時 RSS・heapUsed が B から何 MiB 以内」という非悪化の基準を加え、増加分を §8.4 の見込みに含める。

### M-2（Major）段階2で `content:generate` が古い `CONTENT_REVISION` を client manifest へ書くおそれがある

- **該当箇所**: 設計書 §4.2.3（`generate` / `check` / `contentManifest()`）、§6 の 5・6。`scripts/content/commands.ts:18-25,66-78`
- **事実**: client manifest の本文は `generatedManifestText()` が作り、その中で `contentManifest().contentRevision` を使っている。段階2では `contentManifest().contentRevision` が、生成ファイルを **ES module として読み込んだ時点の値**（`CONTENT_REVISION`）を返す。そのため、同じプロセスの中で `generate` が `contentRevision.generated.ts` を書き換えても、`generatedManifestText()` は古い値のまま client manifest を書く。続けて別プロセスで `content:check` を実行すると、新しい生成値と古い client manifest が一致せず `Content manifest differs` で失敗する。もう一度 `generate` を実行するまで直らない。設計書は「`generate` が両方へ `computeContentRevision()` を書く」「クライアント manifest の照合は今のまま」と書いているが、`generatedManifestText()` がどちらの値を使うかを決めていない。スキル手順（`common-rules-and-matrix.md` の C・D 列、`implementation-validation.md`）は「`generate` を1回 → `check`」の流れなので、ここで定期的に詰まる。配備前の `content:check` が止めるため、本番への誤配備は起きない。
- **推奨対応（設計書改訂）**:
  - `generatedManifestText()` の `contentRevision` は `computeContentRevision()` から取ると明記する（`check` もこの関数で client manifest を照合するので、全データでの計算値と直接比べることになる）。
  - `check` は先に `contentRevision.generated.ts` と `computeContentRevision()` を照合し、エラー文で「`content:generate` を実行」と案内する。
  - vitest（`server/content/repository.test.ts`）に `computeContentRevision() === CONTENT_REVISION` を加え、`pnpm test` でも古い生成値に気づけるようにする。段階1で追加する「`contentManifest().contentRevision` と client manifest の一致」のテストは、段階2の後は生成値どうしの比較になって意味が薄れるので、この形に置き換える。

### m-1（Minor）metafile 検査が固定の一覧に頼っており、「増えた」ときに気づけない。パスの扱いも未定義

- **該当箇所**: 設計書 §4.2.1・§4.2.2
- **事実**: 検査は「8ファイルが含まれない」「置き換えがちょうど8件」の2つだけで、どちらも固定の一覧を前提にしている。用語集のゲームが増えて `glossary_<新>.ts` ができても、置き換えは8件のまま検査を通り、新しいファイルは黙って bundle に入る。§4.2.2 の「増えたりしたのに気づかずに通らない」は「増えた」場合には成り立たない。さらに、`onResolve` に渡されるのは解決前の指定子（`./translations/en/glossary_hsr`）なので、「解決後のパス」で判定するには `build.resolve` を使うか、importer と指定子を組み合わせて判定する必要がある。ローカル測定は Windows で行うので、`\` 区切りへの対応も要る。`ui_pages_Glossary` を誤って対象にしないよう、大文字小文字を区別することも明記されていない。
- **推奨対応（設計書改訂）**: 検査に「metafile の `inputs` に `content/translations/(en|zh-CN)/glossary_[^/\\]+\.ts` に当たるパスが1つも無い」というパターンでの判定を加える。置き換え件数は、ディスク上でそのパターンに当たるファイル数と一致することを確認する。判定はパス区切りを `/` にそろえてから、大文字小文字を区別して行うと書く。

### m-2（Minor）§6 の 9 のテストの置き場所と実行方法が未定義。CI で実行されない可能性がある

- **該当箇所**: 設計書 §6 の 9、§4.2.1（「`.github/workflows/*.yml` は変えない」）、§8.2 の3項目め
- **事実**: vitest の `include` は `server/**` と `client/src/**` だけ。`validate-api.yml:45,48` の `node --test` は、ファイルを個別に列挙している。`scripts/build-api.test.mjs` のような新しいテストを作っても、workflow を変えなければ CI では走らない。一方で、workflow は変えないと書いてある。「`content:check` が不一致で失敗する」テストについても、ファイルを書き換えずに試す方法（判定を純粋関数に切り出すかどうか）が決まっていない。
- **推奨対応（設計書改訂）**: テストファイルのパスと実行方法を決める。例として、判定関数を `scripts/build-api.mjs` から export して `server/` 配下の vitest から import する方法、あるいは `validate-api.yml` の `node --test` に追加する方法がある。後者の場合は §4.2.1 を直し、AGENTS.md §3 に従って `implementation-validation.md` の見直しも対象に加える。`check` の照合は、文字列を受け取る純粋関数にしてテストする。

### m-3（Minor）bundle の応答比較の範囲が狭く、「照会」の意味もあいまい

- **該当箇所**: 設計書 §5 の4項目め、§8.3
- **事実**: 段階2の主なリスクは、tsx と bundle でカタログの中身が違うことにある。具体的には、API bundle だけで `localized()` / `triple()` が用語集の ID を引いて `Legacy translation missing` を投げる場合だ（`legacyTexts.ts`）。今のところ grep では該当が無い。しかし比較対象は、カタログ・各ゲームの probe（descriptor と同じ、各ゲーム先頭の1キャラ）・用語集・更新履歴だけで、PT（`teams.ts`）・凸（`constellations.ts`）の大半のキャラを通らない。また「照会3ゲーム」は、外部 API が要る UID 照会とも読める。
- **推奨対応（設計書改訂）**: 応答比較の対象を「カタログに載っている全キャラの参照応答（3ゲーム全件）」に広げる（ローカルなら数百件で済む）。「照会」は参照（`characterReference`）の応答で、UID 照会は対象外だと明記する。

### m-4（Minor）段階1で最初の `contentManifest()` 計算が最初の要求に残る

- **該当箇所**: 設計書 §4.1.1、§7.2 の手順5〜7、§8.1
- **事実**: 起動時に呼ぶのは `contentRepository()` だけなので、`contentDigest`（カタログ全体の `JSON.stringify` と SHA-256。補助測定で約 350 ms）は、デプロイ後の最初の `languages.settings` の要求で走る。この一時的なピークは「待機時」（起動から30秒後）の測定に入らず、「一巡」の側に入る。
- **推奨対応（設計書改訂）**: 起動時の呼び出しを `contentManifest()`（中で索引の検査も行う）に替え、受け付け前に計算を済ませると書く。M-1 で推奨案を採るなら、ここで manifest と公開原文数をまとめて作る。段階2の後は生成値を使うので、この論点は消える。

### m-5（Minor）段階2の実装順で、生成ファイルを手書きすることになる。手順書の更新は「確認」でなく必須

- **該当箇所**: 設計書 §6 の 4〜6、§6「文書」
- **事実**: 4（生成ファイルを新規作成）が6（生成器の追加）より先にあるので、最初の値を手で写すことになる。また、`common-rules-and-matrix.md:41` は `content:generate` が書くファイルを列挙している。生成ファイルが増えれば、この表の更新は必ず要る（要否の確認では済まない）。
- **推奨対応（設計書改訂）**: 順序を「5a: `computeContentRevision()` の export だけ → 6: `generate` / `check` → `content:generate` を実行して4を生成 → 5b: `contentManifest()` が生成値を返す」に改める。`common-rules-and-matrix.md` の生成物の列（と、必要なら `content/glossary/README.md`）の更新は確定事項にし、`check-skill-drift` の実行を必須にする。

### m-6（Minor）段階3の静的テストが別名 import と複数行の呼び出しを見落とす

- **該当箇所**: 設計書 §4.3.1、§4.3.4
- **事実**: `server/` には `createLegacyTexts as createGuideTemplateTexts` のような別名 import が多数ある（`buildAdvisor.ts:4-23`、`enkaFallback.ts:2-7`、`gameProviders.ts:5-22`）。canonical の4か所はどれも複数行で書かれている。「`createLegacyTexts(` に `canonicalSources` を渡している箇所」を文字列で探す方法では、別名経由の呼び出しや改行を挟んだ呼び出しを取りこぼすか、誤って検出する。
- **推奨対応（設計書改訂）**: テストの判定を「`server/` 配下（テスト以外）で `canonicalTranslations` を import しているのは `canonicalLegacyTexts.ts` だけ」に替える。`canonicalTranslations` を参照するのは今は4モジュールだけなので、こちらの方が単純で確実に判定できる。§4.3.1 の「他の呼び出し」には、別名 import の箇所も小さな入力だけを渡していると1行補う。

### N-1（Nit）`adminSettings` で数える対象の書き方

- **該当箇所**: 設計書 §4.1.2
- **事実・推奨**: 「`contentRepository().sources`」は Map（`index.sources.values()`）を指す。`catalog.sources`（配列）ではないことを明記すると、`reportCoverage` との同値性が読み取りやすい。

### N-2（Nit）測定ビルド D〜I の作り方と、本番値との対応

- **該当箇所**: 設計書 §7.2 の手順1、§8.4
- **事実・推奨**: E・G・I は `d871971` に段階の差分を重ねたものになるので、作り方（作業ツリーと適用したコミット）を記録することを書いておくと、測定を再現できる。§8.4 では、ローカルの GC 後の差（I − H）を、本番メトリクスの7日間の最大値に足している。性質の違う値を足していることを注記し、Docker が使えるなら Linux での I − H を優先すると書くとよい。

### N-3（Nit）ロールバック先も OOM が起きやすい状態

- **該当箇所**: 設計書 §3.4
- **事実・推奨**: revert で戻る先（`bb26886` 相当）でも OOMKilled が起きている。段階1の公開後に悪化した場合の緊急策（4b の一時適用など）を、誰の判断でどこまで行えるか、§7.5 の費用確認とあわせて一文で決めておくとよい。

### N-4（Nit）段階3で起動時の検査の順序がわずかに変わる

- **該当箇所**: 設計書 §4.3.2
- **事実・推奨**: `guideMetadata.ts` は今、`validateGuideMetadata()` を `createLegacyTexts` より先に実行している。共有モジュールにすると、import の巻き上げによって `createLegacyTexts` が先に評価される。両方が壊れている場合に、先に出るエラーが変わるだけで、挙動上の問題は無い。認識として一文書いておけば足りる。

---

## 3. 確認した観点（問題なし）

- **生成値が古いまま配備される経路**: Northflank の Docker ビルド（`RUN pnpm build:api` → `content:check`）、`validate-api.yml`、`deploy-pages.yml` のすべてで `content:check` が bundle の作成より先に走る。M-2 の不整合も配備前に止まる。
- **`release.json` と公開後検査の整合**: descriptor は tsx（全データ）で作られる。`contentRevision` は生成値、`catalogDigest`・`referenceDigest` は用語集翻訳に依存しない参照応答から作られる。API bundle の応答とも一致する見込みで、m-3 の比較で確かめられる。
- **client manifest とクライアントの版照合**: 値の定義は変わらず、Pages と API は同じコミットから作られる。
- **メモ化とテスト**: 戻り値を書き換えるテスト・スクリプトは見当たらない。vitest はファイル単位で分離されるため、キャッシュがファイルをまたいで残ることはない。
- **段階3の挙動不変**: `createLegacyTexts` の状態は、移行専用のキャプチャ（モジュール変数）だけで、インスタンスを共有しても結果は変わらない。
- **測定の Node 版**: 手順0の 22.24.0 は Dockerfile のベースイメージと一致する。
- **ロールバック**: 各段階とも revert だけで戻せる。段階2を revert しても `contentRevision` の値は変わらない。

---

## 4. 差し戻し後に architect へ求める改訂（まとめ）

1. M-1: 段階1でキャッシュする対象を決める（推奨は小さな派生値だけ）。そうしない場合は待機時の非悪化基準を §8.1 に加える。
2. M-2: `generatedManifestText()` と `check` の値の出どころを `computeContentRevision()` に固定し、vitest での照合を加える。
3. m-1〜m-6 は、同じ改訂で取り込むことを推奨する（どれも設計書の記述を直せば済む）。
4. 改訂したら §変更履歴に反映を記録し、人間の再承認の後、ラウンド 2 のレビューへ進む。
