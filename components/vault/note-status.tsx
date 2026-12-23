'use client'

import { useEffect, useRef, useState } from 'react'
import {
  Check,
  CircleAlert,
  CircleCheck,
  CircleDot,
  CloudOff,
  GitBranch,
  Loader2,
  Network,
  TriangleAlert,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Drawer, DrawerContent, DrawerTitle, DrawerTrigger } from '@/components/ui/drawer'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { SyncStatus } from '@/lib/autosave'
import type { OkfIssue } from '@/lib/okf'
import { cn } from '@/lib/utils'

export interface NoteStatusProps {
  status: SyncStatus
  path: string
  branch: string
  /** Null where a word count means nothing, such as a rendered dashboard. */
  words: number | null
  savedAt: number | null
  reserved: boolean
  okfIssues: OkfIssue[]
  linkGraphOpen: boolean
  onToggleLinkGraph?: () => void
}

const STATUS_VIEW = {
  saved: { label: 'Saved', Icon: Check, tone: 'text-good' },
  saving: { label: 'Saving', Icon: Loader2, tone: 'text-muted-foreground' },
  unsaved: { label: 'Unsaved', Icon: CircleDot, tone: 'text-amber-600 dark:text-amber-400' },
  conflict: { label: 'Not saved', Icon: TriangleAlert, tone: 'text-amber-600 dark:text-amber-400' },
  error: { label: 'Error', Icon: CloudOff, tone: 'text-destructive' },
} as const

function statusView(status: SyncStatus) {
  return status in STATUS_VIEW ? STATUS_VIEW[status as keyof typeof STATUS_VIEW] : STATUS_VIEW.saved
}

function isConformant(issues: OkfIssue[]) {
  return !issues.some((issue) => issue.severity === 'error')
}

function wordCount(words: number) {
  return `${words} word${words === 1 ? '' : 's'}`
}

function formatRelative(ts: number | null): string {
  if (!ts) return 'just now'
  const sec = Math.floor((Date.now() - ts) / 1000)
  if (sec < 10) return 'just now'
  if (sec < 60) return `${sec} seconds ago`
  const min = Math.floor(sec / 60)
  if (min < 60) return `${min} minute${min === 1 ? '' : 's'} ago`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `${hr} hour${hr === 1 ? '' : 's'} ago`
  const day = Math.floor(hr / 24)
  if (day < 30) return `${day} day${day === 1 ? '' : 's'} ago`
  return new Date(ts).toLocaleDateString('en-GB')
}

