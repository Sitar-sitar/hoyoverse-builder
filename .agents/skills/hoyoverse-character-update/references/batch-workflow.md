# 編集アンカーと反映手順（Phase 59 以降の content 正本）

更新の種類ごとの「触るファイルの一覧」は [common-rules-and-matrix.md](common-rules-and-matrix.md) の依存マトリクスが入口。ここは各登録点の書き方を説明する。

行番号・件数は書かない。必ず現物を検索してから編集する。ここに載っていないファイルを触る必要が出たら、`docs/実装設計書_翻訳漏れを防ぐデータ構造と保守基盤_2026-10-10.md` §5〜7 を読んでから判断する。

## 0. 文章の書き方（全セクション共通）

表示文章は3点セットで書く。どれか1つ欠けると `content:check` か互換投影（`Legacy translation missing`）で落ちる。

| 置き場所 | 中身 |
|---|---|
| `content/ja/guides/<module>.ts` の `sources: SourceText[]` | `id` / `ja` / `context` / `audience: "public"` / `placeholders` / `dependencies: []` / `protectedTokens: []` |
| `content/translations/en/<module>.ts` と `zh-CN/<module>.ts` の `records` | 同じ ID ごとに `{ text, sourceHash: null, origin: "legacy", review: "pending" }` |
| authoring レコード（下の各節） | `{ kind: "textRef", id: "<上の id>" }` で参照 |

- **ID**: `^(character|guide|skill|constellation|team|history|ui|term)\.` で始まる一意な文字列。新規モジュールは `guide.batch28.b00001` のように**モジュール単位の連番**にし、日本語本文や配列添字から毎回生成しない。一度公開した ID は変えない
- **モジュール**: 新バッチは `content/ja/guides/batch<N>.ts`（PT は `parties_batch<N>Teams.ts`）を新設し、en / zh-CN に**同名ファイル**を必ず作る（無いと `Source/translation module mismatch`）。作ったら `corepack pnpm content:catalog-index generate` で `content/catalog.ts` を再生成する（手で編集しない）
- **英中の中身**: 公式データ（StarRailRes・genshin-db 固定 revision・公式サイト）で確認できた名称・本文だけを書く。確認できない訳を日本語コピーで埋めない。ただし互換投影を通る文章は英中レコードが**存在しないと落ちる**ため、未確認なら日本語原文と同じ text にして根拠メモに「英中未確認」と明記する（翻訳済み扱いにしない）
- **既存キャラの日本語ガイド本文を直したとき**: `content/translations/{en,zh-CN}/` の同名ファイルの原文も差し替える（未翻訳なら `origin: "legacy"` / `review: "pending"` のまま。英中を日本語コピーで埋めて翻訳済みにしない）
- **英中が要る文章**: 互換投影で英中を引くのは凸（`server/content/constellations.ts`）と推奨PT（`server/content/teams.ts`）だけ。ガイド・メタデータ・履歴は日本語だけで投影されるので英中レコードは不要（同名の en / zh-CN ファイル自体は必要）。利用者が「日本語のみの更新」と指示した場合は、凸・PTの英中を日本語と同じ text（pending）にして研究メモに件数を書く
- **数値**: 文中の数値は `protectedTokens` に入れる。変数を使う場合は `placeholders` に型を宣言し、authoring 側の `variables`/bindings と一致させる
- **キャラ名の参照**: `character.<game>.<id>.name` は英中レコードが無い（ja のみ）。PT メンバー名など英中投影が要る箇所は、バッチモジュール内に同じ日本語の SourceText を作って参照する（`validateTeamRecords` は ja の一致を検査する）
- 文章を変えたら `corepack pnpm content:generate` で `client/src/content/manifest.ts`（contentRevision）と UI 生成物を更新する

## 1. カタログ（新キャラのみ）

