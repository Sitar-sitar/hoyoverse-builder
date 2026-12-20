import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const REPO_ROOT = fileURLToPath(new URL("..", import.meta.url));
const SEMVER_RE = /^\d+\.\d+\.\d+$/;
const DOCKER_NODE_TAG_RE = /^(\d+\.\d+\.\d+)-bookworm-slim@sha256:[0-9a-f]{64}$/;
const SETUP_NODE_USES_RE = /^(\s*)(?:-\s+)?uses:\s*['"]?actions\/setup-node@[^\s'"]+['"]?$/;
const tempRoots = [];

function normalizeLf(text) {
  return String(text).replace(/\r\n?/g, "\n");
}

function stripYamlComment(line) {
  let quote = null;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quote) {
      if (ch === quote && (quote === "'" || line[i - 1] !== "\\")) quote = null;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      continue;
    }
    if (ch === "#" && (i === 0 || /\s/.test(line[i - 1]))) {
      return line.slice(0, i).trimEnd();
    }
  }
  return line.trimEnd();
}

function unquoteYamlScalar(raw) {
  const value = raw.trim();
  if ((value.startsWith("'") && value.endsWith("'")) || (value.startsWith('"') && value.endsWith('"'))) {
    return value.slice(1, -1);
  }
  return value;
}

function indentOf(line) {
  return line.length - line.trimStart().length;
}

function parseSetupNodeSteps(yamlText, relPath) {
  const lines = normalizeLf(yamlText).split("\n").map(stripYamlComment);
  const errors = [];
  let found = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const match = lines[i].match(SETUP_NODE_USES_RE);
    if (!match) continue;
    found += 1;

    let stepIndent;
    if (/^\s*-\s+uses:/.test(lines[i])) {
      stepIndent = indentOf(lines[i]);
    } else {
      stepIndent = indentOf(lines[i]) - 2;
      for (let back = i - 1; back >= 0; back -= 1) {
        const prev = lines[back];
        if (!prev.trim()) continue;
        const prevIndent = indentOf(prev);
        if (/^\s*-\s+/.test(prev) && prevIndent < indentOf(lines[i])) {
          stepIndent = prevIndent;
          break;
        }
        if (prevIndent < indentOf(lines[i]) && !/^\s*-\s+/.test(prev)) {
          break;
        }
      }
    }

    let stepStart = i;
    for (let back = i; back >= 0; back -= 1) {
      const prev = lines[back];
      if (!prev.trim()) continue;
      if (/^\s*-\s+/.test(prev) && indentOf(prev) === stepIndent) {
        stepStart = back;
        break;
      }
      if (indentOf(prev) < stepIndent) break;
    }

    let stepEnd = lines.length;
    for (let j = i + 1; j < lines.length; j += 1) {
      if (!lines[j].trim()) continue;
      if (indentOf(lines[j]) <= stepIndent) {
        stepEnd = j;
        break;
      }
    }

    let withIndent = null;
    const nodeVersions = [];
    const nodeVersionFiles = [];

    for (let k = stepStart; k < stepEnd; k += 1) {
      const line = lines[k];
      if (!line.trim()) continue;
      const ind = indentOf(line);
      const trimmed = line.trim();

      if (withIndent !== null && ind <= withIndent) {
        withIndent = null;
      }
      if (withIndent === null) {
        if (/^with:\s*$/.test(trimmed) && ind > stepIndent) {
          withIndent = ind;
        }
        continue;
      }

      const kv = trimmed.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
      if (!kv) continue;
      const [, key, rawVal] = kv;
      if (key === "node-version") nodeVersions.push(`${k + 1}:${rawVal}`);
      if (key === "node-version-file") nodeVersionFiles.push(unquoteYamlScalar(rawVal));
    }

    if (nodeVersions.length > 0) {
      errors.push(`${relPath}:${i + 1}: actions/setup-node must not hardcode node-version (${nodeVersions.join(", ")})`);
    }
    if (nodeVersionFiles.length !== 1 || nodeVersionFiles[0] !== ".node-version") {
      errors.push(
        `${relPath}:${i + 1}: actions/setup-node must specify node-version-file: .node-version exactly once (got ${JSON.stringify(nodeVersionFiles)})`,
      );
    }
  }

  return { found, errors };
}

