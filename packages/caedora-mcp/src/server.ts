import { McpServer, ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { transact, type VaultProvider } from './providers/types.js'
import { serverInstructions } from './lib/guidance.js'
import { MCP_VERSION } from './lib/version.js'
import { relatedNotes } from './lib/related.js'
import { buildConceptCatalog, rebuildIndexes } from './lib/okf.js'
import {
  grepConcepts,
  grepConceptsSchema,
  listConcepts,
  listConceptsSchema,
  readConcept,
  readConceptSchema,
  textVersion,
} from './tools/read.js'
import {
  conceptGraph,
  conceptGraphSchema,
  conceptsByTag,
  conceptsByTagSchema,
  listTags,
  listTagsSchema,
  listTypes,
  listTypesSchema,
  searchConcepts,
  searchConceptsSchema,
} from './tools/search.js'
import {
  createConcept,
  createConceptSchema,
  deleteConcept,
  deleteConceptSchema,
  renameConcept,
  renameConceptSchema,
  updateConcept,
  updateConceptSchema,
} from './tools/write.js'
import {
  ingestSource,
  ingestSourceSchema,
  lintBundle,
  recordQuery,
  recordQuerySchema,
  validateBundleSchema,
} from './tools/operations.js'
import {
  logEntry,
  logEntrySchema,
  queryDataset,
  queryDatasetSchema,
  readDataset,
  readDatasetSchema,
  updateRow,
  updateRowSchema,
  upsertRows,
  upsertRowsSchema,
} from './tools/datasets.js'
import {
  AGENTS_URI_PREFIX,
  agentInstructionsFor,
  agentInstructionsSchema,
  isAgentsPath,
  listAgentInstructions,
  readAgentInstructions,
} from './tools/agents.js'

export interface BuildServerOptions {
  provider: VaultProvider
  readOnly?: boolean
}

type Args<Shape extends z.ZodRawShape> = z.infer<z.ZodObject<Shape>>
type Run<Shape extends z.ZodRawShape> = (vault: VaultProvider, args: Args<Shape>) => Promise<unknown>

export function buildServer({ provider, readOnly = false }: BuildServerOptions): McpServer {
  const server = new McpServer(
    { name: 'caedora-mcp', title: 'Caedora', version: MCP_VERSION },
    { instructions: serverInstructions({ readOnly }) }
  )

  /** A tool that only reads. Every call sees one consistent version of the vault. */
  function read<Shape extends z.ZodRawShape>(
    name: string,
    title: string,
    description: string,
    inputSchema: Shape,
    run: Run<Shape>
  ) {
    const handler = async (args: Args<Shape>) => textResult(await transact(provider, (vault) => run(vault, args)))
    server.registerTool(
      name,
      { title, description, inputSchema, annotations: { readOnlyHint: true, openWorldHint: false } },
      handler as never
    )
  }

  // Clients may call several tools at once. Writes take turns, so two edits to
  // one Dataset cannot start from the same text.
  let lastWrite: Promise<unknown> = Promise.resolve()

  /** A tool that writes. Each call is one commit. */
  function write<Shape extends z.ZodRawShape>(
    name: string,
    title: string,
    description: string,
    inputSchema: Shape,
    run: Run<Shape>,
    { destructive = false } = {}
  ) {
    const handler = async (args: Args<Shape>) => {
      const { generatedBy } = args as { generatedBy?: string }
      const change = lastWrite.then(() => transact(provider, (vault) => run(vault, args), { generatedBy }))
      lastWrite = change.catch(() => {})
      return textResult(await change)
    }
    server.registerTool(
      name,
      {
        title,
        description,
        inputSchema,
        annotations: { readOnlyHint: false, destructiveHint: destructive, openWorldHint: false },
      },
      handler as never
    )
  }

  read(
    'read_agent_instructions',
    'Read vault rules',
    "Call this first. Returns the vault's AGENTS.md and CLAUDE.md rules for a note or folder, root first.",
    agentInstructionsSchema,
    readAgentInstructions
  )
  read(
    'search_concepts',
    'Search notes',
    'Start here to find notes. Ranked results with snippets. Use mode all for keywords, or an empty query with filters. Check stale, status and trust before relying on a result.',
    searchConceptsSchema,
    searchConcepts
  )
  read(
    'read_concept',
    'Read note',
    'Read one note: its metadata, body and version. Pass the version to update_concept when replacing the body.',
    readConceptSchema,
    readConcept
  )
  read(
    'related_concepts',
    'Find related notes',
    'Find linked notes, backlinks and shared tags for a known note. Returns reasons and paths without bodies.',
    { ...readConceptSchema, limit: z.number().int().min(1).max(25).default(8) },
    async (vault, { path, limit }) => {
      const notes = await buildConceptCatalog(vault)
      const source = notes.find((note) => note.path === path)
      if (!source) throw new Error('Unknown concept: ' + path)
      return relatedNotes(source, notes).slice(0, limit).map(({ concept, reason }) => ({
        path: concept.path, title: concept.title, reason,
        stale: concept.stale, trust: concept.trust, status: concept.status,
      }))
    }
  )
  read(
    'query_dataset',
    'Query Dataset',
    'Filter, total and group a Dataset with the expressions Caedora dashboards use. Prefer this to adding up rows yourself.',
    queryDatasetSchema,
    queryDataset
  )
  read(
    'read_dataset',
    'Read Dataset',
    'Read a Dataset: its columns, key, generated stamp and typed rows.',
    readDatasetSchema,
    readDataset
  )
  read(
    'list_concepts',
    'List notes',
    'List notes with their metadata, optionally by folder or type. Use search_concepts to find something specific.',
    listConceptsSchema,
    listConcepts
  )
  read(
    'grep_concepts',
    'Search by pattern',
    'Run a regular expression across all notes. Use search_concepts for ordinary searches.',
    grepConceptsSchema,
    grepConcepts
  )
  read('list_tags', 'List tags', 'List tags and how many notes use each.', listTagsSchema, listTags)
  read('list_types', 'List note types', 'List note types and how many notes use each.', listTypesSchema, listTypes)
  read('concepts_by_tag', 'List notes by tag', 'List notes carrying a tag.', conceptsByTagSchema, conceptsByTag)
  read(
    'concept_graph',
    'Read link map',
    'Return outgoing links, external references and backlinks for one note or the whole vault.',
    conceptGraphSchema,
    conceptGraph
  )

  const lintDescription = 'Check the vault for invalid metadata, Dataset problems and broken links.'
  // Recording the result writes to log.md, so it is only offered with edits on.
  if (readOnly) read('lint_bundle', 'Check vault', lintDescription, {}, (vault) => lintBundle(vault, {}))
  else write('lint_bundle', 'Check vault', lintDescription, validateBundleSchema, lintBundle)

  server.registerResource(
    'agent_instructions',
    new ResourceTemplate(`${AGENTS_URI_PREFIX}{+path}`, {
      list: async () => ({
        resources: (await listAgentInstructions(provider)).map((file) => ({
          uri: file.uri,
          name: file.path,
          title: file.title,
          description: file.description,
          mimeType: 'text/markdown',
        })),
      }),
    }),
    {
      title: 'Agent instructions',
      description: 'The vault root and folder AGENTS.md and CLAUDE.md files.',
      mimeType: 'text/markdown',
    },
    async (uri, { path }) => {
      const file = String(path)
      if (!isAgentsPath(file)) throw new Error(`${file} is not an instruction file.`)
      return { contents: [{ uri: uri.href, mimeType: 'text/markdown', text: await provider.readFile(file) }] }
    }
  )
  server.registerPrompt(
    'agent_instructions',
    {
      title: 'Agent instructions',
      description: 'Applicable AGENTS.md and CLAUDE.md files, root first. Review before using.',
      argsSchema: agentInstructionsSchema,
    },
    async ({ path }) => {
      const files = await agentInstructionsFor(provider, path)
      const text = files.length
        ? files.map((file) => `<!-- ${file.path} -->\n${file.text.trim()}`).join('\n\n')
        : 'This vault has no AGENTS.md files.'
      return {
        description: files.length ? `Instructions from ${files.map((file) => file.path).join(', ')}` : undefined,
        messages: [{ role: 'user', content: { type: 'text', text } }],
      }
    }
  )

  if (!readOnly) {
    write(
      'update_row',
      'Update Dataset row',
      'Set fields of the one Dataset row whose key matches. Only those cells change.',
      updateRowSchema,
      updateRow,
      { destructive: true }
    )
    write(
      'upsert_rows',
      'Add or update Dataset rows',
      'Add rows to a Dataset, or update the cells given for rows whose key already exists. Values are checked against the schema.',
      upsertRowsSchema,
      upsertRows,
      { destructive: true }
    )
    write(
      'create_concept',
      'Create note',
      'Create a note and update the indexes and log. Search first, so you do not duplicate one.',
      createConceptSchema,
      createConcept
    )
    write(
      'update_concept',
      'Update note',
      "Change a note's body or metadata. A body replaces the whole text, so pass expectedVersion from read_concept. Other YAML fields are kept.",
      updateConceptSchema,
      async (vault, args) => {
        // If someone else commits first this runs again. Holding on to the
        // version seen the first time stops it replacing their new text.
        if (args.body !== undefined) args.expectedVersion ??= textVersion(await vault.readFile(args.path))
        return updateConcept(vault, args)
      },
      { destructive: true }
    )
    write(
      'rename_concept',
      'Move note',
      'Move a note to a new path, then update the indexes and log. Links to the old path are not changed.',
      renameConceptSchema,
      renameConcept,
      { destructive: true }
    )
    write('delete_concept', 'Delete note', 'Delete one note.', deleteConceptSchema, deleteConcept, { destructive: true })
    write(
      'ingest_source',
      'Save source',
      'Create a source note with provenance metadata and log it.',
      ingestSourceSchema,
      ingestSource
    )
    write(
      'log_entry',
      'Add log entry',
      "Add a one line entry to log.md under today's date, in the format Caedora writes.",
      logEntrySchema,
      logEntry
    )
    write(
      'record_query',
      'Log a question',
      'Record a question answered from the vault, or a summary made from it, in the log.',
      recordQuerySchema,
      recordQuery
    )
    write('rebuild_indexes', 'Rebuild indexes', 'Regenerate the index.md files.', {}, (vault) => rebuildIndexes(vault))
  }

  return server
}

function textResult(payload: unknown) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(payload) }],
  }
}

export type { VaultProvider } from './providers/types.js'
export { LocalNodeProvider } from './providers/local-node.js'
export { GitHubNodeProvider } from './providers/github.js'
export { z }
