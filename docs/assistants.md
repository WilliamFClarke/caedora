# Use your vault from Claude or ChatGPT

Choose **Connect external AI** in the sidebar for steps filled in for your vault.
This page explains the choices.

Caedora has no server in the middle. An assistant either runs a small program on
your computer or connects to GitHub itself. Notes it reads are sent to the
company that runs the assistant, under their terms.

## What works where

| | Local folder | GitHub vault |
| --- | --- | --- |
| Claude desktop app, with the Caedora extension | Reads and edits | Reads and edits |
| Claude Code | Reads and edits | Reads and edits |
| ChatGPT desktop app and Codex | Reads and edits | Reads and edits |
| Claude on the web and phone | No | Reads |
| ChatGPT on the web and phone | No | Reads |

Claude's own GitHub integration
[reads files and nothing else](https://claude.com/docs/connectors/github), so
changing notes needs the desktop app or Claude Code. For ChatGPT, see
[OpenAI's guide](https://help.openai.com/en/articles/11145903-connecting-github-to-chatgpt)
for what its GitHub connection can do on your plan.

A vault stored in the browser cannot be reached by either. Export it as an OKF
folder first. The assistant then works on that copy.

## On your computer

The Claude extension, Claude Code, Codex and the ChatGPT desktop app all run
[caedora-mcp](../packages/caedora-mcp/README.md). It searches notes, queries
Datasets and, when you allow edits, changes them with checks that plain file
editing does not have. It starts read only.

For a GitHub vault it needs a fine-grained token. The dialog links to GitHub's
form with the right permission chosen. Pick only the vault's repository. The
Claude extension keeps the token in your computer's secure storage. Codex and
Claude Code read it from the `GITHUB_TOKEN` environment variable.

## Teaching the assistant your vault

The same rules come in three forms, made from one source in
`packages/caedora-mcp/src/lib/guidance.ts`:

- A skill to upload to Claude, or to ChatGPT where your plan has skills.
- Instructions to paste into a ChatGPT project.
- `AGENTS.md` in the vault, which Codex and caedora-mcp read by themselves. New
  vaults have one. For others, **This vault** in the dialog shows what it will
  add and then saves it.

Put your own rules in `AGENTS.md`, outside the `caedora:start` and `caedora:end`
markers. Caedora only ever replaces what is between them. A folder can have its
own `AGENTS.md` too.

## The vault check

For a GitHub vault the dialog also offers a GitHub Action. After each commit to
the default branch it rebuilds the `index.md` files, then runs
`caedora-mcp lint`, which fails on invalid frontmatter, broken links and Dataset
problems. This covers assistants that edit files directly and leave the indexes
behind.

The button opens GitHub with the file filled in and you commit it there. GitHub
only lets an app create workflow files if it holds an extra permission, and
Caedora does not ask for it.
