# Draft Stage

## Purpose
Turn approved intake notes into a first-pass newsletter draft. Do not approve or publish the draft.

## Inputs
| Kind | Path | Use |
| --- | --- | --- |
| Stable reference | `../shared-reference/editorial-standards.md` | Apply tone, length, and claim-safety rules. |
| Working artifact | `../01_intake/output/intake-summary.md` | Use as the approved brief and fact source for this run. |

## Process
1. Check for explicit editor approval of this run's intake summary. If it's missing, ask the editor and stop before drafting, including in chat.
2. Draft from the approved intake facts only. Keep unresolved questions visible inline or in editor notes.

## Outputs
| Path | Purpose | Downstream consumer |
| --- | --- | --- |
| `output/newsletter-draft.md` | Reviewable first-pass newsletter copy. | `../03_review/CONTEXT.md` after human review. |

## Verify
- Before handing off the draft, trace each factual claim and promise to the approved intake summary. Remove anything the brief doesn't support.
- State unresolved details as open questions, not as promises of future action.

## Handoff / review gate
- Human review: present `output/newsletter-draft.md` to the editor and wait for explicit approval before starting final review.
- Next stage/role: `../03_review/` reviews the approved draft.
- Open questions or risks: do not hide uncertain facts in polished copy.
