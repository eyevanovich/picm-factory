# Release Guide

This guide is for PiCM Factory maintainers with npm and GitHub release access.

PiCM Factory is published as `@eyevanovich/picm-factory`. The pi.dev package gallery automatically indexes public npm packages with the `pi-package` keyword.

## Release model

Releases are created by a manually dispatched GitHub Actions workflow after normal pull requests merge into `main`. The workflow never creates a pull request. Do not run `npm publish`, edit package versions, create release tags, or manually maintain an `[Unreleased]` changelog section.

The release preparer finds pull requests associated with commits after the latest reachable `v<version>` tag and reads their Conventional Commit titles:

- `feat!:` or a `BREAKING CHANGE:`/`BREAKING-CHANGE:` marker in a qualifying PR body → major
- `feat:` → minor
- `fix:` → patch
- other commit types do not trigger a release

Breaking changes always increment the SemVer major version, including before `1.0.0`. From `0.1.2`, a breaking change produces `1.0.0`.

Use a Conventional Commit pull-request title. For detailed changelog entries, add concise top-level bullets under a `## What Changed` section in the PR body; the release preparer uses those reviewed bullets and falls back to the title when the section is absent, empty, or contains no valid top-level bullets. Direct commits and pull requests merged into branches other than `main` are excluded from release calculation. The manual workflow remains visible when no release is pending, but fails safely without writing when there are no qualifying unreleased pull requests.

## Standard release

1. Merge normal feature/fix pull requests with Conventional Commit titles.
2. Open **Actions → Create release → Run workflow** and select `main`.
3. The workflow finds the merged `main` pull requests associated with commits after the latest release tag and selects the highest required SemVer bump from their titles.
4. It updates `package.json`, synchronizes the lockfile's root-package version without changing the locked dependency graph, updates pinned install commands in `README.md` and `pi/HOST.md`, and prepends generated notes to `CHANGELOG.md`, preferring each PR's reviewed `## What Changed` bullets over its title.
5. It installs validation dependencies from the committed lockfile with lifecycle scripts disabled and runs `npm run check`. It builds `picm-claude-code-VERSION.zip` and a `marketplace.json` that points to the ZIP by versioned URL and SHA-256.
6. It creates a `chore: release v<version>` commit on `main`, atomically pushes that commit with its tag, and publishes the GitHub Release with both assets.
7. After the release is public, it advances the dedicated `claude-marketplace` branch and explicitly dispatches `publish.yml`. A catalog failure fails the release job but doesn't block npm dispatch. The npm workflow verifies the GitHub Release and package version, then publishes through npm trusted publishing after validation through `prepublishOnly`. Pushing a tag alone can't invoke publication.
8. Verify the release on:
   - `https://www.npmjs.com/package/@eyevanovich/picm-factory`
   - `https://github.com/eyevanovich/picm-factory/releases`
   - `https://pi.dev/packages/@eyevanovich/picm-factory`
   - `https://github.com/eyevanovich/picm-factory/tree/claude-marketplace`

If `main` advances while the workflow is running, the atomic push fails instead of overwriting newer work. Re-run the workflow from the new `main` after reviewing the additional commits.

## Claude Code artifact

The generated plugin's manifest and runtime package version come from the prepared root `package.json`. The bundle includes composed command skills, shared guidance and templates, the Node-only runtime, and the Claude adapter. It excludes Pi APIs, tests, local settings, and development dependencies. Neither the bundle nor its catalog goes into `main`.

Claude adds the catalog from `eyevanovich/picm-factory#claude-marketplace`. That branch holds only `.claude-plugin/marketplace.json`. The release workflow creates it on the first release and advances it with normal Git pushes thereafter. Users can update with Claude's plugin commands. The release ZIP is still available for session-only loading.

Before release, run `npm run check` and `npm run build:claude`, then run `claude plugin validate dist/claude-code`. After release, verify the public catalog and try a clean install in a disposable Claude config. Automated tests cover the ZIP, checksum, and branch publication, not live GitHub behavior or conversational execution. Interactive QA still requires an approved disposable workspace. Local validation doesn’t authorize publishing.

