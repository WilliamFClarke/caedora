'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { LocateFixed, Network, Search, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { OkfConceptSummary } from '@/lib/okf'
import { backlinksFor } from '@/lib/okf'
import { cn } from '@/lib/utils'

interface LinkGraphPanelProps {
  open: boolean
  currentPath: string | null
  conceptCatalog: Record<string, OkfConceptSummary>
  onOpenConcept: (path: string) => void
  onClose: () => void
}

type GraphNode = OkfConceptSummary & {
  /** Position on a unit circle, from -1 to 1. The canvas scales it to the panel. */
  x: number
  y: number
  degree: number
}

type GraphEdge = {
  id: string
  source: string
  target: string
}

const MIN_HEIGHT = 260

export function LinkGraphPanel({
  open,
  currentPath,
  conceptCatalog,
  onOpenConcept,
  onClose,
}: LinkGraphPanelProps) {
  const [height, setHeight] = useState<number | null>(null)
  const [query, setQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState('all')
  const [selectedPath, setSelectedPath] = useState<string | null>(currentPath)

  useEffect(() => {
    setSelectedPath(currentPath)
  }, [currentPath])

  const allConcepts = useMemo(
    () => open ? Object.values(conceptCatalog).sort((a, b) => a.title.localeCompare(b.title)) : [],
    [conceptCatalog, open]
  )
  const selected = (selectedPath && conceptCatalog[selectedPath]) || (currentPath && conceptCatalog[currentPath]) || null
  const conceptTypes = useMemo(
    () => [...new Set(allConcepts.map((concept) => concept.type).filter(Boolean))].sort(),
    [allConcepts]
  )

  const graph = useMemo(
    () => buildGraph(allConcepts, query, typeFilter, currentPath),
    [allConcepts, currentPath, query, typeFilter]
  )

  const outgoing = selected?.links.filter((link) => !link.external && link.targetPath) ?? []
  const incoming = useMemo(
    () => open && selected ? backlinksFor(selected.path, conceptCatalog) : [],
    [open, selected, conceptCatalog]
  )

  const startResize = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault()
    const startY = event.clientY
    const panel = event.currentTarget.closest('aside')
    const workspace = event.currentTarget.closest('.caedora-vault-workspace')
    const startHeight = panel?.getBoundingClientRect().height ?? window.innerHeight / 2
    const parentHeight = workspace?.getBoundingClientRect().height ?? window.innerHeight
    const maxHeight = Math.max(MIN_HEIGHT, parentHeight - 96)

    const onMove = (moveEvent: PointerEvent) => {
      const next = startHeight + startY - moveEvent.clientY
      setHeight(Math.min(maxHeight, Math.max(MIN_HEIGHT, next)))
    }
    const onUp = () => {
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }

    document.body.style.cursor = 'ns-resize'
    document.body.style.userSelect = 'none'
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp, { once: true })
  }

  return (
    <aside
      className={cn(
        'bg-card/98 border-border absolute right-0 bottom-0 left-0 md:bottom-8 z-30 flex flex-col border-t shadow-[0_-8px_30px_-12px_rgb(0_0_0/0.18)] backdrop-blur transition-[transform,visibility] duration-250 ease-out',
        open ? 'translate-y-0' : 'pointer-events-none invisible translate-y-full'
      )}
      style={{ height: height ?? '50%' }}
      inert={!open}
      aria-hidden={!open}
    >
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize link map"
        className="group flex h-3 cursor-ns-resize items-center justify-center"
        onPointerDown={startResize}
      >
        <span className="bg-muted-foreground/40 group-hover:bg-muted-foreground/70 h-1 w-12 rounded-full transition" />
      </div>

      <header className="border-border flex shrink-0 items-center gap-3 border-b px-4 pb-3">
        <div className="bg-accent text-accent-foreground hidden size-8 items-center justify-center rounded-md md:flex">
          <Network className="size-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">Link map</p>
          <p className="text-muted-foreground truncate text-xs">
            {graph.nodes.length} concepts · {graph.edges.length} links
          </p>
        </div>
        <div className="relative hidden w-56 md:block">
          <Search className="text-muted-foreground absolute top-1/2 left-2 size-3.5 -translate-y-1/2" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search graph"
            className="h-8 pl-7 text-sm"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(event) => setTypeFilter(event.target.value)}
          className="border-input bg-background h-8 rounded-md border px-2 text-xs"
          aria-label="Filter by concept type"
        >
          <option value="all">All types</option>
          {conceptTypes.map((type) => (
            <option key={type} value={type}>{type}</option>
          ))}
        </select>
        <Button type="button" variant="ghost" size="icon" onClick={() => setSelectedPath(currentPath)} aria-label="Focus current concept">
          <LocateFixed className="size-4" />
        </Button>
        <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label="Close link map">
          <X className="size-4" />
        </Button>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)_auto] md:grid-rows-none md:grid-cols-[minmax(0,1fr)_320px]">
        <GraphCanvas
          nodes={graph.nodes}
          edges={graph.edges}
          selectedPath={selected?.path ?? currentPath}
          onSelect={setSelectedPath}
          onOpenConcept={onOpenConcept}
        />
        {selected && (
          <div className="border-border bg-card flex items-center gap-3 border-t px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:hidden">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{selected.title}</p>
              <p className="text-muted-foreground truncate text-xs">
                {selected.type} · {outgoing.length} out, {incoming.length} in
              </p>
            </div>
            {selected.path !== currentPath && (
              <Button type="button" size="sm" onClick={() => onOpenConcept(selected.path)}>
                Open concept
              </Button>
            )}
          </div>
        )}
        <DetailPane
          selected={selected}
          conceptCatalog={conceptCatalog}
          outgoing={outgoing}
          incoming={incoming}
          onOpenConcept={onOpenConcept}
        />
      </div>
    </aside>
  )
}

