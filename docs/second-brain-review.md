# Caedora review

The review started from `21195f9` on main. It focused on finding and reconnecting
notes, keeping saved content intact, and giving external assistants a bounded
way to retrieve evidence. The vault stays with its storage provider.

## Using the changes

- Press Ctrl+K or Cmd+K to revisit recent notes. Choose Related for links in
  either direction and tag matches. A reason under each title explains the
  connection. Add a search term, `#tag` or `in:folder` to narrow the results.
- Overdue uses the note's `stale_after` date. Drafts uses the lifecycle field.
  Unlinked looks for notes without an incoming or outgoing link to another
  note in the searchable catalog. A hidden folder excluded from search cannot
  contribute suggestions. Missing targets and self-links do not count.
- Use **Connect external AI** to generate client settings. The new tools are in
  the local build until a new package ships. See the [MCP instructions](../packages/caedora-mcp/README.md).
- Image insertion embeds PNG, JPEG, WebP and GIF files up to 2 MiB in the note.
  This survives offline use, export and reload. Base64 increases file size by
  about a third. An older expired blob URL cannot reconstruct its original file.

## Architecture and reliability

The web app and MCP server share frontmatter parsing, catalog projection and
relationship ranking. At most eight reads run concurrently per catalog pass.
The web app passes the completed snapshot to its delayed index rebuild and
skips publishing that snapshot on any read failure. Sidebar filtering parses
the query once. Search builds excerpts only for displayed results. The hidden
graph no longer sorts the vault or calculates backlinks.

MCP search scores metadata and body from one read per candidate, without
building a Markdown link tree. The graph groups incoming edges in a single
pass. Instruction prompts read only matching ancestor files. Git commits use
literal path arguments and leave unrelated staged work untouched. Moving
onto an existing concept and deleting directories through the concept tool
are refused. A move or delete can still leave references needing repair.
Use the lint tool to find them.

## Measurements

Five sequential calls per operation and revision on the same Windows host
used an in-memory provider with 1,000 Markdown notes. Each note had a title,
a work tag, one link to the next note and 50 repetitions of “Test plan.”
Search requested “plan” with its default limit. Graph returned all nodes.
The table reports median elapsed milliseconds and file reads per call.

| Operation | Baseline ms | Revised ms | Baseline reads | Revised reads |
| --- | ---: | ---: | ---: | ---: |
| MCP search | 365 | 95 | 2,000 | 1,000 |
| MCP graph | 284 | 249 | 1,000 | 1,000 |

These are local synthetic measurements. Disk, network, UI rendering, model
latency and client token costs were outside the benchmark. The graph timing
includes Markdown parsing, which still accounts for much of the work.

## Remaining work and tradeoffs

1. Full catalog loads still read every note. For large GitHub vaults, measure
   request counts during repeated edits and cache parsed summaries by provider,
   path and immutable revision. Invalidate on vault changes and failed reads.
2. Browser exports are snapshots. Never imply that an external assistant has
   live access to IndexedDB. Test client onboarding with a disposable folder
   and a read-only GitHub repository before enabling writes.
3. A note edit, log update and index rebuild are separate storage operations.
   A provider interruption can leave the latter two incomplete. Exercise
   retries and conflict recovery before batching these writes.
4. Embedded images increase full-note reads. For media-heavy vaults, evaluate
   relative attachment files with export, move and offline support. Search
   excerpts omit inline image payloads. Full Markdown reads retain them.
5. Validate the generated settings in real Codex and Claude sessions. The
   automated stdio test covers MCP discovery, read-only tool exposure, ranked
   search and related-note retrieval.