## Security and permissions

- Repository Actions settings must continue to prohibit GitHub Actions from creating or approving pull requests.
- A dedicated GitHub App installed only on this repository supplies a short-lived, contents-write token for the release push and catalog branch. The token is revoked after the job. Protect `claude-marketplace` against deletion and force pushes. Limit updates to the release App and authorized recovery.
- Store the App client ID as the repository variable `RELEASE_APP_CLIENT_ID` and its private key as the encrypted repository secret `RELEASE_APP_PRIVATE_KEY`. Never copy the private key into source, logs, issues, or chat.
- Keep integrity rules—deletion protection, non-fast-forward protection, and linear history—in `main Law` with no bypass actors.
- Put the pull-request requirement in a separate default-branch ruleset. Allow only the dedicated release App to bypass that ruleset with **Always allow**.
- The release job's `GITHUB_TOKEN` receives `contents: write`, `actions: write`, and `pull-requests: read`. It does not receive `pull-requests: write` or `issues: write`; the App token is requested with only `contents: write`.
- The repository's selected-actions policy can remain limited to GitHub-owned actions because the workflows use `actions/create-github-app-token`, `actions/checkout`, and `actions/setup-node`.
- `publish.yml` is the only npm trusted-publisher workflow and receives `id-token: write` only in its publish job.
- The release workflow explicitly dispatches `publish.yml`; the publisher has no tag-push trigger.
- Pin every referenced action to an immutable commit SHA.

### Dedicated release App setup

1. Register a GitHub App under the repository owner's account with webhooks disabled and repository **Contents: Read and write** as its only non-metadata permission.
2. Install the App only on `eyevanovich/picm-factory`.
3. Store its client ID in `RELEASE_APP_CLIENT_ID` and its generated private key in `RELEASE_APP_PRIVATE_KEY`.
4. Create an active default-branch ruleset containing only the pull-request requirement and add the release App as an **Always allow** bypass actor.
5. Remove the pull-request requirement from `main Law`, leaving its deletion, non-fast-forward, and linear-history rules active with no bypass.
6. Leave `release tags Law` unchanged.

Rotate the private key if exposure is suspected and remove old keys from the App after the replacement secret is installed.

npm trusted publishing must remain configured with:

- Provider: GitHub Actions
- Organization or user: `eyevanovich`
- Repository: `picm-factory`
- Workflow filename: `publish.yml`
- Allowed action: `npm publish`

## Recovery

If the GitHub Release exists but publication was not dispatched or failed, use the publisher's manual dispatch as a recovery path only:

1. Open **Actions → Publish package → Run workflow**.
2. Select `main` and enter the existing tag, such as `v0.2.0`.
3. Re-run publication.

The publisher refuses tags without an existing GitHub Release and never creates tags or releases itself. npm rejects republishing an already published version, so verify npm before retrying a run that may have completed publication.

If the release commit and tag were pushed but GitHub Release creation failed, build the Claude assets from the existing tag with `node scripts/claude-release.mjs build eyevanovich/picm-factory "$tag"`. When completing the GitHub Release for that tag, attach both the ZIP and `marketplace.json` before publishing. Don't run **Create release** again: `package.json` already matches the latest tag.

If the GitHub Release exists but catalog publication failed, leave any working catalog in place. From a clean checkout of the current release tag, download both existing assets into `dist/` and advance the branch as an authorized maintainer:

```bash
gh release download "$tag" --pattern marketplace.json --pattern "picm-claude-code-*.zip" --dir dist
node scripts/claude-release.mjs publish eyevanovich/picm-factory "$tag"
```

Set `tag` to the current release tag first. The publisher checks the downloaded checksum, refuses older versions and conflicting ZIPs for the same version, and never force-pushes. Don't rebuild or replace a ZIP already published for that version.

## Bootstrap release history

Version `0.1.2` was the one-time interactive bootstrap publication required before npm trusted publishing could be configured. The publisher intentionally skips `v0.1.2`. Standard CI-controlled releases begin after that version.
