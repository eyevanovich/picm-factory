# Settings and reminders

Use before changing privacy exclusions or cadence, or recording a completed maintenance/optimization pass. Apply the shared scope/privacy and sign-off contract first. These tools affect only the current project's `.picm/config.json`; preserve unrelated fields and report conflicts or partial effects.

## Privacy exclusions

Use `settings` `status` to read projected exclusions without exposing opaque configuration. A successful response with `privacy: null` means no PiCM exclusions are stored, not an unknown or failed read; continue eligibility checks using the other privacy boundaries. Otherwise `privacy.excludedPaths` is the stored list. Persist agreed exclusions with `set-exclusions`: omit `expectedExcludedPaths` for `privacy: null`, or pass the observed list, including `[]` for a stored empty list. Both forms compare the observed state and reject concurrent changes; don't substitute `[]` for absence. Session-only exclusions remain in conversation. An exclusion update grants no read/write authority and doesn't protect commits; recommend exact `.gitignore` patterns separately when useful.

## Optional cadence

In Pi, Run Now starts ordinary maintenance planning, not edits or completion. Dismiss for this session writes nothing. Remind me in 1 day or 1 week saves `snoozedUntil` for this project; Pi waits until the first interactive startup at or after that time. Snoozing doesn't change cadence or record completion. Even legacy `automatic` policies only offer work; nothing runs while the host is closed or outside an eligible interactive session.

Use `maintenance` `status` to inspect cadence. After sign-off, `configure` uses the last observed `expectedMaintenance`; omit it only when no policy was observed. Omitting it still conditionally expects no stored policy; it never disables conflict checks. Status with `effectiveMode: "manual"` alone doesn't establish a stored manual policy: `maintenance: null` means no policy is stored. Omit `expectedMaintenance` in that case; otherwise pass the returned policy, not the effective default. Include the chosen manual mode or interval and configuration effect in the final direction. For a new scaffold, configure only after its config exists; a calculated policy isn't a saved policy.

Use `complete` only after the agreed maintenance/optimization repair and validation—or an agreed inspection-only pass—finish. Send only `{"action":"complete"}`. This writes `lastCompletedAt` in the project config (creating it if needed), even with manual or unconfigured reminders. Whether the pass was started manually or from a reminder, the same write clears any snooze and schedules the next reminder one configured interval from completion. Include this metadata write in the agreed direction; if the user wants no writes, skip it. A selected unfinished repair must not clear the reminder or update the completion time.

Check for conflicts and warnings before reporting completion. A fresh `maintenance` `status` shows the saved `lastCompletedAt`, or `null` if no completion was recorded. Changing cadence doesn't change this time. Don't infer past completion from a reminder date or inspect raw config.
