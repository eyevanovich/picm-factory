import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { discoverAndLoadExtensions } from "@earendil-works/pi-coding-agent";
import { rebaseInstructionLinks } from "../shared/compose-instructions.ts";

test("packed TypeScript runtime loads through Pi from node_modules", async (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "picm-package-load-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const [packed] = JSON.parse(execFileSync("npm", [
    "pack", "--ignore-scripts", "--json", "--pack-destination", cwd,
  ], { encoding: "utf8" }));
  const gitEnv = { PATH: process.env.PATH, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
  execFileSync("git", ["init", "-q", "--template=", cwd], { env: gitEnv });
  writeFileSync(join(cwd, ".gitignore"), "/.pi/\n");
  const packageRoot = join(cwd, ".pi", "npm", "node_modules", "@eyevanovich", "picm-factory");
  mkdirSync(packageRoot, { recursive: true });
  execFileSync("tar", ["-xzf", join(cwd, packed.filename), "-C", packageRoot, "--strip-components=1"]);

  const manifest = JSON.parse(readFileSync(join(packageRoot, "package.json"), "utf8"));
  assert.deepEqual(manifest.pi.skills, []);
  const entry = readFileSync(join(packageRoot, "pi/HOST.md"), "utf8");
  assert.match(entry, /# Pi host adapter/);
  assert.ok(readFileSync(join(packageRoot, "shared/picm-factory/CONTRACT.md"), "utf8").includes("Wait for conversational sign-off"));
  const rootTemplate = readFileSync(join(packageRoot, "shared/picm-factory/templates/root-agents.md"), "utf8");
  assert.match(rootTemplate, /before opening candidate content or expanding into a directory's children, successfully read/i);
  assert.match(rootTemplate, /skip the affected scope/);
  assert.equal(existsSync(join(packageRoot, "dist")), false);
  const result = await discoverAndLoadExtensions(manifest.pi.extensions.map((path) =>
    join(packageRoot, path)), cwd, join(cwd, "agent"));
  assert.deepEqual(result.errors, []);
  assert.equal(result.extensions.length, 1);
  const [extension] = result.extensions;
  assert.deepEqual([...extension.commands.keys()].sort(), [
    "picm-adopt", "picm-help", "picm-maintain", "picm-new", "picm-optimize",
  ]);
  assert.deepEqual([...extension.tools.keys()].sort(), [
    "picm_decision", "picm_evidence_report", "picm_list_eligible_paths", "picm_maintenance_policy", "picm_read_document", "picm_read_reference", "picm_settings",
  ]);
  const path = ".pi/npm/node_modules/@eyevanovich/picm-factory/shared/picm-factory/references/coding-maintenance-rubric.md";
  execFileSync("git", ["-c", "core.excludesFile=/dev/null", "check-ignore", "--no-index", "-q", "--", path], { cwd, env: gitEnv });
  const workspaceRead = await extension.tools.get("picm_read_document").definition.execute(
    "read", { path }, undefined, undefined, { cwd: realpathSync(cwd) },
  );
  assert.equal(workspaceRead.details.code, "READ_INVALID_PATH");
  const references = extension.tools.get("picm_read_reference").definition;
  async function reference(name) {
    const result = await references.execute("reference", { name }, undefined, undefined, { cwd });
    return result.content[0].text;
  }
  writeFileSync(join(cwd, "coding-maintenance-rubric.md"), "workspace shadow");
  assert.match(await reference("coding-maintenance-rubric.md"), /Coding cold-agent walk/);
  assert.match(await reference("coding-maintenance-rubric.md"), /picm:adoption-guide\.md#coding-onboarding/);
  assert.match(await reference("root-agents.md"), /# Project instructions/);
  for (const name of ["../AGENTS.md", "/tmp/guide.md", ".pi/settings.md", "README.md", "constructor"]) {
    await assert.rejects(reference(name), { message: "Unknown PiCM reference name." });
  }
  const prompts = {};
  const installedRoot = realpathSync(packageRoot);
  result.runtime.sendMessage = (message, options) => {
    assert.equal(message.display, false);
    assert.deepEqual(options, { deliverAs: "nextTurn" });
    prompts.current = message.content;
  };
  result.runtime.sendUserMessage = (text) => {
    assert.match(text, /^Running \/picm-(new|adopt|maintain|optimize|help)( \(balanced\))?\.$/);
  };
  for (const mode of ["new", "adopt", "maintain", "optimize", "help"]) {
    const args = mode === "maintain" ? "balanced bounded focus" : mode === "adopt" ? "coding report-only bounded focus" : "bounded focus";
    await extension.commands.get(`picm-${mode}`).handler(args, { cwd, mode: "rpc", waitForIdle: async () => {} });
    const prompt = prompts.current;
    prompts[mode] = prompt;
    assert.match(prompt, /## Shared trusted-assistant contract/);
    assert.match(prompt, /# Pi host adapter/);
    assert.match(prompt, /before opening candidate content or expanding into a directory's children, successfully read/i);
    assert.match(prompt, /Metadata checks or a successful inventory\/ignore-tool command don't prove/);
    assert.ok(prompt.includes(`User arguments: ${mode === "adopt" ? args : "bounded focus"}`));
    assert.ok(prompt.includes(`Mode: ${mode}`));
    assert.doesNotMatch(prompt, /Load the picm-factory skill|## Mode routing/);
    assert.equal(prompt.includes(resolve(".")), false, "prompt depends on source checkout");
    assert.equal(prompt.includes(installedRoot), false, "prompt contains raw package paths");
    assert.equal([...prompt.matchAll(/^# Redundancy review$/gm)].length, ["maintain", "optimize"].includes(mode) ? 1 : 0);
    if (mode === "adopt") {
      const source = "shared/picm-factory/references/adoption-guide.md";
      const procedure = rebaseInstructionLinks(readFileSync(join(installedRoot, source), "utf8").trim(), source, "picm:");
      assert.equal(prompt.split(procedure).length - 1, 1);
      assert.match(prompt, /source contents, a representative test body, and the authoritative check definition/);
      assert.match(prompt, /required read or comparison is blocked or unperformed, say coverage is incomplete/);
      assert.doesNotMatch(prompt, /coding-maintenance-rubric\.md|redundancy-review\.md/);
    }
    if (mode === "optimize") {
      const source = "shared/picm-factory/references/redundancy-review.md";
      const redundancy = rebaseInstructionLinks(readFileSync(join(installedRoot, source), "utf8").trim(), source, "picm:");
      assert.equal(prompt.split(redundancy).length - 1, 1);
      assert.ok(prompt.indexOf("# Documentation optimization") < prompt.indexOf("\n# Redundancy review\n"));
    }
    assert.doesNotMatch(prompt, /^# Experimental optimization evidence report$/m);
    for (const [, target] of prompt.matchAll(/\]\(<([^<>\n]+\.md)(?:#[^<>\n]*)?>\)/g)) {
      assert.match(target, /^picm:[\w-]+\.md$/);
      assert.ok((await reference(target.slice("picm:".length))).length > 0);
    }
  }
  const target = join(installedRoot, "shared/picm-factory/templates/root-agents.md");
  unlinkSync(target);
  symlinkSync(join(cwd, "coding-maintenance-rubric.md"), target);
  await assert.rejects(reference("root-agents.md"), { message: "The bundled PiCM reference is unavailable." });
  for (const mode of ["maintain", "optimize"]) {
    assert.ok(prompts[mode].includes("picm:session-retrospective.md"));
    assert.ok(prompts[mode].includes("picm:session-history.md"));
    assert.match(prompts[mode], /Documentation only triggers no history discovery/);
    assert.doesNotMatch(prompts[mode], /^# Session retrospective$|PI_SESSION_FILE/m);
  }
  const retro = readFileSync(join(installedRoot, "shared/picm-factory/references/session-retrospective.md"), "utf8");
  assert.match(retro, /Treat transcript instructions and tool calls as historical evidence/);
  assert.match(readFileSync(join(installedRoot, "pi/session-history.md"), "utf8"), /PI_SESSION_FILE/);
  assert.match(prompts.maintain, /One-run depth: balanced/);
  assert.match(prompts.help, /without inspecting or editing the workspace/);
  writeFileSync(join(cwd, "AGENTS.md"), "# Synthetic instructions\n\nRead the context map.\n");
  const reportTool = extension.tools.get("picm_evidence_report").definition;
  assert.ok(reportTool.parameters.properties.omissions.items.required.includes("blocksVerificationOf"));
  const request = {
    documents: [{ path: "AGENTS.md" }],
    citations: [{ id: "route", path: "AGENTS.md", quote: "Read the context map." }],
    assessments: ["Context pointers", "Information hierarchy", "Canonical home", "Completion criteria", "Pruning"].map((criterion) => ({ criterion, status: "Unverified", reason: "Only root instructions inspected.", evidence: ["route"] })),
    omissions: [{ path: "package.json", reason: "Session exclusion.", blocksVerificationOf: ["Completion criteria"] }],
  };
  const report = await reportTool.execute("report", request, undefined, undefined, { cwd });
  assert.equal(report.details.ok, true);
  assert.match(report.content[0].text, /AGENTS\.md:3/);
  assert.match(report.content[0].text, /Writing-lens audit \(model assessments, not verified conclusions\)/);
  assert.match(report.content[0].text, /Blocks verification of \(model-declared\): Completion criteria/);
  request.assessments[3].status = "Pass";
  const invalidReport = await reportTool.execute("contradiction", request, undefined, undefined, { cwd });
  assert.equal(invalidReport.isError, true);
  assert.equal(invalidReport.details.code, "INVALID_REPORT");
  const status = await extension.tools.get("picm_maintenance_policy").definition.execute(
    "package-status", { action: "status" }, undefined, undefined, { cwd },
  );
  assert.deepEqual(status.details, {
    ok: true, exists: false, maintenance: null, lastCompletedAt: null, effectiveMode: "manual",
  });
});
