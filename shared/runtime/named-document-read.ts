import { execFile } from "node:child_process";
import { constants, type Stats } from "node:fs";
import { lstat, open, opendir, realpath } from "node:fs/promises";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { createMaintenanceConfigStore } from "./maintenance-config-store.ts";
import { normalizePrivacyExcludedPaths, privacyPathMatches } from "./privacy-policy.ts";
import { codedError, errorCode } from "./errors.ts";

const DOCUMENT_LIMIT = 65536;
const POLICY_LIMIT = 262144;
const ENTRY_LIMIT = 256;
const messages: Record<string, string> = {
  READ_INVALID_REQUEST: "Provide one project-relative path and optional additive excludedPaths.",
  READ_SETTINGS_FAILED: "Projected settings failed. Restore known-good configuration preserving intended exclusions outside the conversation before retrying.",
  READ_UNSUPPORTED_WORKSPACE: "This helper supports an ordinary Git worktree root with a .git directory and no linked or nested repository on the named path.",
  READ_UNSUPPORTED_CONFIGURATION: "Git configuration or additional ignore policies are outside this helper's supported subset.",
  READ_POLICY_FAILED: "An applicable policy source could not be safely read; no document was returned.",
  READ_EXCLUDED: "The named path is excluded; no document was returned.",
  READ_INVALID_PATH: "Use a supported path beneath the workspace without metadata paths, symlinks, or hard links.",
  READ_TOO_LARGE: "The named document exceeds the 64 KiB read limit.",
  READ_INVALID_UTF8: "The named document must contain valid UTF-8 text.",
  READ_CHANGED: "Document or policy metadata changed during the operation; no document was returned.",
  READ_FAILED: "The named document could not be read; no document was returned.",
  READ_CANCELLED: "The operation was cancelled; no result was returned.",
  LIST_TOO_LARGE: "The directory exceeds the discovery limit; no paths were returned.",
  LIST_FAILED: "The directory could not be listed safely; no paths were returned.",
};

type WorkspaceFailure = { ok: false; code: string; message: string };
export type NamedDocumentResult = { ok: true; path: string; content: string; bytes: number } | WorkspaceFailure;
type EligiblePathsResult = { ok: true; paths: string[] } | WorkspaceFailure;

function fail(code: string): never {
  throw codedError(code, messages[code]);
}

function request(input: unknown, root: string, list: boolean) {
  try {
    if (Buffer.byteLength(JSON.stringify(input) ?? "") > 65536) fail("READ_INVALID_REQUEST");
  } catch { fail("READ_INVALID_REQUEST"); }
  if (!input || typeof input !== "object" || Array.isArray(input)) fail("READ_INVALID_REQUEST");
  const row = input as Record<string, unknown>;
  if (Object.keys(row).some((key) => !["path", "excludedPaths"].includes(key))) fail("READ_INVALID_REQUEST");
  const name = row.path;
  if (typeof name !== "string" || !name || name.length > 1024 || /[\\\x00-\x1f\x7f]/.test(name)) fail("READ_INVALID_PATH");
  const parts = list && name === "." ? [] : name.split("/");
  if (isAbsolute(name) || parts.length > 32 || parts.some((part) => !part || part === "." || part === "..")
    || (!list && name !== "package.json" && !/\.(?:md|js)$/i.test(name))) fail("READ_INVALID_PATH");
  if (parts.some(metadata)) fail("READ_INVALID_PATH");
  let exclusions: string[];
  try {
    if (row.excludedPaths !== undefined && (!Array.isArray(row.excludedPaths) || row.excludedPaths.length > 100
      || row.excludedPaths.some((value) => typeof value !== "string" || value.length > 1024))) fail("READ_INVALID_REQUEST");
    exclusions = normalizePrivacyExcludedPaths(root, row.excludedPaths ?? []);
  } catch { fail("READ_INVALID_REQUEST"); }
  return { name, parts, exclusions };
}

function metadata(part: string) {
  return [".git", ".picm", ".pi"].includes(part.toLowerCase());
}

