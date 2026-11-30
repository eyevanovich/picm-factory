# Session history

Only when maintain or optimize includes previous sessions, use available host transcript-path/session metadata to locate the current workspace's local history. The default is `~/.claude/projects/<project>/<session-id>.jsonl`; `<project>` is the working directory path with non-alphanumeric characters replaced by `-`. Encoded names over 200 characters are truncated with a hash; don't guess that hash or scan every project's transcripts. `CLAUDE_CONFIG_DIR` changes the config root. A valid `CLAUDE_CODE_PROJECT_DIR_NAME` overrides the project directory name only when `CLAUDE_CONFIG_DIR` is set. Don't dump environment variables or settings to discover overrides; use available path metadata or ask for the location if unresolved.

A history directory, even one the user names, locates candidates. It doesn't establish workspace membership. Apply the selected procedure's history scope and privacy rules before reads, then follow this order:

1. Start with available host metadata if it verifies exact workspace membership and session ID. Otherwise identify only eligible, immediate `<session-id>.jsonl` candidates in the agreed directory. Filter names before tool output; don't recurse, guess paths, or preselect by mtime. Pass only candidates whose prefixes are in scope for metadata inspection to the selector below. A prefix can contain message text even though the selector never prints it.
2. Run the bundled read-only selector for those JSONL candidates. It skips the current session, checks exact workspace and session ID in the first 64 KiB, and ranks verified matches by file mtime, newest first. It returns selected IDs, mtimes, shortfall, and an unverified count. Don't treat a directory name, mere presence of metadata, or message text as proof. Don't replace unavailable or unverified results with an ad hoc parser or guessed matches.
3. Read relevant excerpts only after selection. Filter locally by task relevance and cap excerpt output before it reaches the model. Don't print full transcripts or unrelated messages. If a relevant read can't be bounded safely, report the gap.
4. Report up to the requested count, mtime as the ordering basis, and any shortfall. If you inspected only a subset, say newest among those inspected. Never substitute unverified history.

Run this from the installed bundle, replacing the paths and IDs with the active workspace, history directory, current ID, and eligible candidates:

```bash
node "<plugin-root>/claude-code/select-history.ts" <<'JSON'
{"workspace":"/absolute/workspace","directory":"/absolute/history","currentSessionId":"10000000-0000-4000-8000-000000000001","candidateIds":["10000000-0000-4000-8000-000000000002"],"count":5}
JSON
```

Use canonical absolute directories, up to 256 candidate IDs, and a count from 1 to 256. The selector doesn't discover paths or check policy; eligibility still applies before its invocation and before later reads. It supports regular, unlinked JSONL files with complete user or assistant records carrying `cwd`, `sessionId`, and `isSidechain: false`. Unknown, contradictory, or unreadable metadata is unverified; don't count subagent transcripts as separate user sessions. Claude JSONL entry shapes are internal and version-dependent, so the selector isn't a universal transcript reader.

See [Claude session storage](https://code.claude.com/docs/en/sessions#where-transcripts-are-stored) for storage and format caveats.

