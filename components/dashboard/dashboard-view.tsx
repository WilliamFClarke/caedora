'use client'

import { useId, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  CircleAlert,
  GripVertical,
  LayoutGrid,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react'
import { DashboardItemView, type EditCell } from './dashboard-items'
import { parseDataset } from '@/lib/dataset'
import { describeCellEdit, setDatasetCell } from '@/lib/dataset-edit'
import { isWriteConflict } from '@/lib/storage/conflict'
import { ElementBuilder, type DatasetChoice } from './element-builder'
import { ViewHeader } from './view-header'
import { DataFreshness } from './data-freshness'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { evaluateItem, type DashboardData, type ItemResult } from '@/lib/dashboard/evaluate'
import { applyLayoutEdit, type LayoutEdit } from '@/lib/dashboard/layout'
import { loadDashboardData } from '@/lib/dashboard/load'
import { withJoins } from '@/lib/dashboard/join'
import { findDashboardBlock, parseDashboard, type DashboardRow } from '@/lib/dashboard/spec'
import type { VaultProvider } from '@/lib/types'
import { cn } from '@/lib/utils'

const GRID: Record<number, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-1 @2xl/dashboard:grid-cols-2',
  3: 'grid-cols-1 @2xl/dashboard:grid-cols-2 @5xl/dashboard:grid-cols-3',
  4: 'grid-cols-1 @xl/dashboard:grid-cols-2 @5xl/dashboard:grid-cols-4',
}

/** Rows made only of stat cards sit two to a line on phones instead of filling the screen one by one. */
const STAT_GRID: Record<number, string> = {
  2: 'grid-cols-2',
  3: 'grid-cols-2 @3xl/dashboard:grid-cols-3',
  4: 'grid-cols-2 @5xl/dashboard:grid-cols-4',
}

/** Where an item lives in the YAML: its row and its position in that row's items list. */
type ItemAt = { row: number; item: number }

