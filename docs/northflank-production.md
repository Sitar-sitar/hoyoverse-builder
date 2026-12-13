# Northflank本番運用ガイド

更新日: 2026-10-23（Phase 67：migration手順の書き直し。前回 2026-10-19 Phase 60 A）。本書は「現行運用」「通常更新」「migrationを伴う更新」「切戻し」「過去記録」の順に読む。仕様の正本は[移行設計書](実装設計書_RailwayからNorthflankへの段階移行_2026-10-03.md)と[運用安定化設計](修正設計書_運用安定化と保守性改善_2026-10-19.md)、実取得証拠は[管理台帳](運用管理台帳_Northflank設定_2026-10-05.md)、工程は[実装ログ](実装ログ.md)。

## 現行運用

「確認日」は本書または台帳に記録された最後の実取得日。今回（2026-10-19）Northflank・GitHubの画面や設定を再取得していない項目は「現在値未確認」とし、過去の受入記録を現在値として扱わない。

| 対象 | 構成（文書上の最終受入） | 確認日・根拠 | 現在値 |
| --- | --- | --- | --- |
| Pages | https://sitar-sitar.github.io/hoyoverse-builder/app/ 、旧入口の既知ルートは対応appルートへ転送 | 2026-10-09 Phase 57受入（実装ログ） | 公開URLは2026-10-19に応答を確認（Cache-Control: max-age=600） |
| API | https://http--hoyoverse-api--s48krvgv8tjs.code.run | 2026-10-19 Phase 60配備時のhealth | `a0cb015`・通常受付・CORS正常を確認 |
| API service | hoyoverse-api、Dockerfile.northflank（NODE_ENV=productionをimageで固定）、main追随、CI/CD ON、1 instance、Recreate | CI/CD ONは2026-10-08設定・2026-10-09に通常main更新で全経路受入（Phase 57） | 未確認 |
| API資源 | 0.2 shared vCPU / 512 MB / 1 GB | 2026-10-08以前の台帳 | 未確認 |
| DB | hoyoverse-mysql、MySQL 9.7.2、6 GB、Private / TLS | 台帳 2026-10-05〜10-08 | 未確認（最大接続数は未測定） |
| Migration Job | hoyoverse-db-migrate-shared、manual / Run on image change=Never | 2026-10-21 Phase 63 | imageは本番API `3fed8cf` のbuildタグ `hanging-ship-4355`（registry認証 `hoyoverse-image-pull`）。読取TLS確認 `scripts/db-readonly-check.ts` でDB_CHECK_OK（TLSv1.3・CA検証）。migration実行時は最新APIのbuildへ付け替えてから |
| 通常受付 | API_MAINTENANCE=false / API_MIGRATION_PREVIEW=false | 2026-10-09 health | 未確認 |
| CORS | https://sitar-sitar.github.io（pathを含めない） | 2026-10-09 | 未確認 |
| Pages変数 | HOYOVERSE_PAGES_MODE=forward、HOYOVERSE_NORTHFLANK_API_BASE_URLは上記API origin | 2026-10-09 | 未確認 |
| DB接続設定 | DATABASE_URL（queryなし）、DATABASE_SSL_CA_FILE=/secrets/mysql-ca.pem をAPIとJobへ個別mount | 2026-10-19 利用者確認（G-02、値は未記録） | APIは起動前検証を通過し公開表示設定をDBから取得。Jobの実接続は未確認（2026-10-20、Run画面でimageにアクセスできず読取確認を開始できず。Job imageは旧digestで起動前検証も未有効。次のmigration時に解消）。productionでquery付きURL・CA欠落・不正PEMを起動前に拒否する |
| 外部監視 | GitHub Actions `Monitor Northflank production`（descriptor起点、Phase 60） | 2026-10-19に利用者指示で再開（active）、手動run成功。再開後最初の定期run `39311424899`（2026-10-19 19:29Z）reason=ok | 以後の定期runは未確認。GitHub scheduleは数時間間隔になることがあり、24時間連続観察とは扱わない |
| 定期backup | Snapshot、日曜18:00 UTC＝月曜03:00 JST、保持28日 | 台帳 | 未確認 |

