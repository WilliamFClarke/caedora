'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { FileText, Clock3, Unlink, PencilLine, Files, Network } from 'lucide-react'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import type { OkfConceptSummary } from '@/lib/okf'
import { parseSearchQuery, searchConcepts, type SearchScope, type SearchResult } from '@/lib/search'

const scopes = [
  { id: 'all', label: 'All notes', icon: Files },
  { id: 'related', label: 'Related', icon: Network },
  { id: 'stale', label: 'Overdue', icon: Clock3 },
  { id: 'draft', label: 'Drafts', icon: PencilLine },
  { id: 'unlinked', label: 'Unlinked', icon: Unlink },
] as const

type SearchDialogProps = {
  currentPath: string | null
  open: boolean
  onOpenChange: (open: boolean) => void
  conceptCatalog: Record<string, OkfConceptSummary>
  onSelect: (path: string) => void
}

/** Opens the search dialog with Cmd+K / Ctrl+K from anywhere in the vault. */
export function useSearchShortcut(onOpen: () => void) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey) && !event.altKey) {
        event.preventDefault()
        onOpen()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onOpen])
}

export function SearchDialog({ currentPath, open, onOpenChange, conceptCatalog, onSelect }: SearchDialogProps) {
  const input = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState<SearchScope>('all')
  const current = currentPath && conceptCatalog[currentPath]
  const results = useMemo<SearchResult[]>(() => {
    if (!open) return []
    if (query.trim() || scope !== 'all') return searchConcepts(conceptCatalog, query, 50, scope, currentPath)
    return Object.values(conceptCatalog)
      .map(concept => ({ concept, snippet: null, score: Date.parse(concept.lastChanged) || 0 }))
      .sort((a, b) => b.score - a.score || a.concept.title.localeCompare(b.concept.title))
      .slice(0, 8)
  }, [open, conceptCatalog, query, scope, currentPath])
  const terms = useMemo(() => parseSearchQuery(query).terms, [query])

  useEffect(() => {
    if (!open) {
      setQuery('')
      setScope('all')
    }
  }, [open])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl [&_[cmdk-input]]:pr-8">
        <DialogTitle className="sr-only">Search vault</DialogTitle>
        <DialogDescription className="sr-only">
          Search concept titles, tags and note content.
        </DialogDescription>
        <Command shouldFilter={false} className="min-h-0 [&_[cmdk-input]]:h-12 [&_[cmdk-input-wrapper]]:shrink-0">
          <CommandInput
            ref={input}
            value={query}
            onValueChange={setQuery}
            placeholder="Search notes, #tags or in:folder…"
            aria-label="Search vault"
          />
          <div className="flex shrink-0 flex-wrap gap-1 border-b [@media(max-height:420px)]:flex-nowrap [@media(max-height:420px)]:overflow-x-auto [&>button]:shrink-0 px-3 py-2" role="group" aria-label="Filter notes">
            {scopes.filter(scope => scope.id !== 'related' || current).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                aria-pressed={scope === id}
                onClick={() => {
                  setScope(id)
                  input.current?.focus()
                }}
                className="text-muted-foreground hover:bg-muted aria-pressed:bg-primary/10 aria-pressed:text-primary flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium"
              >
                <Icon className="hidden size-3.5 sm:block" />{label}
              </button>
            ))}
          </div>
          <CommandList className="min-h-0 max-h-[min(440px,55dvh)] overscroll-contain">
            <CommandEmpty>
              {query.trim() ? 'No matching notes. Try fewer words or a different filter.' :
                scope === 'related' ? 'Add links or shared tags to connect this note.' :
                scope === 'stale' ? 'No notes are past their review date.' :
                scope === 'unlinked' ? 'Every note is connected.' :
                scope === 'draft' ? 'No drafts to finish.' : 'No notes to search yet.'}
            </CommandEmpty>
            {results.length > 0 && (
              <CommandGroup heading={!query.trim() && scope === 'all' ? 'Recently updated' : `${results.length} result${results.length === 1 ? '' : 's'}`}>
                {results.map(({ concept, snippet, reason }) => (
                  <CommandItem
                    key={concept.path}
                    value={concept.path}
                    onSelect={() => {
                      onSelect(concept.path)
                      onOpenChange(false)
                    }}
                    className="cursor-pointer items-start gap-3 rounded-lg px-3 py-2.5"
                  >
                    <FileText className="text-muted-foreground mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 flex-col sm:flex-row sm:items-baseline sm:gap-2">
                        <span className="max-w-full truncate font-medium">
                          <Highlight text={concept.title} terms={terms} />
                        </span>
                        <span className="text-muted-foreground max-w-full truncate text-xs">{concept.path}</span>
                      </div>
                      {reason && <p className="text-primary mt-0.5 truncate text-xs">{reason}</p>}
                      {snippet ? (
                        <p className="text-muted-foreground mt-0.5 line-clamp-2 text-xs">
                          {snippet.before}
                          <mark className="bg-primary/15 text-foreground rounded-sm px-0.5">{snippet.match}</mark>
                          {snippet.after}
                        </p>
                      ) : concept.description ? (
                        <p className="text-muted-foreground mt-0.5 line-clamp-2 text-xs sm:line-clamp-1">
                          <Highlight text={concept.description} terms={terms} />
                        </p>
                      ) : null}
                    </div>
                    <span className="text-muted-foreground bg-muted hidden max-w-28 truncate rounded-md px-2 py-1 text-xs sm:block">
                      {concept.stale ? 'Overdue' : concept.status !== 'stable' ? concept.status : concept.type}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  )
}

function Highlight({ text, terms }: { text: string; terms: string[] }) {
  if (terms.length === 0) return <>{text}</>
  const pattern = new RegExp(`(${terms.map(escapeRegExp).join('|')})`, 'gi')
  const parts = text.split(pattern)
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <mark key={index} className="bg-primary/15 text-foreground rounded-sm px-0.5">
            {part}
          </mark>
        ) : (
          part
        )
      )}
    </>
  )
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
