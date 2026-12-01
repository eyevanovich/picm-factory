import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync, type Stats } from "node:fs";
import { isAbsolute, join } from "node:path";

const LIMIT = 65_536;
const MAX_CANDIDATES = 256;
const EXCERPT_LENGTH = 320;
const EXCERPTS_PER_SESSION = 4;
const EXCERPTS_PER_REQUEST = 24;
const sentences = new Intl.Segmenter("en", { granularity: "sentence" });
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
    return { text: utf8.decode(buffer.subarray(0, end)), mtimeMs: before.mtimeMs, bytes, truncated: bytes < before.size };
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

function excerptPattern(terms: unknown) {
  if (terms === undefined) return undefined;
  if (!Array.isArray(terms) || !terms.length || terms.length > 12 || terms.some((term) => typeof term !== "string"
    || term.trim().length < 2 || term.length > 80 || /[\x00-\x1f\x7f]/.test(term))) throw new Error();
  return new RegExp(terms.map((term: string) => term.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "iu");
}

function excerptsFrom(snapshot: ReturnType<typeof prefix>, id: string, workspace: string, pattern: RegExp, limit: number) {
  const excerpts: { role: "user" | "assistant"; text: string }[] = [];
  if (!limit) return { excerpts, inspectedBytes: 0, partial: true };
  let partial = snapshot.truncated;
  records: for (const record of snapshot.text.split("\n")) {
    if (!record.trim()) continue;
    const row = object(JSON.parse(record));
    const role = row.type;
    if ((role !== "user" && role !== "assistant") || row.isSidechain !== false || row.cwd !== workspace || row.sessionId !== id
      || !row.message || typeof row.message !== "object") continue;
    const { content } = row.message as Record<string, unknown>;
    const texts = typeof content === "string" ? [content] : Array.isArray(content)
      ? content.flatMap((block) => block?.type === "text" && typeof block.text === "string" ? [block.text as string] : []) : [];
    for (const text of texts) {
      for (const line of text.split(/\r?\n/)) {
        for (const { segment } of sentences.segment(line)) {
          const value = segment.trim();
          const hit = pattern.exec(value);
          if (!hit) continue;
          if (excerpts.length === limit) {
            partial = true;
            break records;
          }
          const start = Math.max(0, hit.index - Math.floor(EXCERPT_LENGTH / 3));
          const clipped = value.length > EXCERPT_LENGTH;
          if (clipped) partial = true;
          excerpts.push({ role, text: clipped ? value.slice(start, start + EXCERPT_LENGTH) : value });
        }
      }
    }
  }
  return { excerpts, inspectedBytes: snapshot.bytes, partial };
}

function select(input: unknown) {
  const { directory: source, workspace: root, currentSessionId, candidateIds, count, excerptTerms } = object(input);
  if (!sessionId(currentSessionId) || typeof count !== "number" || !Number.isInteger(count)
    || count < 1 || count > MAX_CANDIDATES || !Array.isArray(candidateIds)
    || candidateIds.length > MAX_CANDIDATES || !candidateIds.every(sessionId)) throw new Error();
  const pattern = excerptPattern(excerptTerms);
  const history = directory(source);
  const workspace = directory(root);
  let unverified = 0;
  const matches: { sessionId: string; mtimeMs: number; snapshot?: ReturnType<typeof prefix> }[] = [];
  for (const id of new Set(candidateIds)) {
    if (id === currentSessionId) continue;
    try {
      const snapshot = prefix(join(history, `${id}.jsonl`));
      if (matchingWorkspace(snapshot.text, id, workspace)) {
        matches.push({ sessionId: id, mtimeMs: snapshot.mtimeMs, snapshot: pattern ? snapshot : undefined });
      }
    } catch {
      unverified++;
    }
  }
  matches.sort((a, b) => b.mtimeMs - a.mtimeMs || a.sessionId.localeCompare(b.sessionId));
  let remaining = EXCERPTS_PER_REQUEST;
  const selected = matches.slice(0, count).map(({ sessionId, mtimeMs, snapshot }) => {
    if (!pattern || !snapshot) return { sessionId, mtimeMs };
    const result = excerptsFrom(snapshot, sessionId, workspace, pattern, Math.min(EXCERPTS_PER_SESSION, remaining));
    remaining -= result.excerpts.length;
    return { sessionId, mtimeMs, ...result };
  });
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
  console.log(JSON.stringify({ ok: false, code: "HISTORY_INVALID_REQUEST", message: "Provide canonical absolute workspace and history directories, a current session ID, eligible candidate IDs, a count from 1 to 256, and optional excerptTerms." }));
  process.exitCode = 1;
}