export function DashboardView({
  provider,
  path,
  title,
  description,
  body,
  refreshKey,
  versions,
  viewToggle,
  statusButton,
  datasets = [],
  onBodyChange,
}: {
  provider: VaultProvider
  path: string
  title: string
  description?: string
  body: string
  /** Changes whenever the vault's files change, so Datasets are re-read. */
  refreshKey?: unknown
  /** Each file's version; when one this dashboard read changes, it is read again. */
  versions?: Record<string, string>
  viewToggle?: ReactNode
  statusButton?: ReactNode
  /** Datasets in the vault, offered by Add element. */
  datasets?: DatasetChoice[]
  /** Receives the rewritten Markdown body after a layout edit. */
  onBodyChange?: (body: string) => void
}) {
  const id = useId()
  const spec = useMemo(() => parseDashboard(body), [body])
  const [loaded, setData] = useState<DashboardData | null>(null)
  const joinsKey = JSON.stringify(spec.joins)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const data = useMemo(() => loaded && withJoins(loaded, spec.joins), [loaded, joinsKey])
  const [editing, setEditing] = useState(false)
  const [adding, setAdding] = useState(false)
  const hasBlock = useMemo(() => findDashboardBlock(body) !== null, [body])
  const sourcesKey = JSON.stringify(spec.data)
  // Versions of the Datasets behind the data on screen, taken when they were read.
  const [readVersions, setReadVersions] = useState<string | null>(null)
  const versionsRef = useRef(versions)
  versionsRef.current = versions
  const [versionNonce, setVersionNonce] = useState(0)
  const currentVersions = data ? versionStamp(Object.keys(data.byPath), versions) : null

  useEffect(() => {
    if (readVersions !== null && currentVersions !== null && currentVersions !== readVersions) {
      setVersionNonce((n) => n + 1)
    }
  }, [currentVersions, readVersions])

  useEffect(() => {
    setEditing(false)
  }, [path])

  useEffect(() => {
    let cancelled = false
    // A version change means GitHub may still serve a cached copy, so skip the cache.
    const reader = versionNonce > 0
      ? { readFile: (file: string) => provider.readFile(file, { fresh: true }) }
      : provider
    loadDashboardData(reader, path, JSON.parse(sourcesKey) as Record<string, string>)
      .then((loaded) => {
        if (cancelled) return
        setData(loaded)
        setReadVersions(versionStamp(Object.keys(loaded.byPath), versionsRef.current))
      })
      .catch(() => {
        if (!cancelled) setData({ sources: {}, byPath: {}, today: new Date() })
      })
    return () => {
      cancelled = true
    }
  }, [provider, path, sourcesKey, refreshKey, versionNonce])

  // Sets one cell of a Dataset from a table, as its own commit, then re-reads.
  const editCell: EditCell = async (source, change) => {
    let message = ''
    for (let attempt = 0; ; attempt++) {
      const raw = await provider.readFile(source, { fresh: true })
      const next = setDatasetCell(source, raw, change)
      message = describeCellEdit(parseDataset(source, raw), change)
      try {
        await provider.writeFile(source, next, { baseContent: raw, message })
        break
      } catch (error) {
        // Someone else committed in between: apply the same one cell change to theirs.
        if (!isWriteConflict(error) || attempt > 0) throw error
      }
    }
    if (!provider.writesAreCommits) await provider.commit(message, [source])
    setVersionNonce((n) => n + 1)
  }

  const edit = (change: LayoutEdit) => {
    const next = applyLayoutEdit(body, change)
    if (next === body || !onBodyChange) return
    // Cards carry view-transition-names, so the browser animates them to their new places.
    if (!document.startViewTransition) return onBodyChange(next)
    document.startViewTransition(() => flushSync(() => onBodyChange(next)))
  }

  const sections = spec.rows.filter((row) => row.section)
  const canEdit = Boolean(onBodyChange) && spec.rows.length > 0
  const empty = spec.rows.length === 0 && (!hasBlock || spec.issues.length <= 1)

  return (
    <div id={id} tabIndex={-1} data-testid="dashboard-view" className="bg-muted/50 dark:bg-background @container/dashboard h-full overflow-x-hidden overflow-y-auto">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-6 sm:px-6">
        <ViewHeader
          title={title}
          description={description}
          statusButton={statusButton}
          meta={data && <DataFreshness data={data} />}
          actions={
            <>
              {onBodyChange && (
                <Button type="button" size="sm" variant="outline" className="h-8" aria-label="Add element" onClick={() => setAdding(true)}>
                  <Plus className="size-4" />
                  <span>Add<span className="max-sm:hidden"> element</span></span>
                </Button>
              )}
              {canEdit && (
                <Button
                  type="button"
                  size="sm"
                  variant={editing ? 'default' : 'outline'}
                  className="h-8"
                  aria-label={editing ? 'Done' : 'Edit layout'}
                  onClick={() => setEditing((value) => !value)}
                >
                  {editing ? <Check className="size-4" /> : <LayoutGrid className="size-4" />}
                  {editing ? 'Done' : <span>Edit<span className="max-sm:hidden"> layout</span></span>}
                </Button>
              )}
              {viewToggle}
            </>
          }
        />
        {spec.issues.length > 0 && !empty && (
          <div className="border-destructive/40 text-destructive rounded-lg border p-3 text-sm">
            <p className="flex items-center gap-2 font-medium">
              <CircleAlert className="size-4" />
              Some of this dashboard could not be read
            </p>
            <ul className="text-muted-foreground mt-2 list-disc space-y-1 pl-5">
              {spec.issues.map((issue) => (
                <li key={issue}>{issue}</li>
              ))}
            </ul>
          </div>
        )}
        {empty ? (
          <div className="text-muted-foreground flex flex-col items-center gap-3 rounded-xl border border-dashed py-16 text-center text-sm">
            <LayoutGrid className="size-6" />
            <p>This dashboard is empty. Add stat cards, charts and tables that read from your Datasets.</p>
            {onBodyChange && (
              <Button type="button" size="sm" onClick={() => setAdding(true)}>
                <Plus className="size-4" />
                Add your first element
              </Button>
            )}
          </div>
        ) : !data ? (
          <div className="text-muted-foreground flex items-center gap-2 py-12 text-sm">
            <Loader2 className="size-4 animate-spin" />
            Loading data…
          </div>
        ) : editing ? (
          <LayoutEditor rows={spec.rows} data={data} onEdit={edit} />
        ) : (
          <>
            {sections.length > 1 && (
              <nav aria-label="Dashboard sections" className="bg-background/85 sticky top-0 z-20 -mx-4 flex items-center justify-between gap-3 border-y px-4 py-1.5 backdrop-blur sm:-mx-6 sm:px-6">
                <select
                  aria-label="Jump to section"
                  className="bg-card min-w-0 rounded-lg border h-8 px-2 text-sm font-medium"
                  value=""
                  onChange={(event) => {
                    const heading = document.getElementById(event.target.value)
                    heading?.focus({ preventScroll: true })
                    heading?.scrollIntoView({ block: 'start' })
                  }}
                >
                  <option value="" disabled>Jump to section</option>
                  {sections.map((row) => (
                    <option key={row.index} value={id + '-' + row.index}>{row.section}</option>
                  ))}
                </select>
                <Button variant="ghost" size="sm" onClick={() => {
                  const panel = document.getElementById(id)
                  panel?.scrollTo({ top: 0 })
                  panel?.focus({ preventScroll: true })
                }}>
                  <ArrowUp /> Back to top
                </Button>
              </nav>
            )}
            {spec.rows.map((row) => (
              <DashboardRowView key={row.index} headingId={id + '-' + row.index} row={row} data={data} onEditCell={editCell} />
            ))}
          </>
        )}
      </div>
      {onBodyChange && (
        <ElementBuilder
          open={adding}
          onOpenChange={setAdding}
          provider={provider}
          dashboardPath={path}
          data={spec.data}
          rows={spec.rows}
          datasets={datasets}
          onAdd={edit}
        />
      )}
    </div>
  )
}

