import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { buildClaudeBundle } from "../scripts/build-claude-bundle.mjs";
import { settingsRequest } from "../claude-code/settings.ts";
import { commandPrompt } from "../pi/extensions/runtime/command-dispatch.ts";
import { rebaseInstructionLinks } from "../shared/compose-instructions.ts";
import { instructionSizeReport } from "../scripts/report-instructions.mjs";
import { evidenceReport, REPORT_CRITERIA } from "../shared/runtime/evidence-report.ts";

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "picm-claude-bundle-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const path of ["claude-code", "shared", "LICENSE", "package.json"]) cpSync(resolve(path), join(root, path), { recursive: true });
  return root;
}

function files(root, prefix = "") {
  return readdirSync(join(root, prefix)).flatMap((name) => {
    const path = join(prefix, name);
    const stat = lstatSync(join(root, path));
    assert.equal(stat.isSymbolicLink(), false, path);
    return stat.isDirectory() ? files(root, path) : [path];
  });
}

function cli(bundle, workspace, operation, request) {
  return spawnSync(process.execPath, [join(bundle, "claude-code/settings.ts"), "--root", workspace, operation], {
    cwd: bundle, encoding: "utf8", input: typeof request === "string" ? request : JSON.stringify(request),
  });
}

function result(run, status = 0) {
  assert.equal(run.status, status, run.stderr || run.stdout);
  assert.equal(run.stderr, "");
  return JSON.parse(run.stdout);
}

