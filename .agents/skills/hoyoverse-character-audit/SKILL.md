---
name: hoyoverse-character-audit
description: Sitar-sitar/hoyoverse-builder の HoYoverse Builder（崩壊：スターレイル・原神・ゼンレスゾーンゼロのカタログ全キャラクター）について、個別ビルドガイド・凸データ・推奨PTの整備状況と更新日を一括監査し、更新が必要なキャラクター・図鑑とUID照会の経路不一致・推奨PTのメンバー名未解決・共有編成の連動未対応・実装待ちの言及・次に着手する差分を優先度付きで洗い出すスキル。新キャラクターを検出したら既存PTでの言及件数を添える。「全キャラの最新ビルドを確認して」「更新が必要なキャラを洗い出して」「次の候補を出して」「新キャラが追加されていないか調べて」「台帳とデータがずれていないか確認して」「経路が一致しているか確認して」「推奨PTの連動漏れを確認して」「実装待ちの言及を調べて」と依頼されたら使う。読み取り専用の監査だけを担当し、調査・データ更新・新キャラクター追加・リリース締めは hoyoverse-character-update、GitHub Pages 公開は github-pages-publish を使う。
---

# 全キャラクター更新監査（HoYoverse Builder）

全キャラを1件ずつ目視するのではなく、**リポジトリ内の実データを公開APIどおりに呼び出して機械判定**する。
推測で欠落を埋めない。判定できない項目は「判定不可」として残し、埋めたことにしない。

判定ロジックは**リポジトリ内**（`server/auditRules.ts` ほかの純関数＋vitest）にあり、スクリプトは取得と整形だけを持つ。このスキルは「いつ何を実行し、出力をどう読むか」だけを持つ。

## 対象

- リポジトリ: `Sitar-sitar/hoyoverse-builder` の `main` ブランチ（公開先 https://sitar-sitar.github.io/hoyoverse-builder/ ）
- 作業場所: 本リポジトリのクローン直下（無ければ `git clone https://github.com/Sitar-sitar/hoyoverse-builder.git` で取得する）。以下のコマンドはすべてリポジトリ直下で実行する

## 使用モデル

P0（新キャラクター候補）の確定判断と優先度分類は、判断を伴うため上位モデル（そのセッションで利用可能な最上位モデル）で行い、低ティアへ委任しない。40名超の一覧整形のような機械的な作業だけを、標準以下のモデルのサブエージェントへ委任してよい。

## 正本（毎回まず読む）

1. `content/ja/characters/*.ts` — 監査対象の母集団（`server/characterGuideCatalog.ts` の `CHARACTER_GUIDE_CATALOG` はその投影）。ここに無い名前は対象外
2. `server/characterUpdateLedger.ts` / `server/characterBatches.ts` — 精査済みバッチと次候補のコード側正本
3. `docs/all-character-update-ledger.md` — 公開ドキュメント側の台帳（1バッチの必須完了条件5項目）
4. `server/contentQualityRules.ts` / `server/contentQualityBaseline.ts` — データ品質ゲートと既知違反のラチェット（解消済みが一覧に残っていないか、新規違反が足されていないかを監査観点に含める）

## Procedure

1. **同期**: `git fetch origin && git pull --ff-only`。作業中の差分があれば先に報告して止まる。
2. **依存**: `node_modules` が無いときだけ `corepack pnpm install --frozen-lockfile`（2〜3分）。
3. **監査実行**（リポジトリ直下から。スクリプトはリポジトリ内にある）:

   ```bash
   corepack pnpm exec tsx scripts/audit/audit-characters.mjs
   ```

   - `--offline`: 外部メタデータ照合（新キャラ検出）を省く。ネットワークが不安定なときだけ
   - `--json`: 全件の生データ（`routeMismatches` / `memberResolution` / `upcomingMentions` / `partyLinks` を含む）
   - `--stale-days 180`: P3の閾値。バージョン更新直後に絞り込むときは短くする
4. **推奨PTの連動確認**（監査出力に「推奨PTの連動未対応」が出たとき、またはPTの見送りを再確認するとき）:

   ```bash
   corepack pnpm exec tsx scripts/audit/party-links.mjs
   ```

   未対応の一覧と見送り記録（確認日付き）が出る。現行ゲームバージョンで未再確認の見送りは「再確認候補」として報告する（`--backlog` は旧形式PTの未連動、報告のみ）。
5. **公開メタデータの差分確認**:

   ```bash
   corepack pnpm exec tsx scripts/audit/refresh-identity-snapshot.mjs
   ```

   `--write` は付けない（このスキルは読み取り専用）。新しいID・改名・消失を報告する。新ID は「派生候補」「新規候補」に分かれて出る。