function useRowResults(row: DashboardRow, data: DashboardData): ItemResult[] {
  return useMemo(() => row.items.map((item) => evaluateItem(item, data)), [row, data])
}

function DashboardRowView({
  headingId,
  row,
  data,
  onEditCell,
}: {
  headingId: string
  row: DashboardRow
  data: DashboardData
  onEditCell?: EditCell
}) {
  const results = useRowResults(row, data)
  return (
    <div className={cn('grid gap-4 [&>*]:min-w-0', row.items.length > 1 && results.every((result) => result.kind === 'stat') && row.columns > 1 ? STAT_GRID[row.columns] : GRID[row.columns] ?? GRID[1])}>
      {row.section && (
        <h2 id={headingId} tabIndex={-1} className="col-span-full mt-3 flex scroll-mt-16 items-center gap-4 text-lg font-semibold tracking-tight after:h-px after:flex-1 after:bg-border">
          {row.section}
        </h2>
      )}
      {results.map((result, index) => (
        <DashboardItemView key={row.itemIndexes[index]} result={result} onEditCell={onEditCell} />
      ))}
    </div>
  )
}

/**
 * Edit mode: drag cards to reorder them within or across rows, or drop them
 * on the bottom zone to start a new row. Buttons do the same for keyboard and
 * touch users. Every change rewrites the dashboard's YAML straight away.
 */
