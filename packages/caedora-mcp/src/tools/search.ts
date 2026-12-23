import { z } from 'zod'
import { normalizeTag } from '../lib/frontmatter.js'
import { buildConceptCatalog, mapConceptFiles, summarizeConcept } from '../lib/okf.js'
import { listFilesRecursive, type VaultProvider } from '../providers/types.js'

export const searchConceptsSchema = {
  query: z.string().describe('Free-text query across structured metadata and Markdown bodies.'),
  mode: z.enum(['phrase', 'all']).optional().describe('Default phrase matches literally. Use all for words spread across fields.'),
  folder: z.string().optional().describe('Limit to this bundle-relative folder and descendants.'),
  status: z.enum(['draft', 'stable', 'deprecated']).optional(),
  trust: z.enum(['unverified', 'machine-confirmed', 'human-reviewed']).optional(),
  stale: z.boolean().optional().describe('True finds notes past stale_after.'),
  tag: z.string().optional().describe('Optional normalized tag filter.'),
  type: z.string().optional().describe('Optional exact concept type filter.'),
  limit: z.number().int().positive().max(100).optional().describe('Maximum results.'),
}

type SearchInput = z.infer<z.ZodObject<typeof searchConceptsSchema>>

export async function searchConcepts(
  provider: VaultProvider,
  options: SearchInput
) {
  const { query, tag, type, limit = 20, mode, status, trust, stale } = options
  const folder = options.folder?.trim().replace(/^\/+|\/+$/g, '')
  const q = query.trim().toLowerCase()
  const terms = mode === 'all' ? [...new Set(q.split(/\s+/).filter(Boolean))] : q ? [q] : []
  const tagFilter = tag ? normalizeTag(tag) : null
  const entries = (await listFilesRecursive(provider)).filter(entry => !folder || entry.path.startsWith(folder + '/'))
  const hits = await mapConceptFiles(provider, entries, (path, parsed) => {
    const concept = summarizeConcept(path, parsed, false)
    if (tagFilter && !concept.tags.includes(tagFilter)) return null
    if (type && concept.type !== type) return null
    if (status && concept.status !== status) return null
    if (trust && concept.trust !== trust) return null
    if (stale !== undefined && concept.stale !== stale) return null
    const body = parsed.body.replace(/data:image\/[\w.+-]+;base64,[a-z0-9+/=]+/gi, '[embedded image]')
    const metadataText = [
      concept.path,
      concept.title,
      concept.description,
      concept.type,
      concept.resource,
      concept.tags.join(' '),
    ].join(' ').toLowerCase()
    const lower = terms.length ? body.toLowerCase() : ''
    let score = 0
    let first = ''
    for (const term of terms) {
      const bodyMatches = countMatches(lower, term)
      const points = countMatches(metadataText, term) * 5 + bodyMatches
      if (!points) return null
      if (bodyMatches && !first) first = term
      score += points
    }
    return {
      id: concept.id,
      path: concept.path,
      type: concept.type,
      title: concept.title,
      description: concept.description,
      tags: concept.tags,
      lastChanged: concept.lastChanged,
      status: concept.status,
      trust: concept.trust,
      stale: concept.stale,
      score,
      snippet: snippetAround(body, first, lower),
    }
  })
  return hits.filter(hit => hit !== null)
    .sort((a, b) => b.score - a.score || a.path.localeCompare(b.path)).slice(0, limit)
}

export const listTagsSchema = {}

export async function listTags(provider: VaultProvider) {
  const counts = new Map<string, number>()
  for (const concept of await buildConceptCatalog(provider)) {
    for (const tag of concept.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1)
  }
  return [...counts].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count)
}

export const listTypesSchema = {}

export async function listTypes(provider: VaultProvider) {
  const counts = new Map<string, number>()
  for (const concept of await buildConceptCatalog(provider)) {
    counts.set(concept.type, (counts.get(concept.type) ?? 0) + 1)
  }
  return [...counts].map(([type, count]) => ({ type, count })).sort((a, b) => b.count - a.count)
}

export const conceptsByTagSchema = {
  tag: z.string().describe('Tag to filter by.'),
}

export async function conceptsByTag(provider: VaultProvider, { tag }: { tag: string }) {
  const target = normalizeTag(tag)
  return (await buildConceptCatalog(provider))
    .filter((concept) => concept.tags.includes(target))
    .map(({ id, path, type, title, description }) => ({ id, path, type, title, description }))
}

export const conceptGraphSchema = {
  path: z.string().optional().describe('Optional concept path to focus on.'),
}

export async function conceptGraph(provider: VaultProvider, { path }: { path?: string }) {
  const concepts = await buildConceptCatalog(provider)
  const nodes = path ? concepts.filter((concept) => concept.path === path) : concepts
  const incoming = new Map<string, typeof concepts>()
  for (const source of concepts) {
    for (const target of new Set(source.links.map(link => link.targetPath))) {
      if (!target || (path && path !== target)) continue
      const sources = incoming.get(target) ?? []
      sources.push(source)
      incoming.set(target, sources)
    }
  }
  return nodes.map((concept) => ({
    id: concept.id,
    path: concept.path,
    title: concept.title,
    type: concept.type,
    outgoing: concept.links.filter((link) => !link.external),
    external: concept.links.filter((link) => link.external),
    backlinks: (incoming.get(concept.path) ?? [])
      .map(({ id, path: sourcePath, title }) => ({ id, path: sourcePath, title })),
  }))
}

function countMatches(text: string, query: string): number {
  if (!query) return 0
  let count = 0
  for (let i = text.indexOf(query); i >= 0; i = text.indexOf(query, i + query.length)) count++
  return count
}

function snippetAround(body: string, query: string, lower: string, radius = 80): string {
  if (!query) return body.slice(0, 160).trim()
  const index = lower.indexOf(query)
  if (index < 0) return body.slice(0, 160).trim()
  const start = Math.max(0, index - radius)
  const end = Math.min(body.length, index + query.length + radius)
  return `${start > 0 ? '... ' : ''}${body.slice(start, end).replace(/\s+/g, ' ').trim()}${end < body.length ? ' ...' : ''}`
}