6. **P0の確認**: 新キャラクター候補は自動判定を信用せず、名前ごとに実装済みか（衣装・お試し・別名でないか）を確認してからカタログ追加を提案する。
7. **報告**: 下記フォーマットで結論から報告し、ユーザーが次に着手する対象を確定できる状態にする。更新作業そのものはこのスキルでは行わない。

## 優先度の意味

| 区分 | 内容 | 対応 |
|---|---|---|
| P0 | 外部メタデータにあるがカタログに無い | 実装済みか確認し、カタログ追加を提案。**既存PTでの言及件数**を必ず添える |
| P1 | 台帳 pending（個別精査が未実施） | 次に着手する主候補 |
| P2 | 精査済みだが個別ガイド・凸・推奨PTのいずれかが欠落 | 台帳の完了条件を満たしていない。優先的に補う |
| P3 | 精査済みだが更新から既定180日以上経過 | バージョン更新の影響を確認 |
| 経路不一致 | 図鑑（`build.reference`）と UID 照会で内容が違う | **0件が正常**。1件でも出たら基底データの登録漏れか上書きの復活を疑う |
| メンバー名未解決 | 推奨PTのメンバー名が `server/partyMemberAliases.ts` で解決できない | 新しい表記ゆれの持ち込み。分類を追加する（CI でも落ちる） |
| 連動未対応 | 共有編成の参加者なのに参照も見送りも記録されていない | **0件が正常**（CI でも落ちる）。`party-links.mjs` で一覧し、`hoyoverse-character-update` の連動手順で埋める |
| 実装待ちの言及 | 未実装・未登録の名前が推奨PTで言及されている | 実装されたら `hoyoverse-character-update` のモード C（連動ゲート込み）で追加する |
| 整合性 | 根拠メモ欠落・台帳ドキュメントの乖離・メタデータ未更新 | データではなく運用の抜け。個別に是正提案 |

判定シグナルの中身と壊れたときの直し方は [references/detection-rules.md](references/detection-rules.md) を読む。

## 報告フォーマット

1. 結論: 要更新の総数と、次に着手すべき対象
2. 進捗表（ゲーム別 対象／精査済み／未精査）
3. 優先度別の一覧（P0→P3。40名超は件数と代表例＋`--json` 参照）。P0 には言及済みPT件数を併記
4. 経路一致の結果（不一致0件かどうか）
5. 推奨PTのメンバー名（未解決の有無）、連動未対応・見送り・旧形式backlog の件数（`--json` の `partyLinks`）、実装待ちの言及（名前と言及件数）
6. 整合性の警告（根拠メモ欠落・台帳乖離など、データ以外の抜け）
7. 提案: 次に着手する対象と、その選定理由

## Checks

- [ ] `git pull --ff-only` 済みの状態で監査した（古いクローンで判定していない）
- [ ] スクリプトの警告（`取得警告` / `判定不可`）を握り潰さず報告に含めた
- [ ] P0を「新キャラ確定」として報告していない（衣装・お試し・別名の可能性を必ず添える）
- [ ] 経路不一致・メンバー名未解決・連動未対応・実装待ちの言及を、キャラクター単位の要更新リストと分けて報告した
- [ ] `refresh-identity-snapshot.mjs` に `--write` を付けていない
- [ ] このスキルでコード・データを書き換えていない（更新は hoyoverse-character-update）

## Project-specific rules

- 母集団は必ず `content/ja/characters/*.ts`（＝`CHARACTER_GUIDE_CATALOG`）。画面表示やドキュメントの件数を母集団に使わない。
- 「精査済み」の唯一の根拠は `server/characterBatches.ts` の `REVIEWED_BATCHES`。ガイドの有無から精査済みを推定しない。
- **オーバーライド形式のバッチは存在しない**（2026-09-10 に第15バッチを基底データへ正規化して撤去）。データは `content/` 正本から図鑑・UID照会の両経路へ投影される。
- 全員の初回精査は完了済み（2026-10 時点 256/256。以降の追加分は監査時にカタログ実数で数える）。P1 は通常0件で、要更新の主な入口は P0（新キャラ）・P3（鮮度）・出典更新。
- 外部メタデータの取得元は `enkaFallback.ts` / `gameProviders.ts` と同じ公開エンドポイントに合わせる。別ソースを勝手に追加しない。
- 判定を変えたくなったら、スクリプトではなく `server/auditRules.ts` と `server/auditRules.test.ts` を直す。