export function checkNodeVersionConsistency(root) {
  const errors = [];
  const nodeVersionPath = join(root, ".node-version");
  if (!existsSync(nodeVersionPath)) {
    return [".node-version is missing"];
  }

  const nodeVersion = normalizeLf(readFileSync(nodeVersionPath, "utf8")).trim();
  if (!SEMVER_RE.test(nodeVersion)) {
    errors.push(`.node-version must be a strict X.Y.Z semver without 'v' prefix (got ${JSON.stringify(nodeVersion)})`);
  }

  const dockerfilePath = join(root, "Dockerfile.northflank");
  if (!existsSync(dockerfilePath)) {
    errors.push("Dockerfile.northflank is missing");
  } else {
    const dockerLines = normalizeLf(readFileSync(dockerfilePath, "utf8")).split("\n");
    let fromCount = 0;
    for (let i = 0; i < dockerLines.length; i += 1) {
      const trimmed = dockerLines[i].trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const fromMatch = trimmed.match(/^FROM\s+node:(\S+)(?:\s+AS\s+\S+)?$/i);
      if (!fromMatch) continue;
      fromCount += 1;
      const tagMatch = fromMatch[1].match(DOCKER_NODE_TAG_RE);
      if (!tagMatch) {
        errors.push(`Dockerfile.northflank:${i + 1}: FROM node must be <ver>-bookworm-slim@sha256:<64hex> (got ${fromMatch[1]})`);
      } else if (tagMatch[1] !== nodeVersion) {
        errors.push(`Dockerfile.northflank:${i + 1}: Node version ${tagMatch[1]} does not match .node-version ${nodeVersion}`);
      }
    }
    if (fromCount === 0) {
      errors.push("Dockerfile.northflank must contain at least one FROM node: line");
    }
  }

  const workflowsDir = join(root, ".github", "workflows");
  if (!existsSync(workflowsDir)) {
    errors.push(".github/workflows directory is missing");
  } else {
    const workflowFiles = readdirSync(workflowsDir)
      .filter((name) => name.endsWith(".yml") || name.endsWith(".yaml"))
      .sort();
    let totalSetupNode = 0;
    for (const name of workflowFiles) {
      const relPath = `.github/workflows/${name}`;
      const content = readFileSync(join(workflowsDir, name), "utf8");
      const result = parseSetupNodeSteps(content, relPath);
      totalSetupNode += result.found;
      errors.push(...result.errors);
    }
    if (totalSetupNode === 0) {
      errors.push(".github/workflows must contain at least one actions/setup-node step");
    }
  }

  return errors;
}

const VALID_DIGEST = "a".repeat(64);

function makeRepo(files) {
  const root = mkdtempSync(join(tmpdir(), "node-version-test-"));
  tempRoots.push(root);
  const defaults = {
    ".node-version": "22.24.0\n",
    "Dockerfile.northflank": `FROM node:22.24.0-bookworm-slim@sha256:${VALID_DIGEST}\n`,
    ".github/workflows/ci.yml": [
      "jobs:",
      "  test:",
      "    steps:",
      "      - name: Setup Node.js",
      "        uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0",
      "        with:",
      "          node-version-file: .node-version",
      "",
    ].join("\n"),
  };
  const merged = { ...defaults, ...files };
  for (const [rel, content] of Object.entries(merged)) {
    if (content === null) continue;
    const full = join(root, rel);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, content);
  }
  return root;
}

after(() => {
  for (const root of tempRoots) rmSync(root, { recursive: true, force: true });
});

