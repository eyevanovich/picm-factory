import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { buildClaudeBundle } from "./build-claude-bundle.mjs";

const catalogPath = ".claude-plugin/marketplace.json";
const marketplaceRef = "refs/heads/claude-marketplace";
const versionPattern = /^(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2}$/;

function releaseAsset(repository, version) {
  if (!/^[\w-]+\/[\w.-]+$/.test(repository ?? "") || /\/\.{1,2}$/.test(repository)) {
    throw new Error("Expected a GitHub owner/repository");
  }
  if (typeof version !== "string" || !versionPattern.test(version)) throw new Error("Expected a numeric release version");
  const filename = `picm-claude-code-${version}.zip`;
  return { filename, url: `https://github.com/${repository}/releases/download/v${version}/${filename}` };
}

function digest(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

export function buildClaudeRelease({ root, repository, tag }) {
  const { version } = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));
  if (tag !== `v${version}`) throw new Error(`Expected release tag v${version}`);
  const { filename, url } = releaseAsset(repository, version);
  const bundle = buildClaudeBundle({ root });
  const manifest = JSON.parse(readFileSync(resolve(bundle, ".claude-plugin/plugin.json"), "utf8"));
  const dist = resolve(root, "dist");
  const staging = mkdtempSync(resolve(dist, ".claude-release-"));
  try {
    const zip = resolve(staging, filename);
    execFileSync("zip", ["-qr", zip, "."], { cwd: bundle });
    const catalog = {
      name: "picm",
      owner: manifest.author,
      plugins: [{
        name: manifest.name,
        description: manifest.description,
        version: manifest.version,
        source: { source: "archive", url, sha256: digest(zip) },
      }],
    };
    writeFileSync(resolve(staging, "marketplace.json"), `${JSON.stringify(catalog, null, 2)}\n`);
    renameSync(zip, resolve(dist, filename));
    renameSync(resolve(staging, "marketplace.json"), resolve(dist, "marketplace.json"));
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

function readCatalog(text, repository) {
  const catalog = JSON.parse(text);
  const entry = catalog.plugins?.[0];
  if (catalog.name !== "picm" || catalog.plugins?.length !== 1 || entry?.name !== "picm-factory"
    || entry.source?.source !== "archive" || !/^[a-f0-9]{64}$/.test(entry.source.sha256)
    || releaseAsset(repository, entry.version).url !== entry.source.url) {
    throw new Error("Expected a PiCM Claude marketplace catalog with a versioned release asset and SHA-256");
  }
  return entry;
}

export function publishClaudeMarketplace({ root, repository, tag }) {
  const git = (args, input) => execFileSync("git", args, { cwd: root, input, encoding: "utf8" }).trim();
  const catalog = readFileSync(resolve(root, "dist/marketplace.json"), "utf8");
  const next = readCatalog(catalog, repository);
  if (tag !== `v${next.version}`) throw new Error("Marketplace catalog does not match the release tag");
  const { filename } = releaseAsset(repository, next.version);
  if (digest(resolve(root, "dist", filename)) !== next.source.sha256) {
    throw new Error("Claude release ZIP does not match the marketplace SHA-256");
  }

  const parents = [];
  if (git(["ls-remote", "--refs", "origin", marketplaceRef])) {
    git(["fetch", "--no-tags", "origin", marketplaceRef]);
    const parent = git(["rev-parse", "FETCH_HEAD"]);
    if (git(["ls-tree", "-r", "--name-only", parent]) !== catalogPath) {
      throw new Error("Unexpected content on the Claude marketplace branch");
    }
    const current = readCatalog(git(["show", `${parent}:${catalogPath}`]), repository);
    const order = next.version.localeCompare(current.version, "en", { numeric: true });
    if (order < 0) throw new Error(`Refusing to downgrade the marketplace from ${current.version} to ${next.version}`);
    if (order === 0) {
      if (next.source.sha256 === current.source.sha256) return false;
      throw new Error(`Marketplace version ${next.version} already points to a different ZIP`);
    }
    parents.push("-p", parent);
  }

  // Build the catalog-only commit without touching the release checkout or its index.
  const blob = git(["hash-object", "-w", "--stdin"], catalog);
  const directory = git(["mktree"], `100644 blob ${blob}\tmarketplace.json\n`);
  const tree = git(["mktree"], `040000 tree ${directory}\t.claude-plugin\n`);
  const commit = git(["commit-tree", tree, ...parents, "-m", `chore: publish Claude marketplace ${tag}`]);
  git(["push", "origin", `${commit}:${marketplaceRef}`]);
  return true;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try {
    const [, , action, repository, tag] = process.argv;
    const options = { root: process.cwd(), repository, tag };
    if (action === "build") buildClaudeRelease(options);
    else if (action === "publish") {
      console.log(publishClaudeMarketplace(options) ? "Published the Claude marketplace" : "Claude marketplace already points to this ZIP");
    } else throw new Error("Usage: node scripts/claude-release.mjs <build|publish> <owner/repository> <tag>");
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