| 対象 | ファイル | 備考 |
|---|---|---|
| 名前と母集団 | `content/ja/characters/<game>.ts` | `sources` に `character.<game>.<sourceId>.name`、`records` に CharacterContent（`order` は末尾+1）。英中の `characters_<game>.ts` は空のまま |
| 役割 | `server/characterGuideCatalog.ts` | HSR `HSR_RUNTIME_PATHS`、ZZZ `ZZZ_RUNTIME_PROFESSIONS` |
| 身元 | `server/fixtures/identityCatalogSnapshot.ts` | 確認済みの対象キャラの 1 行を**手で追加**する。`refresh-identity-snapshot.mjs` は差分確認だけに使い、`--write` は未実装 ID まで書くため無条件には実行しない。Enka 欠落時の補完は revision 付きコメント |
| 別実装・除外キャラの独立化（条件付き） | `server/characterIdentity.ts`（`CURATED_IDENTITIES`）、`server/auditRules.ts`（`EXCLUDED_METADATA_NAMES` から削除、`server/auditRules.test.ts` も確認）、`server/partyMemberAliases.ts`（`NON_CATALOG_PARTY_MEMBERS` から削除・名前正規化の変更） | 既に別実装として扱っていた名前を正規のカタログキャラへ昇格するときだけ |
| Enka 欠落時の補完（原神） | `server/batch23GenshinData.ts` 型の補完表 | 第23バッチは `BATCH23_GENSHIN_CHARACTERS` を `characterIdentity.ts`・`gameProviders.ts` が参照。同じ欠落が起きた場合だけ同型の表を足し、両経路の参照を追加する |

## 2. 個別ビルドガイド

`content/guides.ts` の `guideRecords` は**検査・網羅集計用の集約**で、実行時は使われない。実行時は `server/buildAdvisor.ts`（HSR、`guideDefinitions_hsr` を import）と `server/gameProviders.ts`（原神・ZZZ、`guideDefinitions_providers` を import）が**モジュールを個別に読み**、`projectGuideRegistry(records, "<レジストリ名>")` で投影する。

| ゲーム | `lookupKey` の接頭辞（= レジストリ名） | `lookupKind` |
|---|---|---|
| HSR | `GUIDE_OVERRIDES:<名前>`／同名複数実装は `GUIDE_OVERRIDES_BY_SOURCE_ID:<sourceId>` | name / sourceId |
| 原神 | `GI_GUIDE_OVERRIDES:<名前>`（Enka 欠落補完は `BATCH23_GENSHIN_CHARACTERS:<sourceId>` 型） | name / sourceId |
| ZZZ | `ZZZ_CHARACTER_GUIDES:<名前>` | name |

レジストリは `lookupKey` の接頭辞を外した残り（名前）をキーにするので、名前で引く経路（HSR 通常・原神通常・ZZZ 全員）に `lookupKind: "sourceId"` を使うと実行時に見つからない。`lookupKind: "name"` のとき `content.identityKey` は `legacy:<game>:<guideId>` 固定（`validateGuides` が検査する。確認済み ID はメタデータ・カタログ側で持つ）。

- 新バッチは `content/guideDefinitions_batch<N>.ts` を作り、次の**登録点すべて**に足す（第28バッチで確認）:
  1. `content/guides.ts` — import、`guideRecords` への追加、`validateGuides` の guideId 正規表現（`guideDefinitions_(hsr|providers|profiles|batch17|batch23|batch28|…)` の末尾へ新バッチ名を追加。現物の列挙を確認する）
  2. 実行時の読込先 — ZZZ・原神は `server/gameProviders.ts` の `projectGuideRegistry([...guideRecords, ...batch<N>GuideRecords], "<レジストリ名>")`、HSR は `server/buildAdvisor.ts` の同じ呼び出し。ZZZ で sourceId 参照にする新バッチ（第31・32バッチの型）は `ZZZ_BATCH<N>_GUIDES` を作って `zzzGuide` の identity.sourceId 引きに足す。新しい属性・特性が出たときは sourceId 別の補完行（`ElementTypes` / `ProfessionType` / `Image`）と、表示文言 `content/ja/guides/gameProviders.ts` も足す
  3. `scripts/content/improvementBacklog.ts` の `GUIDE_MODULES`（漏れると backlog の装備行が `game: null` になり `improvementBacklog.test.ts` が落ちる）