秘密値（DB URL、password、CA本文、GitHub App secret、session鍵）は文書・ログ・Issueへ保存しない。CLIENT_IP_SOURCE=northflank / NORTHFLANK_TRUSTED_PROXY_HOPS=1はこの配備で実測した値で、別環境へ流用しない。認証は[GitHub App認証ガイド](github-admin-auth.md)を参照する。

### メモリの現状と監視の見方（Phase 81、2026-12-13）

API は nf-compute-20（上限は約488 MiB）。2026-12-12 の用語集追加（PR #295、5,937語）のデプロイで OOMKilled が続いて停止し、PR #296 で取り消した。取り消し後も常時約410〜480 MiB で、起動から7時間後に再起動が1回あった。原因と対策は [修正設計書](修正設計書_本番APIのメモリ不足OOMKilled対策_2026-12-13.md)。段階1（`contentManifest()` と公開原文数のメモ化）はローカル測定済み（Node 22.24.0、5,337語の待機時 RSS 267 MiB・heapUsed 205 MiB は変更前と同じ、`languages.settings` 370 ms → 6 ms、一巡のピーク RSS 709 → 362 MiB。実装ログ Phase 81）で、2026-12-13 に本番へ反映した（配備直後の新 pod は約465〜488 MiB で、配備前の約450 MiB より高い）。公開後は Northflank の `hoyoverse-api` のメトリクス（読み取りだけ）で、公開直後・24時間後・7日後のメモリの最小・最大、再起動回数、OOMKilled の有無を見る。用語集の再投入の判断基準は、段階1〜3の公開後に本番の待機時メモリの7日間最大が約387 MiB 以下であること（設計書 §8.4）。メモリが悪化して再起動が続く場合の緊急策（ヒープ上限・revert。プラン増強は 2026-12-13 の利用者決定 D-5 でしない）は利用者が判断する。

段階2（Phase 82、用語集の翻訳生成物を `scripts/build-api.mjs` で API bundle から外す）はローカル測定済みで、2026-12-13 に本番へ反映した（PR #299、約390〜430 MiB、OOMKilled なし。ローカル測定は5,337語で bundle 36.3 → 26.1 MB、起動直後の maxRSS 360 → 279 MiB、待機時 RSS 265 → 219 MiB。`--max-old-space-size=256`、Windows・Node 22.24.0）。公開後は、配備から30分以上たった定常メモリが約450 MiB を下回るかも確かめる。

