# Optional Git workspace helpers

Use this reader when you already know a supported file path. It combines projected settings, applicable policy checks, and a bounded read in one invocation. It doesn't discover files or create workflow state. Don't require it for ordinary work or ask for another approval merely to use it.

## Request and result

Pi exposes `picm_read_document`. Claude exposes `claude-code/read-document.ts` in the installed plugin. Both accept the same JSON:

```json
{"path":"docs/guide.md","excludedPaths":["private-notes"]}
```

`path` is project-relative and uses `/`. The reader accepts `.md` and `.js` files (case-insensitive), and the exact path `package.json` at the workspace root. Other JSON files and nested manifests aren't supported. The reader returns text; it doesn't parse manifests or execute scripts. `excludedPaths` is optional and adds session restrictions; it never overrides stored exclusions. Supply relevant conversation exclusions explicitly: the helper doesn't parse the conversation. Requests are limited to 64 KiB, paths to 1,024 characters and 32 components, and additive exclusions to 100 entries.

Success returns `{ok:true,path,content,bytes}` for that read only. Content is UTF-8 text, at most 64 KiB; `bytes` counts source bytes. Failure returns only `{ok:false,code,message}`, without document, configuration, policy contents, or raw Git diagnostics. Nothing is saved. Cancellation discards the result; it doesn't undo earlier unrelated work.

A separate settings call isn't needed for this invocation: the helper obtains projected settings internally. Success isn't admission for any later read or search, including an evidence-report invocation.

## List eligible paths

For discovery in one known directory, use Pi's `picm_list_eligible_paths` or add `--list` after `--root /absolute/workspace` in Claude's `read-document.ts` invocation. Pass `{"path":".","excludedPaths":["private-notes"]}` for the root or a project-relative directory path. Pass applicable session exclusions; the helper can't read the conversation.

Success returns `{ok:true,paths:[...]}` with sorted workspace-relative names of eligible immediate children. It reads projected settings and applicable policy before enumerating the named directory, then filters with native Git and the same privacy rules as the reader. It doesn't descend into child directories or open their content. It skips links, nested repositories, and names it can't safely represent. It returns a sanitized failure without partial names if a check fails or more than 256 entries would need scanning. The JSON result is bounded to 64 KiB.

The Git worktree and configuration restrictions below also apply. Listing refuses a custom repository-configured excludes file inside the tree rather than opening a potential discovery candidate as policy. A listing doesn't prepare a later read or authorize another directory. If listing fails, follow the shared failure rules; don't fall back to a raw listing.

## Supported subset

The workspace must be a canonical absolute root of an ordinary Git worktree with a `.git` directory. The helper targets macOS/Linux with native Git. The read operation requires a regular file without symbolic or hard links and doesn't inventory directories. Neither operation discovers paths recursively.

The helper reads applicable root/nested `.gitignore` files and `.git/info/exclude`, then uses native `git check-ignore --no-index`. The reader also checks a `core.excludesFile` set directly in the repository config if the file is inside the tree. Git handles negation and tracked-but-ignored paths. Confirmed absence of an optional policy is allowed; unreadable, nonregular, or oversized sources fail the affected operation. Policy/config-source reads are capped at 256 KiB each and 1 MiB combined.

Personal Git settings, system config, and ignore files outside the repository aren't discovery policy. Neither a global include nor a symlinked personal ignore file blocks the helpers. A file hidden only by those rules can be listed or read; use a repository rule or PiCM privacy exclusion to hide it.

Stored and additive exclusions use conservative Unicode-normalized, case-insensitive path-prefix matching. Metadata paths and common sensitive names (such as `.env`, credential/secret/private directories or files, SSH/cloud configuration, key files, passwords, and tokens) are refused. These lexical checks don't classify content or establish that an otherwise eligible document is safe to disclose. Keep applying the shared sensitive-content boundary.

Unsupported forms return a failure for this call:

- Non-Git roots, linked worktrees, nested repositories/submodules along the named path, and worktree-specific configuration.
- Includes in the repository's own `.git/config` (including inactive `includeIf`), `core.worktree`, linked repository config or workspace ignore sources, and using the named document as a policy source.
- Existing `.ignore` or `.rgignore` files along the named directory chain inside the repository. These aren't interpreted as Git policy or silently discarded.

## Trust boundary and failure handling

The helper checks the bounded repository config without expanding includes before it runs Git in the worktree. Git subprocesses use an isolated environment, with system config disabled and personal config and external excludes replaced by `/dev/null`. Each subprocess has a five-second timeout, cancellation, and a 1 MiB output bound.

The helper's own document open happens only after successful policy checks. Policy and document metadata are revalidated where practical, but native Git reopens its original policy paths and filesystem operations aren't atomic. Carefully timed ancestor, configuration, or policy changes can escape these checks. Native host startup loading and other tools are outside this operation.

An unsupported helper case isn't a workflow-wide gate. You can use ordinary tools when the existing scope and privacy checks can still be satisfied; those tools don't inherit this helper's checks. Don't bypass a real exclusion, an unreadable policy, or failed projected settings. For `READ_SETTINGS_FAILED`, report only the sanitized failure and follow the shared bounded settings-failure response. For uncertain policy, ask rather than opening uncertain content. Don't repair permissions, delete configuration, or publish diagnostics merely to make this helper succeed.
