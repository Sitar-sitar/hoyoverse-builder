# 実装レビュー：本番APIのメモリ不足（OOMKilled）対策 段階1

- **対象アプリ**: hoyoverse-builder
- **種別**: 実装レビュー（独立コンテキスト、reviewer）
- **対象**: ブランチ `fix/oom-stage1-manifest-memo-20261213`、差分 `0d2bf7c..6ce7946`（実装 `00607a7`、受入基準改訂 docs `6ce7946`）
- **設計書（正本）**: [修正設計書_本番APIのメモリ不足OOMKilled対策_2026-12-13.md](修正設計書_本番APIのメモリ不足OOMKilled対策_2026-12-13.md)（§4.1・§5・§6 段階1・§7.2・§7.3・§8.1、確定事項 D-1〜D-3）
- **関連**: [実装ログ.md](実装ログ.md) Phase 81 / [設計レビュー_本番APIのメモリ不足OOMKilled対策_2026-12-13.md](設計レビュー_本番APIのメモリ不足OOMKilled対策_2026-12-13.md) / [northflank-production.md](northflank-production.md)
- **ラウンド**: 1/3
- **判定**: **APPROVE**（Blocker 0 / Major 0 / Minor 3 / Nit 2）

---

## 1. 結論

段階1の実装は設計書 §4.1 と一致する。保持するのは `{ manifest, publicSourceCount }` だけで、索引本体はモジュール変数に入らない。起動時は `contentManifest()` を呼ぶ。`adminSettings` の値の数え方は `reportCoverage(index, "public").sourceCount` と同じ条件。例外時に何も保持しないこと、共有参照を書き換える呼び出し元が無いこと、テストファイル間でキャッシュが残らないこと、`content:generate` / `check` と scripts への影響が無いことをコードで確認した。必須の検証コマンドは pass（下記 §4）。

改訂後の §8.1 の基準は、実装ログ Phase 81 の実測（Node 22.24.0）で満たせる。改訂（D-1・D-2）は「悪化しない」の基準を緩めておらず、本番メトリクスでの最終判断と本番の `heap_size_limit` の確認も追加されている。過度に緩めたものではないと判断する。ただし、実装ログが改訂前の基準による判定のまま残っていること、ピークの増分の算出元を表から再現できないこと、ヒープ上限の「大きく違う」の閾値が決まっていないことを、Minor として指摘する。

---

## 2. 設計書突合表

| 設計書節 | 実装ファイル:行 | 検証証拠 | 適合 |
| --- | --- | --- | --- |
| §4.1.1 `contentRepository()` は不変（呼ぶたびに作る） | `server/content/repository.ts:32-43` | 差分なし | OK |
| §4.1.1 `{ manifest, publicSourceCount }` だけを `cachedSnapshot` に保持し、索引は保持しない | `server/content/repository.ts:45-61` | `buildSnapshot()` のローカル変数 `index` は戻り値に含まれない | OK |
| §4.1.1 manifest の値・型は変更前と同じ | `server/content/repository.ts:47-50` | 式は変更前と同じ。実装ログの `releaseDescriptor()` 比較、golden、bundle 応答 SHA-256（B==D、C==E）、新テスト（client `CONTENT_MANIFEST.contentRevision` と一致） | OK |
| §4.1.1 例外時は何も入れずに再スローする | `server/content/repository.ts:57-59` | `??=` は右辺が例外のとき代入しない（言語仕様）。テストはない（Nit N-1） | OK |
| §4.1.1 JSDoc に「書き換えないこと」、凍結しない | `server/content/repository.ts:63` | 記載あり。`as const` のため `readyLanguages` は型の上でも readonly | OK |
| §4.1.1 / N-1 `publicSourceCount()` は `index.sources` の Map の値を audience で絞る | `server/content/repository.ts:52`、`server/content/coverage.ts:50,64` | 条件は同じ | OK |
| §4.1.2 `adminSettings` を `publicSourceCount()` へ、不要な import を外す | `server/languageSettings.ts:5,29` | `reportCoverage` / `contentRepository` の import は削除済み。try/catch の範囲は変わらず、例外時の `INTERNAL_SERVER_ERROR` も同じ | OK |
| §4.1.3 起動時に `contentManifest()` | `server/_core/index.ts:2,86` | 中で `contentRepository()` を呼ぶため、構造の検査は従来どおり受け付け前に走る | OK |
| §4.1.4 リセット関数を作らない、ファイルごとに読み込み直す | `vitest.config.ts`（`isolate` の指定なし＝既定 true） | 既定の分離で、ファイルをまたいでキャッシュは残らない | OK |
| §4.1.4 追加テスト 3 点 | `server/content/repository.test.ts:10-14` | 同一参照・原文数の一致・client revision の一致 | OK |
| §4.1.4 `languageSettings.test.ts` の `unavailableSources` | `server/languageSettings.test.ts:44` | `reportCoverage(contentRepository(), "public").sourceCount` と比較 | OK |
| §5 非破壊（revision・digest・応答本文・golden・管理画面の数・起動時停止・content:*） | 実装ログ Phase 81 の検証表 | reviewer は `content:check` を再実行して pass。公開後検査・本番の表示は未（公開前のため） | OK（公開後の項目は残） |
| §6 段階1の手順 1〜4 の範囲だけ | 差分のファイル一覧 | 段階2・3 のファイル（`scripts/build-api.mjs` 等）は含まれない | OK |
| §8.1 待機時の非悪化 | 実装ログ Phase 81 | D−B: heap +0.3 / RSS +0.5、E−C: heap +0.3 / RSS −0.7（基準 +4 / +8） | OK |
| §8.1 最初の応答（D-1：作り直していない、目安 50 ms） | 同上 | D 24.7 ms、E 24.0 ms（変更前 B 490 ms）。起動時間は B と D で同等 | OK（実装ログの判定表は未更新。m-1） |
| §8.1 2回目以降 20 ms 以下 | 同上 | D 5.6、E 6.4 | OK |
| §8.1 ピーク ≦ 待機時＋64 MiB（D-2：`--max-old-space-size=256` で判定） | 同上 | D ＋59.9、E ＋43.4（ログ記載値）。表からの再計算は D ＋55.8、E ＋42.6。どちらでも基準内 | OK（算出元の記載不足。m-2） |
| §8.1 10並列の最大応答が A を下回る | 同上 | D 19.7、E 19.5（A 1627 ms） | OK |
| §8.1 本番の `heap_size_limit`、本番7日間、4b 費用 | — | 未実施（公開前・公開後の項目） | 残（段階1の公開前後のゲート） |
| D-3 5,937語の版 `08dd7e0` | `git log` | `08dd7e0` は PR #295 のマージコミット（親 `777d757`・`750babf`）。`bb26886..08dd7e0` の server/client/scripts/shared の差分は `client/src/content/manifest.ts`（生成物）と `server/content/history.test.ts` だけ | OK |