describe("Node.js version consistency", () => {
  it("passes on the repository", () => {
    assert.deepEqual(checkNodeVersionConsistency(REPO_ROOT), []);
  });

  it("accepts CRLF line endings and quoted node-version-file", () => {
    const root = makeRepo({
      ".node-version": "24.24.0\r\n",
      "Dockerfile.northflank": `# comment\r\nFROM node:24.24.0-bookworm-slim@sha256:${VALID_DIGEST} AS builder\r\n`,
      ".github/workflows/ci.yml": [
        "jobs:",
        "  test:",
        "    steps:",
        "      - uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0",
        "        with:",
        "          node-version-file: '.node-version' # single source",
        "          # node-version: 22.24.0",
        "",
      ].join("\r\n"),
    });
    assert.deepEqual(checkNodeVersionConsistency(root), []);
  });

  it("fails when .node-version is missing or malformed", () => {
    assert.match(checkNodeVersionConsistency(makeRepo({ ".node-version": null })).join("\n"), /missing/);
    assert.match(checkNodeVersionConsistency(makeRepo({ ".node-version": "v22.24.0\n" })).join("\n"), /strict X\.Y\.Z/);
    assert.match(checkNodeVersionConsistency(makeRepo({ ".node-version": "22.24.0\n24.24.0\n" })).join("\n"), /strict X\.Y\.Z/);
  });

  it("fails when Dockerfile.northflank mismatches version, lacks digest, or has a mismatched stage", () => {
    const mismatch = makeRepo({
      "Dockerfile.northflank": `FROM node:22.23.5-bookworm-slim@sha256:${VALID_DIGEST}\n`,
    });
    assert.match(checkNodeVersionConsistency(mismatch).join("\n"), /does not match/);

    const noDigest = makeRepo({
      "Dockerfile.northflank": "FROM node:22.24.0-bookworm-slim\n",
    });
    assert.match(checkNodeVersionConsistency(noDigest).join("\n"), /sha256/);

    const multiStage = makeRepo({
      "Dockerfile.northflank": [
        `FROM node:22.24.0-bookworm-slim@sha256:${VALID_DIGEST} AS builder`,
        `FROM node:22.23.5-bookworm-slim@sha256:${VALID_DIGEST} AS runtime`,
      ].join("\n"),
    });
    assert.match(checkNodeVersionConsistency(multiStage).join("\n"), /Dockerfile\.northflank:2/);
  });

  it("fails per step when only one setup-node hardcodes node-version or mixes both keys", () => {
    const oneBad = makeRepo({
      ".github/workflows/ci.yml": [
        "jobs:",
        "  build:",
        "    steps:",
        "      - name: Setup Node build",
        "        uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1",
        "        with:",
        "          node-version-file: .node-version",
        "  deploy:",
        "    steps:",
        "      - name: Setup Node deploy",
        "        uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1",
        "        with:",
        "          node-version: 22.24.0",
        "",
      ].join("\n"),
    });
    const oneBadErrors = checkNodeVersionConsistency(oneBad).join("\n");
    assert.match(oneBadErrors, /hardcode node-version/);
    assert.match(oneBadErrors, /must specify node-version-file/);

    const mixed = makeRepo({
      ".github/workflows/ci.yml": [
        "jobs:",
        "  build:",
        "    steps:",
        "      - name: Setup Node",
        "        uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1",
        "        with:",
        "          node-version-file: .node-version",
        "          node-version: 22.24.0",
        "",
      ].join("\n"),
    });
    assert.match(checkNodeVersionConsistency(mixed).join("\n"), /hardcode node-version/);
  });

  it("rejects ./ prefix, wrong filename, and inspects .yaml workflow files", () => {
    const dotSlash = makeRepo({
      ".github/workflows/ci.yml": [
        "jobs:",
        "  build:",
        "    steps:",
        "      - uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1",
        "        with:",
        "          node-version-file: ./.node-version",
        "",
      ].join("\n"),
    });
    assert.match(checkNodeVersionConsistency(dotSlash).join("\n"), /must specify node-version-file/);

    const yamlExt = makeRepo({
      ".github/workflows/extra.yaml": [
        "jobs:",
        "  extra:",
        "    steps:",
        "      - uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1",
        "        with:",
        "          node-version: 22.24.0",
        "",
      ].join("\n"),
    });
    assert.match(checkNodeVersionConsistency(yamlExt).join("\n"), /extra\.yaml/);
  });
});
