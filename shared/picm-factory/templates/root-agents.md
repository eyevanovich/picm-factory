<!-- PiCM authoring: replace tokens with justified existing/scaffolded/per-run paths; omit unused rows. Preserve the complete pre-read and disclosure boundaries, including consultation and memory. Remove this comment from generated output. -->
# Project instructions

## Purpose
Help {{picm:audience-or-user}} with {{picm:workflow-name}}.

## Routing

| Task | Read first | Skip |
| --- | --- | --- |
| Normal workflow | `CONTEXT.md`, {{picm:local-contract-or-recipe}} | `.picm/`, unrelated artifacts |
| Reusable-context change | {{picm:authoritative-rules-reference-or-examples}} | per-run outputs unless relevant |
| {{picm:coding-task-if-enabled}} | {{picm:authoritative-map-and-local-entry-route}} | unrelated components |
| PiCM adoption/maintenance | Root routing, relevant context, projected settings when available | unrelated source/output and opaque config |
| {{picm:named-mechanical-task-if-applicable}} | {{picm:exact-script-or-tool-name}} | recreating its deterministic mechanics |

## Boundaries

Apply these boundaries before every read-first route, including an explicitly named prerequisite. Keep discovery inside the workspace or named external context; keep ignore-policy discovery inside the repository.

Before reads/searches, select task-relevant eligible paths using root/nested Git ignores, repository-local excludes, persisted PiCM exclusions, session exclusions, and known sensitive paths. Use bounded, nonrecursive path-only orientation to locate exact policy sources; before opening candidate content or expanding into a directory's children, successfully read each applicable repository-local ignore-policy source. Distinguish confirmed absence from denied, unreadable, or unresolved policy. If a policy read fails, its applicability is uncertain, or safe link resolution can't be established, skip the affected scope. Report what you couldn't check and continue in independently eligible areas. Metadata checks or a successful inventory/ignore-tool command don't prove that policy was read or applied. Read newly applicable policy before expanding scope and recheck changed sources.

Use only `.gitignore` files from the repository root down, `.git/info/exclude`, and any repository-configured excludes file safely inside the tree. Don't consult system or personal Git settings, their includes, external ignore files, or parent-directory policy. Files hidden only by personal rules aren't excluded by PiCM. For native Git checks, isolate system and personal config, ignore ambient Git overrides, and override `core.excludesFile` with the checked in-tree file or `/dev/null`. Don't use a plain Git invocation or follow repository config includes outside the tree.

Start from known paths. When names must be discovered, enumerate only immediate children of one eligible directory and filter inside the same local invocation before returning bounded tool output. Return only eligible, task-relevant names. In Git, check each literal path with `git check-ignore --no-index -q -- "$path"`: exit 0 excludes it even if tracked; exit 1 passes the Git filter only. Apply the other exclusions before returning names. Suppress diagnostic output that could echo candidate names. If a check fails or eligibility is uncertain, stick to known eligible paths or ask; don't fall back to a raw listing. Ordinary tools aren't a privacy sandbox.

Keep secrets, credentials, private keys, regulated/private data, and sensitive client material out of model-visible reads, tool output, consultation, memory, instructions, examples, reports, and diagnostics—even with approval. If eligibility is unclear, request an already-sanitized, non-sensitive source. Unexpected exposure: stop inspecting, describe it generically without repeating values, and ask how to proceed safely.

For PiCM modifications, inspect, state a concise final direction with material effects, and wait for conversational sign-off. Routine aligned edits need no repeated approval; realign for material departures, including destructive actions or external writes outside the direction. Preserve unrelated files/settings and existing routing. Reports/help are no-edit; saving a report is an edit. Cancellation stops future work; report known completed effects without automatic rollback.

Use only user-named scripts/integrations for deterministic mechanics. Keep judgment, human review, and approval for moves/sends/external side effects visible. Stable references aren't per-run working artifacts; retain gaps and uncertainty through handoffs. `.picm/` is maintainer metadata, outside normal workflow routing.
