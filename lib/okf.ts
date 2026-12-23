import { mapConceptFiles, summarizeConcept } from '@/packages/caedora-mcp/src/lib/okf'
import { titleFromPath } from '@/packages/caedora-mcp/src/lib/conventions'
import type { FileEntry, VaultProvider } from './types'
import { markdownToSearchText } from './search'

export * from '@/packages/caedora-mcp/src/lib/okf'
export { titleFromPath as deriveTitleFromPath }

export type OkfConceptSummary = Omit<ReturnType<typeof summarizeConcept>, 'resource'> & {
  /** Concept body flattened to plain text, used for full text search. */
  body: string
}

export async function loadConceptCatalog(
  provider: VaultProvider,
  entries: FileEntry[],
  onReadError: (path: string) => void = () => {}
): Promise<Record<string, OkfConceptSummary>> {
  const pairs = await mapConceptFiles(provider, entries, (path, parsed) => {
    const summary = summarizeConcept(path, parsed)
    return [path, { ...summary, body: markdownToSearchText(parsed.body) }] as const
  }, onReadError)
  return Object.fromEntries(pairs)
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