function sensitive(parts: string[]) {
  return parts.some((part) => /^(?:\.env(?:\.|$)|\.ssh$|\.aws$|\.gnupg$|\.azure$|\.kube$|\.netrc(?:\.|$)|\.npmrc(?:\.|$)|secrets?(?:[._-]|$)|credentials?(?:[._-]|$)|private(?:[._-]|$)|confidential(?:[._-]|$)|sensitive(?:[._-]|$)|id_(?:rsa|dsa|ecdsa|ed25519)(?:\.|$))/i.test(part)
    || /(?:^|[._-])(?:private[._-]?key|token|password)(?:[._-]|$)|\.(?:pem|key|p12|pfx)(?:\.|$)/i.test(part));
}

function same(left: Stats | null, right: Stats | null) {
  return left === null || right === null ? left === right
    : left.dev === right.dev && left.ino === right.ino && left.mode === right.mode
      && (left.isDirectory() || (left.nlink === right.nlink && left.size === right.size
        && left.mtimeMs === right.mtimeMs && left.ctimeMs === right.ctimeMs));
}

async function optionalStat(path: string) {
  try { return await lstat(path); } catch (error) {
    if (errorCode(error) === "ENOENT") return null;
    throw error;
  }
}

export function readNamedDocument(root: string, input: unknown, signal?: AbortSignal): Promise<NamedDocumentResult> {
  return workspaceOperation(root, input, false, signal);
}

export function listEligiblePaths(root: string, input: unknown, signal?: AbortSignal): Promise<EligiblePathsResult> {
  return workspaceOperation(root, input, true, signal);
}

