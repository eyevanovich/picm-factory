import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { composeModeInstructions, MODE_GUIDES, rebaseInstructionLinks } from "../shared/compose-instructions.ts";

const read = (file) => readFileSync(resolve(file), "utf8").trim();

test("each mode includes its contract, host rules, primary procedure, and required inline references in order", () => {
  for (const [hostFile, resourceRoot] of [["pi/HOST.md", "picm:"], ["claude-code/HOST.md", "${CLAUDE_PLUGIN_ROOT}"]]) {
    for (const [mode, guide] of Object.entries(MODE_GUIDES)) {
      const output = composeModeInstructions({ mode, hostFile, resourceRoot });
      let previous = -1;
      for (const source of ["shared/picm-factory/CONTRACT.md", hostFile, `shared/picm-factory/references/${guide}`,
        ...(["maintain", "optimize"].includes(mode) ? ["shared/picm-factory/references/redundancy-review.md"] : [])]) {
        const section = rebaseInstructionLinks(read(source), source, resourceRoot);
        assert.equal(output.split(section).length - 1, 1, `${mode}: ${source}`);
        const index = output.indexOf(section);
        assert.ok(index > previous, `${mode}: ${source} out of order`);
        previous = index;
      }
      for (const other of Object.values(MODE_GUIDES).filter((candidate) => candidate !== guide)) {
        const heading = read(`shared/picm-factory/references/${other}`).split("\n")[0];
        assert.equal(output.includes(`\n${heading}\n`), false, `${mode}: loaded ${other}`);
      }
      const labels = [...output.matchAll(/^ {0,3}\[([^\]\n]+)\]:/gm)].map(([, label]) => label.trim().replace(/\s+/g, " ").toLowerCase());
      assert.equal(new Set(labels).size, labels.length, `${mode}: conflicting reference labels`);
      assert.doesNotMatch(output, /## Mode routing|Load the picm-factory skill|CONTRACT\.md/);
      assert.match(output, /\[shared contract\]\(#shared-trusted-assistant-contract\)/);
      assert.match(output, /Wait for conversational sign-off/);
      assert.match(output, /sanitizing after disclosure is too late/);
      assert.match(output, /Prior reports are leads, not independent evidence/);
      assert.match(output, /recheck the relevant eligible source/);
      assert.match(output, /Maintainer-only routing and privacy exclusions don't establish Git-ignore status/);
      assert.match(output, /Report persisted adoption status as unknown unless already available eligible evidence explicitly establishes it/);
      assert.match(output, /projected privacy status and declining a metadata write establish neither its presence nor absence/);
      assert.match(output, /Don't expand discovery or open raw config to resolve it/);
      assert.match(output, /Describe coverage with named inspected paths\/boundaries and omissions, not totals/);
      assert.match(output, /Include file\/path\/line counts only when requested or decision-relevant/);
      assert.match(output, /use tool-computed counts from already eligible evidence, separating regular files, directories, and root/);
      assert.match(output, /Don't infer totals from a listing or truncated output, or substitute estimates for inventory counts/);
      if (mode === "adopt") {
        assert.match(output, /Persisted adoption status: evidence-backed value \/ unknown/);
        assert.doesNotMatch(output, /Inferred profile, routing source, and adoption status/);
        assert.match(output, /Report-only means no edits; documentation-only evidence means no session retrospective/);
        assert.match(output, /^## Coding onboarding$/m);
        assert.match(output, /source contents, a representative test body, and the authoritative check definition/);
        assert.match(output, /required read or comparison is blocked or unperformed, say coverage is incomplete/);
        assert.doesNotMatch(output, /coding-maintenance-rubric\.md|redundancy-review\.md/);
      }
      if (mode === "optimize") {
        assert.match(output, /Ordinary optimization returns improvement proposals, not an audit/);
        assert.match(output, /future workflow and coding tasks/);
        assert.match(output, /Token savings don't justify worse output/);
        assert.match(output, /Workflow.*worked example.*Coding.*troubleshooting/s);
        assert.match(output, /Briefly name inspected paths\/boundaries and material limitations/);
        assert.match(output, /No grades, fixed finding count, or mandatory five-row report/);
        assert.match(output, /Only when the user explicitly requests an experimental audit/);
        assert.match(output, /Ordinary optimization does not require this helper/);
        assert.match(output, /Report-only limits writes; it doesn't request an experimental audit/);
        assert.match(output, /If the requested helper fails[\s\S]*no experimental audit was produced[\s\S]*don't substitute/);
        assert.match(output, /Decide the outcome from the agreed inspection, preservation, and redundancy review/);
        assert.match(output, /reading a check definition doesn't establish that it passed/);
        assert.doesNotMatch(output, /The helper report is the required audit|The report owns named source coverage|For each omission, declare blocksVerificationOf/);
      }
      assert.equal([...output.matchAll(/^# Redundancy review$/gm)].length, ["maintain", "optimize"].includes(mode) ? 1 : 0);
      assert.doesNotMatch(output, /^# (?:Coding adoption(?: detail)?|Layout profiles and first runs|Session retrospective|Session history|Experimental optimization evidence report)$/m);
      assert.doesNotMatch(output, /PI_SESSION_FILE|CLAUDE_CODE_PROJECT_DIR_NAME/);
    }
  }
});

test("supporting links retain source-relative meaning, titles, anchors, and resource roots with spaces", () => {
  const source = "shared/picm-factory/references/example.md";
  const root = "/installed package";
  const text = '[guide](guide.md#section "Title")\n![diagram](../templates/diagram.png)\n[contract](../CONTRACT.md)\n[reference]: <guide with spaces.md> "Reference title"\n[web](https://example.com/guide.md) [anchor](#section)\n`[example](unchanged.md)`\n```md\n[example](unchanged.md)\n```';
  const output = rebaseInstructionLinks(text, source, root);
  assert.match(output, /\[guide\]\(<\/installed package\/shared\/picm-factory\/references\/guide\.md#section> "Title"\)/);
  assert.match(output, /!\[diagram\]\(<\/installed package\/shared\/picm-factory\/templates\/diagram\.png>\)/);
  assert.match(output, /\[contract\]\(#shared-trusted-assistant-contract\)/);
  assert.match(output, /\[reference\]: <\/installed package\/shared\/picm-factory\/references\/guide with spaces\.md> "Reference title"/);
  assert.match(output, /\[web\]\(https:\/\/example.com\/guide.md\) \[anchor\]\(#section\)/);
  assert.ok(output.endsWith('`[example](unchanged.md)`\n```md\n[example](unchanged.md)\n```'));
  assert.throws(() => rebaseInstructionLinks("[outside](../../../../outside.md)", source, root), /escapes the package/);
});

test("inline link rebasing leaves an incomplete angled destination alone", () => {
  const source = "shared/picm-factory/references/example.md";
  const root = "/installed package";
  const directory = `${root}/shared/picm-factory/references`;
  assert.equal(
    rebaseInstructionLinks('[unfinished](<draft.md) [guide](<guide (draft).md> "Title") [plain](plain.md)', source, root),
    `[unfinished](<draft.md) [guide](<${directory}/guide (draft).md> "Title") [plain](<${directory}/plain.md>)`,
  );
});

test("composition fails closed for unknown modes and sources outside the package", () => {
  for (const mode of ["unknown", "constructor", "toString"]) {
    assert.throws(() => composeModeInstructions({ mode, hostFile: "pi/HOST.md" }), /Unknown PiCM mode/);
  }
  assert.throws(() => composeModeInstructions({ mode: "adopt", hostFile: "../outside.md" }), /inside the package/);
  assert.throws(() => composeModeInstructions({ mode: "adopt", hostFile: "pi/missing.md" }), /ENOENT/);
  assert.match(composeModeInstructions({ mode: "help", hostFile: "pi/HOST.md" }), /without inspecting or editing the workspace/);
});
