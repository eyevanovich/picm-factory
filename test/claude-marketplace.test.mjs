import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

import { buildClaudeRelease, publishClaudeMarketplace } from "../scripts/claude-release.mjs";

const repository = "eyevanovich/picm-factory";
const marketplaceRef = "refs/heads/claude-marketplace";

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "picm-claude-marketplace-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const path of ["claude-code", "shared", "LICENSE", "package.json"]) {
    cpSync(resolve(path), join(root, path), { recursive: true });
  }
  return root;
}

function readJSON(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function build(root, version) {
  const path = join(root, "package.json");
  writeFileSync(path, JSON.stringify({ ...readJSON(path), version }));
  const tag = `v${version}`;
  buildClaudeRelease({ root, repository, tag });
  return { root, repository, tag };
}

test("the marketplace catalog names and verifies the release ZIP", (t) => {
  const root = fixture(t);
  assert.throws(() => buildClaudeRelease({ root, repository, tag: "v99.99.99" }), /Expected release tag/);
  build(root, "1.0.0");
  const catalog = readJSON(join(root, "dist/marketplace.json"));
  const zip = join(root, "dist/picm-claude-code-1.0.0.zip");
  const manifest = JSON.parse(execFileSync("unzip", ["-p", zip, ".claude-plugin/plugin.json"], { encoding: "utf8" }));
  assert.equal(catalog.name, "picm");
  assert.equal(catalog.plugins.length, 1);
  const [entry] = catalog.plugins;
  assert.equal(entry.name, manifest.name);
  assert.equal(entry.version, manifest.version);
  assert.deepEqual(entry.source, {
    source: "archive",
    url: "https://github.com/eyevanovich/picm-factory/releases/download/v1.0.0/picm-claude-code-1.0.0.zip",
    sha256: createHash("sha256").update(readFileSync(zip)).digest("hex"),
  });
  appendFileSync(zip, "damaged archive");
  assert.throws(() => publishClaudeMarketplace({ root, repository, tag: "v1.0.0" }), /does not match the marketplace SHA-256/);
});

test("publishing bootstraps a catalog-only branch and advances it without allowing a rollback", (t) => {
  const root = fixture(t);
  const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  git("init", "-q");
  git("config", "user.name", "Fixture Author");
  git("config", "user.email", "fixture@example.invalid");
  git("init", "--bare", "-q", "remote.git");
  git("remote", "add", "origin", join(root, "remote.git"));
  const remote = (...args) => git("--git-dir=remote.git", ...args);
  const path = join(root, "dist/marketplace.json");
  const v1 = build(root, "1.9.0");
  const previous = readFileSync(path, "utf8");
  assert.equal(publishClaudeMarketplace(v1), true);
  const first = remote("rev-parse", marketplaceRef);
  assert.equal(publishClaudeMarketplace(v1), false);
  assert.equal(remote("rev-parse", marketplaceRef), first);

  const v2 = build(root, "1.10.0");
  assert.equal(publishClaudeMarketplace(v2), true);
  const second = remote("rev-parse", marketplaceRef);
  assert.equal(remote("rev-parse", `${second}^`), first);
  assert.equal(remote("ls-tree", "-r", "--name-only", second), ".claude-plugin/marketplace.json");
  assert.deepEqual(JSON.parse(remote("show", `${second}:.claude-plugin/marketplace.json`)), readJSON(path));

  appendFileSync(join(root, "claude-code/README.md"), "\nDifferent content for the same version.\n");
  build(root, "1.10.0");
  assert.throws(() => publishClaudeMarketplace(v2), /already points to a different ZIP/);
  writeFileSync(path, previous);
  assert.throws(() => publishClaudeMarketplace(v1), /Refusing to downgrade/);
  assert.equal(remote("rev-parse", marketplaceRef), second);
});
