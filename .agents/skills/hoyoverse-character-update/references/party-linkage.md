# 推奨PTの登録と連動（編成マスタ方式）

正本は `docs/party-recommendation-source-policy.md` の「共有編成と連動」節と `docs/実装設計書_推奨PTの編成マスタ化と関連キャラ連動_2026-10-01.md`（§4.4 記述規則、§4.7 変更記録、§4.10 新キャラ手順）。ここは Phase 59（content 正本）後の作業順をまとめた運用版。矛盾したら正本を優先する。

## 仕組み（3つの記録）

| 記録 | ファイル | 役割 | 書き換え |
|---|---|---|---|
| 編成マスタ | `content/teamBatch<N>.ts` → `server/parties/batch<N>Teams.ts` → `server/parties/sharedTeams.ts` | 1編成1件。メンバー・役割・相性・出典 | 文言・日付の修正は同じIDで可。メンバー変更は新ID |
| 表示参照・見送り | `server/parties/characterParties.ts`（`CHARACTER_PARTIES`） | キャラごとの表示3枠（`refs`）と見送り（`skipped`）。書いていないキャラは自分起点の先頭3件 | 現在値なので更新可 |
| 初期参照 | `server/parties/initialRefs.ts`（`INITIAL_PARTY_REFS`） | 新キャラ初回登録時に採用した参照の固定記録 | **末尾へ追記のみ** |
| 変更記録 | `server/parties/linkRecords.ts`（`PARTY_LINK_RECORDS`）＋ `content/linkHistoryRecords.ts` | 初回以後の参照の追加・除外。更新履歴はここから作られる | **末尾へ追記のみ** |

ゲート: `partyLinks.test.ts`（共有編成の参加者全員に参照か見送りがある）、`partyReplay.test.ts`（初期参照＋変更記録の再生＝現在の表示参照）、`teamStore.test.ts`、`content:check`（全文章が正本参照）。

## 1. 出典の確認（研究メモ）

- 起点キャラの更新日付き個別ガイドで、**実名4名（ZZZは3名）・各役割・条件**が明示された編成だけを採る。記事のナビゲーションや関連リンクに名前があるだけでは採用・見送りどちらの根拠にもしない
- 出典が割れたら新しい更新日の記事を主とし、差は研究メモの「主根拠と出典差」表に残す（第27バッチの表が雛形）
- SNS は補助のみ。ベータ・リーク系の投稿は採用しない

## 2. 編成マスタの登録

1. `content/ja/guides/parties_batch<N>Teams.ts` と en / zh-CN 同名ファイルに、タイトル・メンバー名・役割・相性段落・targetSummary・出典ラベル・communitySources の label/note を書く（[batch-workflow.md §0](batch-workflow.md)）。メンバー名はキャラ名と同じ日本語で、英中は公式名
2. `content/teamBatch<N>.ts` に `TeamAuthoring[]` を書く。雛形は `content/teamBatch27.ts`
3. `server/parties/batch<N>Teams.ts` を3行で作る（`projectTeams(teams)` を `BATCH<N>_TEAMS` として export）
4. `server/parties/sharedTeams.ts` の `SHARED_TEAMS` と `content/teams.ts` の `teamRecords` に追加する
5. `corepack pnpm content:catalog-index generate` → `corepack pnpm content:generate`

記述規則（`partyLinks.test.ts` / `validateTeamRecords` が検査）:

| 項目 | 規則 |
|---|---|
| `id` | `team-<game>-<起点名>-b<N>-<n>`。`N` は実施バッチ、`n` は起点・バッチ内で1から。公開後は変えない |
| `batch` / `sourceBatch` | 実施バッチ。旧形式から共有化した場合は元の精査バッチを `sourceBatch` |
| `shared` / `originOrder` | `true`。起点の既存最大値+1。起点の保存編成が4件以上になるなら同じ変更で起点の `characterParties.ts` に表示3件の明示参照を書く |
| メンバー | HSR・原神4名、ZZZ 3名、重複なし、全員 `identityResolution: "confirmed"` と `identityKey: "<game>:<sourceId>"`。名前の ja はキャラ正本の名前と一致 |
| 役割 | 実際の役割（「主力」「サポート」だけの汎用ラベル不可） |
| 文章 | `synergy` は段落ごとに固定 `blockId`（`team.block.<textId>`）。`targetSummary` にメンバー名を書かない |
| 補正 | `targetChanges` は原則なし（公開プロフィール値で比較できる固定値だけ） |
| 出典 | `sourceUrl` は https、`communitySources` 1件以上（`status: "crossChecked"` か `"watching"`）、`gameVersion` / `dataAsOf`（記事更新日）/ `updatedAt`（実装日） |
| 重複 | 他の共有編成と同じメンバー構成にしない。2人の新キャラのページに同じ構成があっても1編成にし、もう1人は参照で持つ |

## 3. 起点キャラの参照

