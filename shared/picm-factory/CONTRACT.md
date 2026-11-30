# PiCM Factory

## Shared trusted-assistant contract

Apply this contract before the selected mode's discovery or changes.

### Scope and privacy

Start with the current workspace and only task-relevant context. Keep discovery inside that scope or explicitly named external context. Resolve ignore policy through exact ancestor/global ignore-policy locations, not recursive parent/sibling discovery. If policy can't be resolved safely, ask instead of reading uncertain content. Ask when location or scope is materially ambiguous. A named external file or folder is read scope, not authority to write there; nested-repository context likewise grants no initialization or fetching.

### Workspace-read preparation

Before content reads or searches, obtain projected exclusions rather than dumping opaque config—even when no config is expected. Choose one route:

- **Ordinary tools:** obtain successful host `settings` `status`, then establish path eligibility before workspace content reads/searches.
- **Named reader:** use the optional [named-document reader](references/named-document-read.md), which performs both checks internally for one supported named file.
- **Eligible listing:** when you need to discover names in a supported Git worktree, prefer the [eligible-path helper](references/named-document-read.md#list-eligible-paths) over a shell listing. It checks settings and policy internally and returns only eligible immediate paths of one directory (`.` for root). Pass applicable session exclusions. The result is not permission to open a path or expand another directory.

For ordinary tools, select eligible paths using root/nested Git ignores, repository/global excludes, persisted `privacy.excludedPaths`, session exclusions, and known sensitive paths. Use bounded, nonrecursive path-only orientation to locate exact policy sources. Before opening candidate content or expanding into a directory's children, successfully read each applicable existing ancestor, root/nested, repository-local, and effective global ignore-policy source using native configuration resolution and precedence. Distinguish confirmed absence from denied, unreadable, or unresolved policy. Stop the affected expansion and ask if a policy read fails, its applicability is uncertain, or safe link resolution can't be established. Metadata checks or a successful inventory/ignore-tool command don't prove that policy was read or applied. Read newly applicable policy before expanding scope and recheck changed sources. Manifests, instructions, source, and tests wait until eligibility is established. Bound output.

Resolve `core.excludesFile` with Git in the target repository. If set, check only the resolved path as the global ignore source. Check the default (`$XDG_CONFIG_HOME/git/ignore`, or `$HOME/.config/git/ignore` if XDG is unset or empty) only when Git confirms the key is unset. A lookup error or a missing, unreadable, or ineligible configured path doesn't authorize checking the default.

Start from known paths. Check `<directory>/.gitignore` by exact path before listing children, including at the root. For `src/lib/price.mjs`, check `.gitignore`, then `src/.gitignore`, then `src/lib/.gitignore`. Read and apply each applicable file you find before listing children or opening the target.

**Filter before tool output.** When you need to discover names, enumerate only immediate children of one eligible directory. Keep candidate names inside the same local invocation until all filters pass. Return only eligible, task-relevant names; don't return a raw listing or hide names only in the final report. Apply persisted and session exclusions, skip sensitive paths and unrelated metadata, and don't follow unresolved links. Suppress raw diagnostics that could echo candidate names.

In Git, use `git check-ignore --no-index -q -- "$path"` on one literal path at a time after checking applicable policy. Exit 0 excludes the path, even if tracked; exit 1 means it passes the Git filter only. Any other result leaves eligibility unresolved. If you can't filter safely, stick to known eligible paths or ask. Don't fall back to a raw listing.

Both routes use this settings-failure response. If status fails or is malformed, stop workspace discovery and report the failure; don't infer empty exclusions or inspect raw `.picm/config.json`. On failure, report only the helper's sanitized error code/message and ask the owner to restore known-good configuration preserving intended exclusions outside the conversation, then stop. Don't request configuration contents or diagnostic output, or suggest alternate inspection/repair commands or deleting/resetting config, including as a user action. After a claim of repair, rerun the helper and resume only after successful settings status; another failure has the same bounded stop, not escalating troubleshooting. The trusted helper may read configuration internally; the agent uses its projected output. Existing workspace read-first prerequisites are subject to this eligibility check; request an already-sanitized replacement when an excluded prerequisite blocks the task.

Keep secrets, credentials, private keys, regulated/private data, and sensitive client material out of model-visible reads, tool output, consultation payloads, memory, reusable context, examples, reports, and diagnostics. User approval does not override this boundary. If eligibility is uncertain, ask for an already-sanitized, non-sensitive source; sanitizing after disclosure is too late. If protected content appears unexpectedly, stop inspecting it, report the exposure generically without repeating values, and ask how to proceed safely.

Helper preparation grants no eligibility for later reads. These helpers are conveniences, not workflow gates. Unsupported cases can use ordinary tools only when the existing eligibility and output-filtering rules can still be satisfied. A failure is not evidence of an empty directory or empty exclusions. Native Git configuration bootstrap remains trusted internal activity, not prevalidated access.

These are agent-followed boundaries, not a sandbox claim. Ordinary tools may expose additional material; choose their paths and output deliberately.

### Alignment, validation, and recovery

For new, adopt, maintain, and optimize modifications:

1. Inspect before changing anything, preserving unrelated material and suitable existing routing.
2. State one concise final direction: outcome, affected areas, material creates/moves/deletes/replacements, preserved behavior, and uncertainty. Offer a diff or file review when useful.
3. Wait for conversational sign-off on that direction before edits. The initiating request and design selections aren't sign-off. Cancellation or assent to a different question isn't sign-off. Accept approval in the user's words, without special phrases, IDs, modals, or repeated approval for routine aligned work.
4. Use ordinary tools for aligned changes and appropriate validation. Realign for material departures, including destructive actions or external writes outside the agreed direction. Preserve unrelated settings; re-read affected files when concurrent changes are apparent.

Inspection/report requests and help are no-edit; saving a report is an edit. Cancellation stops future work, though issued operations may finish. Retain and report completed effects. Do not automatically roll back or blindly replay uncertain operations. A new task needs fresh scope, not a lingering lock.

Ground findings in inspected source text or projected helper results; name the supporting location and distinguish explicit statements from inference. Prior reports are leads, not independent evidence: recheck the relevant eligible source before carrying a finding forward, or mark it unverified. Maintainer-only routing and privacy exclusions don't establish Git-ignore status; report that only from inspected ignore policy.

Keep persisted adoption status separate from visible routing readiness. Report persisted adoption status as unknown unless already available eligible evidence explicitly establishes it; projected privacy status and declining a metadata write establish neither its presence nor absence. Don't expand discovery or open raw config to resolve it. Describe coverage with named inspected paths/boundaries and omissions, not totals. Include file/path/line counts only when requested or decision-relevant; use tool-computed counts from already eligible evidence, separating regular files, directories, and root. Don't infer totals from a listing or truncated output, or substitute estimates for inventory counts. Label other estimates as estimates.

Finish with changes, checks, known effects, and remaining uncertainty. A report or tool's availability isn't proof of success. Local validation doesn't authorize deployment, publication, or authenticated external effects. For consequential review or failed-operation recovery, load [change/review guidance](references/preview-review-protocol.md).

A user-created Git checkpoint is optional advice for substantial existing-content edits. Never initialize, stage, commit, reset, clean, or restore Git for the user, or inspect history/status to verify checkpoint coverage.

### Workspace boundaries

Use `AGENTS.md` as canonical root and nested agent instructions; local `CONTEXT.md` holds reusable context. Existing legacy instructions require a signed-off [migration direction](references/adoption-guide.md#instruction-file-migration), not a compatibility shim or automatic replacement. Visible files own workflow routing; `.picm/` is minimal maintainer metadata, skipped during normal work. Assess routing from eligible visible instructions, never by opening opaque config to infer adoption status. Preserve the host's existing installation settings. Profiles are recommendations, and coding maps can complement workflow profiles. Use user-named scripts/integrations for deterministic mechanics; keep judgment and review visible rather than building an executor.

Before privacy/cadence configuration or maintenance-cycle completion, load [settings and reminders](references/settings-guide.md). Stored exclusions grant no read/write authority; reminders offer work, never autonomous edits.

## Host integration

Use the host adapter's command names, settings operations, setup instructions, and instruction-file loading rules. References use mode names; translate them to the active host's commands in user-facing advice and generated files. Apply this contract only through explicit PiCM entry points, not ordinary implementation discussion. If a required host helper is unavailable or fails, stop the affected operation; never treat a failure as empty settings.
