# 実装箇所と検証

パスは `Sitar-sitar/hoyoverse-builder` のリポジトリ相対。コマンドはリポジトリ直下で実行する。構成は変わりうるため、着手時に Grep と呼び出し元で再確認する。全データ共通の原則と依存マトリクスは [common-rules-and-matrix.md](common-rules-and-matrix.md)。編集先の定数名は [batch-workflow.md](batch-workflow.md)、PT は [party-linkage.md](party-linkage.md)。

## 変更の地図

| 内容 | 正本（書く場所） | 投影・利用側（原則触らない） |
| --- | --- | --- |
| 母集団・名前 | `content/ja/characters/<game>.ts` | `content/characters.ts` → `server/characterGuideCatalog.ts`（`CHARACTER_GUIDE_CATALOG`） |
| 進捗 | `server/characterBatches.ts`、`server/characterUpdateLedger.ts` | 台帳・履歴・監査 |
| 身元 | `server/fixtures/identityCatalogSnapshot.ts` | `server/characterIdentity.ts` |
| ガイド | `content/guideDefinitions_*.ts` ＋ `content/guides.ts` | `server/buildAdvisor.ts` / `gameProviders.ts` の `projectGuideRegistry` |
| 凸 | `content/constellation*.ts` ＋ `content/constellations.ts` | `server/characterConstellations.ts` |
| 推奨PT | `content/teamBatch<N>.ts`、`server/parties/{characterParties,initialRefs,linkRecords}.ts` | `server/parties/resolve.ts`（表示3枠）、`appearances.ts`（図鑑別欄）、`server/partyRecommendations.ts`（互換窓口） |
| 日付・履歴 | `content/guideMetadata.ts`、`content/historyBatches.ts`、`content/historyRecords.ts`、`content/linkHistoryRecords.ts` | `server/characterGuideMetadata.ts`、`server/guideUpdateHistory.ts` |
| 文章 | `content/ja/**`、`content/translations/{en,zh-CN}/**` | `content/catalog.ts`（生成）、`client/src/content/*.generated.ts`・`manifest.ts`（生成） |
| API 境界 | — | `server/routers.ts` の `build.lookup`（UID照会）/ `build.reference`・`referenceCatalog`（図鑑、`server/characterReference.ts`）/ `build.guideHistory` |
| 調査・記録 | `docs/batch-NN-research-notes.md`、`docs/all-character-update-ledger.md`、`docs/実装ログ.md` | — |

基底（content 正本）に登録すれば UID 照会と図鑑の両経路へ同じ値が届く。API 境界での上書き（旧第15バッチ方式）は作らない。

## 意味のある回帰

対象全員について、外部照会を行わないフィクスチャから本番と同じ正規化・API 返却経路を通す。provider 呼び出しや分析記録は mock し、実DB・外部UIDに依存しない。

1. 確認済み ID には正しい個別ガイド・PT・凸、同名別ID/別ゲーム/派生/未解決ID には誤適用なし。対象外の過去キャラも維持する。
2. 旧ガイドと異なる目標、明示的な目標削除、単位変換、未取得値を検証する。名前・日付・件数・配列長だけのテストで済ませない。
3. current・currentDisplay・元の allStats・装備値はバフや PT 選択で増えない。guide.targets と comparisons、recommendations、equipmentActions が矛盾しない。
4. 凸6段階の具体的な効果・解放状態、補正条件と重複防止、本人を含む根拠付き PT、1〜3案、各ゲームの編成人数。3案固定のテストを次バッチへコピーしない。
5. 台帳の母集団一致、重複なし、完了/保留の和、ゲーム別集計、nextBatch が未精査のみ。
6. 履歴と実ガイドの profileId・出典・データ時点・更新日・バッチイベントが一致。記事更新日と実装日を混同せず、無関係なキャラの更新日を一括変更しない。
7. `characterReferenceFor(game, name)` が対象全員で lookup 経路と同じ guide・PT・凸を返す。
8. PT を変えた場合、表示PT・PT履歴が変わるのは研究メモに列挙したキャラだけ（下のゴールデン比較で確認）。

## 最低限の実行セット

CI（`validate-api.yml` / `deploy-pages.yml`）と同じ内容をローカルで通してから push する。

```bash
corepack pnpm content:catalog-index check   # モジュール追加の取り込み
corepack pnpm content:generate              # manifest・UI生成物の再生成（文章を変えたら必須）
corepack pnpm content:check                 # 構造・参照・UI迂回・生成物一致
corepack pnpm check                         # 型
corepack pnpm test                          # vitest 全件（baseline 比較・連動ゲートを含む）
node --test scripts/pages.test.mjs scripts/wait-production-api.test.mjs scripts/verify-party-appearances.test.mjs scripts/monitor-production.test.mjs scripts/release-contract.test.mjs scripts/audit-gate.test.mjs scripts/check-skill-drift.test.mjs scripts/node-version.test.mjs
node scripts/check-skill-drift.mjs          # スキル・手順書のパス/script 実在・絶対パス禁止・アダプタ検査
corepack pnpm build:api
corepack pnpm exec vite build --config vite.pages.config.ts
corepack pnpm exec tsx scripts/audit/party-links.mjs --strict      # 未対応0件で終了0
corepack pnpm exec tsx scripts/audit/audit-characters.mjs --offline
git diff --check
```

