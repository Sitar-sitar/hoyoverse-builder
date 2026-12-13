/**
 * 本番API の bundle（dist/index.js）を作る。package.json の build / build:api から呼ぶ。
 *
 * 用語集の翻訳生成物（content/translations/{en,zh-CN}/glossary_*.ts）は API が実行時に読まないため、
 * 空の records に置き換えて待機時のメモリを減らす。データファイル・生成器・tsx 実行・テストは全データを読む。
 * 置き換えが崩れた場合（対象が bundle に残る・対象外を置き換えた等）はビルドを失敗させる。
 * 設計: docs/修正設計書_本番APIのメモリ不足OOMKilled対策_2026-12-13.md §4.2
 *
 * 出力（dist/index.js）は全 ASCII にする（段階2c、§4.5）。V8 は1文字でも非 ASCII があるソース文字列を2バイト形式で
 * 保持し、大きさが倍になるため。esbuild が残す正規表現・コメントの非 ASCII を \uXXXX に置き換える。
 * 実行は `node scripts/build-api.mjs --run`（引数が無いと使い方を出して終了コード1。import しただけでは何も実行しない）。
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = fileURLToPath(new URL("../", import.meta.url));
const NAMESPACE = "empty-glossary-translation";
const LANGUAGES = ["en", "zh-CN"];
// 大文字小文字を区別する（UI 翻訳の *Glossary* / *_glossary1 は対象外）。
const TARGET = /^content\/translations\/(en|zh-CN)\/glossary_[^/]+\.ts$/;

/** リポジトリ直下からの相対パス（区切りは / か \）が、用語集の翻訳生成物かを返す。 */
export function isGlossaryTranslation(relativePath) {
  return TARGET.test(relativePath.replace(/\\/g, "/"));
}

/** ディスク上にある置き換え対象の一覧。 */
export function glossaryTranslationFiles(directory = root) {
  return LANGUAGES.flatMap(language => readdirSync(path.join(directory, "content/translations", language))
    .map(name => `content/translations/${language}/${name}`))
    .filter(isGlossaryTranslation)
    .sort();
}

/**
 * ビルド結果の検査。問題が無ければ空配列を返す。
 * inputs は metafile の inputs のパス。置き換えた仮想モジュールは namespace 付きなのでパターンに当たらない。
 */
export function exclusionErrors({ inputs, replaced, onDisk }) {
  const errors = [];
  const bundled = inputs.filter(isGlossaryTranslation);
  if (bundled.length) errors.push(`check 1: glossary translations remain in the bundle: ${bundled.join(", ")}`);
  const missing = onDisk.filter(file => !replaced.includes(file));
  const extra = replaced.filter(file => !onDisk.includes(file));
  if (!onDisk.length) errors.push("check 2: no glossary translation files found on disk");
  else if (missing.length || extra.length) {
    errors.push(`check 2: replaced files differ from files on disk (not replaced: ${missing.join(", ") || "none"}; not on disk: ${extra.join(", ") || "none"})`);
  }
  const unrelated = replaced.filter(file => !isGlossaryTranslation(file));
  if (unrelated.length) errors.push(`check 3: replaced files outside the pattern: ${unrelated.join(", ")}`);
  return errors;
}

/** 置き換えで意味が変わる箇所の説明用に、行・列と前後40文字（非 ASCII は \\uXXXX、改行は \\n）を返す。 */
function locate(text, index) {
  const before = text.slice(0, index);
  const line = before.split("\n").length;
  const column = index - (before.lastIndexOf("\n") + 1) + 1;
  const excerpt = text.slice(Math.max(0, index - 40), index + 41).replace(/[^\x20-\x7e]/g,
    char => char === "\n" ? "\\n" : `\\u${char.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")}`);
  return `line ${line}, column ${column}: ${excerpt}`;
}

/**
 * esbuild の出力の非 ASCII（0x7F 超の UTF-16 コード単位）を \uHHHH（大文字）に置き換える。BMP 外はサロゲート単位ごと。
 * 意味が変わりうる次の2つは、置き換えずに例外を投げる（設計 §4.5.2）。
 * 1. 直前に連続する \ が奇数個の非 ASCII（\ + 文字 が別の意味になる）
 * 2. U+2028・U+2029（行終端。コメント中にあると置き換えで次の行がコメントに入る）
 */