test("release zip is self-contained outside the checkout with explicit-only commands and matching versions", async (t) => {
  const root = fixture(t);
  const bundle = buildClaudeBundle({ root });
  const version = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
  const expected = [".claude-plugin/plugin.json", "package.json", "README.md", "LICENSE", "claude-code/settings.ts", "claude-code/report.ts", "claude-code/read-document.ts", "claude-code/select-history.ts", "claude-code/session-history.md",
    ...["new", "adopt", "maintain", "optimize", "help"].map((mode) => `skills/${mode}/SKILL.md`),
    ...files(join(root, "shared")).filter((path) => path !== "compose-instructions.ts").map((path) => `shared/${path}`)].sort();
  const procedures = Object.fromEntries(Object.entries({ new: "interview-guide", adopt: "adoption-guide", maintain: "maintenance-rubric", optimize: "optimization-guide", help: "help-guide" })
    .map(([mode, guide]) => [mode, readFileSync(join(root, `shared/picm-factory/references/${guide}.md`), "utf8").split("\n")[0]]));
  const archive = join(root, "plugin.zip");
  execFileSync("zip", ["-qr", archive, "."], { cwd: bundle });
  const extracted = join(root, "extracted plugin");
  mkdirSync(extracted);
  execFileSync("unzip", ["-q", archive, "-d", extracted]);
  rmSync(join(root, "shared"), { recursive: true });
  rmSync(join(root, "claude-code"), { recursive: true });
  const manifest = JSON.parse(readFileSync(join(extracted, ".claude-plugin/plugin.json"), "utf8"));
  assert.equal(manifest.name, "picm-factory");
  assert.equal(manifest.version, version);
  assert.equal(JSON.parse(readFileSync(join(extracted, "package.json"), "utf8")).version, version);
  const paths = files(extracted);
  assert.deepEqual([...paths].sort(), expected);
  for (const path of paths) {
    assert.doesNotMatch(path, /(?:^|\/)(?:node_modules|test|\.picm|\.pi|\.env|pi)(?:\/|$)/);
    if (!path.endsWith(".md")) continue;
    const text = readFileSync(join(extracted, path), "utf8");
    for (const [, target] of text.matchAll(/\]\(<?([^<>\n)]+\.md)(?:#[^<>\n)]*)?>?\)/g)) {
      if (/^[a-z]+:\/\//i.test(target)) continue;
      const destination = resolve(extracted, dirname(path), target.replace("${CLAUDE_PLUGIN_ROOT}", extracted));
      assert.ok(destination.startsWith(`${extracted}/`), `${path}: ${target}`);
      assert.ok(existsSync(destination), `${path}: ${target}`);
    }
  }
  for (const mode of ["new", "adopt", "maintain", "optimize", "help"]) {
    const text = readFileSync(join(extracted, `skills/${mode}/SKILL.md`), "utf8");
    const frontmatter = text.match(/^---\n([\s\S]*?)\n---\n/);
    assert.ok(frontmatter, `${mode}: missing frontmatter`);
    // Entry metadata uses plain, single-line YAML scalars.
    assert.match(frontmatter[1], new RegExp(`^name: ${mode}$`, "m"));
    assert.match(frontmatter[1], /^description: [A-Za-z][^\n]*$/m);
    assert.match(frontmatter[1], /^disable-model-invocation: true$/m);
    assert.match(text, /## Shared trusted-assistant contract/);
    assert.match(text, /Claude Code 2\.1\.277 or newer/);
    assert.match(text, /Use canonical root\/nested `AGENTS.md`/);
    assert.match(text, /If status fails or is malformed, stop workspace discovery/);
    assert.match(text, /before opening candidate content or expanding into a directory's children, successfully read/i);
    assert.match(text, /skip the affected scope/);
    assert.match(text, /Metadata checks or a successful inventory\/ignore-tool command don't prove/);
    assert.match(text, /Prior reports are leads, not independent evidence/);
    assert.match(text, /Maintainer-only routing and privacy exclusions don't establish Git-ignore status/);
    assert.match(text, /Report persisted adoption status as unknown unless already available eligible evidence explicitly establishes it/);
    assert.match(text, /projected privacy status and declining a metadata write establish neither its presence nor absence/);
    assert.match(text, /Don't expand discovery or open raw config to resolve it/);
    assert.match(text, /Describe coverage with named inspected paths\/boundaries and omissions, not totals/);
    assert.match(text, /Include file\/path\/line counts only when requested or decision-relevant/);
    assert.match(text, /use tool-computed counts from already eligible evidence, separating regular files, directories, and root/);
    assert.match(text, /Don't infer totals from a listing or truncated output, or substitute estimates for inventory counts/);
    if (mode === "adopt") {
      assert.match(text, /Persisted adoption status: evidence-backed value \/ unknown/);
      assert.doesNotMatch(text, /Inferred profile, routing source, and adoption status/);
      assert.match(text, /Report-only means no edits; documentation-only evidence means no session retrospective/);
      const source = "shared/picm-factory/references/adoption-guide.md";
      const procedure = rebaseInstructionLinks(readFileSync(join(extracted, source), "utf8").trim(), source, "${CLAUDE_PLUGIN_ROOT}");
      assert.equal(text.split(procedure).length - 1, 1);
      assert.match(text, /source contents, a representative test body, and the authoritative check definition/);
      assert.match(text, /required read or comparison is blocked or unperformed, say coverage is incomplete/);
      assert.doesNotMatch(text, /coding-maintenance-rubric\.md|redundancy-review\.md/);
      assert.match(readFileSync(join(extracted, "shared/picm-factory/references/coding-adoption-guide.md"), "utf8"), /Optional elaboration/);
    }
    if (mode === "optimize") {
      assert.match(text, /Ordinary optimization returns improvement proposals, not an audit/);
      assert.match(text, /future workflow and coding tasks/);
      assert.match(text, /Token savings don't justify worse output/);
      assert.match(text, /Workflow.*worked example.*Coding.*troubleshooting/s);
      assert.match(text, /Briefly name inspected paths\/boundaries and material limitations/);
      assert.match(text, /No grades, fixed finding count, or mandatory five-row report/);
      assert.match(text, /Only when the user explicitly requests an experimental audit/);
      assert.match(text, /Ordinary optimization does not require this helper/);
      assert.match(text, /Report-only limits writes; it doesn't request an experimental audit/);
      assert.match(text, /If the requested helper fails[\s\S]*no experimental audit was produced[\s\S]*don't substitute/);
      assert.match(text, /Decide the outcome from the agreed inspection, preservation, and redundancy review/);
      assert.match(text, /reading a check definition doesn't establish that it passed/);
      assert.doesNotMatch(text, /The helper report is the required audit|The report owns named source coverage|For each omission, declare blocksVerificationOf/);
    }
    assert.doesNotMatch(text, /@AGENTS\.md|create or merge a neighboring/);
    assert.doesNotMatch(text, /## Mode routing|read `\$\{CLAUDE_PLUGIN_ROOT\}\/HOST\.md`/);
    assert.match(text, /\$ARGUMENTS/);
    assert.ok(text.includes(`Mode: ${mode}`));
    assert.equal(text.split("## Shared trusted-assistant contract").length - 1, 1);
    assert.equal(text.split("# Claude Code host adapter").length - 1, 1);
    const procedure = text.indexOf(procedures[mode]);
    assert.ok(text.indexOf("Wait for conversational sign-off") < text.indexOf("# Claude Code host adapter"));
    assert.ok(text.indexOf("# Claude Code host adapter") < procedure);
    assert.ok(procedure < text.indexOf("User arguments: $ARGUMENTS"));
    assert.equal([...text.matchAll(/^# Redundancy review$/gm)].length, ["maintain", "optimize"].includes(mode) ? 1 : 0);
    assert.doesNotMatch(text, /picm_read_reference|<picm:/);
    if (mode === "optimize" || mode === "maintain") {
      const source = "shared/picm-factory/references/redundancy-review.md";
      const redundancy = rebaseInstructionLinks(readFileSync(join(extracted, source), "utf8").trim(), source, "${CLAUDE_PLUGIN_ROOT}");
      assert.equal(text.split(redundancy).length - 1, 1);
      const review = text.indexOf("\n# Redundancy review\n");
      assert.ok(procedure < review && review < text.indexOf("User arguments: $ARGUMENTS"));
    }
    assert.doesNotMatch(text, /^# Experimental optimization evidence report$/m);
    const labels = [...text.matchAll(/^ {0,3}\[([^\]\n]+)\]:/gm)].map(([, label]) => label.trim().replace(/\s+/g, " ").toLowerCase());
    assert.equal(new Set(labels).size, labels.length, `${mode}: conflicting reference labels`);
    for (const [other, heading] of Object.entries(procedures)) {
      if (other !== mode) assert.equal(text.includes(`\n${heading}\n`), false);
    }
    assert.equal(text.includes(root), false, "skill depends on the build checkout");
  }
  const sizes = instructionSizeReport(extracted);
  assert.equal(sizes.length, 10);
  for (const row of sizes) {
    const text = row.host === "Pi"
      ? commandPrompt(`picm-${row.mode}`)
      : readFileSync(join(extracted, `skills/${row.mode}/SKILL.md`), "utf8");
    assert.equal(row.lines, [...text.matchAll(/[^\n]*\n|[^\n]+$/g)].length);
    assert.equal(row.words, text.trim().split(/\s+/u).length);
    assert.equal(row.bytes, new TextEncoder().encode(text).length);
    assert.equal(row.payload, row.host === "Pi"
      ? (row.mode === "maintain" ? "prompt, strict depth" : "prompt")
      : "full SKILL.md");
  }
  const optimize = readFileSync(join(extracted, "skills/optimize/SKILL.md"), "utf8");
  assert.match(optimize, /^description: .*session retrospective/m);
  const maintain = readFileSync(join(extracted, "skills/maintain/SKILL.md"), "utf8");
  for (const text of [maintain, optimize]) {
    assert.ok(text.includes("${CLAUDE_PLUGIN_ROOT}/shared/picm-factory/references/session-retrospective.md"));
    assert.ok(text.includes("${CLAUDE_PLUGIN_ROOT}/claude-code/session-history.md"));
    assert.match(text, /Documentation only triggers no history discovery/);
    assert.doesNotMatch(text, /^# Session retrospective$|CLAUDE_CONFIG_DIR/m);
  }
  const rootTemplate = readFileSync(join(extracted, "shared/picm-factory/templates/root-agents.md"), "utf8");
  assert.match(rootTemplate, /before opening candidate content or expanding into a directory's children, successfully read/i);
  assert.match(rootTemplate, /confirmed absence from denied, unreadable, or unresolved policy/);
  const settings = readFileSync(join(extracted, "shared/picm-factory/references/settings-guide.md"), "utf8");
  assert.match(settings, /Omitting it still conditionally expects no stored policy/);
  assert.match(settings, /effectiveMode: "manual".*doesn't establish a stored manual policy/);
  const retro = readFileSync(join(extracted, "shared/picm-factory/references/session-retrospective.md"), "utf8");
  assert.match(retro, /maintain or optimize includes session evidence/);
  assert.match(retro, /shared pre-read privacy boundary to history discovery/);
  assert.match(retro, /Don't resume sessions, launch agents, or modify history/);
  const historyGuide = readFileSync(join(extracted, "claude-code/session-history.md"), "utf8");
  assert.match(historyGuide, /CLAUDE_CODE_PROJECT_DIR_NAME/);
  assert.match(historyGuide, /claude-code\/select-history\.ts/);
  const historyDirectory = join(realpathSync(root), "history");
  mkdirSync(historyDirectory);
  const sessionId = "10000000-0000-4000-8000-000000000002";
  const historyWorkspace = realpathSync(extracted);
  writeFileSync(join(historyDirectory, `${sessionId}.jsonl`), JSON.stringify({
    type: "assistant", cwd: historyWorkspace, sessionId, isSidechain: false,
    message: { content: "Keep review notes separate. The teapot club meets on Friday." },
  }) + "\n");
  const history = spawnSync(process.execPath, [join(extracted, "claude-code/select-history.ts")], {
    cwd: extracted, input: JSON.stringify({
      workspace: historyWorkspace, directory: historyDirectory, currentSessionId: "10000000-0000-4000-8000-000000000001",
      candidateIds: [sessionId], count: 5, excerptTerms: ["review notes"],
    }), encoding: "utf8",
  });
  const selection = result(history);
  assert.equal(selection.shortfall, 4);
  assert.deepEqual(selection.selected.map(({ sessionId, excerpts }) => [sessionId, excerpts]),
    [[sessionId, [{ role: "assistant", text: "Keep review notes separate." }]]]);
  assert.match(optimize, /separately scoped follow-ups, not selected optimization edits/);
  const help = readFileSync(join(extracted, "skills/help/SKILL.md"), "utf8");
  assert.match(help, /without inspecting or editing/);
  assert.match(help, /use the past five sessions/);
  const workspace = join(root, "workspace");
  mkdirSync(workspace);
  assert.deepEqual(result(cli(extracted, workspace, "settings", { action: "status" })), { ok: true, exists: false, privacy: null });
  assert.equal(existsSync(join(workspace, ".picm")), false);
  writeFileSync(join(workspace, "AGENTS.md"), "# Synthetic instructions\n\nRead the context map.\n");
  const request = {
    documents: [{ path: "AGENTS.md" }],
    citations: [{ id: "route", path: "AGENTS.md", quote: "Read the context map." }],
    assessments: REPORT_CRITERIA.map((criterion) => ({ criterion, status: "Unverified", reason: "Only one document inspected.", evidence: ["route"] })),
    omissions: [{ path: "package.json", reason: "Session exclusion.", blocksVerificationOf: ["Completion criteria"] }],
  };
  const report = spawnSync(process.execPath, [join(extracted, "claude-code/report.ts"), "--root", workspace], { encoding: "utf8", input: JSON.stringify(request) });
  assert.equal(report.status, 0, report.stderr || report.stdout);
  assert.equal(report.stdout, (await evidenceReport(workspace, request)).report);
  assert.match(report.stdout, /Blocks verification of \(model-declared\): Completion criteria/);
  request.assessments[3].status = "Pass";
  const invalid = spawnSync(process.execPath, [join(extracted, "claude-code/report.ts"), "--root", workspace], { encoding: "utf8", input: JSON.stringify(request) });
  assert.equal(invalid.status, 1);
  assert.equal(invalid.stderr, "");
  assert.equal(JSON.parse(invalid.stdout).code, "INVALID_REPORT");
  assert.deepEqual(JSON.parse(invalid.stdout), await evidenceReport(workspace, request));
  assert.equal(existsSync(join(workspace, ".picm")), false);
});

test("bundle rebuild removes stale generated files and refuses unrelated destinations", (t) => {
  const root = fixture(t);
  const bundle = buildClaudeBundle({ root });
  writeFileSync(join(bundle, "stale.txt"), "generated fixture");
  buildClaudeBundle({ root });
  assert.equal(existsSync(join(bundle, "stale.txt")), false);
  rmSync(join(bundle, "package.json"));
  writeFileSync(join(bundle, "unrelated.txt"), "preserve");
  assert.throws(() => buildClaudeBundle({ root }), /Refusing to replace/);
  assert.equal(readFileSync(join(bundle, "unrelated.txt"), "utf8"), "preserve");
});

test("bundle build rejects linked destinations and sources while preserving existing content", (t) => {
  const root = fixture(t);
  const outside = join(root, "unrelated");
  mkdirSync(outside);
  writeFileSync(join(outside, "keep.txt"), "preserve");
  symlinkSync(outside, join(root, "dist"), "dir");
  assert.throws(() => buildClaudeBundle({ root }), /ordinary directory/);
  rmSync(join(root, "dist"));
  mkdirSync(join(root, "dist"));
  symlinkSync(outside, join(root, "dist/claude-code"), "dir");
  assert.throws(() => buildClaudeBundle({ root }), /Refusing to replace/);
  rmSync(join(root, "dist/claude-code"));
  const bundle = buildClaudeBundle({ root });
  const before = readFileSync(join(bundle, "skills/adopt/SKILL.md"), "utf8");
  rmSync(join(root, "claude-code/HOST.md"));
  symlinkSync(join(outside, "keep.txt"), join(root, "claude-code/HOST.md"));
  assert.throws(() => buildClaudeBundle({ root }), /regular instruction source/);
  assert.equal(readFileSync(join(bundle, "skills/adopt/SKILL.md"), "utf8"), before);
  assert.equal(readFileSync(join(outside, "keep.txt"), "utf8"), "preserve");
  assert.deepEqual(readdirSync(join(root, "dist")), ["claude-code"]);
});

test("settings CLI preserves opaque fields, projects results, and rejects stale writes", (t) => {
  const root = fixture(t);
  const bundle = buildClaudeBundle({ root });
  const workspace = join(root, "workspace");
  mkdirSync(join(workspace, ".picm"), { recursive: true });
  const config = join(workspace, ".picm/config.json");
  writeFileSync(config, JSON.stringify({ version: 1, unrelated: "synthetic-opaque-marker", privacy: { excludedPaths: [], custom: "synthetic-private-field" } }));
  assert.deepEqual(result(cli(bundle, workspace, "settings", { action: "status" })), { ok: true, exists: true, privacy: { excludedPaths: [] } });
  const update = result(cli(bundle, workspace, "settings", { action: "set-exclusions", excludedPaths: ["private", "資料"], expectedExcludedPaths: [] }));
  assert.equal(update.committed, true);
  const beforeConflict = readFileSync(config, "utf8");
  const conflict = result(cli(bundle, workspace, "settings", { action: "set-exclusions", excludedPaths: ["other"], expectedExcludedPaths: [] }), 2);
  assert.equal(conflict.code, "PRIVACY_POLICY_CONFLICT");
  assert.equal(readFileSync(config, "utf8"), beforeConflict);
  const configured = result(cli(bundle, workspace, "maintenance", { action: "configure", intervalValue: 1, intervalUnit: "weeks" }));
  assert.equal(configured.committed, true);
  const status = result(cli(bundle, workspace, "maintenance", { action: "status" }));
  assert.equal(status.maintenance.mode, "nudge");
  assert.equal(status.lastCompletedAt, null);
  const completed = result(cli(bundle, workspace, "maintenance", { action: "complete" }));
  assert.equal(completed.committed, true);
  assert.equal(completed.lastCompletedAt, completed.maintenance.lastCycleAt);
  const manual = result(cli(bundle, workspace, "maintenance", { action: "configure", mode: "manual", expectedMaintenance: completed.maintenance }));
  assert.equal(manual.committed, true);
  const fresh = result(cli(bundle, workspace, "maintenance", { action: "status" }));
  assert.deepEqual(fresh.maintenance, { mode: "manual" });
  assert.equal(fresh.lastCompletedAt, completed.lastCompletedAt);
  for (const value of [update, conflict, configured, status, completed]) {
    assert.doesNotMatch(JSON.stringify(value), /synthetic-|"config"/);
  }
  const persisted = JSON.parse(readFileSync(config, "utf8"));
  assert.equal(persisted.unrelated, "synthetic-opaque-marker");
  assert.equal(persisted.privacy.custom, "synthetic-private-field");
  assert.deepEqual(persisted.privacy.excludedPaths, ["private", "資料"]);
});

test("settings CLI checks observed policy absence when expectedMaintenance is omitted", (t) => {
  const root = fixture(t);
  const bundle = buildClaudeBundle({ root });
  const workspace = join(root, "workspace");
  mkdirSync(join(workspace, ".picm"), { recursive: true });
  const config = join(workspace, ".picm/config.json");
  writeFileSync(config, JSON.stringify({ version: 1, unrelated: "synthetic-opaque-marker" }));
  const observed = result(cli(bundle, workspace, "maintenance", { action: "status" }));
  assert.equal(observed.maintenance, null);
  assert.equal(observed.lastCompletedAt, null);
  assert.equal(observed.effectiveMode, "manual");

  const concurrent = result(cli(bundle, workspace, "maintenance", {
    action: "configure", mode: "nudge", intervalValue: 3, intervalUnit: "weeks",
  }));
  assert.equal(concurrent.committed, true);
  const beforeConflict = readFileSync(config, "utf8");
  const conflict = result(cli(bundle, workspace, "maintenance", {
    action: "configure", mode: "nudge", intervalValue: 1, intervalUnit: "weeks",
  }), 2);
  assert.equal(conflict.code, "MAINTENANCE_POLICY_CONFLICT");
  assert.equal(conflict.changed, false);
  assert.deepEqual(conflict.maintenance, concurrent.maintenance);
  assert.equal(readFileSync(config, "utf8"), beforeConflict);
  assert.doesNotMatch(JSON.stringify(conflict), /synthetic-|"config"/);
});

test("settings CLI rejects invalid requests and unsafe roots without mutation", (t) => {
  const root = fixture(t);
  const bundle = buildClaudeBundle({ root });
  const workspace = join(root, "workspace");
  mkdirSync(workspace);
  for (const [operation, request] of [
    ["settings", "{not-json"], ["settings", " ".repeat(65537)], ["settings", []], ["settings", { action: "status", unexpected: true }],
    ["settings", { action: "set-exclusions", excludedPaths: ["../outside"] }],
    ["settings", { action: "constructor" }], ["constructor", { action: "status" }],
    ["maintenance", { action: "complete", expectedMaintenance: { mode: "manual" } }],
    ["maintenance", { action: "configure", intervalValue: -1, intervalUnit: "days" }],
  ]) assert.equal(result(cli(bundle, workspace, operation, request), 1).ok, false);
  assert.equal(result(cli(bundle, ".", "settings", { action: "status" }), 1).code, "INVALID_ROOT");
  assert.equal(existsSync(join(workspace, ".picm")), false);
});

test("pre-cancelled helper requests don't create settings or clear cadence", async (t) => {
  const root = fixture(t);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(settingsRequest(root, "maintenance", { action: "configure", mode: "manual" }, controller.signal), { name: "AbortError" });
  assert.equal(existsSync(join(root, ".picm")), false);
});
