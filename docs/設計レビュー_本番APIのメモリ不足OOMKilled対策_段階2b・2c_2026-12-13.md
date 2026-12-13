# 設計レビュー：本番APIのメモリ不足（OOMKilled）対策 段階2b・2c

- **対象アプリ**: hoyoverse-builder
- **種別**: 設計レビュー（独立コンテキスト、reviewer）
- **対象**: ブランチ `docs/oom-stage3-design-20261213`、差分 `d5eaaab..0a2a518`（設計書の §1.6・§2.1・§3.1・§3.3〜§3.5・§4.4〜§4.6・§5〜§8.5・§9.1）
- **設計書（正本）**: [修正設計書_本番APIのメモリ不足OOMKilled対策_2026-12-13.md](修正設計書_本番APIのメモリ不足OOMKilled対策_2026-12-13.md)
- **関連**: [実装レビュー_本番APIのメモリ不足OOMKilled対策_段階2_2026-12-13.md](実装レビュー_本番APIのメモリ不足OOMKilled対策_段階2_2026-12-13.md)（m-1・m-2） / [実装ログ.md](実装ログ.md) Phase 82
- **前提**: 段階1・2は本番反映済み（main `26f0f0c`）。U-9〜U-15 は利用者が推奨案で確定済み
- **ラウンド**: 1/3
- **判定**: **APPROVE**（Blocker 0 / Major 0 / Minor 4 / Nit 4）

---

## 1. 結論

段階2c（bundle の全 ASCII 化）と段階2b（用語集の日本語原文を API bundle から外し、公開原文数を生成値にする）の設計は、現行コードと実際の esbuild 出力に照らして実装できる。応答・`contentRevision`・管理画面の原文数を変えずに、待機時メモリを減らせる見込みがある。古い生成値のまま配備される経路も見つからなかった。

Minor 4件は、テストの範囲と記述の食い違い。どれも実装時に直せる。設計の方針は変えなくてよい。

---

## 2. 再現した事実（本レビュー、Windows・Node 24.22.1・esbuild 0.25.12、出力はメモリ上と作業用一時ディレクトリだけ。作業後に削除）

