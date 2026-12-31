# 第36バッチ 調査・検証メモ（銀狼Lv.999最新化＋3ゲーム推奨編成見直し）

- 実施日: 2026-12-31（JST）
- 対象:
  1. 崩壊：スターレイル **銀狼Lv.999**（`hsr:1506`）のビルド・星魂・出典日付の最新化
  2. 3ゲーム（崩壊：スターレイル・原神・ゼンレスゾーンゼロ）の最新実装キャラを含む共有編成の本人ガイド再照合と連動更新
- 範囲外（未実装のため登録しない）:
  - ZZZ カフカ（`zzz:1651`、2027-01-01 13:00 JST 実装予定）
  - その他 2026-12-31 時点で未実装のキャラクター

---

## 1. 銀狼Lv.999（`hsr:1506`）の最新化

### 参照出典
- Game8（2026-12-30 更新）: https://game8.jp/houkaistarrail/768745
- GameWith（2026-12-25 更新）: https://gamewith.jp/houkaistarrail/article/show/548332
- Prydwen（2026-11-26 更新・補助確認）: https://www.prydwen.gg/star-rail/characters/silver-wolf-lv-999

### 差分と反映内容
- **遺物・オーナメント・メインステ**: 変更なし（`功績輝く魔法少女 ×4`、`ステージゼロ：パンクロード ×2`、胴体: 会心率、脚部: 速度、オーブ: HP% / 防御力%、縄: HP% / 防御力%）。
- **代替光円錐・非戦闘時目安（`targetContext`）**:
  - Game8（2026-12-30更新）: 速度160以上（理想200）・会心率80%以上・会心ダメージ140%以上。代替光円錐は `今日は好運`、`タケタケ冒険記`。
  - GameWith（2026-12-25更新）: 速度200（妥協190）・会心率76.5%・会心ダメージ100%（妥協95%）。代替光円錐に `みんなで一緒に未来へ`、`愉悦溢れる祝福` を掲載。
  - 会心目安が両サイトで割れるため `targetDefinitions: []`（比較表への数値目標登録なし）を維持し、`targetContext` の更新日・妥協目安・代替光円錐を最新化。
- **星魂 6凸（`guide.batch33.b00025`）**:
  - Game8・GameWith・Prydwen の3サイト共通で記載されている「すでに基礎耐性が0の場合、代わりにその属性耐性-20%」の括弧内追記を反映。
- **編成・出典日付**:
  - GameWith（2026-12-25更新）が星神★アッハ入りの理想編成（`team-hsr-星神★アッハ-b31-1`）を第1案として掲載したため、`team-hsr-銀狼Lv.999-b33-1` の `communitySources` 注記と `checkedAt` を更新。
  - `dataAsOf: "2026-12-30"`、`updatedAt: "2026-12-31"` へ更新（`content/guideMetadata.ts`、`content/guideDefinitions_batch33.ts`、`content/teamBatch33.ts`）。

---

## 2. 3ゲーム推奨編成見直し（`party-links` 採否一覧）

### 採用（表示枠を更新した6名）

| ゲーム | キャラ | 追加した共有編成 | 外した編成 | 本人ガイド出典・根拠 |
| --- | --- | --- | --- | --- |
| HSR | 爻光 | `team-hsr-星神★アッハ-b31-1`（銀狼Lv.999・星神★アッハ・爻光・パール） | `curated-hsr-爻光-3`（3枠制限） | Game8（2026-12-30更新）https://game8.jp/houkaistarrail/754019 第1案と一致 |
| HSR | パール | `team-hsr-星神★アッハ-b31-1`（銀狼Lv.999・星神★アッハ・爻光・パール） | なし（空き枠へ追加） | GameWith（2026-12-25更新）https://gamewith.jp/houkaistarrail/article/show/572184 第1案（銀狼愉悦編成）と一致 |
| HSR | 緋英 | `team-hsr-銀狼Lv.999-b33-1`（銀狼Lv.999・緋英・爻光・パール） | なし（空き枠へ追加） | Game8（2026-12-30更新）https://game8.jp/houkaistarrail/756941 W愉悦2アタッカー編成と一致 |
| 原神 | オデット | `team-genshin-アナスターシャ-b34-2`（ヴェスナ・アナスターシャ・オデット・ヴォジャニーツァ） | なし（空き枠へ追加） | Game8（2026-12-31更新）https://game8.jp/genshin/793984 第2案と一致 |
| 原神 | ヴェスナ | `team-genshin-アナスターシャ-b34-2`（ヴェスナ・アナスターシャ・オデット・ヴォジャニーツァ） | なし（空き枠へ追加） | Game8（2026-12-31更新）https://game8.jp/genshin/793989 第1案と一致 |
| ZZZ | ロビン | `team-zzz-サンブリンガー-b32-1`（サンブリンガー・ロクシー・ロビン）、`team-zzz-サンブリンガー-b32-2`（サンブリンガー・ノルムー・ロビン） | `team-zzz-ロビン-b32-1`、`team-zzz-ロビン-b32-3`（3枠制限） | Game8（2026-12-30更新）https://game8.jp/zenless/835813 第1案・第3案と一致（第2案は既存の `team-zzz-ロビン-b32-2` を維持） |