- **新キャラの初回**: 採用した参照全体（自分起点＋他起点）を `initialRefs.ts` 末尾へ1行。自分起点だけなら `characterParties.ts` は書かない（既定参照）。他起点を含めるなら明示参照を書く。初回は `PARTY_LINK_RECORDS` に書かない
- **既存キャラ（モードD・出典更新）**: `characterParties.ts` の参照を更新し、`PARTY_LINK_RECORDS` に自分起点を含む全追加・除外を1行追記する。外した旧案はマスタに残る

## 4. 連動ゲート（参加者全員）

```bash
corepack pnpm exec tsx scripts/audit/party-links.mjs --out tmp/party-links-b<N>.md
# 特定の編成・キャラだけ見る: --team <id,...> --owner <game:name> --json
```

出力の各行（参加しているのに参照も見送りも無いキャラ）について、**そのキャラ側の個別ガイド**の編成節を本文確認し、どちらかを記録する。

**参照する**（そのキャラ側の出典にも同じ構成か同等の構成がある）:

```ts
// characterParties.ts — 3枠を超えるなら1件外す（外す候補は現在の3件から選び、理由を研究メモへ）
"<game>:<名前>": { refs: [{ team: "<既存1>" }, { team: "<既存2>" }, { team: "team-<game>-<起点>-b<N>-1" }] },
// linkRecords.ts の PARTY_LINK_RECORDS 末尾
{ batch: <N>, game: "<game>", owner: "<名前>", added: ["team-<game>-<起点>-b<N>-1"], removed: ["<外した編成ID>"] },
```

**見送る**（そのキャラ側の出典の編成節に同じ構成も同等の構成も無い）:

```ts
// 既存エントリがあれば refs はそのまま、skipped に追加。無ければ refs を省略（既定参照のまま）
"<game>:<名前>": { skipped: [{ team: "team-<game>-<起点>-b<N>-1", reason: "<本人ガイドの編成節の内容と見送り理由>", sourceUrl: "<本人の現行出典 https>", checkedAt: "YYYY-MM-DD" }] },
```

- 見送りだけなら表示は変わらない。`refs` を新たに書くと表示が変わり得るので、その場合は変更記録が要る（`partyReplay.test.ts` が検出する）
- 1キャラ×1バッチで変更記録は1行。同じバッチで複数編成を足す・外すときは1行にまとめる
- 変更記録を1行でも足したバッチは、`content/linkHistoryRecords.ts` に `batch: <N>` の履歴（date / updatedAt / sourceNote / title / summary / changes[blockId] / rationale、`summaryBindings: { v0: "characterName", v1: "addedCount" }`）を1件足す。文は `content/ja/guides/parties_linkRecords.ts` の続き番号へ（英中も）
- 見送りは出典更新で変わり得る。同じゲームバージョンの間に一度は再確認する（`party-links.mjs` 末尾の見送り一覧に確認日が出る）
- 推薦は非対称でよい。起点側で第2案でも参加者側で第1案にしてよく、採否も本人ガイドで決める

## 4.1 解決表（`server/partyMemberAliases.ts`）

キャラ追加で新たにカタログへ入る名前は、`UPCOMING_PARTY_MEMBERS`（未実装・未登録の表記）から削除する。カタログに無い正当な派生表記（別実装名など）は `NON_CATALOG_PARTY_MEMBERS` に登録済みで、独立化するときだけ削除する。更新手順の全体は `hoyoverse-character-update` の `SKILL.md`、登録点は `common-rules-and-matrix.md` の層 2 を参照する。

## 5. 研究メモ「推奨PT連動レビュー」節

`docs/batch-27-research-notes.md` の「参加者ごとの採用・見送り」表の形で、`party-links.mjs` の全行を「参加者 / 本人出典（URL） / 判断（参照：外した案、または見送り：理由）」で埋める。あわせて次を書く。

- 表示PT・PT履歴が変わるキャラの一覧（`--allow` に渡す集合と一致させる）
- 共有参加者の図鑑別欄（「このキャラが入るほかの編成」）の変化は派生変更として別に列挙する
- 新編成の `targetChanges` が空であること、ビルド・凸・数値目標を変えていないこと（モードD）

## 6. よくある失敗

| 症状 | 原因 |
|---|---|
| `Legacy translation missing` | 英中レコードが無い。キャラ名 `character.*.name` を直接参照した場合も起きる |
| `Confirmed member name/ID mismatch` | メンバー名の ja がキャラ正本の名前と違う（別名・略称） |
| `Source/translation module mismatch` | en / zh-CN の同名ファイル漏れ |
| `content:catalog-index check` 失敗 | モジュール追加後に `generate` していない |
| `Content manifest differs` | 文章変更後に `content:generate` していない |
| `partyReplay.test.ts` 失敗 | 参照変更に対応する `PARTY_LINK_RECORDS` 行が無い、または初回登録を変更記録に書いた |
| `partyLinks.test.ts` 失敗 | 参加者の参照/見送り漏れ、または見送りの URL が https でない・確認日なし |