`pnpm` が PATH に無い端末の代替コマンドは `content/glossary/README.md` §4 の表（`node --import tsx scripts/content/commands.ts check` など）に従い、vitest は `--maxWorkers=4` を付けて単独実行する。装備名・品質ラチェットに関係する変更では `server/contentQualityRules.test.ts` と `server/content/equipmentNames.test.ts` の結果を確認する。

基準は「直前の main と同じ件数以上が pass し、型エラー0」。テスト件数は固定値を基準にしない。`content:ready` は en / zh が未準備のため終了2が正常（失敗扱いしない）。`content:report` で今回増えた pending の件数を研究メモに記録する。

pnpm が別バージョンで依存の再インストールを始めようとした場合は自動承認しない。既存依存が揃っていれば `node node_modules/vitest/vitest.mjs run` / `node node_modules/typescript/bin/tsc --noEmit` で検証できる。`spawn EPERM` 等の起動制約は製品テスト失敗と分け、実行できないものを成功扱いにしない。PowerShell では `$env:NODE_ENV` を使う。

## 差分の範囲確認（ゴールデン比較）

作業前の main で snapshot、変更後に compare する（`tmp/golden/` はローカル専用で Git 管理外）。

```bash
corepack pnpm exec tsx scripts/golden-snapshot.mjs snapshot                       # 作業前の main で
corepack pnpm exec tsx scripts/golden-snapshot.mjs compare --allow <game:name,...> # 変更後
```

`--allow` は新キャラ・ガイドを変えたキャラ・表示PTを変えた参加者。台帳・履歴・カタログのセクション差は追加分だけであることを出力で確認する。

## baseline の更新（`content/coverage/baseline.v1.json`）

`server/content/content.test.ts` が全キャラの digest と baseline の完全一致を検査するため、**データを1件でも変えると `pnpm test` が落ちる**。`content:baseline snapshot` は既存ファイルと違うと上書きを拒否する。

- **確立した方式（第28バッチ、2026-10-23）**: ゴールデン比較で差分範囲を確認 → `content/coverage/baseline.v1.json` を削除 → `corepack pnpm content:baseline snapshot` → `content:baseline compare` が PASS。`scripts/content/baseline.ts` の `BASELINE_SOURCE_REVISION` は変更しない（初回採取元の記録）
- 作り直すのは、ゴールデン比較で差分が意図した範囲だけと確認した後。`git diff content/coverage/baseline.v1.json` で、変わったのが対象キャラの digest・catalog・ledger・history（と追加キャラの行）だけであることを確認し、研究メモに記録する
- テストを通すためだけに作り直さない

## 実画面

ローカルの対象ビルドを Google Chrome（`claude-in-chrome`）で確認する。保存 UID 復元・ゲーム切替・再読込だけでは自動照会されず、「照会する / Search」の明示操作で照会されること。利用する公開 UID は今回許可されたものだけ。

- UID 照会: SOURCE ID・属性/運命/特性・個別主ステ/目標/条件注記・6段階凸と解放状態・PT 選択・未達/装備提案・更新履歴
- 図鑑（UID不要）: 同じキャラで UID 照会と同じ内容。PT の参加者側で「このキャラが入るほかの編成」別欄に見送った共有編成が出ること
- 公開言語は準備段階で日本語のみ。英中の表示確認は公開受入の条件にしない
- ショーケース外で対象が見えなければ、見えなかった事実とフィクスチャ検証を別々に残す。未取得や上流停止を別キャラのデータで埋めない

## 公開

依頼された場合だけ `github-pages-publish` に従う。現行は main への push で次の順に進む（`docs/northflank-production.md` が運用正本）。

1. Northflank の `hoyoverse-api` が main を自動 build・配備（API: `https://http--hoyoverse-api--s48krvgv8tjs.code.run`）
2. `deploy-pages.yml` が test / content:check / 型 / API build の後、`wait-production-api.mjs` で**同じ SHA の API** を待ち、Pages を build・公開し、`monitor-production.mjs --expect-revision` で公開版を検査
3. 公開確認: Actions run 成功、`/api/health` の revision と Pages の `https://sitar-sitar.github.io/hoyoverse-builder/release.json` の SHA 一致、`/api/trpc/build.reference` で対象キャラの guide・PT・凸・履歴が検証値と一致、公開 `/hoyoverse-builder/app/` で対象画面を確認

health の ok や Pages だけの成功はキャラデータ反映の証拠にならない。migration を伴う変更は無い前提（キャラデータは DB 外）。結果は研究メモと実装ログへ、コミット・run ID・SHA とともに記録する。