### 見送り再確認（2026-12-31 に本人ガイドを再照合）

| ゲーム | キャラ | 見送り編成 | 確認先と理由 |
| --- | --- | --- | --- |
| HSR | 爻光 | `team-hsr-銀狼Lv.999-b33-1` | Game8（2026-12-30）に銀狼Lv.999＋緋英の同時編成は未掲載 |
| HSR | パール | `team-hsr-銀狼Lv.999-b33-1` | GameWith（2026-12-25）・Game8（2026-12-30）に銀狼Lv.999＋緋英の同時編成は未掲載 |
| HSR | ロビン・夏空の歌 | `team-hsr-エレン-b35-1` | GameWith（2026-12-25）・Game8（2026-12-30）にエレン・アストラ編成は未掲載 |
| HSR | 千冶・刃 | `team-hsr-エレン-b35-2` | Game8（2026-12-29）にエレン・アストラ編成は未掲載 |
| HSR | フォフォ | `team-hsr-エレン-b35-1/2`, `team-hsr-アストラ・ヤオ-b35-1/2` | Game8（2026-12-15）にVer.4.8コラボ編成は未掲載 |
| HSR | 丹恒・飲月 | `team-hsr-アストラ・ヤオ-b35-1` | Game8（2026-12-17）にアストラ・ヤオ入りは未掲載 |
| HSR | 花火 | `team-hsr-アストラ・ヤオ-b35-1` | Game8（2026-12-15）にアストラ・ヤオ入りは未掲載 |
| HSR | アグライア | `team-hsr-アストラ・ヤオ-b35-2` | Game8（2026-12-15）にアストラ・ヤオ入りは未掲載 |
| HSR | キュレネ | `team-hsr-アストラ・ヤオ-b35-2` | Game8（2026-12-30）にアストラ・ヤオ入りは未掲載 |
| 原神 | アナスターシャ | `team-genshin-ダニカ-b34-1` | Game8（2026-12-31）にダニカ主力・バレリー入りは未掲載 |
| 原神 | 八重神子 | `team-genshin-アナスターシャ-b34-1` | Game8（2026-12-28）にアナスターシャ・ダニカ入りは未掲載 |
| 原神 | オデット | `team-genshin-アナスターシャ-b34-1`, `b34-3`, `team-genshin-ダニカ-b34-1` | Game8（2026-12-31）掲載のサンドローネ案・ミティヤ案は1名構成差があり完全一致なし |
| 原神 | ヴォジャニーツァ | `team-genshin-アナスターシャ-b34-2` | Game8（2026-12-31）にアナスターシャ入りは未掲載 |
| 原神 | ミティヤ | `team-genshin-アナスターシャ-b34-3` | Game8（2026-12-30）にアナスターシャ・ダニカ入りは未掲載 |
| 原神 | バレリー | `team-genshin-ダニカ-b34-1` | Game8（2026-12-30）にダニカ・アナスターシャ入りは未掲載 |
| ZZZ | ロビン | `team-zzz-サンブリンガー-b32-3` | Game8（2026-12-30）に掲載あるが上位3案を優先し3枠制限で見送り（図鑑の別欄で参照可能） |
| ZZZ | サンブリンガー | `team-zzz-ロビン-b32-1` | Game8（2026-12-31）にクラレッタ・ロビン入りは未掲載 |
| ZZZ | クラレッタ | `team-zzz-ロビン-b32-1`, `b32-2` | Game8（2026-12-31）にロビン入りは未掲載 |
| ZZZ | ロクシー | `team-zzz-サンブリンガー-b32-1`, `team-zzz-ロビン-b32-2`, `b32-3` | Game8（2026-12-30）にロビン入りは未掲載 |
| ZZZ | ノルムー | `team-zzz-サンブリンガー-b32-2` | Game8（2026-12-30）にサンブリンガー・ロビン入りは未掲載 |
| ZZZ | ヴェリナ | `team-zzz-ロビン-b32-3` | Game8（2026-12-30）にロビン・ロクシー入りは未掲載 |
| ZZZ | 「トリガー」 | `team-zzz-サンブリンガー-b32-3` | Game8（2026-12-30）にサンブリンガー・ロビン入りは未掲載 |

