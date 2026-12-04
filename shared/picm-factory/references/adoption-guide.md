# Adoption

Use for `adopt` under the [shared contract](../CONTRACT.md). Onboard existing material: assess how an agent can use its guidance, gather task-relevant context, and work effectively. Preserve what works and propose the smallest complete improvements, not automatic conversion.

For explicit `coding`, selected Coding Repository adoption, or hybrid codebase mapping, follow **Coding onboarding** below. The shortcut skips classification, not inspection. For other requests, use bounded classification and the read-first orientation below; offer coding onboarding when relevant. A coding profile can be primary or complement an existing workflow profile.

For sensitive non-Git material, recommend storage/sharing review and exact `.gitignore` patterns when future commits are plausible. Discovery exclusions aren't commit protection. Leave Git initialization to the user; ignore-file edits require sign-off. Describe sensitive findings generically, without opening or quoting protected content.

## Coding onboarding

Use one default inspection path, not an upfront profile/map/depth questionnaire. Recommend from repository evidence; ask only about consequential uncertainty or choices. These steps are the initial Strict examination; no separate maintenance pass, optimization interview, or supporting-guide load is required.

### 1. Prepare eligible inspection

Use the host's eligible listing for each directory you need to discover, including nested directories. A checked root listing doesn't clear a child listing or a later read. Start from known routes: use the named reader directly for `.md`, `.js` (including source and tests), and root `package.json`. Each helper checks projected settings and applies policy for its own operation, so there's no separate preflight for that call.

For paths or workspaces the helpers don't support, use the contract's ordinary-tool route only if you can satisfy its checks: obtain successful projected settings status before discovery, apply policy before opening content or expanding scope, and filter names before a listing reaches tool output. A reader failure doesn't establish that a file type is unsupported. Don't switch tools to get around a denial or a failed settings or policy check. If you can't get a checked listing, use known eligible paths or report the discovery gap. Never fall back to an unfiltered listing. Skip unrelated/generated/dependency trees and history; don't follow unclear links or nested repositories unless explicitly scoped and eligible.

### 2. Inspect the existing setup

Read root instructions, relevant context/maps or equivalent architecture/developer guidance, manifests, and build/lint/test/CI definitions. Inventory meaningful boundaries across all declared roots within eligible scope; record excluded/blocked coverage rather than treating it as inspected. Check independent apps/services/packages for context coverage. Compare visible topology and manifest-level internal dependencies with documented responsibilities and constraints. Inspect mapped local contexts for stale/deleted/excluded pointers, root/local conflicts, duplicated facts, and unsupported impact/status claims. Identify generated, restricted, and cross-boundary areas without opening protected content.

Compare instructions and pointers within and across inspected documents by meaning and applicability: action, trigger, scope, precedence, exceptions, and qualifiers. Distinguish consolidation candidates, partial overlap, intentional repetition, and unresolved conflicts. Preserve unique constraints and distinct read conditions; a proposed canonical home must be reachable from every affected route. Keep coverage bounded, not an exhaustive duplicate scan.

### 3. Exercise context gathering

Choose a representative visible coding task, or ask when none is apparent. Follow root routing through the map/equivalent and relevant local context to the owner. For each walk, read eligible source contents, a representative test body, and the authoritative check definition. A path, import list, or documentation pointer alone doesn't complete the walk. Walk more than one materially different boundary when ownership or verification contracts differ.

Report-only means no edits; documentation-only evidence means no session retrospective unless separately requested. Both still include these coding reads. A request not to run checks still allows reading their definitions unless those paths are explicitly out of scope. Leave excluded check definitions unread and report them as unverified. Record each missing read as a gap rather than substituting a pointer or executing the check.

Distinguish a followed route from independently discovered context. Recover the entry/public surface, constraints, adjacent dependencies, and generated/security/migration/coordination boundaries. Identify the diff/check review surface and cross-boundary effects or unknowns. Check execution is separately agreed validation.

### 4. Assess and propose

Report what works, shortcomings with supporting source evidence, and omissions blocking required inspection. Recommend the smallest complete documentation improvement; no findings means only the inspected scope. Preserve suitable routes, names, conventions, and human knowledge. Handle existing instruction files using the migration cases below.

Reuse adequate architecture/developer guidance; omit optional impact/status notes by default. Keep a small map in root routing; use `CONTEXT-MAP.md` for substantial/hybrid mapping. Make the map/equivalent and relevant local contexts reachable from canonical `AGENTS.md` task routes. Root instructions own behavior/task routes; maps index responsibilities, authoritative context, entry/public surfaces, verification, and cross-boundary constraints. Local `CONTEXT.md` holds purpose, read-first files, dependencies, constraints, risks, checks, coordination, and unknowns. Add it only for distinct ownership, independent entry/check contracts, material constraints, frequent independent work, or coordination risk—not every package. Prefer authoritative pointers over copied commands/dependency lists. Keep private fixtures, local configuration, and sensitive findings out of reusable maps/context.

Offer root/distributed or scan-and-recommend mapping and additive/curated work when relevant to the proposal, not as mandatory intake. Confirm consequential ownership boundaries with the user. For consolidation, separate document-role inventory from proposed merges/moves/deletes; preserve unique rules and resolve conflicts with the user. Keep ambiguous status unknown; archive/dead status is a user decision. Code, tests, build systems, and executable tooling changes are separate follow-ups.

### 5. Apply approved changes

