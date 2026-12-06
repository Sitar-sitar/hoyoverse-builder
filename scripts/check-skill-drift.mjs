#!/usr/bin/env node
// スキル・手順書の陳腐化と公開リポ向けの記述ルール違反を検出する（依存なし）。
// 使い方: node scripts/check-skill-drift.mjs [リポジトリのルート]
// 検査:
//   1. パス・npm script 実在検査（コード片の確定パスと pnpm の script 名）
//   2. 公開リポ絶対パス禁止検査（ドライブパス・Unix ホームパス）
//   3. 薄いアダプタ検査（.claude/skills/<name>/SKILL.md が正本 .agents/skills/<name>/SKILL.md を指す）
// 設計: docs/提案書_データ更新ルールとスキル体系の再整理_2026-12-06.md §5.1

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const PATH_PREFIXES = ["content/", "server/", "scripts/", "client/", "shared/", "docs/", ".agents/", ".claude/", ".github/"];
// テンプレート記号を含むトークンは確定パスではないので検査しない。
const TEMPLATE_SYMBOLS = /NN|YYYY|MM|DD|[{}<>*]/;
// ドライブパス（バックスラッシュ・スラッシュ両区切り）。https:// や hsr:1506 には一致しない。
const DRIVE_PATH = /\b[A-Za-z]:[\\/]/;
const HOME_PATHS = ["/Users/", "/home/"];
const PNPM_COMMAND = /(?:corepack )?pnpm (?:run )?([a-z0-9:_-]+)/g;
const PNPM_BUILTINS = new Set([
  "install", "i", "add", "remove", "update", "up", "exec", "dlx", "audit", "test", "run", "why", "list", "ls",
  "outdated", "prune", "rebuild", "store", "patch", "patch-commit", "dedupe", "fetch", "import", "link", "unlink",
  "config", "env", "init", "pack", "publish", "root", "bin", "licenses", "setup", "approve-builds", "create", "start",
]);

function listMarkdown(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return listMarkdown(full);
    return entry.name.endsWith(".md") ? [full] : [];
  });
}

function targetFiles(root) {
  const rootFiles = ["AGENTS.md", "CLAUDE.md"].map((name) => join(root, name)).filter((file) => existsSync(file));
  return [...rootFiles, ...listMarkdown(join(root, ".agents", "skills")), ...listMarkdown(join(root, ".claude", "skills"))];
}

// インラインのバッククォートとフェンスコードブロックの中身を行番号付きで返す。
function codeSnippets(text) {
  const snippets = [];
  let inFence = false;
  text.split("\n").forEach((line, index) => {
    if (line.trim().startsWith("```")) {
      inFence = !inFence;
      return;
    }
    if (inFence) {
      snippets.push({ line: index + 1, code: line });
      return;
    }
    for (const match of line.matchAll(/`([^`]+)`/g)) snippets.push({ line: index + 1, code: match[1] });
  });
  return snippets;
}

function pathTokens(code) {
  return code
    .split(/\s+/)
    .map((token) => token.replace(/^["'(]+/, "").replace(/[.,;:)"']+$/, ""))
    .filter((token) => PATH_PREFIXES.some((prefix) => token.startsWith(prefix)) && !TEMPLATE_SYMBOLS.test(token));
}

export function checkSkillDrift(root) {
  const errors = [];
  const packageJson = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const scriptNames = new Set(Object.keys(packageJson.scripts ?? {}));

  for (const file of targetFiles(root)) {
    const name = relative(root, file).replaceAll("\\", "/");
    const text = readFileSync(file, "utf8").replaceAll("\r\n", "\n");
    const fail = (line, message) => errors.push(`${name}:${line}: ${message}`);

    text.split("\n").forEach((lineText, index) => {
      if (DRIVE_PATH.test(lineText)) fail(index + 1, "ローカル絶対パス（ドライブパス）は書かない");
      for (const home of HOME_PATHS) {
        if (lineText.includes(home)) fail(index + 1, `ホームディレクトリの絶対パス（${home}）は書かない`);
      }
    });

    for (const { line, code } of codeSnippets(text)) {
      for (const token of pathTokens(code)) {
        if (!existsSync(join(root, token))) fail(line, `存在しないパス: ${token}`);
      }
      for (const match of code.matchAll(PNPM_COMMAND)) {
        const script = match[1];
        if (script.startsWith("-")) continue;
        if (!scriptNames.has(script) && !PNPM_BUILTINS.has(script)) fail(line, `package.json に無い pnpm コマンド: ${script}`);
      }
    }
  }

  for (const file of listMarkdown(join(root, ".claude", "skills"))) {
    const match = relative(join(root, ".claude", "skills"), file).replaceAll("\\", "/").match(/^([^/]+)\/SKILL\.md$/);
    if (!match) continue;
    const canonical = `.agents/skills/${match[1]}/SKILL.md`;
    const name = `.claude/skills/${match[1]}/SKILL.md`;
    if (!readFileSync(file, "utf8").includes(canonical)) errors.push(`${name}: 正本 ${canonical} への参照が無い`);
    if (!existsSync(join(root, canonical))) errors.push(`${name}: 正本 ${canonical} が存在しない`);
  }

  return errors;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const root = process.argv[2] ?? fileURLToPath(new URL("..", import.meta.url));
  const errors = checkSkillDrift(root);
  if (errors.length > 0) {
    console.error(`check-skill-drift: ${errors.length} 件のエラー`);
    for (const error of errors) console.error(`  ${error}`);
    process.exit(1);
  }
  console.log("check-skill-drift: OK");
}
