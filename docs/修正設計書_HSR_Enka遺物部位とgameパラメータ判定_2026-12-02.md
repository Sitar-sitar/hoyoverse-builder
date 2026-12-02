# 設計書：HSR Enka経路の遺物部位と、URLのgameパラメータ判定の修正

2026-12-02 のコード全体レビューで見つかった不具合2件を直す。どちらも実際に動かして再現した。

- **作成日**: 2026-12-02
- **対象アプリ**: hoyoverse-builder
- **種別**: 修正設計書
- **対象バージョン**: main（本番反映は別途指示があった場合のみ）
- **前提コミット**: 02e4f03
- **ステータス**: 実装・本番反映済み（2026-12-02、反映コミット `6c6edbf` / PR #255 / main `b6f326e`）
- **関連**: [修正設計書_HSR_Enkaフォールバック最終ステータス算出_2026-09-08.md](修正設計書_HSR_Enkaフォールバック最終ステータス算出_2026-09-08.md)、[実装ログ](実装ログ.md)

---

## 1. 目的・背景

### 1.1 不具合A：Enka経路で遺物の部位が配列の順番で決まる

- `server/enkaFallback.ts` の `normalizeEnkaPayload` は、遺物の部位名を `slots[relicIndex]`（配列の何番目か）で決めている。Enka の遺物データには部位番号 `type`（1=頭部、2=手部、3=胴体、4=脚部、5=次元界オーブ、6=連結縄）があるのに使っていない。
- 再現：部位2〜6の5個だけを渡すと、部位名は「頭部・手部・胴体・脚部・次元界オーブ」になり、1つずつずれる。
- 影響：`equipmentActionsFor`（`server/buildAdvisor.ts`）は部位名で装備中の遺物を探す。そのため、頭部などが欠けたキャラでは「胴体の主ステータスを変更」といった強化提案が、実際には別部位の遺物を見て出てしまう。

### 1.2 不具合B：gameパラメータでJavaScriptの組み込み名が通る

- `client/src/pages/CharacterCatalog.tsx` と `client/src/pages/Home.tsx` は、URLの `?game=` を `requestedGame in GAMES` で判定している。`in` はオブジェクトが継承している名前（`constructor`、`__proto__`、`toString` など）でも true になる。
- 再現：`/characters?game=constructor` を開くと、図鑑の一覧 `catalog.games["constructor"]` が関数になり、`entries.some is not a function` で例外が出てエラー画面になる。
- 照会ページ（`/?game=constructor`）は落ちないが、どのゲームのボタンも選択状態にならず、ゲーム名やUIDの入力例が空になる。

## 2. スコープ

### 2.1 IN

- 不具合A：Enka経路の遺物の `slot` を `type` から決める。
- 不具合B：2画面の `game` パラメータ判定を、`GAMES` 自身が持つキーだけを受け付ける形にする。
- それぞれの再現テスト。

### 2.2 OUT

- MiHoMo経路（`server/buildAdvisor.ts` の `parseCharacter`）の部位判定。こちらも `hsrSlots[index]` を優先しているが、MiHoMo の応答に部位を表す項目があるかを確認できていないため、推測では直さない（§10）。
- 遺物の表示名「遺物 N」（並び順の番号）。部位とは別の表示なので変えない。
- 遺物の並び順。Enka の応答の順のまま返す。
- 用語集ページの `game` 判定（`Glossary.tsx`）。今回の判定方式とは別の実装で、同じ問題は確認していない。

## 3. 全体方針

- 不具合A：部位は `type` だけで決める。`type` が 1〜6 の整数でないときは部位を推測せず `slot` を空（`undefined`）にする。部位が空の遺物は強化提案の照合に使われない（照合は `relic.slot ?? relic.name` で、名前「遺物 N」は部位名と一致しない）。配列の順番に戻す案は、今回の不具合そのものを再び起こすので採らない。
- 不具合B：`Object.hasOwn(GAMES, requestedGame)` で判定する。`tsconfig.json` の `lib` は `esnext` のため型も使える。共通関数にはまとめない（2か所・1行ずつで、抽象化に見合わない）。

