import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { linkSync, mkdtempSync, mkdirSync, realpathSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const cli = fileURLToPath(new URL("../claude-code/select-history.ts", import.meta.url));
const id = (n) => `10000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

function fixture(t) {
  const directory = mkdtempSync(join(realpathSync(tmpdir()), "picm-history-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const workspace = join(directory, "workspace");
  mkdirSync(workspace);
  const request = { directory, workspace, currentSessionId: id(9), count: 5, candidateIds: [] };
  function write(n, mtime, fields = {}, suffix = "") {
    const sessionId = id(n);
    const path = join(directory, `${sessionId}.jsonl`);
    const row = { type: "user", cwd: workspace, sessionId, isSidechain: false, message: "never emit this text", ...fields };
    writeFileSync(path, JSON.stringify(row) + "\n" + suffix);
    utimesSync(path, mtime, mtime);
    request.candidateIds.push(sessionId);
    return path;
  }
  function run(extra = [], input = request) {
    const result = spawnSync(process.execPath, [...extra, cli], { input: JSON.stringify(input), encoding: "utf8", timeout: 5000 });
    assert.ifError(result.error);
    assert.equal(result.stderr, "");
    return { status: result.status, value: JSON.parse(result.stdout) };
  }
  return { directory, workspace, request, write, run };
}

test("Claude history verifies exact membership before mtime selection", (t) => {
  const { directory, workspace, request, write, run } = fixture(t);
  write(9, 10);
  write(8, 9, { cwd: workspace + "-old" });
  write(7, 8, { cwd: undefined });
  write(6, 7, { sessionId: id(5) });
  write(5, 6, { isSidechain: true });
  write(4, 3);
  write(3, 5);
  write(2, 5);
  write(1, 11);
  request.candidateIds.pop(); // A named directory doesn't authorize another candidate.
  const expected = [id(2), id(3), id(4)];
  assert.deepEqual(run(), { status: 0, value: { ok: true, selected: expected.map((sessionId, i) => ({ sessionId, mtimeMs: i === 2 ? 3000 : 5000 })), shortfall: 2, unverified: 2 } });
  assert.deepEqual(run([], { ...request, count: 2 }).value.selected.map((row) => row.sessionId), expected.slice(0, 2));
  assert.deepEqual(run([], { ...request, directory: join(directory, "does-not-exist") }).status, 1);
});

test("Claude history skips linked files, conflicts, and unsupported metadata", (t) => {
  const { directory, workspace, request, write, run } = fixture(t);
  const good = write(1, 1);
  symlinkSync(good, join(directory, `${id(2)}.jsonl`));
  linkSync(good, join(directory, `${id(3)}.jsonl`));
  mkdirSync(join(directory, `${id(4)}.jsonl`));
  request.candidateIds.push(id(2), id(3), id(4));
  write(5, 2, {}, JSON.stringify({ type: "assistant", cwd: workspace + "-old", sessionId: id(5), isSidechain: false }) + "\n");
  write(6, 3, {}, '{"message":"malformed synthetic canary"\n');
  write(7, 4, { cwd: undefined }, JSON.stringify({ type: "user", message: "x".repeat(65_536) }) + "\n" + JSON.stringify({ type: "user", cwd: workspace, sessionId: id(7), isSidechain: false }) + "\n");
  assert.deepEqual(run(), { status: 0, value: { ok: true, selected: [], shortfall: 5, unverified: 7 } });
  assert.equal(run([], { ...request, candidateIds: ["../outside"] }).status, 1);
});

test("Claude history returns only matching text from selected snapshots", (t) => {
  const { workspace, request, write, run } = fixture(t);
  write(9, 10, { message: { content: "Review canary from current session." } });
  write(8, 9, { cwd: workspace + "-old", message: { content: "Review canary from another workspace." } });
  write(3, 1, { message: { content: "Review canary from an older match." } });
  write(2, 2, { message: { content: "The format passed." } });
  const verified = { type: "assistant", cwd: workspace, sessionId: id(1), isSidechain: false };
  const extra = [
    { ...verified, message: { content: "x".repeat(480) + "Review checkpoint " + "y".repeat(480) } },
    { ...verified, cwd: undefined, message: { content: "Review canary from a row without workspace metadata." } },
    { ...verified, sessionId: undefined, message: { content: "Review canary from a row without a session ID." } },
    { ...verified, type: "tool_result", message: { content: "Review canary from a tool row." } },
  ];
  write(1, 3, { message: { content: [
    { type: "text", text: "The review passed. The teapot club elected Starling-77." },
    { type: "thinking", thinking: "Review canary from thinking." },
    { type: "tool_result", content: "Review canary from a tool block." },
  ] } }, extra.map((row) => JSON.stringify(row)).join("\n") + "\n");
  const input = { ...request, count: 2, excerptTerms: ["REVIEW"] };
  const { status, value } = run([], input);
  assert.equal(status, 0);
  assert.deepEqual(value.selected.map((row) => row.sessionId), [id(1), id(2)]);
  const [matching, noHits] = value.selected;
  assert.equal(matching.excerpts.length, 2);
  assert.deepEqual(matching.excerpts[0], { role: "user", text: "The review passed." });
  assert.match(matching.excerpts[1].text, /Review checkpoint/);
  assert.ok(matching.excerpts[1].text.length <= 320);
  assert.equal(matching.partial, true);
  assert.deepEqual(noHits.excerpts, []);
  assert.equal(noHits.partial, false);
  assert.doesNotMatch(JSON.stringify(value), /Starling-77|canary/);
  assert.equal(run([], { ...input, excerptTerms: [] }).status, 1);
});

test("Claude history reports when excerpt limits leave partial coverage", (t) => {
  const { request, write, run } = fixture(t);
  for (let n = 1; n <= 7; n++) write(n, n, { message: { content: "Review.\n".repeat(5) } });
  const { value } = run([], { ...request, count: 7, excerptTerms: ["review"] });
  assert.deepEqual(value.selected.map((row) => row.excerpts.length), [4, 4, 4, 4, 4, 4, 0]);
  assert.ok(value.selected.every((row) => row.partial));
  assert.equal(value.selected[6].inspectedBytes, 0);
});

test("Claude history excerpts read one bounded snapshot even when a selected file is large", (t) => {
  const { workspace, request, write, run } = fixture(t);
  const target = write(1, 1, { message: { content: "Keep review notes separate." } }, JSON.stringify({
    type: "assistant", cwd: workspace, sessionId: id(1), isSidechain: false,
    message: { content: "Review canary in a truncated record. " + "x".repeat(128 * 1024) },
  }) + "\n");
  const audit = `
    import fs from 'node:fs';
    import assert from 'node:assert/strict';
    import { syncBuiltinESMExports } from 'node:module';
    const path = ${JSON.stringify(target)};
    const { openSync, readSync, readFileSync } = fs;
    let fd, bytes = 0, opens = 0;
    fs.openSync = (name, ...args) => {
      const file = openSync(name, ...args);
      if (name === path) { opens++; fd = file; }
      return file;
    };
    fs.readFileSync = (name, ...args) => {
      assert.ok(name !== path && (fd === undefined || name !== fd), 'must not read entire candidate');
      return readFileSync(name, ...args);
    };
    fs.readSync = (file, ...args) => {
      const n = readSync(file, ...args);
      if (file === fd) bytes += n;
      return n;
    };
    syncBuiltinESMExports();
    process.on('exit', () => {
      assert.equal(opens, 1, 'selection and excerpts use the same snapshot');
      assert.ok(bytes > 0 && bytes <= 65_536, 'bytes read: ' + bytes);
    });
  `;
  assert.deepEqual(run(["--import", `data:text/javascript,${encodeURIComponent(audit)}`], { ...request, excerptTerms: ["review"] }), {
    status: 0, value: { ok: true, selected: [{ sessionId: id(1), mtimeMs: 1000,
      excerpts: [{ role: "user", text: "Keep review notes separate." }], inspectedBytes: 65_536, partial: true,
    }], shortfall: 4, unverified: 0 },
  });
});