- 雛形は ZZZ 名前参照なら `content/guideDefinitions_batch28.ts`、Enka 欠落補完の sourceId 参照なら `content/guideDefinitions_batch23.ts`。`guideId` は `guide.authoring.guideDefinitions_batch<N>.b00001` 形式
- 表示文章（headline / 装備説明 / mainStats の value / targets の label / targetContext / sourceLabel）はすべて textRef。採用理由・代替装備は既存どおり `notCollected`
- `targets` は根拠のある水準だけ。3水準が揃わない `key` は登録しない。数値根拠が無ければ `targets: []` とし `targetContext` に理由（設計どおりの状態で欠落ではない）
- `slot` 名は HSR = 胴体/脚部/次元界オーブ/連結縄、原神 = 時計/杯/冠、ZZZ = IV/V/VI（計算は日本語互換投影で判定するので表記を崩さない）

## 3. 凸（星魂・命ノ星座・心象映画）

`content/constellations.ts` の `constellationRecords` は検査用の集約。実行時は `server/characterConstellations.ts` の `CURATED` が `projectConstellations(<モジュールの records>)` を個別に展開する。

- 新バッチは `content/constellationBatch<N>.ts` を作り、次の**登録点すべて**に足す:
  1. `content/constellations.ts` — import、`constellationRecords` への追加、`validateConstellations` の entryId 正規表現（`constellation\.(batch17|batch23|batch28|…|curated)\.entry\d+` へ新バッチ名を追加。現物の列挙を確認する）
  2. `server/characterConstellations.ts` — import と `CURATED` への `...projectConstellations(batch<N>Records)`（漏れると図鑑・UID照会とも `preparing` のまま）
- 雛形は `content/constellationBatch28.ts`（ZZZ）／`content/constellationBatch23.ts`（原神）
- `identities` は `["<game>:<sourceId>"]`。名前キーは使わない
- `effects` は level 1〜6 を昇順。本文が確認できた段階だけ入れ、途中が欠けるなら登録自体を見送る（未登録は `dataStatus: "preparing"` が正常）
- `targetChanges` は公開プロフィール値へ影響する固定効果だけ。条件付き・戦闘中効果は空配列
- 星魂の英中名・本文は StarRailRes（HSR）／genshin-db 固定 revision（原神）の公式データから取る

## 4. メタデータ・更新履歴

| 対象 | ファイル | 備考 |
|---|---|---|
| 日付・出典ラベル | `content/guideMetadata.ts` の `records` | `identityKey` 単位で `profileId`（新キャラは `curated:batch<N>:<game>:<名前>`）/ `dataAsOf` / `updatedAt` / `sourceLabel`（textRef）/ `legacyFieldOrder`。出典ラベル文は既存の `metadataMaster` の文を共有できる。新キャラは1行追加、更新キャラは日付・ラベルだけ差し替える |
| メタデータの移行 baseline | `content/coverage/guideMetadata.baseline.json` | `guideMetadata.test.ts` が投影結果と完全一致を検査する。新キャラは `records.<game>.<名前>` に投影値（profileId・dataAsOf・updatedAt・sourceLabel の日本語）を末尾へ1件足す。更新キャラは同じ値に差し替える |
| バッチの履歴文言 | `content/historyBatches.ts` | `batch: N` の `HistoryBatchRecord`（eventId `history.batch.N`、title / summary / changes[blockId] / rationale、`summaryBindings: { v0: "characterName" }`）。summary の SourceText は `placeholders: { v0: "string" }`、他の文は変数なし |
| サイト全体の履歴 | `content/historyRecords.ts` | サイト全体の告知イベント（`scope: "site"`）を別途出す場合（PT 共有化のみのバッチ等）に 1 件足す（既存 site イベントが雛形）。通常のキャラ追加バッチでの既存キャラ PT 参照変更は下の `content/linkHistoryRecords.ts` で記録する |
| PT変更記録の履歴文言 | `content/linkHistoryRecords.ts` | [party-linkage.md](party-linkage.md) §4 |

**履歴の文章は固定モジュールに追記する**: 検査が特定モジュールの `sources` だけを見るため、バッチ履歴・サイト履歴の文は `content/ja/guides/guideUpdateHistory.ts`、PT変更記録の文は `content/ja/guides/parties_linkRecords.ts`（各 en / zh-CN 同名ファイルも）へ、既存の最終番号の続き（`guide.legacy.guideUpdateHistory.bNNNNN` 形式）で足す。新モジュールに置くと `Unknown history batch reference` で落ちる。