## 4. 詳細仕様

### 4.1 不具合A（`server/enkaFallback.ts`）

- `normalizeEnkaPayload` の遺物生成で、部位名の配列 `slots` は今と同じ6件を使い、添字を `relicIndex` から `type - 1` に変える。
- `type` は `num(relic.type)` で読み、1〜6 の整数のときだけ部位名を入れる。それ以外は `slot: undefined`。
- `id`（`${tid}-${type}`）、`name`（「遺物 N」）、`main`・`subs`、合算（`relicContributions`）は変えない。

### 4.2 不具合B（`client/src/pages/CharacterCatalog.tsx`・`client/src/pages/Home.tsx`）

- `const initialGame = (requestedGame && requestedGame in GAMES ? requestedGame : "hsr") as GameId;` を、`Object.hasOwn(GAMES, requestedGame)` を使う判定に置き換える。`hsr`・`genshin`・`zzz` 以外は従来どおり `hsr` になる。

## 5. 既存機能の非破壊（チェックリスト）

- [ ] 部位1〜6がそろった遺物では、部位名が従来と同じになる。
- [ ] Enka経路の最終ステータス算出（会心率・セット効果・速度など）は変わらない。
- [ ] `?game=hsr|genshin|zzz` は従来どおりそのゲームで開く。
- [ ] `?game=` が無い・不正な値のときは従来どおり HSR で開く。

## 6. 変更ファイルと差分の粒度

1. `server/buildAdvisor.test.ts`：不具合Aの再現テストを追加（Enka最終ステータスの describe 内）。
2. `server/enkaFallback.ts`：部位を `type` で決める（数行）。
3. `client/src/pages/GameParam.test.tsx`（新規）：不具合Bの再現テスト（図鑑と照会ページ）。
4. `client/src/pages/CharacterCatalog.tsx`・`client/src/pages/Home.tsx`：判定を1行ずつ変更。

## 7. リスクと割り切り

- Enka が `type` を返さなくなった場合、部位が空になり、主ステータスを変更する提案の照合では装備中の遺物が見つからない扱いになる。誤った部位を見て提案するよりは安全側と判断する。
- 戻すときは該当コミットを revert するだけでよい（データ・DBの変更なし）。

## 8. テスト・検証

- 再現テスト（修正前に失敗することを確認してから直す）
  - A：部位2〜6の遺物だけを渡すと、`slot` が「手部・胴体・脚部・次元界オーブ・連結縄」になる。`type` が範囲外の遺物は `slot` が空。強化提案は `slot` で遺物を照合するため、部位名が正しければ提案も正しい遺物を見る。
  - B：`/characters?game=constructor` で例外が出ず、HSR の図鑑として開く。
  - B：`/?game=__proto__` で HSR が選択状態になる。
- 全体：`vitest run`、`tsc --noEmit`。

## 9. 受け入れ条件

- [ ] §8 の再現テストが修正前に失敗し、修正後に合格する。
- [ ] 既存のテストがすべて合格し、型チェックのエラーが0件。

## 10. 未確定・要確認事項

- MiHoMo（`api.mihomo.me/sr_info_parsed`）の遺物に部位を表す項目があるか。ある場合は同じ方式で直す。無い場合は遺物IDの末尾で部位が分かるかを確認する。どちらも実際の応答で確かめてから別の修正として扱う。

---

## 変更履歴

| 日付 | 内容 |
|---|---|
| 2026-12-02 | 新規作成。 |
| 2026-12-02 | 実装済みに更新（`6c6edbf`）。再現テスト7件が修正前に失敗・修正後に合格、全テスト・型検査・content:check 成功。 |
| 2026-12-02 | 本番反映済みに更新。PR #255 を main `b6f326e` にマージし、Pages・API 配備（run 46897986892）成功。本番 API の版が `b6f326e` と一致。実UIDでの部位表示とブラウザでの図鑑URL確認は未実施。 |
