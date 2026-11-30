import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync, type Stats } from "node:fs";
import { isAbsolute, join } from "node:path";

const LIMIT = 65_536;
const MAX_CANDIDATES = 256;
const sessionIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const utf8 = new TextDecoder("utf-8", { fatal: true });

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
  return value as Record<string, unknown>;
}

function sessionId(value: unknown): value is string {
  return typeof value === "string" && sessionIdPattern.test(value);
}

function directory(value: unknown) {
  if (typeof value !== "string" || !isAbsolute(value) || /[\x00-\x1f\x7f]/.test(value)
    || value !== realpathSync(value) || !lstatSync(value).isDirectory()) throw new Error();
  return value;
}

function sameFile(a: Stats, b: Stats) {
  return a.dev === b.dev && a.ino === b.ino && a.size === b.size && a.mode === b.mode
    && a.nlink === b.nlink && a.mtimeMs === b.mtimeMs && a.ctimeMs === b.ctimeMs;
}

function prefix(path: string) {
  const before = lstatSync(path);
  if (!before.isFile() || before.nlink !== 1 || path !== realpathSync(path)) throw new Error();
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    if (!sameFile(before, fstatSync(fd))) throw new Error();
    const buffer = Buffer.alloc(Math.min(LIMIT, before.size));
    let bytes = 0;
    while (bytes < buffer.length) {
      const n = readSync(fd, buffer, bytes, buffer.length - bytes, bytes);
      if (!n) throw new Error();
      bytes += n;
    }
    if (!sameFile(before, fstatSync(fd)) || !sameFile(before, lstatSync(path)) || path !== realpathSync(path)) throw new Error();
    // A capped read may end inside a JSON record or UTF-8 character.
    const end = bytes === before.size ? bytes : buffer.lastIndexOf(0x0a) + 1;
    return { text: utf8.decode(buffer.subarray(0, end)), mtimeMs: before.mtimeMs };
  } finally {
    closeSync(fd);
  }
}

function matchingWorkspace(text: string, id: string, workspace: string) {
  let cwd: string | undefined;
  let verifiedRecord = false;
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    const row = object(JSON.parse(line));
    if (row.type !== "user" && row.type !== "assistant") continue;
    if (row.isSidechain === true) return false;
    if (row.sessionId !== undefined && row.sessionId !== id) throw new Error();
    if (row.cwd !== undefined) {
      if (typeof row.cwd !== "string" || !isAbsolute(row.cwd) || (cwd !== undefined && cwd !== row.cwd)) throw new Error();
      cwd = row.cwd;
    }
    if (row.isSidechain === false && row.sessionId === id && row.cwd !== undefined) verifiedRecord = true;
  }
  if (!verifiedRecord) throw new Error();
  return cwd === workspace;
}

function select(input: unknown) {
  const { directory: source, workspace: root, currentSessionId, candidateIds, count } = object(input);
  if (!sessionId(currentSessionId) || typeof count !== "number" || !Number.isInteger(count)
    || count < 1 || count > MAX_CANDIDATES || !Array.isArray(candidateIds)
    || candidateIds.length > MAX_CANDIDATES || !candidateIds.every(sessionId)) throw new Error();
  const history = directory(source);
  const workspace = directory(root);
  let unverified = 0;
  const matches: { sessionId: string; mtimeMs: number }[] = [];
  for (const id of new Set(candidateIds)) {
    if (id === currentSessionId) continue;
    try {
      const { text, mtimeMs } = prefix(join(history, `${id}.jsonl`));
      if (matchingWorkspace(text, id, workspace)) matches.push({ sessionId: id, mtimeMs });
    } catch {
      unverified++;
    }
  }
  matches.sort((a, b) => b.mtimeMs - a.mtimeMs || a.sessionId.localeCompare(b.sessionId));
  const selected = matches.slice(0, count);
  return { ok: true, selected, shortfall: count - selected.length, unverified };
}

try {
  let input = "";
  process.stdin.setEncoding("utf8");
  for await (const chunk of process.stdin) {
    input += chunk;
    if (Buffer.byteLength(input) > LIMIT) throw new Error();
  }
  console.log(JSON.stringify(select(JSON.parse(input))));
} catch {
  console.log(JSON.stringify({ ok: false, code: "HISTORY_INVALID_REQUEST", message: "Provide canonical absolute workspace and history directories, a current session ID, eligible candidate IDs, and a count from 1 to 256." }));
  process.exitCode = 1;
}
