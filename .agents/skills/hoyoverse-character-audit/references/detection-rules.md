# 判定シグナルの詳細

hoyoverse-builder の `scripts/audit/audit-characters.mjs` が何を根拠に「更新が必要」と判定しているか。
**判定の実体は `server/auditRules.ts`（純関数）で、`server/auditRules.test.ts` が守っている。**
シグナルが壊れた（全件が同じ判定になる・警告が大量に出る）ときは、まずテストを実行し、ここと実物のコードを突き合わせる。

## 1. 精査ステータス（P1）

`server/characterUpdateLedger.ts` の `characterUpdateLedger()` をそのまま呼ぶ。
`REVIEWED_BATCHES` に名前があれば `reviewed`、無ければ `pending`。**これが精査済みの唯一の根拠**で、ガイドの有無から推定しない。

## 2. 個別ガイドの有無（P2）

役割共通の自動生成ガイドと一致するかで判定する。一致＝まだ個別化されていない。

| ゲーム | 実際のガイド | 比較対象（役割共通） |
|---|---|---|
| HSR | `buildAdvisor.guideFor(name, 運命の日本語ラベル)` | `individualGuides.generatedHsrGuide(name, path)` |
| 原神 | `gameProviders.genshinGuide(name)` | `individualGuides.generatedGenshinGuide(name)` |
| ZZZ | `gameProviders.zzzGuide(name, profession)` | `individualGuides.generatedZzzGuide(name, profession)` |

比較するのは `headline` / `relicSet` / `planarSet` / `mainStats` / `targets` / `targetContext` のみ。
日付・出典ラベル・`profileId` は比較しない（メタデータ側で一律に付くため）。

- **`profileId` は判定に使えない**。全件が `expectedGuideProfiles.ts` の役割共通値（crit / hp / support 等）のままで、個別ガイドを入れても変わらない。
- 原神・ZZZ は `genshinGuide` / `zzzGuide` が公開されており、図鑑（`characterReferenceFor`）も UID 照会もこの関数を通る。疑似ペイロードを組み立てる必要は無い（2026-09-10 に簡素化）。
- `targets: []`（数値目標なし）は欠落ではない。根拠が無い数値を登録しないという設計判断なので、個別ガイド有りとして扱う。

## 3. 凸データの有無（P2）

`characterConstellations.constellationProfileFor(identity, 0).dataStatus` が `curated` なら整備済み、`preparing` なら未整備。

`identity.key` は `${game}:${sourceId}` で、**表示名ではなく実IDが要る**。IDは `server/fixtures/identityCatalogSnapshot.ts` の `ACTIVE_CATALOG_IDENTITIES`（2026-10-22 時点で288件。派生IDを含むので母集団の件数ではない）から名前で引く。
名前をそのままIDに使うと全件 `preparing` になるので、大量に未整備が出たらここを疑う。

## 4. 推奨PTの有無（P2）

`partyRecommendationsFor(game, name).options[0].id` が `generated-` で始まるなら汎用の自動生成案（＝個別根拠なし）。
実体は `server/parties/resolve.ts`（`partyRecommendations.ts` は互換窓口）で、表示3枠は編成マスタと `characterParties.ts` の参照・`initialRefs.ts` から決まる。この接頭辞が唯一の判別点。

## 5. 更新日の鮮度（P3）

`CHARACTER_GUIDE_METADATA[game][name].updatedAt`（正本は `content/guideMetadata.ts`、`server/characterGuideMetadata.ts` は投影）。ここが唯一の更新日になる。PTのみのバッチ（第24〜27）はここを変えないため、PTだけ新しいキャラも P3 に出得る。
`--stale-days`（既定180）以上経過し、かつP2に該当しないものだけをP3にする。

## 6. 経路一致（図鑑 と UID 照会）

`auditRules.routeMismatches()` がカタログ全員で次を JSON 比較する。**0件が正常**。

| 比較する値 | 図鑑側 | UID 照会側 |
|---|---|---|
| ガイド | `characterReferenceFor(game, name).guide` | HSR `guideFor(name, path, identity)` / 原神 `genshinGuide(name)` / ZZZ `zzzGuide(name, profession)` |
| 推奨PT | 同 `.partyRecommendations` | `partyRecommendationsFor(game, name)` |
| 凸 | 同 `.constellations` | `constellationProfileForCatalogName(game, name, 0)` |

1件でも出たら、基底データへの登録漏れか API 境界の上書きが復活した可能性を疑う。
2026-09-10 に第15バッチを基底データへ正規化して `server/batch15*.ts` を撤去したため、**オーバーライド形式のバッチはもう存在しない**。

