'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { LoadingState } from '@/components/loading-state'
import { TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import dynamic from 'next/dynamic'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { isDatasetFrontmatter } from '@/lib/dataset'
import { isDashboardFrontmatter } from '@/lib/dashboard/spec'
import { NoteMeta } from './note-meta'
import { NoteStatusButton, StatusBar, type NoteStatusProps } from './note-status'
import { useAutosave } from '@/lib/autosave'
import { useSettled } from '@/hooks/use-settled'
import {
  combine,
  emptyFrontmatter,
  HUMAN_ACTOR,
  markGenerated,
  parseFrontmatter,
  type Frontmatter,
} from '@/lib/frontmatter'
import {
  backlinksFor,
  deriveTitleFromPath,
  extractLinks,
  isReservedPath,
  validateDocument,
  type OkfConceptSummary,
} from '@/lib/okf'
import type { VaultProvider } from '@/lib/types'
import { useSettings } from '@/lib/settings-context'

// The shell can draw before the editor arrives; the module is requested at once
// so it downloads alongside the vault's files rather than after them.
const loadEditor = () => import('./editor').then((mod) => mod.Editor)
const Editor = dynamic(loadEditor, {
  ssr: false,
  loading: () => <LoadingState className="h-full" title="Loading note" />,
})
if (typeof window !== 'undefined') void loadEditor().catch(() => {})

// Loaded on demand so recharts stays out of the editor bundle.
const DashboardView = dynamic(
  () => import('@/components/dashboard/dashboard-view').then((mod) => mod.DashboardView),
  { ssr: false }
)
const DatasetView = dynamic(
  () => import('@/components/dashboard/dataset-view').then((mod) => mod.DatasetView),
  { ssr: false }
)

interface EditorPaneProps {
  provider: VaultProvider
  path: string | null
  lastModified?: number
  /** Bumped by VaultShell when the user clicks Sync; forces a re-read. */
  syncNonce?: number
  /** The open file's version from the last listing; a change means someone else wrote it. */
  version?: string
  /** Every file's version, so a dashboard can re-read the Datasets that changed. */
  versions?: Record<string, string>
  isPinned: boolean
  onTogglePin: (path: string) => void
  /** Called with a stable saveNow fn so the parent can trigger a flush (e.g. Sync button). */
  onSaveNow?: (fn: () => Promise<void>) => void
  conceptCatalog: Record<string, OkfConceptSummary>
  linkGraphOpen?: boolean
  onToggleLinkGraph?: () => void
  /** Opens the workout tracker, offered on training log and programme Datasets. */
  onStartWorkout?: () => void
}

function countWords(markdown: string): number {
  const plain = markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/[#>*_~\-]/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
  const tokens = plain.trim().split(/\s+/).filter(Boolean)
  return tokens.length
}

export function EditorPane({
  provider,
  path,
  lastModified,
  syncNonce = 0,
  version,
  versions,
  isPinned,
  onTogglePin,
  onSaveNow,
  conceptCatalog,
  linkGraphOpen = false,
  onToggleLinkGraph,
  onStartWorkout,
}: EditorPaneProps) {
  const [loaded, setLoaded] = useState<{
    path: string
    body: string
    frontmatter: Frontmatter
    raw: string
  } | null>(null)
  const [liveBody, setLiveBody] = useState<string | null>(null)
  const [metadata, setMetadata] = useState<Frontmatter>(emptyFrontmatter())
  const [hasLocalChanges, setHasLocalChanges] = useState(false)
  const [bodyRevision, setBodyRevision] = useState(0)
  /** Bumped whenever the file is (re)loaded from the provider. */
  const [loadRevision, setLoadRevision] = useState(0)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [branch, setBranch] = useState<string>('')
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const [, forceTick] = useState(0)
  const [showSource, setShowSource] = useState(false)
  const conflictPendingRef = useRef(false)

  useEffect(() => {
    setShowSource(false)
  }, [path])

  useEffect(() => {
    let alive = true
    provider.currentBranch().then((b) => {
      if (alive) setBranch(b)
    }).catch(() => {})
    return () => {
      alive = false
    }
  }, [provider])

  useEffect(() => {
    let cancelled = false
    if (!path) {
      setLoaded(null)
      setLiveBody(null)
      setMetadata(emptyFrontmatter())
      setHasLocalChanges(false)
      setBodyRevision((revision) => revision + 1)
      return
    }
    // Sync re-reads the open note; while a conflict waits on the person, the
    // banner decides what happens to their edit instead.
    if (conflictPendingRef.current) return
    setLoadError(null)
    provider
      .readFile(path)
      .then((content) => {
        if (cancelled) return
        const parsed = parseFrontmatter(content)
        const body =
          isReservedPath(path) && !parsed.hasFrontmatter ? content : parsed.body
        setLoaded({ path, body, frontmatter: parsed.frontmatter, raw: content })
        setLiveBody(body)
        setMetadata(parsed.frontmatter)
        setHasLocalChanges(false)
        setBodyRevision((revision) => revision + 1)
        setLoadRevision((revision) => revision + 1)
        setSavedAt(lastModified ?? Date.now())
      })
      .catch((e) => {
        if (cancelled) return
        setLoadError(e instanceof Error ? e.message : 'Failed to load concept')
      })
    return () => {
      cancelled = true
    }
    // lastModified only seeds the "saved" time; changes on disk arrive via `version`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider, path, syncNonce])

  useEffect(() => {
    const id = setInterval(() => forceTick((t) => t + 1), 30_000)
    return () => clearInterval(id)
  }, [])

  const candidateContent = useMemo(() => {
    if (liveBody === null || !path) return null
    if (isReservedPath(path)) {
      if (path === 'index.md' && Object.keys(loaded?.frontmatter.extra ?? {}).length > 0) {
        return combine(loaded?.frontmatter ?? emptyFrontmatter(), liveBody)
      }
      return liveBody
    }
    return combine(metadata, liveBody)
  }, [liveBody, loaded, metadata, path])

  const okfIssues = useMemo(() => {
    if (!path || !loaded || candidateContent === null) return []
    return validateDocument(path, hasLocalChanges ? candidateContent : loaded.raw)
  }, [candidateContent, hasLocalChanges, loaded, path])
  const okfConformant = !okfIssues.some((issue) => issue.severity === 'error')
  const saveableContent = okfConformant ? candidateContent : null

  const { settings } = useSettings()
  const autoSaveDisabled = settings.syncMode === 'manual'
  // GitHub: each writeFile IS a commit, so we throttle writes to syncIntervalMs.
  // Local: disk writes are cheap and stay at 1 s; only the git commit is throttled.
  const writeDebounceMs = provider.writesAreCommits ? settings.syncIntervalMs : 1_000
  const commitDebounceMs = settings.syncIntervalMs

  const applyRemote = (content: string) => {
    if (!path) return
    const parsed = parseFrontmatter(content)
    const body = isReservedPath(path) && !parsed.hasFrontmatter ? content : parsed.body
    setLoaded({ path, body, frontmatter: parsed.frontmatter, raw: content })
    setLiveBody(body)
    setMetadata(parsed.frontmatter)
    setHasLocalChanges(false)
    setBodyRevision((revision) => revision + 1)
    setLoadRevision((revision) => revision + 1)
    setSavedAt(Date.now())
  }

  const { status, saveNow, conflict, reloadRemote, keepMine, checkRemote } = useAutosave({
    provider,
    path,
    content: saveableContent,
    remoteContent: loaded?.path === path ? loaded.raw : null,
    revision: loadRevision,
    onRemoteContent: applyRemote,
    writeDebounceMs,
    commitDebounceMs,
    disabled: autoSaveDisabled,
  })

  conflictPendingRef.current = conflict?.path === path

  useEffect(() => {
    onSaveNow?.(saveNow)
  }, [saveNow, onSaveNow])

  useEffect(() => {
    if (status === 'saved') setSavedAt(Date.now())
  }, [status])

  // The listing saw a new version of the open file: someone else committed it.
  const seenVersion = useRef<{ path: string | null; version?: string }>({ path: null })
  useEffect(() => {
    const previous = seenVersion.current
    seenVersion.current = { path, version }
    if (previous.path !== path || previous.version === undefined) return
    if (version !== undefined && version !== previous.version) void checkRemote()
  }, [path, version, checkRemote])

  const words = useMemo(() => countWords(liveBody ?? ''), [liveBody])
  // Finding links parses the whole note, so wait for a pause in the typing.
  const settledBody = useSettled(liveBody, `${path}:${bodyRevision}`, 300)
  const links = useMemo(
    () =>
      path && settledBody !== null && !isReservedPath(path)
        ? extractLinks(settledBody, path)
        : [],
    [settledBody, path]
  )
  const backlinks = useMemo(
    () => (path ? backlinksFor(path, conceptCatalog) : []),
    [conceptCatalog, path]
  )
  const insertConceptLink = (concept: OkfConceptSummary) => {
    const current = liveBody ?? ''
    const link = `[${concept.title}](/${concept.path})`
    const next = `${current.replace(/\s*$/, '')}\n\n${link}\n`
    setLiveBody(next)
    setHasLocalChanges(true)
    setBodyRevision((revision) => revision + 1)
    setMetadata((currentMetadata) => markGenerated(currentMetadata, HUMAN_ACTOR))
  }

  if (!path) {
    return (
      <div className="flex h-full items-center justify-center">
        <p className="text-muted-foreground text-sm">
          Select a concept, or create a new one.
        </p>
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="flex h-full items-center justify-center">
        <p className="text-destructive text-sm">{loadError}</p>
      </div>
    )
  }

  if (!loaded) {
    return (
      <LoadingState className="h-full" title="Loading note" />
    )
  }

  const displayPath = path
  const reserved = isReservedPath(path)
  const fallbackTitle = deriveTitleFromPath(path)
  const renderedView = reserved
    ? null
    : isDashboardFrontmatter(metadata)
      ? 'Dashboard'
      : isDatasetFrontmatter(metadata)
        ? 'Table'
        : null
  const showRendered = renderedView !== null && !showSource

  const viewToggle = renderedView ? (
    <ToggleGroup
      type="single"
      value={showSource ? 'source' : 'rendered'}
      onValueChange={(value) => value && setShowSource(value === 'source')}
      aria-label="View"
      className="shrink-0"
    >
      <ToggleGroupItem value="rendered" className="h-7 px-2.5 text-xs">
        {renderedView}
      </ToggleGroupItem>
      <ToggleGroupItem value="source" className="h-7 px-2.5 text-xs">
        Source
      </ToggleGroupItem>
    </ToggleGroup>
  ) : null

  const noteStatus: NoteStatusProps = {
    status,
    path: displayPath,
    branch,
    words: showRendered ? null : words,
    savedAt,
    reserved,
    okfIssues,
    linkGraphOpen,
    onToggleLinkGraph,
  }
  // Phones have no status bar; the same details sit behind one button by the title.
  const statusButton = <NoteStatusButton {...noteStatus} />

  return (
    <div className="flex h-full min-w-0 flex-col">
      {conflict && (
        <ConflictBanner
          source={conflict.source}
          onReload={reloadRemote}
          onKeepMine={() => void keepMine()}
        />
      )}
      <div className="min-h-0 flex-1 overflow-hidden">
        {showRendered && renderedView === 'Dashboard' ? (
          <DashboardView
            provider={provider}
            path={path}
            title={metadata.title || fallbackTitle}
            description={metadata.description}
            body={liveBody ?? loaded.body}
            refreshKey={`${syncNonce}:${catalogStamp(conceptCatalog)}`}
            versions={versions}
            viewToggle={viewToggle}
            statusButton={statusButton}
            datasets={Object.values(conceptCatalog)
              .filter((concept) => concept.type.toLowerCase() === 'dataset')
              .map((concept) => ({ path: concept.path, title: concept.title }))
              .sort((a, b) => a.path.localeCompare(b.path))}
            onBodyChange={(body) => {
              setLiveBody(body)
              setHasLocalChanges(true)
              setBodyRevision((revision) => revision + 1)
              setMetadata((current) => markGenerated(current, HUMAN_ACTOR))
            }}
          />
        ) : showRendered ? (
          <DatasetView
            path={path}
            raw={candidateContent ?? loaded.raw}
            title={metadata.title || fallbackTitle}
            description={metadata.description}
            viewToggle={viewToggle}
            statusButton={statusButton}
            onStartWorkout={onStartWorkout}
          />
        ) : (
        <Editor
          toolbarActions={<>{viewToggle}{statusButton}</>}
          fileKey={loaded.path}
          contentRevision={bodyRevision}
          initialMarkdown={liveBody ?? loaded.body}
          documentHeader={
            !reserved ? (
              <NoteMeta
                metadata={metadata}
                fallbackTitle={fallbackTitle}
                onMetadataChange={(next) => {
                  setMetadata(next)
                  setHasLocalChanges(true)
                }}
                links={links}
                backlinks={backlinks}
                currentPath={displayPath}
                conceptCatalog={conceptCatalog}
                onInsertConceptLink={insertConceptLink}
                isPinned={isPinned}
                onTogglePin={() => onTogglePin(displayPath)}
              />
            ) : null
          }
          onChange={(body) => {
            setLiveBody(body)
            setHasLocalChanges(true)
            if (!reserved) {
              setMetadata((current) => markGenerated(current, HUMAN_ACTOR))
            }
          }}
        />
        )}
      </div>
      <StatusBar {...noteStatus} />
    </div>
  )
}

/** Changes when any concept's last change time changes, so dashboards re-read their Datasets. */
function catalogStamp(catalog: Record<string, OkfConceptSummary>): string {
  return Object.values(catalog)
    .map((concept) => concept.lastChanged)
    .sort()
    .join('|')
}

function ConflictBanner({
  source,
  onReload,
  onKeepMine,
}: {
  source: string
  onReload: () => void
  onKeepMine: () => void
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-amber-500/40 bg-amber-500/10 px-4 py-2 text-sm"
    >
      <TriangleAlert className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
      <div className="min-w-0 flex-1">
        <p className="font-medium">Changed on {source}</p>
        <p className="text-muted-foreground text-xs">
          Someone else changed the same part of this file. Reload to see their version and lose
          your unsaved edit, or keep yours and replace theirs.
        </p>
      </div>
      <div className="flex shrink-0 gap-2">
        <Button type="button" size="sm" variant="outline" className="h-7" onClick={onReload}>
          Reload
        </Button>
        <Button type="button" size="sm" className="h-7" onClick={onKeepMine}>
          Keep mine
        </Button>
      </div>
    </div>
  )
}