function LayoutEditor({
  rows,
  data,
  onEdit,
}: {
  rows: DashboardRow[]
  data: DashboardData
  onEdit: (edit: LayoutEdit) => void
}) {
  const [dragging, setDragging] = useState<ItemAt | null>(null)
  const [draggingRow, setDraggingRow] = useState<number | null>(null)
  const [target, setTarget] = useState<string | null>(null)
  const names = useMemo(() => transitionNames(rows), [rows])

  const drop = (to: { row: number; index: number } | { newRowAt: number }) => {
    if (!dragging) return
    if ('newRowAt' in to) onEdit({ kind: 'item-to-new-row', from: dragging, at: to.newRowAt })
    else onEdit({ kind: 'move-item', from: dragging, to })
    setDragging(null)
    setTarget(null)
  }

  const endOfRow = (row: DashboardRow) =>
    row.itemIndexes.length > 0 ? row.itemIndexes[row.itemIndexes.length - 1] + 1 : 0

  return (
    <div className="flex flex-col gap-4" data-testid="dashboard-layout-editor">
      <p className="text-muted-foreground text-sm">
        Drag cards to rearrange them, or use the arrows. Changes are written to the Source as you go.
      </p>
      {rows.map((row, rowPosition) => (
        <section
          key={row.index}
          aria-label={`Row ${rowPosition + 1}`}
          draggable
          data-testid="dashboard-edit-row"
          className={cn(
            'rounded-xl border border-dashed p-3 transition-colors',
            target === `row-${row.index}` && 'border-primary bg-primary/5',
            draggingRow === row.index && 'opacity-40'
          )}
          onDragStart={(event) => {
            // Card drags bubble up here too; only drags that start on the row itself move the row.
            if (event.target !== event.currentTarget) return
            event.dataTransfer.effectAllowed = 'move'
            event.dataTransfer.setData('text/plain', `Row ${rowPosition + 1}`)
            setDraggingRow(row.index)
          }}
          onDragEnd={() => {
            setDraggingRow(null)
            setTarget(null)
          }}
          onDragOver={(event) => {
            if (draggingRow !== null) {
              event.preventDefault()
              if (draggingRow !== row.index) setTarget(`row-${row.index}`)
              return
            }
            if (!dragging) return
            event.preventDefault()
            if (event.target === event.currentTarget) setTarget(`row-${row.index}`)
          }}
          onDrop={(event) => {
            if (draggingRow !== null) {
              event.preventDefault()
              if (draggingRow !== row.index) onEdit({ kind: 'move-row', from: draggingRow, to: row.index })
              setDraggingRow(null)
              setTarget(null)
              return
            }
            if (event.target !== event.currentTarget) return
            event.preventDefault()
            drop({ row: row.index, index: endOfRow(row) })
          }}
        >
          <div className="mb-3 flex cursor-grab flex-wrap items-center gap-2 active:cursor-grabbing">
            <GripVertical className="text-muted-foreground size-4" aria-hidden />
            <span className="text-muted-foreground text-xs font-medium">Row {rowPosition + 1}{row.section && ' · ' + row.section}</span>
            <ToggleGroup
              type="single"
              value={String(row.columns)}
              onValueChange={(value) => value && onEdit({ kind: 'set-columns', row: row.index, columns: Number(value) })}
              aria-label={`Columns in row ${rowPosition + 1}`}
            >
              {[1, 2, 3, 4].map((count) => (
                <ToggleGroupItem key={count} value={String(count)} className="h-7 px-2 text-xs" aria-label={`${count} columns`}>
                  {count}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <span className="text-muted-foreground text-xs">columns</span>
            <div className="ml-auto flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7"
                aria-label={`Move row ${rowPosition + 1} up`}
                disabled={rowPosition === 0}
                onClick={() => onEdit({ kind: 'move-row', from: row.index, to: rows[rowPosition - 1].index })}
              >
                <ArrowUp className="size-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7"
                aria-label={`Move row ${rowPosition + 1} down`}
                disabled={rowPosition === rows.length - 1}
                onClick={() => onEdit({ kind: 'move-row', from: row.index, to: rows[rowPosition + 1].index })}
              >
                <ArrowDown className="size-4" />
              </Button>
            </div>
          </div>
          <EditableRow
            row={row}
            rowPosition={rowPosition}
            rows={rows}
            data={data}
            names={names[rowPosition]}
            dragging={dragging}
            target={target}
            setTarget={setTarget}
            onDragStart={setDragging}
            onDragEnd={() => {
              setDragging(null)
              setTarget(null)
            }}
            onDrop={drop}
            onEdit={onEdit}
            endOfRow={endOfRow}
          />
        </section>
      ))}
      <div
        className={cn(
          'text-muted-foreground rounded-xl border border-dashed p-6 text-center text-sm transition-colors',
          !dragging && 'opacity-60',
          target === 'new-row' && 'border-primary bg-primary/5 text-foreground'
        )}
        onDragOver={(event) => {
          if (!dragging) return
          event.preventDefault()
          setTarget('new-row')
        }}
        onDrop={(event) => {
          event.preventDefault()
          drop({ newRowAt: rows.length > 0 ? rows[rows.length - 1].index + 1 : 0 })
        }}
      >
        Drop a card here to start a new row
      </div>
    </div>
  )
}

function EditableRow({
  row,
  rowPosition,
  rows,
  data,
  names,
  dragging,
  target,
  setTarget,
  onDragStart,
  onDragEnd,
  onDrop,
  onEdit,
  endOfRow,
}: {
  row: DashboardRow
  rowPosition: number
  rows: DashboardRow[]
  data: DashboardData
  names: string[]
  dragging: ItemAt | null
  target: string | null
  setTarget: (target: string | null) => void
  onDragStart: (at: ItemAt) => void
  onDragEnd: () => void
  onDrop: (to: { row: number; index: number }) => void
  onEdit: (edit: LayoutEdit) => void
  endOfRow: (row: DashboardRow) => number
}) {
  const results = useRowResults(row, data)
  const previous = rows[rowPosition - 1]
  const next = rows[rowPosition + 1]

  return (
    <div className={cn('grid gap-x-4 gap-y-6 pt-3 [&>*]:min-w-0', GRID[row.columns] ?? GRID[1])}>
      {results.map((result, position) => {
        const at = { row: row.index, item: row.itemIndexes[position] }
        const isDragging = dragging?.row === at.row && dragging.item === at.item
        const label = itemLabel(result, position)
        const first = position === 0
        const last = position === results.length - 1
        return (
          <div
            key={at.item}
            draggable
            data-testid="dashboard-edit-item"
            aria-label={label}
            style={{ viewTransitionName: names[position] }}
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = 'move'
              event.dataTransfer.setData('text/plain', label)
              onDragStart(at)
            }}
            onDragEnd={onDragEnd}
            onDragOver={(event) => {
              if (!dragging) return
              event.preventDefault()
              event.stopPropagation()
              const rect = event.currentTarget.getBoundingClientRect()
              const after = event.clientX > rect.left + rect.width / 2
              setTarget(`${at.row}:${at.item}:${after ? 'after' : 'before'}`)
            }}
            onDrop={(event) => {
              if (!dragging) return
              event.preventDefault()
              event.stopPropagation()
              const rect = event.currentTarget.getBoundingClientRect()
              const after = event.clientX > rect.left + rect.width / 2
              onDrop({ row: at.row, index: at.item + (after ? 1 : 0) })
            }}
            className={cn(
              'group/edit relative cursor-grab rounded-xl ring-2 ring-transparent transition active:cursor-grabbing',
              isDragging && 'opacity-40',
              target === `${at.row}:${at.item}:before` && 'ring-primary [box-shadow:-6px_0_0_0_var(--primary)]',
              target === `${at.row}:${at.item}:after` && 'ring-primary [box-shadow:6px_0_0_0_var(--primary)]'
            )}
          >
            <div className="pointer-events-none select-none">
              <DashboardItemView result={result} />
            </div>
            <div className="bg-background absolute -top-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5 rounded-md border p-0.5 shadow-sm">
              <GripVertical className="text-muted-foreground size-4" aria-hidden />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-6"
                aria-label={`Move ${label} back`}
                disabled={first && !previous}
                onClick={() =>
                  first
                    ? onEdit({ kind: 'move-item', from: at, to: { row: previous.index, index: endOfRow(previous) } })
                    : onEdit({ kind: 'move-item', from: at, to: { row: at.row, index: row.itemIndexes[position - 1] } })
                }
              >
                <ArrowLeft className="size-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-6"
                aria-label={`Move ${label} forward`}
                disabled={last && !next}
                onClick={() =>
                  last
                    ? onEdit({ kind: 'move-item', from: at, to: { row: next.index, index: 0 } })
                    : onEdit({ kind: 'move-item', from: at, to: { row: at.row, index: row.itemIndexes[position + 1] + 1 } })
                }
              >
                <ArrowRight className="size-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="hover:text-destructive size-6"
                aria-label={`Remove ${label}`}
                onClick={() => onEdit({ kind: 'remove-item', at })}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          </div>
        )
      })}
    </div>
  )
}

/** A stable view-transition-name per card, from its YAML, so moved cards animate. */
function transitionNames(rows: DashboardRow[]): string[][] {
  const seen = new Map<string, number>()
  return rows.map((row) =>
    row.items.map((item) => {
      const json = JSON.stringify(item)
      let hash = 5381
      for (let i = 0; i < json.length; i++) hash = (hash * 33) ^ json.charCodeAt(i)
      const key = (hash >>> 0).toString(36)
      const count = seen.get(key) ?? 0
      seen.set(key, count + 1)
      return `dashboard-card-${key}-${count}`
    })
  )
}

function itemLabel(result: ItemResult, position: number): string {
  if (result.kind === 'stat' || result.kind === 'progress') return result.label
  return result.title ?? `${result.kind} ${position + 1}`
}

function versionStamp(paths: string[], versions: Record<string, string> | undefined): string {
  return [...paths]
    .sort()
    .map((file) => `${file}@${versions?.[file] ?? ''}`)
    .join('|')
}