function GraphCanvas({
  nodes,
  edges,
  selectedPath,
  onSelect,
  onOpenConcept,
}: {
  nodes: GraphNode[]
  edges: GraphEdge[]
  selectedPath: string | null
  onSelect: (path: string) => void
  onOpenConcept: (path: string) => void
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  // Draw at the panel's real size, so labels stay readable on a phone.
  const [size, setSize] = useState({ width: 1000, height: 620 })
  useEffect(() => {
    const element = containerRef.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      if (width > 0 && height > 0) setSize({ width, height })
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const byPath = new Map(
    nodes.map((node) => [
      node.path,
      {
        ...node,
        x: size.width / 2 + node.x * Math.max(40, size.width / 2 - 72),
        y: size.height / 2 - 8 + node.y * Math.max(40, size.height / 2 - 44),
        radius: Math.min(14, 6 + node.degree),
      },
    ])
  )
  const neighbours = new Set(
    edges.flatMap((edge) =>
      edge.source === selectedPath ? [edge.target] : edge.target === selectedPath ? [edge.source] : []
    )
  )
  // Past this many concepts the labels collide, so only the selected concept and its links keep theirs.
  const labelAll = nodes.length <= (size.width < 600 ? 14 : 30)

  return (
    <div ref={containerRef} className="bg-background relative min-h-0 overflow-hidden">
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox={`0 0 ${size.width} ${size.height}`}
        role="img"
        aria-label="Concept link map"
      >
        <defs>
          <marker id="graph-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" className="fill-muted-foreground/60" />
          </marker>
        </defs>
        {edges.map((edge) => {
          const source = byPath.get(edge.source)
          const target = byPath.get(edge.target)
          if (!source || !target || source === target) return null
          const selected = edge.source === selectedPath || edge.target === selectedPath
          // Stop at the edge of the target, so the arrowhead is not hidden under it.
          const length = Math.hypot(target.x - source.x, target.y - source.y) || 1
          const reach = Math.max(0, (length - target.radius - 3) / length)
          return (
            <line
              key={edge.id}
              x1={source.x}
              y1={source.y}
              x2={source.x + (target.x - source.x) * reach}
              y2={source.y + (target.y - source.y) * reach}
              className={cn(selected ? 'stroke-primary/70' : 'stroke-muted-foreground/35')}
              strokeWidth={selected ? 1.75 : 1}
              markerEnd="url(#graph-arrow)"
            />
          )
        })}
        {[...byPath.values()].map((node) => {
          const selected = node.path === selectedPath
          const linked = neighbours.has(node.path)
          return (
            <g
              key={node.path}
              className="group cursor-pointer"
              onClick={() => onSelect(node.path)}
              onDoubleClick={() => onOpenConcept(node.path)}
            >
              <title>{`${node.title} (${node.type})`}</title>
              <circle cx={node.x} cy={node.y} r={22} fill="transparent" />
              <circle
                cx={node.x}
                cy={node.y}
                r={node.radius}
                className={cn(
                  'stroke-background transition-colors',
                  selected
                    ? 'fill-primary'
                    : linked
                      ? 'fill-primary/60 group-hover:fill-primary/80'
                      : 'fill-muted-foreground/50 group-hover:fill-muted-foreground'
                )}
                strokeWidth={2}
              />
              {(labelAll || selected || linked) && (
                // Safari only counts a tap on the letters themselves, so the label has its own target.
                <rect
                  x={node.x - labelWidth(node.title) / 2}
                  y={node.y + node.radius + 2}
                  width={labelWidth(node.title)}
                  height={18}
                  fill="transparent"
                />
              )}
              {(labelAll || selected || linked) && (
                <text
                  x={node.x}
                  y={node.y + node.radius + 15}
                  textAnchor="middle"
                  paintOrder="stroke"
                  strokeWidth={4}
                  strokeLinejoin="round"
                  className={cn(
                    'stroke-background text-xs',
                    selected || linked ? 'fill-foreground font-medium' : 'fill-muted-foreground'
                  )}
                >
                  {truncateLabel(node.title)}
                </text>
              )}
            </g>
          )
        })}
      </svg>
      {nodes.length === 0 && (
        <div className="text-muted-foreground absolute inset-0 flex items-center justify-center text-sm">
          No concepts match the current filters.
        </div>
      )}
    </div>
  )
}

function DetailPane({
  selected,
  conceptCatalog,
  outgoing,
  incoming,
  onOpenConcept,
}: {
  selected: OkfConceptSummary | null
  conceptCatalog: Record<string, OkfConceptSummary>
  outgoing: NonNullable<OkfConceptSummary['links']>
  incoming: OkfConceptSummary[]
  onOpenConcept: (path: string) => void
}) {
  if (!selected) {
    return (
      <aside className="border-border bg-card hidden min-h-0 overflow-y-auto border-l p-4 md:block">
        <p className="text-muted-foreground text-sm">Select a node to inspect its links.</p>
      </aside>
    )
  }

  return (
    <aside className="border-border bg-card hidden min-h-0 overflow-y-auto border-l p-4 md:block">
      <div className="mb-4">
        <span className="bg-accent text-accent-foreground rounded-full px-2 py-0.5 font-mono text-[10px] uppercase">
          {selected.type}
        </span>
        <h2 className="mt-2 text-lg font-semibold">{selected.title}</h2>
        <p className="text-muted-foreground mt-1 text-sm">{selected.description || selected.path}</p>
        <Button className="mt-3" size="sm" onClick={() => onOpenConcept(selected.path)}>
          Open concept
        </Button>
      </div>
      <LinkList
        title="Outgoing"
        items={outgoing.map((link) => ({
          path: link.targetPath,
          title: link.targetPath ? conceptCatalog[link.targetPath]?.title ?? link.label : link.label,
          fallback: link.href,
        }))}
        onOpenConcept={onOpenConcept}
      />
      <LinkList
        title="Backlinks"
        items={incoming.map((concept) => ({
          path: concept.path,
          title: concept.title,
          fallback: concept.path,
        }))}
        onOpenConcept={onOpenConcept}
      />
    </aside>
  )
}

function LinkList({
  title,
  items,
  onOpenConcept,
}: {
  title: string
  items: Array<{ path: string | null; title: string; fallback: string }>
  onOpenConcept: (path: string) => void
}) {
  return (
    <section className="mt-5">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-medium">{title}</h3>
        <span className="text-muted-foreground font-mono text-xs">{items.length}</span>
      </div>
      <div className="grid gap-1.5">
        {items.length === 0 ? (
          <p className="text-muted-foreground rounded-md border border-dashed p-3 text-center text-xs">None yet.</p>
        ) : (
          items.map((item, index) => (
            <button
              key={`${item.path ?? item.fallback}-${item.title}-${index}`}
              type="button"
              disabled={!item.path}
              onClick={() => {
                if (item.path) onOpenConcept(item.path)
              }}
              className="hover:bg-accent disabled:text-muted-foreground rounded-md border px-3 py-2 text-left text-sm disabled:cursor-not-allowed"
            >
              <span className="block truncate">{item.title || item.fallback}</span>
              <span className="text-muted-foreground block truncate font-mono text-[10px]">{item.path ?? item.fallback}</span>
            </button>
          ))
        )}
      </div>
    </section>
  )
}

function buildGraph(
  concepts: OkfConceptSummary[],
  query: string,
  typeFilter: string,
  currentPath: string | null
): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const normalizedQuery = query.trim().toLowerCase()
  const visible = concepts.filter((concept) => {
    const matchesType = typeFilter === 'all' || concept.type === typeFilter
    if (!matchesType) return false
    if (!normalizedQuery) return true
    return (
      concept.title.toLowerCase().includes(normalizedQuery) ||
      concept.path.toLowerCase().includes(normalizedQuery) ||
      concept.type.toLowerCase().includes(normalizedQuery) ||
      concept.tags.some((tag) => tag.includes(normalizedQuery))
    )
  })

  const visiblePaths = new Set(visible.map((concept) => concept.path))
  if (currentPath && !visiblePaths.has(currentPath)) {
    const current = concepts.find((concept) => concept.path === currentPath)
    if (current) {
      visible.unshift(current)
      visiblePaths.add(current.path)
    }
  }

  const degree = new Map<string, number>()
  const edges: GraphEdge[] = []
  for (const concept of concepts) {
    for (const link of concept.links) {
      if (!link.targetPath) continue
      if (!visiblePaths.has(concept.path) || !visiblePaths.has(link.targetPath)) continue
      edges.push({
        id: `${concept.path}->${link.targetPath}->${edges.length}`,
        source: concept.path,
        target: link.targetPath,
      })
      degree.set(concept.path, (degree.get(concept.path) ?? 0) + 1)
      degree.set(link.targetPath, (degree.get(link.targetPath) ?? 0) + 1)
    }
  }

  const count = Math.max(visible.length, 1)
  const nodes = visible.map((concept, index) => {
    const angle = (index / count) * Math.PI * 2 - Math.PI / 2
    const isCurrent = concept.path === currentPath
    return {
      ...concept,
      degree: degree.get(concept.path) ?? 0,
      x: isCurrent ? 0 : Math.cos(angle),
      y: isCurrent ? 0 : Math.sin(angle),
    }
  })

  return { nodes, edges }
}

/** Roughly how wide a label is drawn, at the 12px text size. */
function labelWidth(label: string): number {
  return truncateLabel(label).length * 6.5 + 8
}

function truncateLabel(label: string): string {
  return label.length > 22 ? `${label.slice(0, 21)}…` : label
}
