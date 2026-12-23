# caedora-mcp

An MCP server for reading, searching, validating, and maintaining Open Knowledge
Format bundles. It exposes structured concept metadata, cross-links, backlinks,
source ingestion, progressive indexes, and bundle logs to MCP-aware agents.

## Run

```bash
npx caedora-mcp --bundle /path/to/knowledge-bundle
```

The legacy `--vault` flag remains an alias for `--bundle`.

For GitHub-hosted bundles:

```bash
GITHUB_TOKEN=github_pat_xxx npx caedora-mcp --github owner/repository
```

Add `--read-only` to disable all write tools.

## Commands for scripts and CI

The same binary runs one off checks without starting the server:

```bash
npx caedora-mcp lint --bundle /path/to/vault            # exit 1 on problems
npx caedora-mcp lint --bundle /path/to/vault --json     # the full report
npx caedora-mcp rebuild-indexes --bundle /path/to/vault
```

`lint` exits with code 1 when any concept has invalid frontmatter, a link
points at a file that does not exist, or a Dataset's table does not match its
schema. Other warnings, such as a source without a `resource`, are printed but
do not fail it. Both commands also take `--github owner/repo`.

## Connect an assistant

In the vault sidebar choose **Connect external AI**. It has a Claude Desktop
extension to download and settings for Claude Code, Codex and the ChatGPT
desktop app. [Use your vault from Claude or ChatGPT](../../docs/assistants.md)
explains the choices.

Without the dialog, add this to `~/.codex/config.toml`:

```toml
[mcp_servers.caedora]
command = "npx"
args = ["-y", "caedora-mcp", "--bundle", "/absolute/path/to/vault", "--read-only"]
```

or this to a project's `.mcp.json`, and to the configuration of other clients
that use the same format:

```json
{
  "mcpServers": {
    "caedora": {
      "command": "npx",
      "args": ["-y", "caedora-mcp", "--bundle", "/absolute/path/to/vault", "--read-only"]
    }
  }
}
```

For a GitHub vault use `--github owner/repository` and put a fine-grained token
with Contents access to that repository in `GITHUB_TOKEN`. Keep it out of
arguments and shared files. Read-only mode limits this server's tools. Other
tools in your client keep their own permissions.

The server can also be configured by environment alone: `CAEDORA_BUNDLE`, or
`CAEDORA_GITHUB` with `GITHUB_TOKEN`. `CAEDORA_ALLOW_EDITS=false` is the same as
`--read-only`.

To try a local build, run `npm run build -w caedora-mcp` at the repository root
and start `packages/caedora-mcp/dist/cli.js` with `node`.

## How changes are saved

Each tool call is one commit holding the note, its indexes and its log line. The
commit is authored as caedora-mcp and named after the change, with a
`Generated-By` trailer when the tool was given `generatedBy`. A local folder
that is not a Git repository is simply written to.

On GitHub the server never forces a push. If someone else commits first, the
change is worked out again on their version. A row edit then keeps both changes.
Replacing the body of a note that has changed since is refused, so the
assistant can read it again.

Reading a GitHub vault takes one request to see whether anything changed. Only
files that changed since the last read are fetched again.

## Read tools

For a short evidence trail, start with `search_concepts` using
`{"query":"garden budget","mode":"all","limit":5}`. Follow up with
`related_concepts` and open only the sources you intend to cite. Separate
drafts from decisions and flag stale or conflicting evidence. Phrase matching
is the default. Use an empty query with filters to browse metadata.


- `read_agent_instructions(path?)` returns the AGENTS.md and CLAUDE.md files that
  apply, root first.
- `list_concepts(folder?, type?)`
- `read_concept(path)` includes a `version` for `update_concept`.
- `search_concepts(query, mode?, folder?, tag?, type?, status?, trust?, stale?, limit?)`
- `grep_concepts(regex, flags?, limit?)`
- `list_tags()`
- `list_types()`
- `concepts_by_tag(tag)`
- `concept_graph(path?)`
- `related_concepts(path, limit?)` ranks links, backlinks and shared tags.
- `lint_bundle(recordLint?)`
- `read_dataset(path)` returns a Dataset's key, columns, `generated` stamp and
  typed rows.
- `query_dataset(path, where?, value?, group_by?)` filters and aggregates with
  the expressions Caedora dashboards use, such as
  `where: "status = 'proposed'"`, `value: "sum(value)"` and `group_by: "sector"`.

## Write tools

- `create_concept(...)`
- `update_concept(...)` takes `expectedVersion` and refuses if the note has changed.
- `rename_concept(from, to)`
- `delete_concept(path)` accepts a single non-reserved Markdown file.
- `ingest_source(...)`
- `rebuild_indexes()`
- `record_query(summary, conceptPaths?)`
- `upsert_rows(path, rows)` updates rows whose key already exists, in the cells
  given, and adds the rest to the end of the table.
- `update_row(path, key, fields)` sets fields of the one row whose key matches.
- `log_entry(kind, text, scope?)` adds a line to `log.md` under today's date,
  as `* **kind**: text`.

Dataset writes check every value against the `dataset` schema before anything
is written, refuse a Dataset with no `key` or a key that matches more than one
row, and change only the cells involved, so the table keeps its spacing and the
diff shows just those rows. They stamp `generated` and leave the rest of the
file alone.

## Agent instructions

Each `AGENTS.md` or `CLAUDE.md` in the vault is a resource at `caedora://agents/<path>`, such
as `caedora://agents/strategy/AGENTS.md`. The `agent_instructions` prompt takes
an optional `path` and returns instructions from the root and applicable ancestor folders, root first.
The `read_agent_instructions` tool returns the same files for clients that do not
offer resources or prompts to the model.

Every mutation preserves producer-defined YAML fields, records OKF v0.2
`generated: { by, at }` provenance (pass `generatedBy` to name the agent),
regenerates hierarchical indexes, and records significant operations in
`log.md`. Reserved `index.md` and `log.md` documents are protected.