### キャッシュによる挙動の変化（確認結果）

- **共有参照の書き換え**: `contentManifest()` の呼び出し元は `server/languageSettings.ts`（`readyLanguages.includes` だけ）、`server/routers.ts:81`・`server/content/presentation.ts:28`・`scripts/content/releaseManifest.ts:39`・`scripts/content/improvementBacklog.ts:63`（`contentRevision` の読み取り）、`scripts/content/commands.ts:20,50`（`JSON.stringify` への読み取り）、テスト。書き換えている箇所は無い。
- **scripts への影響**: scripts はプロセスごとに静的 import したデータを使い、同じプロセス内でコンテンツのモジュールを書き換えてから manifest を作り直す流れは無い（`generate` は書き出すだけで、`check` は別プロセスで実行する）。`contentRepository()` はキャッシュしないため、`check` / `report` / `export` / `ready` の索引も従来どおり毎回作られる。
- **テスト間の汚染**: `repository.test.ts` の中で `contentCommand(["check"])` がキャッシュされた manifest を使うが、データは同じなので結果は変わらない。`glossaryRouter.test.ts` はモック入力で1回作られ、そのファイルの中で使い回される（設計書 §4.1.4 のとおり）。

---

## 3. 指摘一覧

### m-1（Minor）実装ログ Phase 81 が改訂前の基準による判定のまま

- **該当箇所**: `docs/実装ログ.md` Phase 81 の見出し（「受入の一部未達」）、「§8.1 受入の結果」の表（「20 ms 以下」「ヒープ上限なし」の行が**未達**）、「設計書との相違（要 architect 確認）」、締めチェックリストの残課題 (1)・(3)、完了日の注記
- **事実**: `6ce7946` で設計書 §8.1 は D-1・D-2 に改訂され、D-3 で hash も訂正されたが、実装ログは `00607a7` 時点の記述のまま。インデックスは改訂後の状態を書いているため、両者が食い違う。なお、ログには「設計書 §1.2・§7.2 は C を `d871971`」とあるが、§1.2 には `d871971` の記載は無く、実際の訂正箇所は前提コミット欄と §7.2。
- **推奨対応**（実装ログの追記。implementer）: 「§8.1 受入の結果」の下に、改訂後の基準での判定（最初の応答 D 24.7 / E 24.0 ms ≦ 目安 50 ms → 達成、ピークは `--max-old-space-size=256` で D ＋59.9 / E ＋43.4 MiB ≦ 64 → 達成、ヒープ上限なしの値は参考）を追記する。残課題 (1)・(3) を「D-1〜D-3 で解消（`6ce7946`）」に改め、見出しの「受入の一部未達」を「ローカル受入達成、本番確認待ち」などに直す。§1.2 の表記も直す。残る項目は、`heap_size_limit` の確認、4b 費用、本番7日間の監視、Linux での測定（任意）。

### m-2（Minor）ピークの増分（D ＋59.9・E ＋43.4）の算出元を表から再現できない