| 確認 | 結果 |
| --- | --- |
| 現行コード（`0a2a518`、段階2の plugin なし）を `write: false` で esbuild | 出力は `dist/index.js` の1つ、38.1 M 文字。非 ASCII は **976 コード単位 / 34 行**（正規表現4行と、`//`・`/** */` コメント30行）。U+2028/2029 は0、`\`＋非 ASCII は0、サロゲートは0。§1.6 の記述と一致 |
| 設計 §4.5.2 どおりの `toAsciiSource` を試作して上の出力に適用 | 976 個を置き換え、残りの非 ASCII は0。書き出したファイルで `node --check` が通る |
| 置き換え前後の正規表現の照合（4か所＋`/[😀-😂]/u`・`/v`・`/^.$/u`） | `new RegExp(置換後の本文)` と、置換後のリテラルの評価の両方で、ひらがな・カタカナ・全角空白・BMP 外の文字・孤立サロゲート・空文字列の結果がすべて一致 |
| タグ付きテンプレート `String.raw` の置き換え | raw 値が `あ` に変わる（§4.5.3 の想定どおり。出力から見分けられないので、ソース側の検査が要る） |
| `\あ`（奇数個の `\`） / `[\\あ]`（偶数個） | 前者は失敗、後者は `[\\あ]` に置き換わる（意味は同じ） |
| 2b の plugin（規則2つ、`onResolve` の filter は `glossary`）を試作してビルド | 置き換えは翻訳8＋日本語原文4の12ファイル。bundle 19.4 MB（§1.6 実験② の 19.3 MB と一致）。inputs に入力 `content/glossary/{categories,genshin,hsr,zzz}.ts` は残り、`ui_*_glossary1`・`ui_pages_Glossary` は置き換えない。非 ASCII は 976 のまま（2b は ASCII 化と独立） |
| bundle の inputs の最上位ディレクトリ | `content` 388 / `server` 79 / `shared` 11 / **`drizzle` 1 / ルートの `vite.config.ts` 1** |
| tsx で全データの索引を作り、`legacy.glossary_*` 以外の section が参照する textRef | `term.*` は0件。`term.*` の原文は 16,018 件、公開原文数は 28,363 |
| `server/` で `term.` の文字列を持つファイル（テスト除く） | `server/content/glossary.ts` だけ（用語集 API の DTO 用） |
| `contentManifest()` の利用（`server/`、テスト除く） | `presentation.ts`・`routers.ts` は `.contentRevision`、`languageSettings.ts` は `.readyLanguages` だけ。`activeSections` / `plannedSections` を応答へ出す箇所は無い |
| 古い生成値の配備経路 | `Dockerfile.northflank` の `RUN pnpm build:api` → `pnpm content:check && node scripts/build-api.mjs`。`validate-api.yml`・`deploy-pages.yml` も `content:check` を先に実行。`glossary:sync` は最後に `content:generate` を呼ぶ。`.dockerignore` は `dist`・`tmp` を除外し、生成ファイルはビルドコンテキストに入る。`check` は生成ファイルの本文全体を計算値と比べるので、2行になっても片方だけ古い状態は通らない |
| vitest 4.1.12・`package.json` の `test` | `vitest run`（`--run` ではない）。既定のプールは forks（テストは子プロセスで動く）。vitest からの import で `--run` が付くことは通常ない（U-12 の前提は成り立つ。実行しての確認はしていない） |
| `node --check` と `"type": "module"` | `package.json` は `"type": "module"`。`node --check` は ESM の構文エラーを終了コード1で検出する |

---

## 3. 設計書突合表（追記分）

| 設計書節 | 確認内容 | 根拠 | 適合 |
| --- | --- | --- | --- |
| §1.6 追加調査 | 非 ASCII 976、正規表現4か所＋コメント、`charset: "ascii"` は既定 | §2 で再現 | OK |
| §3.5 方式比較 | 後処理（採用）、件数は生成ファイル（採用）、JSON.parse は不採用 | 代替案の評価は妥当。YAGNI に沿う | OK |
| §4.5.1 `write: false`・出力1つの確認・`node --check`・ログ行 | 実装可能 | §2 の試作 | OK（Nit N-1） |
| §4.5.2 置き換えと失敗条件 | 奇数個の `\`、U+2028/2029 で失敗。BMP 外は上位・下位を個別に | 試作で再現。正規表現の `u`/`v` フラグ・文字クラスの範囲でも意味は同じ | OK |
| §4.5.3 字句ごとの安全性 | 残るのは正規表現・タグ付きテンプレート・コメントだけ | 現出力の976個はすべて正規表現かコメント | OK |
| §4.5.4 タグ付きテンプレートのソース検査 | 範囲 `server/`・`shared/`・`content/` | bundle には `drizzle/`・`vite.config.ts` も入る | **Minor m-1** |
| §4.5.4 `toAsciiSource` のテスト | `new RegExp` で作り直して比べる | bundle ではリテラル。`v` フラグの例が無い | Nit N-2 |
| §4.6.1 規則の一覧・filter `glossary` | 置き換えは12ファイル、入力は残る | §2 の試作 | OK |
| §4.6.2 規則ごとの検査1〜3と4 | 仮想モジュールは namespace 付きでパターンに当たらない。入力4ファイルは inputs にある | §2 | OK |
| §4.6.3 `PUBLIC_SOURCE_COUNT` | `generate`/`check` が同じ計算から2値を書く・比べる。件数だけ古い経路は無い | `commands.ts:79-90` の現行構造 | OK |
| §4.6.4 manifest の `activeSections` の差 | 応答に出ない | §2 | OK |
| §4.6.6 manifest の前提テスト | 「`.activeSections` を読むのは `repository.ts` だけ」 | `repository.ts` は `activeSections:` を**定義**しているだけで `.activeSections` を読まない。分割代入・スプレッドも捕まえられない | **Minor m-2** |
| §4.6.5 `term.*` を使わないことの確認 | 静的テスト・起動・全キャラ参照応答の一致 | データ上は §2 で0件。コード側で `term.` の ID を組み立てる箇所の検出は応答比較頼み | Nit N-3 |
| §5・§8.5 応答の不変 | F→J、J→L の SHA-256 一致、原文数は vitest | 管理画面の値は bundle では定数なので、vitest の一致が実質の保証 | OK |
| §6 PR 3 の手順・§7.2 の J〜M | 実行できる | J・K は「2c だけ」の版。コミットの区切りと C 系での再生成の記述が無い | Nit N-4 |
| §8.4・§8.5 本番の比較値 | 「段階2の本番値（約397〜411 MiB）」 | §1.6・実装ログ Phase 82 は「約390〜430 MiB、08:52 に 397 MiB」 | **Minor m-3** |
| §9.1 U-12（段階2 m-1） | `--run` のときだけビルド | パス表記の問題は解消。`--run` を付け忘れたときは、成功扱いで何も作らない形が残る | **Minor m-4** |
| §9.1 U-11（段階2 m-2） | ピークは絶対値で前の版以下。増分とピーク時の heapUsed は記録 | m-2 の推奨どおり。§7.2 手順7・§8.3・§8.5 に反映済み | OK |
| §3.4 ロールバック | revert 1つで build スクリプト・`package.json`・生成ファイル・`commands.ts` が同時に戻る。データを変えていたら `content:generate` | 実行できる | OK |
| §6 手順書 | `content/glossary/README.md` に1行、`check-skill-drift` | 妥当 | OK |

---

## 4. 指摘

### m-1（Minor）タグ付きテンプレートのソース検査が bundle の入力をすべて覆っていない

- **該当箇所**: 設計書 §4.5.4（2つ目の項目）、§4.5.3 の表（タグ付きテンプレートの行）
- **事実**: 検査の範囲は `server/`・`shared/`・`content/` の `*.ts`。実際の bundle の inputs には `drizzle/`（1ファイル）とルートの `vite.config.ts` も入る（§2）。§4.5.3 は、出力からは見分けられない唯一の危険な字句を「ソース側の検査で禁止する」としている。なのにこの2か所は検査されず、そこに非 ASCII を含む `String.raw` 等が入ると raw 値が黙って変わる。今の出力に該当は無い。
- **推奨対応**（設計書の修正）: 検査の範囲を「API bundle の入力になりうるファイル」にする。案は2つ。(a) 範囲に `drizzle/` とリポジトリ直下の `*.ts` を足し、`.tsx`/`.mts` も対象にする。(b) 固定の一覧をやめ、`build-api.mjs` の metafile の inputs（namespace 付きを除く）を対象にする。(b) はビルドの中で TypeScript の parser を使う必要がある。テストを簡単に保つなら (a) で足りる。

### m-2（Minor）manifest の前提のテストが、書いてあるとおりには成り立たず、検出も弱い

- **該当箇所**: 設計書 §4.6.6（「manifest の前提」の項目）、§4.6.4
- **事実**: 「`.activeSections` / `.plannedSections` を読んでいるのが `server/content/repository.ts` だけ」とある。しかし `repository.ts` はこれらをオブジェクトのキーとして**作っている**だけで、`.activeSections` の形では読んでいない。今の `server/` と `client/src/` で `.activeSections` に当たるファイルは無い（`coverage.ts` の `const activeSections` はローカル変数）。また、文字列 `.activeSections` では、`const { activeSections } = contentManifest()` や `...contentManifest()` を応答に混ぜる変更を捕まえられない。本当に守りたいのは、API の実行時に manifest から `contentRevision` と `readyLanguages` 以外を使わないこと。
- **推奨対応**（設計書の修正）: テストを「`server/` のテスト以外のファイルで、`contentManifest()` の後に続くのが `.contentRevision` か `.readyLanguages` だけ（分割代入やスプレッドで使っていない）」に書き換える。例：`contentManifest()` の出現を数え、`contentManifest\(\)\.(contentRevision|readyLanguages)\b` の数と一致すること。`repository.ts` の定義と `scripts/` は除く。

### m-3（Minor）段階2の本番値の書き方が §1.6 と §8.4・§8.5 で食い違い、§8.5 の判定値があいまい

- **該当箇所**: 設計書 §1.6（約390〜430 MiB、08:52 に 397 MiB）、§8.4 の最後から2つ目の項目と §8.5 の最後から2つ目の項目（約397〜411 MiB）、設計書インデックスの同じ行。実装ログ Phase 82 の「本番反映」は約390〜430 MiB
- **事実**: §8.5 の受入「定常メモリが段階2の本番値（約397〜411 MiB）を下回る」は、397 と 411 のどちらを下回ればよいかが決まっていない。さらに、出典の §1.6・実装ログは 390〜430 MiB と書いている。§8.4 の見込み（約324〜338 MiB）も同じ範囲から計算していて、430 を使うと約357 MiB になる。
- **推奨対応**（設計書の修正）: 段階2の比較値を実装ログの値（約390〜430 MiB）にそろえる。§8.5 の判定は数値1つにする。例：「配備から30分以上たった後の定常メモリの最大が 397 MiB（段階2の 08:52 の値）を下回る」。もしくは「段階2の同じ時点（公開直後・24時間後）の最大を下回る」。§8.4 の見込みも範囲を直す。

### m-4（Minor）`--run` を付け忘れたときに、何も作らずに成功する形が残る（段階2の m-1 の再発の余地）

- **該当箇所**: 設計書 §6 の 3-1、§9.1 U-12
- **事実**: U-12 (b) で、パスの表記に左右される判定は無くなる。しかし、`node scripts/build-api.mjs` を `--run` なしで実行すると、ビルドせずに終了コード0で終わる。`package.json` 以外で呼ぶ人（手作業、§7.2 の測定版 J〜M の作業ツリー、文書にある過去のコマンド例）が付け忘れると、古い `dist/index.js` で測ったり確かめたりすることになる。Docker では `dist` を除外しているので、`package.json` を誤って変えたときは `dist/index.js` の無いイメージが成功扱いでできる（段階2 m-1 と同じ結果）。
- **推奨対応**（設計書の追記）: 次の2つのどちらか、または両方を 3-1 に足す。(1) `process.argv[1]` のファイル名が `build-api.mjs` なのに `--run` が無いときは、使い方を出して終了コード1にする（vitest からの import では `argv[1]` が vitest 側なので当たらない）。(2) §8.5 のビルドログ確認に加えて、3-9 で `docs/northflank-production.md` と測定手順の `node scripts/build-api.mjs` を `--run` 付きに直す。

### N-1（Nit）書き出しの途中で失敗したときの `dist/index.js`

- **該当箇所**: §4.5.1
- **事実**: `node --check` は書き出した後に実行するので、失敗すると構文の壊れた `dist/index.js` がローカルに残る（終了コードは1）。Docker・CI には影響しない。
- **推奨対応**: 一時ファイルに書いてから `node --check` を実行し、通ったら `dist/index.js` へ名前を変える。または失敗時に消す。実装時の判断でよい。

### N-2（Nit）`toAsciiSource` のテストは、正規表現をリテラルとして評価する形でも比べるとよい

- **該当箇所**: §4.5.4（1つ目の項目）
- **事実**: bundle の中では、置き換えた本文は正規表現**リテラル**として読まれる。`new RegExp(本文)` だけで比べても、本レビューの試作では結果は同じだった。それでも、リテラルの字句解析（`/` や `\` の扱い）は確かめていない。`v` フラグの例も無い。
- **推奨対応**: 置き換えた `/.../flags` の文字列を `new Function("return " + s)()` 等で評価した結果でも比べ、`v` フラグの例を1つ足す。

### N-3（Nit）`term.*` の ID をコードで組み立てる箇所の静的な検出

- **該当箇所**: §4.6.5 の1
- **事実**: 静的テストはデータ（原文と section の textRef）だけを見る。4モジュールのコードが `ja(\`term.${…}\`)` のように ID を組み立てる変更は、§5 の応答比較でしか気づけない。今、`server/` のテスト以外で `term.` を書いているのは `server/content/glossary.ts` だけ。
- **推奨対応**: 同じテストに「`server/` のテスト以外で文字列 `term.` を含むのは `server/content/glossary.ts` だけ」を足す（安く足せる）。

### N-4（Nit）測定版 J・K・M の作り方

- **該当箇所**: §6 の 3-2、§7.2 手順1（N-2 の記録）
- **事実**: J・K（2c だけ）を作るには、PR 3 の中で 3-2 と 3-3 の間にコミットの区切りが要る。C（`08dd7e0`）系の K・M では、段階2の G と同じく、生成ファイルを `content:generate` で作り直さないと `build:api` の `content:check` が通らない（2b からは `PUBLIC_SOURCE_COUNT` も変わる）。実装ログ Phase 82 では G で同じ対応をしている。
- **推奨対応**: 3-2 の後でコミットを分けること、K・M は作業ツリーで `content:generate` を実行すること（生成値を記録）を、§7.2 手順1か §6 に1行で足す。

---

## 5. 特に確認を求められた点への回答

1. **2c の後処理の安全性**：正規表現（`u` なし・`i`・`u`・`v`、文字クラスの範囲、BMP 外の文字のサロゲートペア）、コメント、`\` の直後、U+2028/2029 は、設計どおりで意味が変わらないか、失敗で止まる。試作でも確かめた。漏れは、タグ付きテンプレートの検査範囲（m-1）だけ。識別子・文字列・通常のテンプレートは esbuild がエスケープ済みで、対象が無い。トークンの間の空白も esbuild が印字し直す。`node --check` が構文の最後の網になる。
2. **2b の不変性と配備経路**：応答・`publicSourceCount`（生成値＋vitest で全データと照合）・`contentRevision`（変更なし）は変わらない。manifest の `activeSections` の差は応答に出ないが、テストの書き方を直す（m-2）。`term.*` はデータ上で0件、コード上も `glossary.ts` だけ（N-3）。古い生成値の経路は、Dockerfile・CI・`content:generate`/`check`・`glossary:sync` のどれにも無い。
3. **実装手順・測定・受入・ロールバック**：実行できる。比較値の食い違い（m-3）と、J・K・M の作り方の明記（N-4）だけ直す。
4. **段階2の m-1（U-12）・m-2（U-11）**：m-2 への対応は妥当。m-1 への対応はパスの問題を解消しているが、付け忘れたときの成功扱いが残る（m-4）。

---

## 6. 本レビューで実行した検証

| コマンド・操作 | 結果 |
| --- | --- |
| esbuild JS API（`node_modules/esbuild`）で `server/_core/index.ts` を `write: false` でビルドし、非 ASCII を行ごとに集計 | 976 / 34 行（§2） |
| 試作の `toAsciiSource` を適用し、作業用一時ディレクトリへ書き出して `node --check` | pass。非 ASCII の残り0 |
| 正規表現の同値性（RegExp 生成とリテラルの評価） | 不一致0 |
| 2b の plugin の試作ビルド | 置き換え12、19.4 MB、入力4ファイルは残る |
| `node node_modules/tsx/dist/cli.mjs`（`tmp/` に一時スクリプト、実行後に削除）で全データの索引を作り、`term.*` の参照を集計 | 非用語集 section からの参照0 |
| `git status --short` | 作業前後とも clean（作業用ファイルは削除済み） |

実行しなかったもの：bundle の起動（DB が要るため）、vitest・tsc（設計レビューで、コードの変更は無い）、Docker でのビルド、実 UID 照会、DB 接続。

---

## 7. 差し戻し先

なし（APPROVE）。m-1〜m-4 は architect が設計書へ反映してから、implementer が PR 3 に着手するのが望ましい。どれも方針は変えない記述の修正なので、利用者の再承認が要るかはメインセッションが判断する。