## 7. 推奨PTのメンバー名解決

`server/partyMemberAliases.ts` の `resolvePartyMember(game, name)` が、全案の全メンバーを次のいずれかへ分類する。
比較は NFKC 正規化＋空白除去で行う（中黒の全角/半角差を吸収する）。

| kind | 意味 | 監査での扱い |
|---|---|---|
| `catalog` | カタログ全員の名前に一致 | 正常 |
| `alias` | 表記ゆれ（`トリガー`→`「トリガー」` 等） | 正常。表記の統一は運用タスクで行う |
| `variant` | カタログ外の正当な派生（開拓者の運命別、`三月なのか（巡狩）`、実装済みだがカタログ未登録の別実装） | 正常。カタログ未登録の実装済みは P0 候補 |
| `upcoming` | 未実装・未登録の名前 | 「実装待ちの言及」として件数付きで報告 |
| `unknown` | どれにも当たらない | **整合性警告**。新しい表記ゆれの持ち込みで、`partyMemberAliases.test.ts` も落ちる |

## 8. 推奨PTの連動（共有編成）と既存PTでの言及

**連動未対応**: `server/parties/linkStatus.ts` の `uncoveredLinks()`。共有編成（`server/parties/sharedTeams.ts`）の参加者で、`characterParties.ts` に参照も見送り（`skipped`）も無いキャラを列挙する。監査は件数を整合性警告に出し、`--json` の `partyLinks` に `uncovered` / `skipped` / `backlog`（旧形式PTの未連動、報告のみ）を出す。判定は `partyLinks.test.ts` がゲートとして守る。一覧は `scripts/audit/party-links.mjs`。

**既存PTでの言及**: `server/partyImpact.ts` の `partyImpactFor(game, name)` が、対象を既に言及している既存PT（`mentioned`）を洗い出す。監査では P0 の各行に `mentioned` の件数を併記する。新キャラ追加時の必須ゲートは連動未対応0件の方で、`mentioned` は候補探索の参考（`hoyoverse-character-update` のモード C）。

- `mentioned` は `alias` / `upcoming` 経由の言及も拾う（例: `パン` 表記でも `潘引壺` として拾う）。
- 原神は公開メタデータに役割区分が無いため、同役割候補（`sameRoleOwners`）を出さない。`mentioned` と `genericOwners` で運用する。

## 9. 新キャラ検出（P0）

| ゲーム | エンドポイント | 名前の取り方 |
|---|---|---|
| HSR | `raw.githubusercontent.com/Mar-7th/StarRailRes/master/index_new/jp/characters.json` | 値の `name`。ID先頭が `8` の開拓者は除外 |
| 原神 | `api.enka.network/store/characters.json` + `loc.json` | `NameTextMapHash` を `loc.ja` で解決 |
| ZZZ | `api.enka.network/store/zzz/avatars.json` + `locs.json` | `Name` を `locs.ja` で解決 |

比較は NFKC 正規化＋空白除去で行う（`スターライト･ビリー` の半角中黒を吸収するため）。

未登録名は `auditRules.classifyMissingName()` で分ける。**名前の包含では判定しない**（2026-09-11 に千冶・刃などの独立★5を取りこぼしたため変更）。

- **対象外**: `（お試し）` を含む、または `EXCLUDED_METADATA_NAMES`（調査済みの除外。例: 銀狼LV.999、炎神）に載っている → 警告欄へ
- **新規候補**: それ以外 → P0。ただし別実装・特殊ID・別名の可能性があるため、**自動判定を確定として報告しない**。調査して除外と判断したものは `EXCLUDED_METADATA_NAMES` へ理由付きで足す（更新側の作業）

「カタログにあるが外部に無い」名前は改名・削除の可能性として警告欄に出す。

## 10. 整合性チェック

- 精査済みバッチごとに `docs/batch-NN-research-notes.md` の存在（台帳の必須完了条件1）
- `docs/all-character-update-ledger.md` が最新バッチ番号と精査済み件数を反映しているか
- 精査済みなのにメタデータの `updatedAt` がカタログ基準日のままでないか
- 精査済みなのにガイドが役割共通値のままでないか
- 推奨PTのメンバー名がすべて解決できるか、共有編成の連動未対応が0件か
- `server/contentQualityBaseline.ts` の既知違反に、解消済みの項目が残っていないか（ラチェットは減らす一方。新しい違反が足されていれば報告する）。判定の定義は `server/contentQualityRules.ts`