/** The phone version of the status bar: a tick by the title that opens the details in a sheet. */
export function NoteStatusButton({
  status,
  path,
  branch,
  words,
  savedAt,
  reserved,
  okfIssues,
  linkGraphOpen,
  onToggleLinkGraph,
}: NoteStatusProps) {
  const [open, setOpen] = useState(false)
  const conformant = isConformant(okfIssues)
  const view = statusView(status)
  // A note that cannot be saved matters more than the last save.
  const { Icon, tone } = conformant ? view : { Icon: CircleAlert, tone: 'text-destructive' }
  const rows = [
    { label: 'Status', value: view.label === 'Saved' ? `Saved ${formatRelative(savedAt)}` : view.label },
    { label: 'File', value: path },
    { label: 'Branch', value: branch || '…' },
    ...(words === null ? [] : [{ label: 'Length', value: wordCount(words) }]),
  ]

  return (
    <Drawer open={open} onOpenChange={setOpen} shouldScaleBackground={false}>
      <DrawerTrigger asChild>
        <button
          type="button"
          aria-label={`Note details, ${conformant ? view.label.toLowerCase() : 'not OKF compliant'}`}
          className={cn('hover:bg-accent grid size-9 shrink-0 place-items-center rounded-full transition md:hidden', tone)}
        >
          <Icon className={cn('size-[1.125rem]', conformant && status === 'saving' && 'animate-spin')} />
        </button>
      </DrawerTrigger>
      <DrawerContent aria-describedby={undefined} className="max-h-[85dvh]">
        <div className="overflow-y-auto px-4 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
          <DrawerTitle className="text-center text-base">Note details</DrawerTitle>
          <dl className="bg-card mt-4 divide-y rounded-xl border text-sm">
            {rows.map((row) => (
              <div key={row.label} className="flex items-baseline justify-between gap-6 px-4 py-3">
                <dt className="shrink-0">{row.label}</dt>
                <dd className="text-muted-foreground min-w-0 text-right [overflow-wrap:anywhere]">{row.value}</dd>
              </div>
            ))}
          </dl>
          <div className="bg-card mt-3 rounded-xl border p-4">
            <OkfDetails reserved={reserved} issues={okfIssues} />
          </div>
          {onToggleLinkGraph && (
            <Button
              type="button"
              variant="outline"
              className="mt-3 h-11 w-full rounded-xl"
              onClick={() => {
                setOpen(false)
                onToggleLinkGraph()
              }}
            >
              <Network className="size-4" />
              {linkGraphOpen ? 'Hide link map' : 'Open link map'}
            </Button>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  )
}

export function StatusBar({
  status,
  path,
  branch,
  words,
  savedAt,
  reserved,
  okfIssues,
  linkGraphOpen,
  onToggleLinkGraph,
}: NoteStatusProps) {
  const barRef = useRef<HTMLDivElement>(null)
  const compactLevel = useCompactStatusBar(barRef)
  const hideTime = compactLevel >= 2
  const hideWords = compactLevel >= 1
  const hidePath = compactLevel >= 3

  return (
    <div
      ref={barRef}
      className="border-border bg-sidebar text-muted-foreground relative z-40 hidden h-8 min-w-0 items-center overflow-hidden border-t px-4 md:flex text-[11px]"
    >
      <div className="flex min-w-0 shrink-0 items-center gap-2 overflow-hidden sm:gap-3">
        <SavedPill status={status} />
        {!hideTime && (
          <span>{formatRelative(savedAt)}</span>
        )}
      </div>
      {!hidePath && (
        <div className="flex min-w-0 flex-1 justify-center px-2 sm:px-4">
          <span className="truncate">{path}</span>
        </div>
      )}
      <div className="flex min-w-0 shrink items-center justify-end gap-2 overflow-hidden sm:gap-3">
        <span className="flex min-w-0 items-center gap-1">
          <GitBranch className="size-3" />
          <span className="truncate">{branch || '…'}</span>
        </span>
        {!hideWords && words !== null && (
          <>
            <span className="text-border">·</span>
            <span className="shrink-0 tabular-nums">{wordCount(words)}</span>
          </>
        )}
        {onToggleLinkGraph && (
          <>
            <span className="text-border">·</span>
            <button
              type="button"
              onClick={onToggleLinkGraph}
              aria-pressed={linkGraphOpen}
              aria-label={linkGraphOpen ? 'Hide concept link map' : 'Open concept link map'}
              className={cn(
                'hover:bg-accent inline-flex h-6 shrink-0 items-center gap-1 rounded px-1.5 text-[11px] font-medium transition',
                linkGraphOpen ? 'text-primary' : 'text-muted-foreground'
              )}
            >
              <Network className="size-3" />
              <span className={cn(compactLevel >= 2 && 'sr-only')}>
                {linkGraphOpen ? 'Hide map' : 'Link map'}
              </span>
            </button>
          </>
        )}
        <span className="text-border">·</span>
        <OkfStatusIndicator reserved={reserved} issues={okfIssues} />
      </div>
    </div>
  )
}

function OkfStatusIndicator({
  reserved,
  issues,
}: {
  reserved: boolean
  issues: OkfIssue[]
}) {
  const conformant = isConformant(issues)

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={conformant ? 'OKF compliant' : 'OKF not compliant'}
          className={cn(
            'hover:bg-accent inline-flex h-6 shrink-0 items-center gap-1 rounded px-1.5 text-[11px] font-medium transition',
            conformant ? 'text-good' : 'text-destructive'
          )}
        >
          {conformant ? (
            <CircleCheck className="size-3" />
          ) : (
            <CircleAlert className="size-3" />
          )}
          OKF
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" align="end" className="w-80">
        <OkfDetails reserved={reserved} issues={issues} />
      </PopoverContent>
    </Popover>
  )
}

function useCompactStatusBar(ref: React.RefObject<HTMLDivElement | null>) {
  const [level, setLevel] = useState(0)

  useEffect(() => {
    const element = ref.current
    if (!element) return

    const update = () => {
      const width = element.getBoundingClientRect().width
      if (width < 360) setLevel(3)
      else if (width < 460) setLevel(2)
      else if (width < 620) setLevel(1)
      else setLevel(0)
    }

    update()
    const observer = new ResizeObserver(update)
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])

  return level
}

function OkfDetails({ reserved, issues }: { reserved: boolean; issues: OkfIssue[] }) {
  const errors = issues.filter((issue) => issue.severity === 'error')
  const warnings = issues.filter((issue) => issue.severity === 'warning')
  const conformant = errors.length === 0

  return (
    <>
      <div className="flex items-start gap-2">
        {conformant ? (
          <CircleCheck className="text-good mt-0.5 size-4 shrink-0" />
        ) : (
          <CircleAlert className="text-destructive mt-0.5 size-4 shrink-0" />
        )}
        <div className="min-w-0">
          <p className="text-sm font-medium">
            {conformant ? 'OKF v0.2 compliant' : 'Not OKF compliant'}
          </p>
          <p className="text-muted-foreground mt-1 text-xs leading-relaxed">
            {reserved
              ? 'This is a managed OKF document. Caedora regenerates indexes and maintains chronological logs.'
              : conformant
                ? 'This concept has parseable YAML frontmatter and a non-empty type.'
                : 'Caedora will not save this concept until the blocking format errors are fixed.'}
          </p>
        </div>
      </div>
      {issues.length > 0 && (
        <ul className="mt-3 space-y-2 border-t pt-3">
          {[...errors, ...warnings].map((issue, index) => (
            <li key={`${issue.code}-${index}`} className="text-xs leading-relaxed">
              <span
                className={cn(
                  'font-medium',
                  issue.severity === 'error'
                    ? 'text-destructive'
                    : 'text-amber-600 dark:text-amber-400'
                )}
              >
                {issue.severity === 'error' ? 'Error' : 'Warning'}:
              </span>{' '}
              <span className="text-muted-foreground">{issue.message}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

function SavedPill({ status }: { status: SyncStatus }) {
  const { label, Icon, tone } = statusView(status)
  const border =
    tone === 'text-good'
      ? 'border-good/40'
      : status === 'error'
        ? 'border-destructive/40'
        : status === 'saving'
          ? 'border-border'
          : 'border-amber-500/40'
  return (
    <span className={cn('flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium', border, tone)}>
      <Icon className={cn('size-3', status === 'saving' && 'animate-spin')} />
      {label}
    </span>
  )
}