ここを更新しないと、監査で「精査済みだがメタデータが基準日のまま」と検出される。

## 5. 推奨パーティ

[party-linkage.md](party-linkage.md) に分離した。旧 `partyRecommendations.ts` の `PARTY_CATALOG` / `MANUALLY_CURATED_HIGH_USAGE_CATALOG` / `datedOptions` への追記は**しない**（互換窓口と旧形式の保存場所で、新規編成の登録先ではない）。

## 6. 進捗台帳（モードBのみ）

| 対象 | 内容 |
|---|---|
| `server/characterBatches.ts` | `REVIEWED_BATCHES` に第Nバッチの名前を追加（PTのみのバッチは追加しない） |
| `server/characterUpdateLedger.ts` | `NEXT_BATCH` を次候補へ差し替える（通常は空のまま） |
| `server/characterUpdateLedger.test.ts` / `server/guideUpdateHistory.test.ts` | reviewed / pending / byGame / nextBatch・履歴件数の期待値 |
| `server/characterBatches.test.ts` | バッチ表の整合 |
| `docs/all-character-update-ledger.md` | 冒頭の日付行、対象範囲の表、バッチ表、実装方式の変遷、次回 |
| `docs/実装ログ.md` | 新しい Phase 節（着手日・目的・実装・反映コミット・検証・残課題） |
| `docs/party-recommendation-catalog.md` | PT を変えた場合のみ、冒頭の件数・状態行 |
| `content/coverage/baseline.v1.json` | [implementation-validation.md](implementation-validation.md) 「baseline の更新」 |

## 7. 回帰テスト

PT のバッチ別テストは `server/parties/batch<N>.test.ts` を新設してよい（第24・25・27・28バッチの前例。新キャラは `batch28.test.ts` が雛形）。ガイド・凸は既存の `server/batch<N>CuratedGuides.test.ts` 系か `characterReference.test.ts` に足す。最低限、次を検証する。

1. 個別目標が役割共通値ではないこと（代表キャラの `targets` の実値。数値なしなら比較表が空）
2. 原神・ZZZ は `normalizeGenshinPayload` / `normalizeZzzPayload` の公開経路、HSR は lookup 経路で解決されること
3. 凸が確認済み source ID で6段階解決され、`activeTargetChanges` が公開値へ加算されないこと
4. 推奨PTが本人を含み、3案以下、メンバー人数・名前の三言語・`targetChanges` 空であること（`BATCH27_TEAMS` のテストが雛形）
5. `characterReferenceFor(game, name)`（図鑑）が lookup と同じ guide・PT・凸を返すこと

新キャラ追加で件数の期待値が変わるテスト（第28バッチで更新したもの。値は実データで確認してから直し、機械的に書き換えない）:

| テスト | 変わる値 |
|---|---|
| `server/characterReference.test.ts` / `characterUpdateLedger.test.ts` | 総数・reviewed・ゲーム別人数、`nextBatch.id` |
| `server/characterIdentity.test.ts` | `ACTIVE_CATALOG_IDENTITIES` 件数 |
| `server/buildAdvisor.test.ts` | メタデータ日付の許容パターン（新しい dataAsOf/updatedAt） |
| `server/content/characters.test.ts` / `repository.test.ts` | キャラ件数、`plannedSections`（1名につき+2）、情報未収集件数、`unresolvedGuideFields` |
| `server/content/guides.test.ts` | guideRecords・active section 件数、planned section（1ガイドにつき+4） |
| `server/content/constellations.test.ts` / `guideMetadata.test.ts` / `history.test.ts` | section 件数、メタデータ件数、`historyBatches` 件数 |
| `server/content/teams.test.ts` / `server/parties/teamStore.test.ts` | 編成総数（旧形式／共有）、キャラ数 |
| `server/parties/appearances.test.ts` | 別欄を持つキャラ数・カード数（見送った共有編成の分だけ増える） |
| `server/content/improvementBacklog.test.ts` / `migration.test.ts` | backlog 情報件数、キャラ数 |
| `server/content/content.test.ts` | 日本語 API baseline（[implementation-validation.md](implementation-validation.md)「baseline の更新」） |
