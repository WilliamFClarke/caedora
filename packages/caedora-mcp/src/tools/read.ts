import { createHash } from 'node:crypto'
import { z } from 'zod'
import { lastChanged, parseFrontmatter } from '../lib/frontmatter.js'
import { conceptId, isConceptPath, isStale, lifecycleStatus, trustTier } from '../lib/okf.js'
import { listFilesRecursive, readFiles, type VaultProvider } from '../providers/types.js'

export const listConceptsSchema = {
  folder: z.string().optional().describe('Directory path relative to the bundle root.'),
  type: z.string().optional().describe('Optional exact concept type filter.'),
}

export async function listConcepts(
  provider: VaultProvider,
  { folder, type }: { folder?: string; type?: string }
) {
  const entries = (await listFilesRecursive(provider)).filter(
    (entry) =>
      entry.type === 'file' &&
      isConceptPath(entry.path) &&
      (!folder || entry.path === folder || entry.path.startsWith(`${folder}/`))
  )
  const texts = await readFiles(provider, entries.map((entry) => entry.path))
  const concepts = []
  for (const [index, entry] of entries.entries()) {
    const raw = texts[index]
    if (raw === null) continue
    const parsed = parseFrontmatter(raw)
    if (type && parsed.frontmatter.type !== type) continue
    concepts.push({
      id: conceptId(entry.path),
      path: entry.path,
      type: parsed.frontmatter.type || 'Unknown',
      title: parsed.frontmatter.title,
      description: parsed.frontmatter.description,
      tags: parsed.frontmatter.tags,
      lastChanged: lastChanged(parsed.frontmatter),
      status: lifecycleStatus(parsed.frontmatter),
      trust: trustTier(parsed.frontmatter),
      stale: isStale(parsed.frontmatter),
      conformant: parsed.hasFrontmatter && !parsed.error && !!parsed.frontmatter.type.trim(),
      size: entry.size,
      lastModified: entry.lastModified,
    })
  }
  return concepts
}

export const readConceptSchema = {
  path: z.string().describe('Concept path relative to the bundle root.'),
}

/** Identifies one version of a file's text: the same id Git gives the blob. */
export function textVersion(text: string): string {
  const bytes = Buffer.from(text, 'utf8')
  return createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex')
}

export async function readConcept(
  provider: VaultProvider,
  { path }: { path: string }
) {
  if (!isConceptPath(path)) throw new Error(`${path} is not an OKF concept path.`)
  const raw = await provider.readFile(path)
  const parsed = parseFrontmatter(raw)
  return {
    id: conceptId(path),
    path,
    version: textVersion(raw),
    metadata: parsed.frontmatter,
    status: lifecycleStatus(parsed.frontmatter),
    trust: trustTier(parsed.frontmatter),
    stale: isStale(parsed.frontmatter),
    body: parsed.body,
    conformant: parsed.hasFrontmatter && !parsed.error && !!parsed.frontmatter.type.trim(),
    parseError: parsed.error,
  }
}

export const grepConceptsSchema = {
  regex: z.string().describe('JavaScript regular expression to search for.'),
  flags: z.string().optional().describe('Regex flags. Defaults to "i".'),
  limit: z.number().int().positive().max(500).optional().describe('Maximum matches.'),
}

export async function grepConcepts(
  provider: VaultProvider,
  { regex, flags = 'i', limit = 100 }: { regex: string; flags?: string; limit?: number }
) {
  const re = new RegExp(regex, flags.includes('g') ? flags : `${flags}g`)
  const entries = (await listFilesRecursive(provider)).filter((item) => item.type === 'file' && isConceptPath(item.path))
  const texts = await readFiles(provider, entries.map((entry) => entry.path))
  const hits: Array<{ path: string; line: number; text: string }> = []
  for (const [position, entry] of entries.entries()) {
    const lines = (texts[position] ?? '').split(/\r?\n/)
    for (let index = 0; index < lines.length && hits.length < limit; index++) {
      if (re.test(lines[index])) hits.push({ path: entry.path, line: index + 1, text: lines[index].trim() })
      re.lastIndex = 0
    }
    if (hits.length >= limit) break
  }
  return hits
}
