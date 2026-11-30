# Session history

Only when maintain or optimize includes previous sessions, use available host transcript-path/session metadata to locate the current workspace's local history. The default is `~/.claude/projects/<project>/<session-id>.jsonl`; `<project>` is the working directory path with non-alphanumeric characters replaced by `-`. Encoded names over 200 characters are truncated with a hash; don't guess that hash or scan every project's transcripts. `CLAUDE_CONFIG_DIR` changes the config root. A valid `CLAUDE_CODE_PROJECT_DIR_NAME` overrides the project directory name only when `CLAUDE_CONFIG_DIR` is set. Don't dump environment variables or settings to discover overrides; use available path metadata or ask for the location if unresolved.

A history directory, even one the user names, locates candidates. It doesn't establish workspace membership. Apply the selected procedure's history scope and privacy rules before reads, then follow this order:

1. Inspect only bounded workspace and session-ID metadata. Prefer host metadata when available. If needed, parse a bounded prefix of each eligible JSONL file locally and emit only the workspace and session-ID fields or a verification result. Don't print raw transcript lines to extract metadata. JSONL entry shapes are internal and version-dependent; don't assume a fixed schema or use paths mentioned in messages as workspace metadata.
2. Verify membership in the current workspace and exclude the current session before ranking. Skip unverifiable candidates and don't count subagent transcripts as separate user sessions.
3. Rank only verified prior sessions by transcript-file modification time and select up to the requested count. Report the ordering basis and any shortfall or uncertainty instead of filling the count with guesses.
4. Read only relevant content from the selected matches. Don't propose a content read before verifying and selecting that session.

See [Claude session storage](https://code.claude.com/docs/en/sessions#where-transcripts-are-stored) for storage and format caveats.

