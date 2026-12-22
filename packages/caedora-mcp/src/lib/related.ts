import type { OkfLink } from './okf.js'

interface Note {
  path: string
  title: string
  tags: string[]
  links: OkfLink[]
  status: string
}

/** Rank explicit links first, then suggest new connections through shared tags. */
export function relatedNotes<T extends Note>(source: T, notes: T[]) {
  const targets = new Set(source.links.map(link => link.targetPath))
  const tags = new Set(source.tags.map(tag => tag.toLowerCase()))
  const matches = []
  for (const concept of notes) {
    if (concept.path === source.path) continue
    const outgoing = targets.has(concept.path)
    const incoming = concept.links.some(link => link.targetPath === source.path)
    const shared = concept.tags.filter(tag => tags.has(tag.toLowerCase()))
    if (!outgoing && !incoming && (!shared.length || concept.status === 'deprecated')) continue
    const reason = outgoing && incoming ? 'Linked both ways' : outgoing ? 'Linked from this note' :
      incoming ? 'Links to this note' : 'Shared ' + shared.map(tag => '#' + tag).join(' ')
    const score = (Number(outgoing) + Number(incoming)) * 10 + Math.min(shared.length, 9)
    matches.push({ concept, score, reason })
  }
  return matches.sort((a, b) => b.score - a.score || a.concept.title.localeCompare(b.concept.title))
}
