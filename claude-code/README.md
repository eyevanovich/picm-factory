# PiCM Factory for Claude Code

## Install from the marketplace

Use Claude Code 2.1.281 or newer for this walkthrough. Make sure Node.js 24 or newer is available as `node` for the bundled helpers.

Inside Claude Code, run:

```text
/plugin install picm-factory --marketplace eyevanovich/picm-factory#claude-marketplace
```

Confirm the marketplace and install the plugin. The marketplace is available once the first marketplace-enabled release is published. Open Claude in your workspace and run `/picm-factory:help`. Try `/picm-factory:new` for a new workspace or `/picm-factory:adopt` for an existing one. Use `/picm-factory:maintain` or `/picm-factory:optimize` to improve existing guidance.

To update manually, run these commands in your shell, then restart Claude:

```bash
claude plugin marketplace update picm
claude plugin update picm-factory@picm
```

## Verify project instructions

In `/config`, check **Project instructions**. Choose `claude-md-or-agents-md` when you only use `AGENTS.md`, or `claude-md-and-agents-md` to load both instruction files. Run `/memory` and check that your project's `AGENTS.md` is listed. If the setting or file is missing, see [Anthropic's guide to `AGENTS.md` loading](https://code.claude.com/docs/en/memory#agents-md).

PiCM uses `AGENTS.md` at the project root and in nested folders. Adoption proposes migration when only `CLAUDE.md` exists, or reconciliation when both files exist. PiCM waits for your sign-off before editing and doesn't generate an import shim.

## Try the release ZIP without installing

Download `picm-claude-code-VERSION.zip` from [GitHub Releases](https://github.com/eyevanovich/picm-factory/releases). From your workspace, launch Claude with the absolute path to the ZIP. You don't need to extract it:

```bash
claude --plugin-dir "/absolute/path/to/picm-claude-code-VERSION.zip"
```

This loads the plugin for that session only.

## Build from source

With Node.js 24 or newer, run these commands from the repository root:

```bash
npm ci --ignore-scripts
npm run build:claude
```

Replace these paths with your workspace and checkout paths:

```bash
cd "/absolute/path/to/your/workspace"
claude --plugin-dir "/absolute/path/to/picm-factory/dist/claude-code"
```

Load `dist/claude-code/`, not the source `claude-code/` directory.

For interactive validation, follow the [Claude QA guide](https://github.com/eyevanovich/picm-factory/blob/main/docs/claude-code-qa.md) on an explicitly approved disposable target. Automated package checks aren't conversational QA.

## Workspace helpers

The optional `claude-code/read-document.ts` helper combines settings and policy checks with one named read (`.md`, `.js`, or root `package.json`) or, with `--list`, one directory's eligible immediate paths. The bundled `shared/picm-factory/references/named-document-read.md` describes supported Git workspaces and the trusted native Git bootstrap. These operations aren't prerequisites or access controls for ordinary tools.

There are no startup reminder hooks in this version. Privacy settings and cadence operations are available through the helper described in the bundled host instructions. Modification commands inspect first and wait for conversational sign-off before editing. Host permissions and privacy exclusions are not a universal sandbox.