- **該当箇所**: `docs/実装ログ.md` Phase 81 の測定表と「§8.1 受入の結果」、`docs/設計書インデックス.md` の該当行、設計書 §9 D-1〜D-3 の前文
- **事実**: 表の値から計算すると、D は 323.1 − 267.3 = ＋55.8、E は 320.7 − 278.1 = ＋42.6 で、記載の ＋59.9 / ＋43.4 と合わない。おそらく `--max-old-space-size=256` で起動した回ごとの待機時を基準にした増分の中央値だが、その待機時の値は表に無い。どちらの算出でも基準（＋64）を満たすが、D の余裕は 4〜8 MiB しかない。この値が判定に使われる（D-2）ため、再現できる形で残す必要がある。
- **推奨対応**（実装ログの追記。implementer）: `--max-old-space-size=256` の回の待機時 RSS（GC 後）の中央値と、増分の算出方法（回ごとの差の中央値か、中央値どうしの差か）を表または注記に書く。

### m-3（Minor）`heap_size_limit` が 256 MiB と「大きく違う」場合の閾値と、そのときの判定値が決まっていない

- **該当箇所**: 設計書 §7.2 手順7、§7.3（`heap_size_limit` の確認の最後の項目）、§8.1
- **事実**: D-2 は「256 MiB と大きく違えば、その値でも測って記録する」としているが、「大きく」の幅と、測り直した値を判定に使うのか参考にとどめるのかが書かれていない。また、ローカルの測定は Windows（作業セット）だけで、Linux の値はまだ無い（実装ログに記載あり）。本番の最終判断は7日間の OOMKilled なしと決まっているため、段階1の受入を止める問題ではない。ただ、段階2・3 も同じピーク基準を使うため、先に決めておく必要がある。
- **推奨対応**（設計書の改訂。architect）: 閾値（例: ±32 MiB、または 256 MiB 未満なら必ず）と、「測り直したときはその値で判定し、256 MiB の値は参考にする」のような扱いを §7.3 に1行で足す。

### N-1（Nit）例外時に保持しないことのテストが無い

- **該当箇所**: `server/content/repository.test.ts`
- **事実**: 「例外のときは何も入れず、次の呼び出しで作り直す」は `??=` の言語仕様で保証されるので、現状のコードは正しい。ただ、将来の書き換えで壊れても検出できない。設計書 §4.1.4 もこのテストは求めていない。
- **推奨対応**（任意。コード）: `vi.doMock` と `vi.resetModules()` を使い、1回目は例外、2回目は成功を確かめるテストを、段階2でこのファイルを触るときに足す。不要なら、そのまま見送ってよい。

### N-2（Nit）代替1の Docker のメモリ制限が本番の上限と少し違う

- **該当箇所**: 設計書 §7.3（代替1の `--memory=512m`）
- **事実**: Docker の `512m` は 512 MiB。本番の nf-compute-20 の上限は約 488 MiB（＝512 MB）で、V8 の既定ヒープ上限は制限から決まるため、推定値が少し上振れする可能性がある。
- **推奨対応**（設計書の改訂。architect、任意）: `--memory=512000000b`（または `488m`）にするか、差があることを注記する。

---

## 4. reviewer が再実行した検証

作業ツリーは HEAD `6ce7946` で clean。PC の Node は v24.22.1（Node 22 での測定は再実施していない。長い再測定は不要と判断し、実装ログの数値と表の整合だけを確認した）。

| コマンド | 結果 |
| --- | --- |
| `node node_modules/typescript/bin/tsc --noEmit` | pass |
| `node node_modules/tsx/dist/cli.mjs scripts/content/commands.ts check` | pass（28497 sources, 3920 sections） |
| `node node_modules/vitest/vitest.mjs run --maxWorkers=4`（全件） | 152 ファイル pass・1 skip、1041 テスト pass・3 skip、**1 fail**（`server/dbPool.test.ts` の「接続10本を保持中の11件目…」が 5 秒のタイムアウト。負荷によるもので、変更箇所とは無関係） |
| 同上の単独再実行（`server/dbPool.test.ts`・`server/content/repository.test.ts`・`server/languageSettings.test.ts`・`server/glossaryRouter.test.ts`） | pass（4 ファイル、19 テスト）。`dbPool.test.ts` はテスト内のローカル疑似 MySQL サーバーを使い、本物の DB には接続しない |
| `git log` / `git diff --stat bb26886 08dd7e0`（D-3 の確認） | 上記 §2 のとおり |
| 差分の秘密情報・絶対パス・不要ファイルの確認 | 変更は server の 5 ファイルと docs の 4 ファイルだけ。秘密値・環境固有の絶対パス・測定の一時ファイルは含まれない（`tmp/` は gitignore 済み） |

実際の UID 照会は送っていない。DB には接続していない。

---

## 5. 判定

**APPROVE**（Blocker 0 / Major 0）。m-1・m-2 は実装ログの追記（implementer またはメインセッション）で、PR 作成前に直すことを推奨する。m-3・N-2 は architect の設計書改訂で、段階2の着手前に済ませればよい。N-1 は任意。

段階1の完了には、公開後の項目（`/api/health` の revision の一致と公開後検査 `reason=ok`、管理画面の「未翻訳の原文」数、本番の `heap_size_limit`、本番7日間 OOMKilled なし）と、公開前の 4b 費用の事前確認（§7.5）が残る。
