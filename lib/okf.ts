import { isConceptPath, mapConceptFiles, summarizeConcept } from '@/packages/caedora-mcp/src/lib/okf'
import { titleFromPath } from '@/packages/caedora-mcp/src/lib/conventions'
import type { FileEntry, VaultProvider } from './types'
import { markdownToSearchText } from './search'

export * from '@/packages/caedora-mcp/src/lib/okf'
export { titleFromPath as deriveTitleFromPath }

export type OkfConceptSummary = Omit<ReturnType<typeof summarizeConcept>, 'resource'> & {
  /** Concept body flattened to plain text, used for full text search. */
  body: string
}

/** Summaries kept between loads, so a poll re-reads only the notes that changed. */
export type ConceptCache = Map<string, { key: string; summary: OkfConceptSummary }>

export async function loadConceptCatalog(
  provider: Pick<VaultProvider, 'readFile'>,
  entries: FileEntry[],
  onReadError: (path: string) => void = () => {},
  cache: ConceptCache = new Map()
): Promise<Record<string, OkfConceptSummary>> {
  const concepts = entries.filter((entry) => entry.type === 'file' && isConceptPath(entry.path))
  const byPath = new Map(concepts.map((entry) => [entry.path, entry]))
  for (const path of cache.keys()) if (!byPath.has(path)) cache.delete(path)

  const summaries = new Map<string, OkfConceptSummary>()
  const changed = concepts.filter((entry) => {
    const cached = cache.get(entry.path)
    if (!cached || cached.key !== cacheKey(entry)) return true
    summaries.set(entry.path, cached.summary)
    return false
  })
  const failed = new Set<string>()
  const reader = {
    readFile: (path: string) => provider.readFile(path, { version: byPath.get(path)?.version }),
  }
  await mapConceptFiles(reader, changed, (path, parsed) => {
    const summary = { ...summarizeConcept(path, parsed), body: markdownToSearchText(parsed.body) }
    summaries.set(path, summary)
    const key = cacheKey(byPath.get(path)!)
    if (key !== null && !failed.has(path)) cache.set(path, { key, summary })
  }, (path) => {
    failed.add(path)
    onReadError(path)
  })
  return Object.fromEntries(concepts.map(({ path }) => [path, summaries.get(path)!]))
}

/**
 * Null when the listing cannot tell one version from the next. The date is
 * part of the key because a summary records whether the note is overdue.
 */
function cacheKey({ version, lastModified, size }: FileEntry): string | null {
  const stamp = version ?? (lastModified ? `${lastModified}:${size}` : null)
  return stamp && `${stamp}|${new Date().toDateString()}`
}

export function backlinksFor(
  path: string,
  catalog: Record<string, OkfConceptSummary>
): OkfConceptSummary[] {
  return Object.values(catalog)
    .filter((concept) =>
      concept.links.some((link) => link.targetPath === path)
    )
    .sort((a, b) => a.title.localeCompare(b.title))
}