段階2b・2c（Phase 83、`scripts/build-api.mjs`）はローカル実装・測定済みで**本番では未反映**。2c は esbuild の出力の非 ASCII（正規表現とコメントの976文字）を `\uXXXX` に置き換えて `dist/index.js` を全 ASCII にし、V8 がソース文字列を1バイト形式で持つようにする（ソース文字列 52.1 → 26.1 MiB）。2b は用語集の日本語原文の生成物（`content/ja/glossary/*`）も空にし、公開原文数は `content:generate` が書く `PUBLIC_SOURCE_COUNT` を返す（管理画面の値は変わらない）。5,337語のローカル測定（Windows・Node 22.24.0、`--max-old-space-size=256`、3回の中央値）は、待機時 RSS 220 → 194（2c）→ 156 MiB（2b）、heapUsed 160 → 134 → 97 MiB、起動直後の maxRSS 274 → 255 → 204 MiB、一巡のピーク RSS 303 → 291 → 243 MiB。公開後は、配備から30分以上たった定常メモリの最大が段階2の本番値 397 MiB を下回るかを確かめる。
- ビルドログで確かめる2行：`API bundle is ASCII: <n> non-ASCII code units escaped`（2026-12-13 時点で 976）と、`API bundle built: 8 glossary translation files and 4 glossary Japanese source files left out`。
- ビルドは `node scripts/build-api.mjs --run`（`pnpm build:api` が呼ぶ）。`--run` が無いと使い方を出して終了コード1になる。
- 次はビルド・テストで止まる：`\` の直後の非 ASCII（置き換えると意味が変わる）、U+2028・U+2029、API bundle の入力になるソース（`server/`・`shared/`・`content/`・`drizzle/`・リポジトリ直下の `*.ts`）に非 ASCII を含むタグ付きテンプレート（`String.raw` 等。`\u` で書くかタグを外す）。
- 用語集の原文の検査は `content:check` が全データで行う（API の起動時検査は用語集の原文を見ない）。`build:api` と CI は `content:check` を先に実行する。

### API の資源上限（Phase 60 B）

新規UID照会作業は3ゲーム合計8件まで（待機なしで即時拒否、キャッシュヒットと同一UIDの共有は枠を消費しない）。GitHub OAuthのtoken交換とuser取得は各5秒で打ち切る。DBプールは10接続・非待機（11件目は即時失敗）・接続確立10秒。値はコード定数で、環境変数では変えない。

## 通常更新

DB schema変更を含まない更新の手順。docsだけの変更でもmain更新はAPIの自動配備を誘発し得るため、同じゲートを通す。

mainへの直接pushはできない（2026-10-20からrulesetでPR必須、承認数0、bypassなし）。緊急の修正も、作業ブランチ→PR→CI（validate・監査ゲート）合格→マージの順で行う。Dependabotの更新もPR経由で同じゲートを通る。

1. PRでテスト・型検査・content検査・APIビルド・Pages buildを確認する（validate-api.yml）。
2. mainへマージすると、NorthflankがmainをビルドしAPIへ自動配備する。APP_REVISIONは動的参照 ${NF_GIT_SHA}。
3. Pages workflow（deploy-pages.yml）がAPI healthの対象SHA一致を最大10分待ち、Pages artifactを生成・検証する。forwardでは公開版descriptor（`/hoyoverse-builder/release.json`）を同じartifactへ生成する。
4. 公開直前にAPI SHAを単発で再確認してからPagesを配備する。
5. 配備後、同じworkflowが読み取り専用の公開後検査（descriptorがworkflow対象SHAを示し、APIと図鑑の内容digestが一致するまで最大120秒・10秒間隔）を行う。失敗してもjobを失敗にするだけで、自動revert・DB復元・期待版書換えはしない。
6. 公開受入: health（revision/maintenance/migrationPreview/CORS）、Pages deployment SHA、3ゲーム図鑑の実データ。DB利用機能を変えた場合は許可された管理者操作で設定の読取・保存・再読を確認し、一時変更は元に戻す。

### 公開監視の読み方（Phase 60 E）

監視の期待版は公開中のdescriptorから決める。固定RELEASEやRepository variable `HOYOVERSE_MONITOR_REVISION`は使わない（同variableは2026-10-19に削除済み。残るRepository variableは`HOYOVERSE_API_BASE_URL`・`HOYOVERSE_NORTHFLANK_API_BASE_URL`・`HOYOVERSE_PAGES_MODE`）。各runは descriptor→health→（版一致時だけ）図鑑一覧と3件の代表詳細→descriptor/healthの再読 を直列に行い、次の理由を1つ記録する。

| 理由 | 意味 | 対応 |
| --- | --- | --- |
| ok | descriptor・API・内容digestが一致 | なし |
| release_descriptor_missing | release.jsonが404 | forward以外での復旧中、またはdescriptor導入前の版。配備履歴と照合する |
| mode_unsupported | descriptorがlegacy/parallel/rollbackを明示 | モード移行中。forwardへ戻るまで失敗が続く |
| descriptor_invalid / request_failed / health_invalid | 形式不正・通信失敗・healthの不正flagsやCORS | 公開途中と読み替えず原因を確認する |
| release_transition | 検査中にAPIまたはdescriptorの版が変わった | 次の定期runで自然回復を確認 |
| api_ahead | API revision ≠ descriptor revision のまま安定 | 通常更新ではAPIがPagesより先に切り替わるため各リリースで1回以上出得る。次のrunでも続けばPages配備の失敗・停止を確認する |
| payload_mismatch | 同一SHAで内容digestが不一致 | 同SHAでの内容差。配備物を確認する |

5分scheduleは実行・連続監視の保証ではない。監視成功を24時間連続観察と読み替えない。Pages CDNは最大10分キャッシュするため、descriptorは取得ごとに異なるクエリ付きで読む。

## migrationを伴う更新

2026-10-23に、自動配備（main追随・CI/CD ON）の構成とPhase 63の実測（Jobのimage付け替え・読取確認）に合わせて書き直した。

### 方針：後方互換のschema変更だけを1リリースで行う

mainへのマージでAPIが自動再配備され、Jobが使う新しいimageも同じマージでビルドされる。このため **migrateより先に新しいAPIコードが古いschemaで動く**（逆順にはできない）。

- 1リリースで行ってよいのは、古いschemaのままでも新しいAPIコードが動く変更だけ（表・列・indexの追加、NULL可または既定値付きの列追加など）。新しいコードは、migrate前の古いschemaでもエラーにならないこと（新しい列を読まない・書かない経路が動くこと）をPRで確認する。
- 削除・改名・型変更・NOT NULL化などの破壊的変更は、複数リリースに分ける：(1) 追加して新旧両方で動くコード、(2) データ移行、(3) 旧側を使わないコードへ切替、(4) 旧側の削除。各段で本節の手順を繰り返す。
- 上記で書けない変更（停止が必要なもの）は、本節の対象外として個別に設計する（`API_MAINTENANCE` や自動配備の一時停止を使う場合も、その設計で手順を決める）。

### 事前準備（PRのマージ前）

1. PRで、追加されるmigration（`drizzle/` のSQLと `drizzle/meta/_journal.json`）と、それが後方互換であることを確認する。CIの合格に加え、migrate前の古いschemaで新コードが動く根拠をPRに書く。
2. registry認証 `hoyoverse-image-pull` のAPI token（Team → API tokens、role `hoyoverse-image-pull`）の期限を確認する。期限切れだとJobが新しいimageを取得できない（2026-10-20に発生）。更新は利用者が行い、値は記録しない。
3. 本番DBのbackupを取る。Northflankのaddon `hoyoverse-mysql` → Backups で Native dump を手動作成し、成功を確認する（2026-10-07にNative dumpのローカル復元を検証済み。Disk snapshotの復元はNOT_TESTED）。backup名は `pre-migration-<YYYYMMDD>` とし、実装ログへ名前と時刻だけを書く。

### 実施（PRのマージ後）

4. PRをマージし、通常更新どおりAPIの自動再配備（health の revision）とPagesの同SHA公開を確認する。この時点では新コードが古いschemaで動いている。health・公開監視・公開画面が正常であることを確認する（後方互換の確認）。
5. Northflankで本番APIの最新build（API → Builds の最上段、Deployedのもの）のbuild名を確認する。
6. Job `hoyoverse-db-migrate-shared` → Edit image source で、image path を `registry.northflank.com/hoyoverse-builder/hoyoverse-api:<build名>`、Credentials を `hoyoverse-image-pull` にし、「Image is accessible」を確認してUpdateする。digestだけの指定は画面で検証できないため、build固有タグで固定し、手順7の出力のrevisionで同一buildを確認する。保存済みCMD（準備確認用のプレースホルダ）・manual・環境変数は変えない。
7. 読取確認：Job → Run → Preview or override job configuration → Advanced Docker options → Custom command に `node node_modules/tsx/dist/cli.mjs scripts/db-readonly-check.ts` を入れて Run job（このRunだけに適用され保存されない）。Logsに `DB_CHECK_OK connection_ok=1 tls=TLSv1.3 ca_verified=yes node_env=production revision=<APIのhealthと同じSHA>` が出ることを確認する。`DB_CHECK_FAILED:<code>` なら原因を直すまで先へ進まない。Environment variables の欄は秘密値を含むので開かない。
8. migrate：同じ方法で Custom command に `node node_modules/drizzle-kit/bin.cjs migrate` を入れて Run job（2026-10-06に同形式で成功実績あり）。Logsで `migrations applied successfully` と exit 0 を確認する。`pnpm exec` は使わない（imageは実行ユーザー `node` で動き、`packageManager` のpnpmを実行時にcorepackが取得しようとする可能性があるため）。
9. 事後確認：手順7の読取確認をもう一度行い、health・公開監視（post-deploy check / 定期run）・新機能の画面（DBを使う管理画面の読取など）を確認する。実装ログへ、backup名、build名、Run ID、出力の要約を書く。

### migrateが失敗したとき

- MySQLのDDLはトランザクションで戻らないため、途中まで適用されている可能性がある。Logsの失敗箇所を確認し、まずは追加のmigrationで前へ直す（forward fix）。後方互換の変更なら、APIは古いschemaのままでも動いているはずなので、急いで復元しない。
- 本番DBの復元（手順3のbackupからのRestore）は最後の手段とし、利用者の承認を得てから行う。本番への復元手順は未検証（ローカルへのNative dump復元だけ検証済み）なので、実施する場合は先に影響範囲と停止時間を利用者と決める。

## 切戻し

1. API CI/CDの追随を止めた状態で、受入済みAPI imageと対応するPages artifactを戻す。またはrevert PRを同SHAで再ビルド・配備する。
2. DB schema/data変更がない場合、Northflank DBは復元しない。旧Railway URLへの切替だけで復旧した扱いにしない。
3. descriptorだけを書き換えて一致したように見せない。戻したPages artifactのdescriptorと対応APIで監視を確認する。
4. forward以外のPagesモードで復旧している間、descriptorを生成しないため定期監視は`release_descriptor_missing`（descriptorが非対応modeを明示する場合は`mode_unsupported`）で失敗し続ける。失敗を理由に監視を止めない。descriptor導入前（Phase 60 E以前）の版へ戻す場合も同じ扱いになる。
5. 巻戻し後もhealth・公開データ・必要な認証・監視を再確認する。

## 過去記録

以下は2026-10-09時点までの記載を見出しの階層だけ下げて原文のまま残したもの。当時の構成・例外・未検証事項の追跡用で、現在の設定として読まない。

### 現行構成

| 対象 | 本番構成 |
| --- | --- |
| Pages | https://sitar-sitar.github.io/hoyoverse-builder/app/ |
| 旧Pages入口 | 既知7ルートから対応appルートへ転送 |
| API | https://http--hoyoverse-api--s48krvgv8tjs.code.run |
| API service | hoyoverse-api、Dockerfile.northflank、main、CI/CD ON、1 instance、Recreate |
| API資源 | 0.2 shared vCPU / 512 MB / 1 GB |
| DB | hoyoverse-mysql、MySQL 9.7.2、6 GB、Private / TLS |
| Migration | hoyoverse-db-migrate-shared、manual / CD OFF。image は2026-10-21にAPI `3fed8cf` のbuildへ付け替え済み。migration実行前に、そのときのAPI buildへ付け替え→`scripts/db-readonly-check.ts`で読取確認→migrateの順 |
| 正式revision | 機能受入: 597e13322bf34b76e9642ee61b6773665f09e2bf（Phase 57）。文書を含む後続リリースはAPI healthとGitHub Pages deploymentの同一main SHAを正とする |
| 通常受付 | API_MAINTENANCE=false / API_MIGRATION_PREVIEW=false |
| CORS | https://sitar-sitar.github.io（pathを含めない） |
| Pages変数 | HOYOVERSE_PAGES_MODE=forward、HOYOVERSE_NORTHFLANK_API_BASE_URLは上記API origin |
| 定期backup | Snapshot、日曜18:00 UTC＝月曜03:00 JST、保持28日 |

DATABASE_URLは内部MySQL接続URL、DATABASE_SSL_CA_FILE=/secrets/mysql-ca.pem。APIとJobそれぞれに実行時CAファイルを配置する。秘密値を文書・ログ・Issueへ保存しない。

CLIENT_IP_SOURCE=northflank / NORTHFLANK_TRUSTED_PROXY_HOPS=1は、この配備でPC・4G・偽装prefixを実測した値。別環境へ無条件に流用しない。認証は[GitHub App認証ガイド](github-admin-auth.md)を参照する。

### 次のリリース

1. PRでテスト・型検査・APIビルドを確認し、対象main SHAを確定する。
2. Northflankで対象mainをビルドする。APP_REVISION build argumentは動的参照 ${NF_GIT_SHA} を維持し、imageへ対象40桁SHAが取り込まれることを確認し、成功したimageをAPIへ配備する。
3. migrationが必要なら、本書の「migrationを伴う更新」に従う（2026-10-23以降はこちらを正とする。以下の旧手順の記述は当時の記録）。
4. healthのSHA、通常受付フラグ、DB/TLS、CORS、RPC、probesを確認する。
5. Pages workflowを対象mainで実行し、forward生成・同SHAゲート・公開画面を確認する。API準備前にworkflowが失敗した場合は、API準備後に再実行する。

文書だけの更新も通常PRのCIと同SHA自動配備ゲートを通す。2026-10-09開始時に、skip付き文書コミット413f96dがAPIへ配備されPagesは94a3627のままと実測した。ignore設定だけを根拠に再配備が起きないとは保証しない。最終main、API health、Pages deploymentを照合する。

### 残っている受入作業

本番公開、3ゲームUID照会、OAuth、feedback保存、表示設定保存→API再起動→保持→元設定への復帰は確認済み。24時間観察は2026-10-06 22:26 JSTに再開始したため、欠落・platformログ・保存状態を含めて判定する。

公開後backup post-forward-production-20261006は取得成功。復元試験は未実施。旧DB期限切れ後の最終hash照合、およびMySQL 9.7.2→9.4逆復元はNOT_TESTED。既存dump採用は利用者の「移行開始後に更新していない」という申告と承認による復旧であり、旧DB最終照合PASSとは扱わない。

### Railway記載の扱い

| 残す対象 | 理由 |
| --- | --- |
| 移行設計・過去の実装ログ・検証メモ | 当時の構成・結果・例外を追跡するため。現在の設定として読まない |
| scripts/pages.mjsのlegacy/parallel/rollback、旧API変数 | 移行モード互換性。forwardの実アプリはNFへ接続する |

railway.toml、IP処理のRailway識別、旧revision環境変数fallbackは Phase 68 で削除した（[リファクタリング計画書_2026-10-23.md](リファクタリング計画書_2026-10-23.md) R6）。

旧Railway API/MySQLは期限切れでOffline。DB/volumeと旧callbackは保持する。課金・削除は実施していない。受付再開後はNF DBが正本で、Pages変数だけを旧URLへ戻しても安全なrollbackにはならない。逆コピー・全行照合・旧API再開が必要であり未検証。廃止は観察・復元ゲートと別の利用者判断による。

P1修正の配備・検証は[修正記録](修正設計書_P1セキュリティ修正_2026-10-06.md)を参照。API/Job manifestは29202fcd49f540f7b85ca9eaadbdce1ebb914bd31ed99169d819f7631423f414。旧revisionの観察期間は新revisionの24時間実測として扱わない。

2026-10-07更新: 公開後バックアップ post-publication-local-restore-20261007（Native dump/gzip）を取得し、独立したローカルMySQL 9.7.2へ復元。6テーブル104行、全CREATE TABLE/INSERT文が再dumpと完全一致。Native dumpの復元試験PASS。Disk snapshotの復元はNOT_TESTEDで区別する。詳細は管理台帳の2026-10-07節。移行全体は修正版b5374e3の24時間観察とplatform/永続化の継続確認が完了するまで未完了。

### PCに依存しない外部監視（2026-10-07追加）

GitHub Actions `Monitor Northflank production`（`.github/workflows/monitor-production.yml`）は公開API `/api/health` をUTC毎時2分から5分間隔で読み取り、手動実行も可能。Node 22、contents readのみ、timeout 3分。DB・OAuth・Registryの秘密情報は不要。HTTP 200、ok=true、本番revision、maintenance=false、migrationPreview=false、Pages OriginへのCORSを全て検証する。異常はrun失敗としてActionsの通知設定に従って通知される。

結果は秘密値・応答本文を含まない `production-health-<runId>-<attempt>` artifactとして7日保存する。期待revisionは現在の公開API `b5374e384beaf638bbf996c46e1411fb65be027f`。次回API公開時にはRepository variable `HOYOVERSE_MONITOR_REVISION`を公開SHAへ更新し、手動runで一致を確認する。新たなmain commitや監視コードのSHAを本番APIのSHAとは扱わない。

GitHub scheduleは開始遅延・欠測があり、実測時刻から監視間隔を検証する。schedule設定/初回PASSだけでは24時間連続観察PASSとしない。PC停止中の欠測は健康判定と別に記録する。公開リポジトリの60日無活動でscheduleが無効になる制限もある。機械が停止してもNorthflankの内部probesは稼働するが、外部応答の連続証明を代替しない。

監視と運用記録の更新もAPI/Pagesのrevision差が生じないよう通常の同SHA配信ゲートを通す。PRの通常検証は実施し、merge後に監視workflowを明示dispatchして動作確認する。アプリコード更新の公開時にはこのskipを使わず、通常の同SHA配信ゲートを通す。

仕様参考: [GitHub schedule制限](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)。無料構成で追加Addonを作らない。

### 2026-10-08 観測終了と移行完了

利用者指定で既存観測により判定。[完了判定](移行完了判定_Northflank_2026-10-08.md)参照。24時間連続観察は未達・追加免除を保持し、Phase55は本番運用継続Goで完了。GitHub monitorはdisabled_manually、翌朝確認automationはPAUSED。追加観測は行わず内部probesを維持。旧Railway廃止は別途指示後。


### Phase 56 配備契約（2026-10-08）

APP_REVISIONは固定値から動的NF_GIT_SHA参照へ変更した。runtime側に同キーの上書きはない。手動buildのimage内revisionとhealth・build commitの一致を確認する。APIのCI/CDは2026-10-08にONへ変更。runtime NF_DEPLOYMENT_SHAとAPP_REVISION・公開a41823fの一致を対象2変数だけの判定で確認した。Phase 57で通常main更新による自動build→同SHA Pages公開を受入済み。

forward Pagesは生成前に同SHAのhealth/CORS/通常受付を最大10分待つ。各HTTPは最大5秒、再試行間隔10秒。既存pages.mjs --verifyを保持し、artifact公開直前は単発でSHAを再検査する。不一致・検査失敗なら旧Pagesを保持する。初回の小数timeout不具合はPR #113で整数化し、回帰を追加した。

shared migration Jobは固定registry digest、manual、Run on image change=Never。Phase 56はDB変更がなくJobは実行しない。次にschema変更を行うときはAPIと同digestへ揃える専用の停止・backup・migration手順が必要。内部probesを継続し、停止済みのGitHub monitor/automationを再開しない。

切戻しはAPI CI/CDを停止した状態で直前imageと対応Pagesを戻す、またはrevert PRを同SHAで再ビルド・配備する。Northflank DBを復元しない。旧Railway URLへの切替だけで復旧した扱いにしない。

#### 自動配備設定ON（2026-10-08）

最新build loyal-cats-2016 / a41823fを確認後、CIとCDをONへ変更し再取得で両方1を確認。既存pod xgm5s / probes 2/2 / restart 0を維持。main追随、commit ignore flags有効、migration Job manual/Neverを保持する。ダミー更新は行わず、次の許可済みアプリ更新で自動配備全経路を受入する。設定ONと全経路受入済みを混同しない。

#### 認証情報更新後の現行状態（2026-10-08）

GitHub App secret・管理session鍵・DB通常ユーザーpasswordを利用者が更新。新旧DB一時併用でAPI/shared Job/Workbenchを更新後、旧passwordを破棄し再接続・管理再ログイン確認完了。秘密値は記録しない。API/Pagesは94a3627で同期（Pages run37762389403）。Jobは実行せず接続設定更新のみ。詳細は管理台帳・実装ログの完了記録。


### Phase 57自動配備の実測

2026-10-09 Phase 57本番受入完了。PR #117をmain `597e13322bf34b76e9642ee61b6773665f09e2bf`へマージ。Northflank自動build `gusty-coat-8154`、pod `hoyoverse-api-c8d45ddcb-cx6wc` Running・probes 2/2・restarts 0。Pages push run `37933279077`／deployment `6961246301`成功、API/Pages同SHA。全256名の公開reference・履歴・カタログが検証済み実装と完全一致し、比較前後のhealthも同SHA。Chromeで対象2名の三言語・関連別欄・更新履歴を確認。

手動build・deploy・Pages dispatchは不要だった。APIはRecreate中に一時503となり約3分以内に新SHAで正常化した。監視再開・24時間観察、Job実DB接続は本フェーズの完了条件に含めず、過去の監視revisionを現在の受入証拠として使わない。