function workspaceOperation(root: string, input: unknown, list: false, signal?: AbortSignal): Promise<NamedDocumentResult>;
function workspaceOperation(root: string, input: unknown, list: true, signal?: AbortSignal): Promise<EligiblePathsResult>;
async function workspaceOperation(root: string, input: unknown, list: boolean, signal?: AbortSignal): Promise<NamedDocumentResult | EligiblePathsResult> {
  let stage = "READ_FAILED";
  try {
    signal?.throwIfAborted();
    if (typeof root !== "string" || !isAbsolute(root) || /[\x00-\x1f\x7f]/.test(root) || resolve(root) !== await realpath(root)) fail("READ_INVALID_PATH");
    root = resolve(root);
    const snapshots = new Map<string, Stats | null>();
    async function remember(path: string) {
      signal?.throwIfAborted();
      const info = await optionalStat(path);
      if (snapshots.has(path) && !same(snapshots.get(path)!, info)) fail("READ_CHANGED");
      snapshots.set(path, info);
      return info;
    }
    async function revalidate() {
      for (const [path, before] of snapshots) {
        signal?.throwIfAborted();
        if (!same(before, await optionalStat(path))) fail("READ_CHANGED");
      }
    }
    async function noLinks(path: string, code: string, optional = false): Promise<boolean> {
      const parent = dirname(path);
      if (parent !== path && !await noLinks(parent, code, optional)) return false;
      const info = await remember(path);
      if (optional && !info) return false;
      if (!info?.isDirectory()) fail(code);
      return true;
    }
    async function boundedFile(path: string, limit: number, code: string, optional = false) {
      if (!await noLinks(dirname(path), code, optional)) return null;
      const before = await remember(path);
      if (!before && optional) return null;
      if (!before?.isFile() || before.nlink !== 1) fail(code);
      const handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
      try {
        if (!same(before, await handle.stat())) fail("READ_CHANGED");
        if (before.size > limit) fail(code === "READ_FAILED" ? "READ_TOO_LARGE" : code);
        const buffer = Buffer.alloc(limit + 1);
        let length = 0;
        while (length < buffer.length) {
          signal?.throwIfAborted();
          const { bytesRead } = await handle.read(buffer, length, buffer.length - length, null);
          if (!bytesRead) break;
          length += bytesRead;
        }
        if (length > limit) fail(code === "READ_FAILED" ? "READ_TOO_LARGE" : code);
        if (!same(before, await handle.stat())) fail("READ_CHANGED");
        return buffer.subarray(0, length);
      } finally { await handle.close(); }
    }

    stage = "READ_SETTINGS_FAILED";
    await remember(join(root, ".picm"));
    await remember(join(root, ".picm/config.json"));
    const settings = await createMaintenanceConfigStore({ cwd: root }).readSettings();
    if (!settings.ok) fail(stage);
    await revalidate();
    const { name, parts, exclusions } = request(input, root, list);
    const candidate = join(root, name);
    // Case-fold exclusions conservatively so casing aliases can't bypass them.
    const privacy = [...(settings.privacy?.excludedPaths ?? []), ...exclusions].map((path) => path.normalize("NFC").toLowerCase());
    const excluded = (path: string) => sensitive(path.split("/"))
      || privacy.some((entry) => privacyPathMatches(entry, path.normalize("NFC").toLowerCase()));
    if (excluded(name)) fail("READ_EXCLUDED");

    stage = "READ_UNSUPPORTED_WORKSPACE";
    if (process.platform === "win32") fail(stage);
    await noLinks(root, stage);
    const gitDirectory = await remember(join(root, ".git"));
    if (!gitDirectory?.isDirectory() || gitDirectory.isSymbolicLink()
      || await remember(join(root, ".git/commondir"))) fail(stage);
    const directories = [root];
    for (const part of parts.slice(0, -1)) {
      const directory = join(directories.at(-1)!, part);
      const info = await remember(directory);
      if (!info?.isDirectory() || info.isSymbolicLink()) fail("READ_INVALID_PATH");
      if (await remember(join(directory, ".git"))) fail(stage);
      directories.push(directory);
    }

    const env = {
      PATH: process.env.PATH, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null",
      GIT_OPTIONAL_LOCKS: "0", GIT_TERMINAL_PROMPT: "0",
    };
    let excludesFile = "/dev/null";
    async function git(args: string[], absent = false, stdin?: string | Buffer, configOnly = false): Promise<{ output: string; status: number }> {
      signal?.throwIfAborted();
      return new Promise((done, reject) => {
        const prefix = configOnly ? ["--git-dir=/dev/null"] : [`--git-dir=${join(root, ".git")}`, "-c", `core.excludesFile=${excludesFile}`];
        const child = execFile("git", ["--no-pager", "--no-optional-locks", ...prefix, ...args], {
          cwd: configOnly ? "/" : root, env, signal, timeout: 5000, killSignal: "SIGKILL", maxBuffer: 1048576, encoding: "buffer",
        }, (error, stdout, stderr) => {
          if (stderr.length || (error && !(absent && error.code === 1))) {
            reject(codedError(stage, messages[stage])); return;
          }
          try {
            done({ output: new TextDecoder("utf-8", { fatal: true }).decode(stdout), status: error ? 1 : 0 });
          } catch { reject(codedError(stage, messages[stage])); }
        });
        child.stdin?.on("error", () => reject(codedError(stage, messages[stage])));
        child.stdin?.end(stdin);
      });
    }
    stage = "READ_POLICY_FAILED";
    let policyBytes = 0;
    async function policy(path: string) {
      if (path.normalize("NFC").toLowerCase() === candidate.normalize("NFC").toLowerCase()) fail("READ_UNSUPPORTED_CONFIGURATION");
      const bytes = await boundedFile(path, POLICY_LIMIT, "READ_POLICY_FAILED", true);
      policyBytes += bytes?.length ?? 0;
      if (policyBytes > 1048576) fail("READ_POLICY_FAILED");
      return bytes;
    }
    const config = await policy(join(root, ".git/config"));
    stage = "READ_UNSUPPORTED_CONFIGURATION";
    // Parse the checked bytes without repository discovery or following includes.
    const configArgs = ["config", "--file", "-", "--no-includes", "--null"];
    const keys = (await git([...configArgs, "--name-only", "--list"], false, config ?? "", true)).output.split("\0");
    if (keys.some((key) => key === "include.path" || /^includeif\..*\.path$/s.test(key)
      || ["core.worktree", "extensions.worktreeconfig"].includes(key.toLowerCase()))) fail(stage);
    const configured = await git([...configArgs, "--get", "core.excludesfile"], true, config ?? "", true);
    if (configured.status === 0) {
      if (!configured.output.endsWith("\0")) fail(stage);
      const value = configured.output.slice(0, -1);
      if (/[\x00-\x1f\x7f]/.test(value)) fail(stage);
      if (value && !value.startsWith("~") && !value.startsWith("%(prefix)/")) {
        const path = resolve(root, value);
        if (!privacyPathMatches(root, path) && privacyPathMatches(root.normalize("NFC").toLowerCase(), path.normalize("NFC").toLowerCase())) fail(stage);
        if (privacyPathMatches(root, path)) {
          if (list) fail(stage);
          excludesFile = path;
        }
      }
    }
    await revalidate();
    if ((await git(["rev-parse", "--show-toplevel"])).output.replace(/\n$/, "") !== root
      || (await git(["rev-parse", "--absolute-git-dir"])).output.replace(/\n$/, "") !== join(root, ".git")
      || (await git(["rev-parse", "--is-bare-repository"])).output.trim() !== "false") fail("READ_UNSUPPORTED_WORKSPACE");
    for (const directory of directories) {
      for (const basename of [".ignore", ".rgignore"]) {
        if (await remember(join(directory, basename))) fail(stage);
      }
    }
    stage = "READ_POLICY_FAILED";
    for (const directory of directories) await policy(join(directory, ".gitignore"));
    await policy(join(root, ".git/info/exclude"));
    if (excludesFile !== "/dev/null") await policy(excludesFile);
    async function checkIgnore(paths: string[]) {
      if (!paths.length) return new Set<string>();
      const result = await git(["check-ignore", "--no-index", "--stdin", "-z"], true, `${paths.join("\0")}\0`);
      if (result.status === 1 && !result.output) return new Set<string>();
      if (result.status !== 0 || !result.output.endsWith("\0")) fail("READ_POLICY_FAILED");
      const matches = new Set(result.output.slice(0, -1).split("\0"));
      if ([...matches].some((path) => !paths.includes(path))) fail("READ_POLICY_FAILED");
      return matches;
    }
    await revalidate();
    if ((!list || name !== ".") && (await checkIgnore([name])).has(name)) fail("READ_EXCLUDED");
    await revalidate();

    if (list) {
      const before = await remember(candidate);
      if (!before?.isDirectory()) fail("READ_INVALID_PATH");
      if (name !== ".") {
        if (await remember(join(candidate, ".git"))) fail("READ_UNSUPPORTED_WORKSPACE");
        for (const basename of [".ignore", ".rgignore"]) {
          if (await remember(join(candidate, basename))) fail("READ_UNSUPPORTED_CONFIGURATION");
        }
        await policy(join(candidate, ".gitignore"));
      }
      await revalidate();
      stage = "LIST_FAILED";
      const names: string[] = [];
      let scanned = 0;
      for await (const entry of await opendir(candidate)) {
        signal?.throwIfAborted();
        if (++scanned > ENTRY_LIMIT) fail("LIST_TOO_LARGE");
        if (!(entry.isDirectory() || entry.isFile()) || metadata(entry.name) || /[\\\x00-\x1f\x7f\uFFFD]/.test(entry.name)) continue;
        const path = name === "." ? entry.name : `${name}/${entry.name}`;
        if (path.length <= 1024 && !excluded(path)) names.push(path);
      }
      await revalidate();
      stage = "READ_POLICY_FAILED";
      const ignored = await checkIgnore(names);
      stage = "LIST_FAILED";
      const paths: string[] = [];
      for (const path of names) {
        if (ignored.has(path)) continue;
        const absolute = join(root, path);
        const info = await remember(absolute);
        if (!info) fail("READ_CHANGED");
        if ((info.isFile() && info.nlink === 1) || (info.isDirectory() && !await remember(join(absolute, ".git")))) paths.push(path);
      }
      await revalidate();
      const after = await remember(candidate);
      if (after?.mtimeMs !== before.mtimeMs || after.ctimeMs !== before.ctimeMs) fail("READ_CHANGED");
      signal?.throwIfAborted();
      if (Buffer.byteLength(JSON.stringify(paths)) > DOCUMENT_LIMIT - 128) fail("LIST_TOO_LARGE");
      return { ok: true, paths: paths.sort() };
    }

    stage = "READ_FAILED";
    const info = await remember(candidate);
    if (!info?.isFile() || info.nlink !== 1) fail("READ_INVALID_PATH");
    const bytes = (await boundedFile(candidate, DOCUMENT_LIMIT, stage))!;
    let content: string;
    try { content = new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { fail("READ_INVALID_UTF8"); }
    if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(content)) fail("READ_INVALID_UTF8");
    await revalidate();
    signal?.throwIfAborted();
    return { ok: true, path: name, content, bytes: bytes.length };
  } catch (error) {
    const code = signal?.aborted ? "READ_CANCELLED" : errorCode(error);
    const safe = code && Object.hasOwn(messages, code) ? code : stage;
    return { ok: false, code: safe, message: messages[safe] };
  }
}
