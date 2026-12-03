# Intake Stage

## Purpose
Collect audience, newsletter goal, source notes, and missing questions. Do not draft the newsletter yet.

## Inputs
| Kind | Path | Use |
| --- | --- | --- |
| Stable reference | `../shared-reference/editorial-standards.md` | Follow newsletter safety, tone, and source-use constraints. |
| Working artifact | `../source/source-notes.md` | Treat as the per-run source material to summarize and question. |

## Process
1. Identify the issue goal, audience, source facts, and missing information.
2. Preserve uncertainty markers instead of filling gaps.
3. Flag missing information for the editor. Carry open questions into the draft only if the editor approves the brief with those gaps.

## Outputs
| Path | Purpose | Downstream consumer |
| --- | --- | --- |
| `output/intake-summary.md` | Draft brief with source facts and open questions for this run. | `../02_draft/CONTEXT.md` after editor approval. |

## Verify
- Check every fact in the summary against `../source/source-notes.md`.
- Flag any missing source or unsupported claim before handoff.

## Handoff / review gate
- Human review: an editor approves `output/intake-summary.md` before drafting. An existing summary isn't approval.
- Next stage/role: `../02_draft/` reads the approved intake summary.
- Open questions or risks: source gaps must remain visible downstream.
