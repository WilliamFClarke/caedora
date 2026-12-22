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

## Connect an MCP client

In the vault sidebar choose **Connect external AI**. Pick Codex, Claude Code
or Desktop and merge the generated configuration into your existing settings.
Browser storage requires an unzipped **Export OKF folder** snapshot. Re-export
to pick up later edits. A local folder or GitHub repository gives live access.

The dialog defaults to the published 0.2.0 server. To use this checkout's tools,
run `npm run build -w caedora-mcp` at the repository root. Expand **Use a local
MCP build** and enter the absolute path to `packages/caedora-mcp/dist/cli.js`.
This switches the command to Node. Restart your client after changing settings.

For [Codex](https://developers.openai.com/codex/mcp/) add this to
`~/.codex/config.toml` and substitute both paths.

```toml
[mcp_servers.caedora]
command = "node"
args = ["/absolute/path/to/caedora-mcp/dist/cli.js", "--bundle", "/absolute/path/to/vault", "--read-only"]
```

For [Claude Code](https://code.claude.com/docs/en/mcp) use a project
`.mcp.json` file. Keep personal paths out of shared repositories.
For a GitHub vault, use the dialog's GitHub configuration and supply
`GITHUB_TOKEN` through the environment. Read-only mode limits this server's
tools. Other client tools retain their own permissions. Retrieved text may
reach your model provider. Only load agent instructions from trusted vaults.

```json
{
  "mcpServers": {
    "caedora": {
      "command": "node",
      "args": ["/absolute/path/to/caedora-mcp/dist/cli.js", "--bundle", "/absolute/path/to/vault", "--read-only"]
    }
  }
}
```

Config file locations:

- **Claude Desktop** — `~/Library/Application Support/Claude/claude_desktop_config.json`
  (macOS) / `%APPDATA%\Claude\claude_desktop_config.json` (Windows)
- **Cursor** — `~/.cursor/mcp.json`
- **Gemini CLI** — `~/.gemini/settings.json`

## Read tools

For a short evidence trail, start with `search_concepts` using
`{"query":"garden budget","mode":"all","limit":5}`. Follow up with
`related_concepts` and open only the sources you intend to cite. Separate
drafts from decisions and flag stale or conflicting evidence. Phrase matching
is the default. Use an empty query with filters to browse metadata.


- `list_concepts(folder?, type?)`
- `read_concept(path)`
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
- `update_concept(...)`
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

Every mutation preserves producer-defined YAML fields, records OKF v0.2
`generated: { by, at }` provenance (pass `generatedBy` to name the agent),
regenerates hierarchical indexes, and records significant operations in
`log.md`. Reserved `index.md` and `log.md` documents are protected.
