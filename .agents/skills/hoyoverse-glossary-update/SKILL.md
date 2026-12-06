---
name: hoyoverse-glossary-update
description: Sitar-sitar/hoyoverse-builder の用語集（崩壊：スターレイル・原神・ゼンレスゾーンゼロのゲーム内用語、画面 /glossary）の用語を追加・修正・ID変更・削除し、組織・勢力の関係者連動まで更新するときの入口スキル。「用語集に◯◯を追加して」「用語の説明を直して」「用語IDを変えて」「勢力の所属キャラを更新して」と依頼されたら使う。手順の正本は content/glossary/README.md で、このスキルはチェック項目の見出しと該当節への案内だけを持つ。キャラクターのビルド・凸・推奨PTは hoyoverse-character-update、読み取り専用の全件監査は hoyoverse-character-audit を使う。
---

# 用語集の更新（HoYoverse Builder）

手順・書き方・エラーの直し方は**本スキルに書かない**。正本は [content/glossary/README.md](../../../content/glossary/README.md) で、二重管理を避けるため、ここには見出しと案内だけを置く。

## 使用モデル

出典の採否・未確認注記の要否・ネタバレ判定・勢力の関係者の範囲は判断を伴うため、上位モデル（そのセッションで利用可能な最上位モデル）で行い、低ティアへ委任しない。判断を伴わない誤記・表記の修正だけは標準モデルで完結してよい。用語 10 件以上の追加は、別コンテキストの上位モデルによる独立監査を行い、結果を PR 本文の「独立監査」節か照合チェック文書へ記録する（P0 相当 = 出典根拠不備・公開サイトの誤情報・品質ゲート違反が 0 件になるまで直す）。

## チェック項目（詳細は README の該当節）

- 編集先は 3 ファイルだけで、生成物は手で触らない — README §1
- 雛形と項目ごとの書き方・リンク記法 — README §2
- 作業別の手順（追加・修正・ID変更・削除・カテゴリ追加） — README §3
- 書き終えたらの検証コマンド（`pnpm glossary:sync` → `pnpm glossary:report` → `pnpm check` → `pnpm test`）と、`pnpm` が PATH に無い環境の代替コマンド — README §4
- 本番への出し方 — README §5
- 書き方の規則（要約・出典の方針・ネタバレの基準・更新履歴への必須記録） — README §6
- 組織・勢力の関係者の書き方（プレイアブル実装済みの人物は `otherCharacters` ではなく `characters`） — README §6
- エラーが出たときの直し方 — README §7

## 共通の原則

- 出典確認方針（全データ共通の 3 項目と、用語集の種別別規則）と、更新履歴（`/updates`）の同一 PR 必須化は [common-rules-and-matrix.md](../hoyoverse-character-update/references/common-rules-and-matrix.md) §1。用語集の出典方針の正本は `docs/修正設計書_用語集の出典確認方針_2026-11-21.md`。
- 更新種別 C（用語集）の触るファイル一覧は、同ファイル §2 の依存マトリクスの C 列。
- 勢力の関係者を更新すると、キャラ側の更新（`hoyoverse-character-update` の新キャラ追加モード）と連動する。新キャラが所属する `faction` の `characters` への追加は、そちらの手順（マトリクス層 3 ②）にも書いてある。
- 公開リポジトリなので、ローカルの絶対パス・個人データ・秘密情報を書かない。`node scripts/check-skill-drift.mjs` が成功すること（スキル・手順書を変えたとき）。
- push・PR 作成・`main` へのマージはユーザー承認後。マージすると Pages 公開が走る。