---

## 3. 検証・ゴールデン比較・ベースライン・独立監査

### ゴールデン比較（作業前 `main` との差分確認）
- `pnpm exec tsx scripts/golden-snapshot.mjs compare --allow hsr:銀狼Lv.999,hsr:爻光,hsr:パール,hsr:緋英,genshin:オデット,genshin:ヴェスナ,zzz:ロビン`
  - `referenceCatalog`: 差分なし
  - `referenceCore`: 許容 7 名のみ
  - `referenceConstellations` / `catalogConstellations` / `guides`: 許容 1 名（銀狼Lv.999）のみ
  - `parties`: 許容 7 名のみ
  - 集計セクション（`ledger.nextBatch`, `history`, `metadata.hsr`）: 第36バッチ追加分のみ

### ベースライン更新（`content/coverage/baseline.v1.json`）
- 差分確認後に再採取（`rm` → `pnpm content:baseline snapshot` → `pnpm content:baseline compare` PASS / 279 characters）。
- `git diff content/coverage/baseline.v1.json` で変更されたのは `sections`（`ledger` / `history`）と対象 7 名（`hsr:1506`, `hsr:1502`, `hsr:1503`, `hsr:1505`, `genshin:10000150`, `genshin:10000143`, `zzz:1661`）のみ。

### 実行した検証コマンド（すべて PASS）
- `pnpm content:catalog-index check`: PASS
- `pnpm content:generate`: PASS
- `pnpm content:check`: PASS（28,692 sources, 3,974 sections）
- `pnpm check`（TypeScript）: PASS（型エラー 0）
- `pnpm test`（Vitest 全件）: PASS（157 passed, 1 skipped / 1,120 passed, 3 skipped。`GENERIC_ROLE_LIMITS` ラチェットは `主力・副火力: 498→497`, `支援・反応: 526→525`, `耐久・補助: 375→374` へ引き締め）
- `node --test scripts/*.test.mjs`（CI 対象 8 ファイル）: PASS（102 passed, 0 failed）
- `node scripts/check-skill-drift.mjs`: OK
- `pnpm build:api`: PASS
- `VITE_API_BASE_URL=https://http--hoyoverse-api--s48krvgv8tjs.code.run pnpm exec vite build --config vite.pages.config.ts`: PASS
- `pnpm exec tsx scripts/audit/party-links.mjs --strict`: 未対応 0 件（exit 0）
- `pnpm exec tsx scripts/audit/audit-characters.mjs --offline`: 279/279 精査済み、経路不一致 0 件、整合性警告 0 件
- `git diff --check`: 問題なし

### 独立品質監査（別コンテキスト・上位モデル）
- **P0（重要度「高」）**: 0 件
- **重要度「中」**: 0 件
- **重要度「低」**: 3 件（本メモ §3 の記録追記・`docs/実装ログ.md` への記録追記を即時対応済み。`batch30/34Characters.test.ts` の説明文は機能影響なし）
- **判定**: 承認（出典・数値整合、追記専用ログ、`/updates` 同一 PR 更新、ベースライン範囲、公開リポジトリ衛生すべて PASS）

