/**
 * 本番API の bundle（dist/index.js）を作る。package.json の build / build:api から呼ぶ。
 *
 * 用語集の翻訳生成物（content/translations/{en,zh-CN}/glossary_*.ts）は API が実行時に読まないため、
 * 空の records に置き換えて待機時のメモリを減らす。データファイル・生成器・tsx 実行・テストは全データを読む。
 * 置き換えが崩れた場合（対象が bundle に残る・対象外を置き換えた等）はビルドを失敗させる。
 * 設計: docs/修正設計書_本番APIのメモリ不足OOMKilled対策_2026-12-13.md §4.2
 */
import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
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
  console.log(`API bundle built: ${replaced.size} glossary translation files left out`);
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  buildApi().catch(error => {
    console.error(error instanceof Error ? error.message : "API build failed");
    process.exitCode = 1;
  });
}
