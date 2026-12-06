import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { checkSkillDrift } from "./check-skill-drift.mjs";

const SCRIPT = fileURLToPath(new URL("./check-skill-drift.mjs", import.meta.url));
const roots = [];
const BS = String.fromCharCode(92); // バックスラッシュ

// 最小のリポジトリを一時ディレクトリに作る。skillBody は正本スキルの本文。
function makeRepo(skillBody, extraFiles = {}) {
  const root = mkdtempSync(join(tmpdir(), "skill-drift-"));
  roots.push(root);
  const files = {
    "package.json": JSON.stringify({ scripts: { "content:check": "x", check: "x" } }),
    "content/real.ts": "",
    "scripts/real.mjs": "",
    ".agents/skills/demo/SKILL.md": skillBody,
    ".claude/skills/demo/SKILL.md": "薄いアダプタ。`.agents/skills/demo/SKILL.md` を読む。\n",
    ...extraFiles,
  };
  for (const [name, content] of Object.entries(files)) {
    const full = join(root, name);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, content);
  }
  return root;
}

after(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

describe("check-skill-drift 正系", () => {
  it("実在するパス・script・URL・プレースホルダ表記はエラーにならない", () => {
    const body = [
      "実在: `content/real.ts` と `scripts/real.mjs`",
      "script: `corepack pnpm content:check` / `pnpm check` / `pnpm exec tsx scripts/real.mjs` / `pnpm install --frozen-lockfile`",
      "テンプレート記号は対象外: `content/ja/guides/<module>.ts` `docs/batch-NN-research-notes.md` `content/{a,b}.ts` `server/*.test.ts`",
      "誤検知しない表記: https://example.com/a hsr:1506 `content:check` `<drive>:" + BS + "` `<drive>:/`",
      "```bash",
      "node scripts/real.mjs",
      "```",
    ].join("\n");
    assert.deepEqual(checkSkillDrift(makeRepo(body)), []);
  });

  it("コード片の外の文章は実在検査の対象にしない", () => {
    assert.deepEqual(checkSkillDrift(makeRepo("本文に content/ghost.ts と書いても、バッククォートが無ければ対象外")), []);
  });
});

describe("check-skill-drift 負系", () => {
  it("存在しないパス（インライン）を検出する", () => {
    const errors = checkSkillDrift(makeRepo("`content/ghost.ts` を編集する"));
    assert.equal(errors.length, 1);
    assert.match(errors[0], /存在しないパス: content\/ghost\.ts/);
  });

  it("存在しないパス（フェンスコードブロック内）を検出する", () => {
    const errors = checkSkillDrift(makeRepo("```bash\nnode scripts/ghost.mjs\n```"));
    assert.equal(errors.length, 1);
    assert.match(errors[0], /scripts\/ghost\.mjs/);
  });

  it("CRLF 改行の本文でも存在しないパスを検出する", () => {
    const body = ["説明", "```bash", "node scripts/ghost.mjs", "```", "`content/ghost.ts`", ""].join("\r\n");
    assert.equal(checkSkillDrift(makeRepo(body)).length, 2);
  });

  it("package.json に無い pnpm コマンドを検出する", () => {
    const errors = checkSkillDrift(makeRepo("`corepack pnpm ghost:run` を実行する"));
    assert.equal(errors.length, 1);
    assert.match(errors[0], /ghost:run/);
  });

  it("バックスラッシュ区切りのドライブパスを検出する", () => {
    const errors = checkSkillDrift(makeRepo(`作業先は ${"C"}:${BS}work${BS}repo`));
    assert.equal(errors.length, 1);
    assert.match(errors[0], /ドライブパス/);
  });

  it("スラッシュ区切りのドライブパスを検出する", () => {
    const errors = checkSkillDrift(makeRepo(`cd ${"D"}:/work/repo`));
    assert.equal(errors.length, 1);
    assert.match(errors[0], /ドライブパス/);
  });

  it("ユーザーディレクトリ（/Users/・/home/）を検出する", () => {
    assert.match(checkSkillDrift(makeRepo("設定は /Users/someone/x にある")).join("\n"), /\/Users\//);
    assert.match(checkSkillDrift(makeRepo("設定は /home/someone/x にある")).join("\n"), /\/home\//);
  });

  it("AGENTS.md の絶対パスも検出する", () => {
    const root = makeRepo("問題なし", { "AGENTS.md": `参照: ${"E"}:${BS}a${BS}b\n` });
    assert.match(checkSkillDrift(root).join("\n"), /AGENTS\.md:1/);
  });

  it("アダプタが正本を参照していない・正本が無い場合を検出する", () => {
    const noRef = makeRepo("ok", { ".claude/skills/demo/SKILL.md": "参照なし\n" });
    assert.match(checkSkillDrift(noRef).join("\n"), /への参照が無い/);
    const orphan = makeRepo("ok", { ".claude/skills/orphan/SKILL.md": "`.agents/skills/orphan/SKILL.md` を読む\n" });
    assert.match(checkSkillDrift(orphan).join("\n"), /存在しない/);
  });
});

describe("check-skill-drift CLI", () => {
  it("エラーが無ければ終了コード 0、あれば 1", () => {
    const ok = makeRepo("`content/real.ts`");
    assert.match(execFileSync(process.execPath, [SCRIPT, ok], { encoding: "utf8" }), /OK/);
    const ng = makeRepo("`content/ghost.ts`");
    const result = spawnSync(process.execPath, [SCRIPT, ng], { encoding: "utf8" });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /ghost\.ts/);
  });
});