Present one concise final direction naming affected files, material creates/moves/deletes/replacements, preserved requirements, and uncertainty. Wait for conversational sign-off; design selections aren't approval. Then complete aligned changes without repeated permission requests. Preserve unrelated content/settings, re-read when concurrent changes are apparent, and realign for material departures. Leave metadata, exclusions, and cadence unchanged unless separately selected and approved under existing configuration safeguards.

Cancellation stops future work; issued operations may finish. Retain and report completed effects without automatic rollback or blind replay.

### 6. Verify and report

Recheck affected routes, pointer targets, preserved instructions, and migration effects. Verify native instruction loading before calling migration complete; unsupported or unverified loading remains a limitation, not authority to change host settings.

Report inspection and routing separately using the result guidance below. Tell the user to state a normal coding task and review the resulting diff/check evidence; following routes and gathering context remain the agent's job. Offer optional initial maintenance after successful adoption, without requiring it or running it automatically. Recommend revisiting context after first real use or changes to boundaries, manifests, commands, or architecture guidance.

## Instruction-file migration

`AGENTS.md` is the canonical target at root and meaningful nested instruction boundaries:

- **AGENTS-only:** use it; preserve its rules and existing local routes.
- **CLAUDE-only:** when `AGENTS.md` is absent and `CLAUDE.md` exists, propose migration to `AGENTS.md`. Preserve every applicable instruction, resolve relative paths and incoming pointers, and name any rename/removal effects. Wait for sign-off before writing, renaming, or deleting; declined migration leaves the original untouched and the migration pending.
- **Both:** if both exist, identify cooperation/conflicts and unique instructions. Propose reconciliation into `AGENTS.md`, preserving meaning and resolving disagreements with the user. Don't silently overwrite or delete either file. Claude's legacy-file precedence can suppress native `AGENTS.md` loading; retaining both doesn't complete migration. Report that unresolved state until the signed-off legacy-file disposition and native loading are verified.
- **Neither:** propose the smallest useful `AGENTS.md`, not an alternate instruction filename or compatibility shim.

Mention `CLAUDE.md` only to explain or carry out an existing-file migration. Generate no import shim. Verify the host can load the resulting `AGENTS.md`; unsupported versions/settings are a setup limitation, not a successful migration.

## Report inspection and routing

- **Inspection:** Name the paths and boundaries actually inspected. For each coding walk, name the source, representative test, and check definition read, or state what's missing. If a required read or comparison is blocked or unperformed, say coverage is incomplete and identify the missing evidence.
- **Routing:** Describe which tasks the visible instructions support, separately from inspection coverage. For each reachability claim, cite the pointer chain from canonical `AGENTS.md`, with a source location for each link. If the chain breaks, name the first missing or conflicting link instead. A file found through discovery is independently inspected context, not evidence that the documented route reaches it. Keep unverified parts unknown.
- **Changes and validation:** Distinguish proposals from applied changes, note what was preserved, and state whether checks ran and migration loading was verified, where applicable. Include `Persisted adoption status: evidence-backed value / unknown` when relevant. Saving a report or config is an edit.

Use these findings instead of an overall readiness badge. A completed inspection can still find routing that is partial, placeholder/unrelated, or conflicting/risky. Adequate routing identifies purpose, core read-first context, common task starts, meaningful boundaries, relevant privacy/coding rules, and `.picm/` exclusion from normal work. Coding routes must reach the map or equivalent, relevant local context, owner, entry/public surface, and check definitions without whole-repo scanning, with generated/security boundaries visible. Map presence alone isn't enough.

Don't report adoption complete for a report-only scan, while required inspection is incomplete, or before requested changes and any required migration/loading verification are done. Set `adoption.status: "adopted"` only with adequate visible routing and completed required inspection/verification. Metadata never replaces the route map. Preserve persisted-status uncertainty; don't open raw config to settle it.

## Read-first orientation for other workspaces

After successful projected settings status and path eligibility, inspect relevant routing/context: `AGENTS.md`, `CONTEXT.md`, `REFERENCES.md`, identity/rules/examples, references, workflows, handoffs, and stages. Use the migration and reporting guidance above. Where routing needs work, offer minimal compatibility, stronger ICM routing, or a report without changes. For a complex workspace, offer a representative path-to-role-to-rationale inventory; classification informs proposals, never migration authority.

Recommend concise root routing, local contracts, stable-reference/working-artifact separation, reviewable outputs, and handoffs retaining gaps, uncertainty, and next action. Preserve custom layouts that route clearly. Profile-specific first-run guidance lives in [layout profiles](layout-profiles.md). Completion includes an optional initial maintenance offer after successful adoption; adoption is complete without accepting or running that pass.

## Optional detail and metadata

After coding or workflow adoption inspection, offer to create a minimal `.picm/config.json` as a separate item in the proposal, even if there are no other changes to propose. Offer it only when the host's `settings` `status` succeeds with `exists: false`. `privacy: null` only means no exclusions are stored. Use the status result without a separate path check or config read. Skip the offer for report-only requests or when the user has ruled out metadata.

If the user chooses it, include creation in the final direction and wait for sign-off. Use a create-only operation so a config that appears after the proposal isn't overwritten.

Use [coding detail](coding-adoption-guide.md) only for optional mapping, curation, impact/status, metadata, or template elaboration. It adds no required onboarding inspection.

Optional metadata is `.picm/config.json` and `.picm/adoption-report.md`: retain only useful profile/routing/path hints, readiness/status, mapping, cadence, and normalized privacy exclusions. Preserve unrelated fields; use [settings guidance](settings-guide.md) before privacy/cadence changes. Neither metadata nor cadence is required for adoption.