export function toAsciiSource(text) {
  const pattern = /[^\x00-\x7f]/g;
  const parts = [];
  let last = 0;
  let escaped = 0;
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
    const index = match.index;
    const code = text.charCodeAt(index);
    if (code === 0x2028 || code === 0x2029) throw new Error(`U+${code.toString(16).toUpperCase()} (line terminator) in API bundle at ${locate(text, index)}`);
    let slashes = 0;
    while (text.charCodeAt(index - 1 - slashes) === 0x5c) slashes++;
    if (slashes % 2 === 1) throw new Error(`non-ASCII character after a backslash in API bundle at ${locate(text, index)}`);
    parts.push(text.slice(last, index), `\\u${code.toString(16).toUpperCase().padStart(4, "0")}`);
    last = index + 1;
    escaped++;
  }
  parts.push(text.slice(last));
  const result = parts.join("");
  if (/[^\x00-\x7f]/.test(result)) throw new Error("non-ASCII characters remain after escaping");
  return { text: result, escaped };
}

function emptyGlossaryTranslations(replaced) {
  return {
    name: NAMESPACE,
    setup(context) {
      context.onResolve({ filter: /glossary_/ }, async args => {
        if (args.pluginData === NAMESPACE) return undefined; // 下の resolve() からの再入。
        const resolved = await context.resolve(args.path, {
          kind: args.kind, importer: args.importer, namespace: args.namespace,
          resolveDir: args.resolveDir, pluginData: NAMESPACE,
        });
        if (resolved.errors.length || resolved.external) return undefined;
        const file = path.relative(root, resolved.path).replace(/\\/g, "/");
        if (!isGlossaryTranslation(file)) return undefined;
        replaced.add(file);
        return { path: file, namespace: NAMESPACE };
      });
      context.onLoad({ filter: /.*/, namespace: NAMESPACE }, () => ({ contents: "export const records = {};", loader: "js" }));
    },
  };
}

async function buildApi() {
  const replaced = new Set();
  const result = await build({
    absWorkingDir: root,
    entryPoints: ["server/_core/index.ts"],
    platform: "node",
    packages: "external",
    bundle: true,
    format: "esm",
    outdir: "dist",
    write: false,
    metafile: true,
    logLevel: "info",
    plugins: [emptyGlossaryTranslations(replaced)],
  });
  const errors = exclusionErrors({
    inputs: Object.keys(result.metafile.inputs),
    replaced: [...replaced].sort(),
    onDisk: glossaryTranslationFiles(),
  });
  if (errors.length) throw new Error(errors.join("\n"));
  const outputs = result.outputFiles ?? [];
  if (outputs.length !== 1 || path.relative(root, outputs[0].path).replace(/\\/g, "/") !== "dist/index.js") {
    throw new Error(`expected exactly one output dist/index.js, got: ${outputs.map(file => path.relative(root, file.path)).join(", ") || "none"}`);
  }
  const ascii = toAsciiSource(outputs[0].text);
  // 壊れた dist/index.js を残さないよう、一時ファイルで構文を確かめてから名前を変える。
  mkdirSync(path.join(root, "dist"), { recursive: true });
  const temporary = path.join(root, "dist/index.check.mjs");
  writeFileSync(temporary, ascii.text);
  const check = spawnSync(process.execPath, ["--check", temporary], { encoding: "utf8" });
  if (check.status !== 0) {
    rmSync(temporary, { force: true });
    throw new Error(`escaped API bundle failed node --check: ${check.stderr || check.error?.message || "unknown error"}`);
  }
  renameSync(temporary, path.join(root, "dist/index.js"));
  console.log(`API bundle is ASCII: ${ascii.escaped} non-ASCII code units escaped`);
  console.log(`API bundle built: ${replaced.size} glossary translation files left out`);
}

// import されただけでは実行しない（vitest 等）。package.json は `--run` を付けて呼ぶ（設計 §9.1 U-12）。
if (process.argv[1] && path.basename(process.argv[1]) === "build-api.mjs") {
  if (!process.argv.includes("--run")) {
    console.error("Usage: node scripts/build-api.mjs --run");
    process.exitCode = 1;
  } else {
    buildApi().catch(error => {
      console.error(error instanceof Error ? error.message : "API build failed");
      process.exitCode = 1;
    });
  }
}
