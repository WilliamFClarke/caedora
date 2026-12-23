'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Eye,
  EyeOff,
  Check,
  ChevronRight,
  ChevronsUpDown,
  Database,
  Dumbbell,
  FileText,
  LayoutDashboard,
  Sheet,
  FilePlus,
  Folder,
  FolderPlus,
  FolderInput,
  FolderOpen,
  Github,
  ListFilter,
  ListTree,
  LogOut,
  Loader2,
  RefreshCw,
  Settings,
  Sparkles,
  Pencil,
  Palette,
  Search,
  Star,
  Trash2,
  UserRound,
  Wrench,
} from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { SignedInAvatar } from '@/components/account/user-avatar'
import { isClerkConfigured } from '@/lib/accounts'
import { ModeToggle } from '@/components/mode-toggle'
import { ConnectAiDialog } from './connect-ai-dialog'
import { TemplateMarketplaceButton } from './template-marketplace-button'
import { SettingsDialog, type SettingsSection } from '@/components/settings-dialog'
import { VaultManagerDialog } from '@/components/vault/vault-manager-dialog'
import { useVault } from '@/lib/vault-context'
import { getActiveVaultId, listVaults } from '@/lib/storage'
import type { FileEntry, PersistedVaultState, VaultProvider } from '@/lib/types'
import { isLockedPath } from '@/lib/vault-index'
import type { OkfConceptSummary } from '@/lib/okf'
import { conceptMatches, parseSearchQuery } from '@/lib/search'
import { cn } from '@/lib/utils'
import {
  isFolderHidden,
  isFolderHiddenItself,
  isInHiddenFolder,
  type HiddenFolders,
} from '@/lib/hidden-folders'
import {
  FOLDER_COLORS,
  FOLDER_ICONS,
  folderColorValue,
  folderIconComponent,
  randomFolderAppearance,
  suggestedFolderAppearance,
  type FolderAppearance,
} from '@/lib/folder-appearance'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarRail,
  useSidebar,
} from '@/components/ui/sidebar'

interface AppSidebarProps {
  entries: FileEntry[]
  selected: string | null
  provider: VaultProvider
  pinned: Set<string>
  onTogglePin: (path: string) => void
  onSelect: (path: string) => void
  onCreateFile: (
    parent: string,
    name: string,
    metadata: { type: string; description: string }
  ) => Promise<void>
  onCreateFolder: (parent: string, name: string, appearance: FolderAppearance) => void
  folderAppearances: Record<string, FolderAppearance>
  onSetFolderAppearance: (path: string, appearance: FolderAppearance) => void
  onSetManyFolderAppearances: (appearances: Record<string, FolderAppearance>) => void
  hiddenFolders: HiddenFolders
  onHideFolder: (path: string) => void
  onShowFolder: (path: string) => void
  onShowHiddenChange: (show: boolean) => void
  onTemplateImported: (paths: string[]) => void
  onTemplateImportFailed: (paths: string[]) => void
  onTemplateImportSettled: (paths: string[]) => void
  onRenamePath: (from: string, to: string) => Promise<void>
  onDeletePath: (path: string) => Promise<void>
  onSync?: () => Promise<void>
  conceptCatalog: Record<string, OkfConceptSummary>
  onOpenSearch: () => void
  /** Shown when the vault has a training log to write sets to. */
  onStartWorkout?: () => void
}

interface TreeNodeT {
  name: string
  path: string
  type: 'file' | 'dir'
  children: TreeNodeT[]
  pending?: boolean
}

function buildTree(entries: FileEntry[]): TreeNodeT {
  const root: TreeNodeT = { name: '', path: '', type: 'dir', children: [] }
  const dirMap = new Map<string, TreeNodeT>()
  dirMap.set('', root)
  const sorted = [...entries].sort((a, b) => a.path.localeCompare(b.path))
  for (const e of sorted) {
    const parts = e.path.split('/')
    let parentPath = ''
    for (let i = 0; i < parts.length - 1; i++) {
      parentPath = parentPath ? `${parentPath}/${parts[i]}` : parts[i]
      if (!dirMap.has(parentPath)) {
        const node: TreeNodeT = {
          name: parts[i],
          path: parentPath,
          type: 'dir',
          children: [],
        }
        dirMap.get(parentPath.split('/').slice(0, -1).join('/'))?.children.push(node)
        dirMap.set(parentPath, node)
      }
    }
    if (e.type === 'dir') {
      if (!dirMap.has(e.path)) {
        const node: TreeNodeT = {
          name: e.path.split('/').pop() ?? e.path,
          path: e.path,
          type: 'dir',
          children: [],
          pending: e.pending,
        }
        const parent = dirMap.get(parts.slice(0, -1).join('/')) ?? root
        parent.children.push(node)
        dirMap.set(e.path, node)
      } else if (e.pending) {
        const node = dirMap.get(e.path)
        if (node) node.pending = true
      }
    } else {
      const parent = dirMap.get(parts.slice(0, -1).join('/')) ?? root
      parent.children.push({
        name: parts[parts.length - 1],
        path: e.path,
        type: 'file',
        children: [],
        pending: e.pending,
      })
    }
  }
  function sortNode(n: TreeNodeT) {
    n.children.sort((a, b) => {
      const aIndex = isIndexPath(a.path)
      const bIndex = isIndexPath(b.path)
      if (aIndex !== bIndex) return aIndex ? -1 : 1
      if (a.type !== b.type) return a.type === 'dir' ? -1 : 1
      return a.name.localeCompare(b.name)
    })
    n.children.forEach(sortNode)
  }
  sortNode(root)
  return root
}

function displayName(name: string): string {
  return name.endsWith('.md') ? name.slice(0, -3) : name
}

function isIndexPath(path: string): boolean {
  return path.split('/').pop()?.toLowerCase() === 'index.md'
}

function nextUntitledFromTree(children: TreeNodeT[], kind: 'file' | 'folder'): string {
  const names = new Set(children.map((c) => c.name))
  for (let i = 1; i < 1000; i++) {
    const base = `Untitled ${i}`
    const candidate = kind === 'file' ? `${base}.md` : base
    if (!names.has(candidate)) return base
  }
  return `Untitled ${Date.now()}`
}

type CreatingState = {
  parent: string
  kind: 'file' | 'folder'
  defaultName: string
  appearance?: FolderAppearance
}

type StoredVault = { id: string; state: PersistedVaultState }

export function AppSidebar({
  entries,
  selected,
  provider,
  pinned,
  onTogglePin,
  onSelect: selectPath,
  onCreateFile,
  onCreateFolder,
  folderAppearances,
  onSetFolderAppearance,
  onSetManyFolderAppearances,
  hiddenFolders,
  onHideFolder,
  onShowFolder,
  onShowHiddenChange,
  onTemplateImported,
  onTemplateImportFailed,
  onTemplateImportSettled,
  onRenamePath,
  onDeletePath,
  onSync,
  conceptCatalog,
  onOpenSearch,
  onStartWorkout,
}: AppSidebarProps) {
  const router = useRouter()
  const { connectToVault, disconnect } = useVault()
  const { state: sidebarState, setOpen: setSidebarOpen, setOpenMobile } = useSidebar()
  const onSelect = (path: string) => {
    setOpenMobile(false)
    selectPath(path)
  }
  const [search, setSearch] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [creating, setCreating] = useState<CreatingState | null>(null)
  const [moving, setMoving] = useState<string | null>(null)
  const [aiOpen, setAiOpen] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [vaults, setVaults] = useState<StoredVault[]>([])
  const [activeVaultId, setActiveVaultIdState] = useState<string | null>(null)
  const [switchingVaultId, setSwitchingVaultId] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('general')
  const [vaultManagerOpen, setVaultManagerOpen] = useState(false)
  const [customizingFolder, setCustomizingFolder] = useState<TreeNodeT | null>(null)
  const [pinnedOpen, setPinnedOpen] = useState(true)
  const [filesOpen, setFilesOpen] = useState(true)

  async function refreshVaults() {
    const [stored, active] = await Promise.all([listVaults(), getActiveVaultId()])
    setVaults(stored)
    setActiveVaultIdState(active)
  }

  async function closeAllVaults() {
    disconnect()
    setActiveVaultIdState(null)
    router.push('/')
  }

  useEffect(() => {
    void refreshVaults()
  }, [provider])

  const tree = useMemo(() => buildTree(entries), [entries])
  const hiddenCount = useMemo(
    () => treeFolders(tree).filter((path) => isFolderHiddenItself(path, hiddenFolders)).length,
    [tree, hiddenFolders]
  )
  const lowered = search.trim().toLowerCase()
  const matches = useMemo(() => {
    if (!lowered) return null
    const query = parseSearchQuery(lowered)
    return new Set(
      entries
        .filter((entry) => {
          const concept = conceptCatalog[entry.path]
          return (
            entry.name.toLowerCase().includes(lowered) ||
            (concept ? conceptMatches(concept, query) : false)
          )
        })
        .map((entry) => entry.path)
    )
  }, [conceptCatalog, entries, lowered])

  const pinnedFiles = useMemo(() => {
    const fileSet = new Set(entries.filter((e) => e.type === 'file').map((e) => e.path))
    return [...pinned].filter((p) => fileSet.has(p)).sort()
  }, [pinned, entries])

  const folders = useMemo(() => {
    return entries.filter((e) => e.type === 'dir').map((e) => e.path).sort()
  }, [entries])
  const conceptTypes = useMemo(() => {
    const types = Object.values(conceptCatalog).map((concept) => concept.type)
    return [...new Set(['Dashboard', 'Dataset', ...types].filter(Boolean))]
      .sort((a, b) => a.localeCompare(b))
  }, [conceptCatalog])

  const sharedRow: Omit<TreeRowProps, 'node'> = {
    selected,
    matches,
    pinned,
    onTogglePin,
    onSelect,
    renaming,
    setRenaming,
    setCreating,
    setMoving,
    setCustomizingFolder,
    onCreateFile,
    onCreateFolder,
    folderAppearances,
    hiddenFolders,
    onHideFolder,
    onShowFolder,
    onRenamePath,
    onDeletePath,
    conceptCatalog,
  }

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <div className="caedora-sidebar-brand-row flex items-center justify-between gap-2 px-2 pt-1 group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:px-0">
          <div className="flex items-center gap-1.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/caedora-logo.png"
              alt="Caedora"
              width={20}
              height={20}
              className="size-5 shrink-0"
            />
            <span className="text-sm font-semibold group-data-[collapsible=icon]:hidden">
              Caedora
            </span>
          </div>
          <div>
            <ModeToggle />
          </div>
        </div>
        <button
          type="button"
          aria-label="Search vault"
          title="Search vault (Ctrl or ⌘ K)"
          onClick={() => {
            setOpenMobile(false)
            onOpenSearch()
          }}
          className="border-sidebar-border bg-background text-muted-foreground hover:text-foreground hover:border-primary/40 focus-visible:ring-ring flex h-9 items-center gap-2 rounded-lg border px-2.5 text-sm shadow-xs transition-colors focus-visible:ring-2 group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0"
        >
          <Search className="size-4" />
          <span className="group-data-[collapsible=icon]:hidden">Search vault</span>
          <kbd className="ml-auto hidden text-[11px] md:inline group-data-[collapsible=icon]:hidden">Ctrl/⌘ K</kbd>
        </button>
        <div className="flex items-center gap-1 px-0 group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:gap-2 group-data-[collapsible=icon]:px-0 group-data-[collapsible=icon]:pt-1">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-8 w-auto flex-1 justify-start gap-2 px-2 group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:flex-none"
            title="New concept"
            aria-label="New concept"
            onClick={() =>
              setCreating({
                parent: '',
                kind: 'file',
                defaultName: nextUntitledFromTree(tree.children, 'file'),
              })
            }
          >
            <FilePlus className="size-4" />
            <span className="text-xs group-data-[collapsible=icon]:hidden">New note</span>
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="size-8"
            title="New folder"
            aria-label="New folder"
            onClick={() =>
              setCreating({
                parent: '',
                kind: 'folder',
                defaultName: nextUntitledFromTree(tree.children, 'folder'),
                appearance: randomFolderAppearance(),
              })
            }
          >
            <FolderPlus className="size-4" />
          </Button>
          <TemplateMarketplaceButton
            iconOnly
            variant="ghost"
            onApplyFolderAppearances={onSetManyFolderAppearances}
            onImportedFiles={onTemplateImported}
            onImportFailed={onTemplateImportFailed}
            onImportSettled={onTemplateImportSettled}
          />
          {onStartWorkout && (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-8"
              title="Start workout"
              aria-label="Start workout"
              onClick={() => {
                setOpenMobile(false)
                onStartWorkout()
              }}
            >
              <Dumbbell className="size-4" />
            </Button>
          )}
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="size-8"
            title="Filter sidebar"
            aria-label="Filter sidebar"
            aria-expanded={searchOpen}
            onClick={() => {
              if (sidebarState === 'collapsed') setSidebarOpen(true)
              if (searchOpen) setSearch('')
              setSearchOpen((open) => !open)
            }}
          >
            <ListFilter className={cn('size-4', searchOpen && 'text-primary')} />
          </Button>
        </div>
        {searchOpen && (
          <Input
            type="search"
            aria-label="Filter notes in sidebar"
            placeholder="Filter by title, #tag or text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="h-8 text-sm group-data-[collapsible=icon]:hidden"
            autoFocus
          />
        )}
      </SidebarHeader>

      <SidebarContent className="group-data-[collapsible=icon]:pointer-events-none group-data-[collapsible=icon]:flex-1 group-data-[collapsible=icon]:overflow-hidden">
        <div className="hidden flex-1 group-data-[collapsible=icon]:block" />
        <div className="group-data-[collapsible=icon]:hidden">
        {pinnedFiles.length > 0 && (
          <Collapsible open={pinnedOpen} onOpenChange={setPinnedOpen}>
            <SidebarGroup>
              <CollapsibleTrigger asChild>
                <button
                  type="button"
                  className="text-muted-foreground hover:text-foreground flex w-full items-center gap-1 px-2 py-1 text-xs font-medium transition-colors"
                >
                  <ChevronRight className={cn('size-3 transition-transform', pinnedOpen && 'rotate-90')} />
                  <span>Pinned</span>
                </button>
              </CollapsibleTrigger>
              <CollapsibleContent className="overflow-hidden data-[state=closed]:animate-out data-[state=closed]:slide-out-to-top-1 data-[state=closed]:fade-out data-[state=open]:animate-in data-[state=open]:slide-in-from-top-1 data-[state=open]:fade-in">
                <SidebarGroupContent>
                  <SidebarMenu>
                    {pinnedFiles.map((path) => {
                      const name = path.split('/').pop() ?? path
                      const isIndex = isIndexPath(path)
                      return (
                        <SidebarMenuItem key={`pin-${path}`}>
                          <SidebarMenuButton
                            isActive={selected === path}
                            className={cn(isIndex && 'h-7 gap-1.5 rounded-sm text-xs text-muted-foreground')}
                            onClick={() => onSelect(path)}
                          >
                            {isIndex ? (
                              <ListTree className="size-3.5" />
                            ) : (
                              <Star className="fill-primary text-primary" />
                            )}
                            <span className="truncate">
                              {isIndex ? 'Index' : conceptCatalog[path]?.title ?? displayName(name)}
                            </span>
                          </SidebarMenuButton>
                        </SidebarMenuItem>
                      )
                    })}
                  </SidebarMenu>
                </SidebarGroupContent>
              </CollapsibleContent>
            </SidebarGroup>
          </Collapsible>
        )}

        {pinnedFiles.length > 0 && <div className="bg-sidebar-border mx-2 h-px" />}

        <Collapsible open={filesOpen} onOpenChange={setFilesOpen}>
          <SidebarGroup>
            <CollapsibleTrigger asChild>
              <button
                type="button"
                className="text-muted-foreground hover:text-foreground flex w-full items-center gap-1 px-2 py-1 text-xs font-medium transition-colors"
              >
                <ChevronRight className={cn('size-3 transition-transform', filesOpen && 'rotate-90')} />
                  <span>Concepts</span>
              </button>
            </CollapsibleTrigger>
            <CollapsibleContent className="overflow-hidden data-[state=closed]:animate-out data-[state=closed]:slide-out-to-top-1 data-[state=closed]:fade-out data-[state=open]:animate-in data-[state=open]:slide-in-from-top-1 data-[state=open]:fade-in">
              <SidebarGroupContent>
                <SidebarMenu>
                  {tree.children.length === 0 ? (
                    <p className="text-muted-foreground px-2 py-4 text-xs">
                      No concepts yet. Create your first one.
                    </p>
                  ) : (
                    tree.children.map((child) => (
                      <TreeRow key={child.path} node={child} {...sharedRow} />
                    ))
                  )}
                </SidebarMenu>
              </SidebarGroupContent>
            </CollapsibleContent>
          </SidebarGroup>
        </Collapsible>
        </div>
      </SidebarContent>

      <SidebarFooter>
        {hiddenCount > 0 && (
          <button
            type="button"
            role="switch"
            aria-checked={hiddenFolders.showHidden}
            onClick={() => onShowHiddenChange(!hiddenFolders.showHidden)}
            className="text-muted-foreground hover:text-foreground hover:bg-sidebar-accent mx-2 flex items-center gap-2 rounded-md px-2 py-1.5 text-xs transition group-data-[collapsible=icon]:hidden"
          >
            {hiddenFolders.showHidden ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
            <span className="flex-1 text-left">Show hidden folders</span>
            <span className="font-mono text-[10px]">{hiddenCount}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setAiOpen(true)}
          className="text-muted-foreground hover:text-foreground hover:bg-sidebar-accent mx-2 flex items-center gap-2 rounded-md px-2 py-1.5 text-xs transition group-data-[collapsible=icon]:hidden"
        >
          <Sparkles className="size-3.5" />
          Connect external AI
        </button>
        <div className="flex items-center gap-1.5 px-2 pb-1 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
          <VaultSwitcher
            vaults={vaults}
            activeVaultId={activeVaultId}
            switchingVaultId={switchingVaultId}
            onSwitch={async (id) => {
              if (id === activeVaultId || switchingVaultId) return
              setSwitchingVaultId(id)
              try {
                await connectToVault(id)
                router.push('/vault')
                await refreshVaults()
              } finally {
                setSwitchingVaultId(null)
              }
            }}
            onManage={() => {
              setVaultManagerOpen(true)
            }}
            onCloseAll={() => void closeAllVaults()}
            className="group-data-[collapsible=icon]:hidden"
          />
          <div className="flex items-center gap-2 group-data-[collapsible=icon]:flex-col">
            {onSync && (
              <button
                type="button"
                onClick={async () => {
                  if (syncing) return
                  setSyncing(true)
                  try {
                    await onSync()
                  } finally {
                    setSyncing(false)
                  }
                }}
                className="text-muted-foreground hover:text-foreground hover:bg-sidebar-accent flex size-8 items-center justify-center rounded-md disabled:opacity-50"
                aria-label="Sync vault"
                title="Sync vault"
                disabled={syncing}
              >
                <RefreshCw className={cn('size-4', syncing && 'animate-spin')} />
              </button>
            )}
            <button
              type="button"
              onClick={() => router.push('/account')}
              className="text-muted-foreground hover:text-foreground hover:bg-sidebar-accent flex size-8 items-center justify-center rounded-md"
              aria-label="Account"
              title="Account"
            >
              {isClerkConfigured() ? (
                <SignedInAvatar className="size-6" fallback={<UserRound className="size-4" />} />
              ) : (
                <UserRound className="size-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setSettingsSection('general')
                setSettingsOpen(true)
              }}
              className="text-muted-foreground hover:text-foreground hover:bg-sidebar-accent flex size-8 items-center justify-center rounded-md"
              aria-label="Settings"
              title="Settings"
            >
              <Settings className="size-4" />
            </button>
          </div>
        </div>
      </SidebarFooter>
      <SidebarRail />
      <ConnectAiDialog open={aiOpen} onOpenChange={setAiOpen} provider={provider} />
      <SettingsDialog
        open={settingsOpen}
        onOpenChange={(open) => {
          setSettingsOpen(open)
          if (!open) void refreshVaults()
        }}
        initialSection={settingsSection}
      />
      <VaultManagerDialog
        open={vaultManagerOpen}
        onOpenChange={(open) => {
          setVaultManagerOpen(open)
          if (!open) void refreshVaults()
        }}
      />

      <CreateItemDialog
        creating={creating}
        folders={folders}
        conceptTypes={conceptTypes}
        onSubmit={async (parent, name, options) => {
          if (!creating) return
          if (creating.kind === 'file') {
            await onCreateFile(parent, name, {
              type: options.type,
              description: options.description,
            })
            setOpenMobile(false)
          } else {
            onCreateFolder(
              parent,
              name,
              options.appearance ?? randomFolderAppearance(name)
            )
          }
          setCreating(null)
        }}
        onClose={() => setCreating(null)}
      />

      <FolderAppearanceDialog
        folder={customizingFolder}
        appearance={
          customizingFolder
            ? folderAppearances[customizingFolder.path] ?? suggestedFolderAppearance(customizingFolder.path)
            : null
        }
        onSubmit={(appearance) => {
          if (!customizingFolder) return
          onSetFolderAppearance(customizingFolder.path, appearance)
          setCustomizingFolder(null)
        }}
        onClose={() => setCustomizingFolder(null)}
      />

      {moving && (
        <MoveDialog
          filePath={moving}
          folders={folders}
          onMove={async (toFolder) => {
            const name = moving.split('/').pop()!
            const dest = toFolder ? `${toFolder}/${name}` : name
            await onRenamePath(moving, dest)
            setMoving(null)
          }}
          onClose={() => setMoving(null)}
        />
      )}
    </Sidebar>
  )
}

interface TreeRowProps {
  node: TreeNodeT
  selected: string | null
  matches: Set<string> | null
  pinned: Set<string>
  onTogglePin: (path: string) => void
  onSelect: (path: string) => void
  renaming: string | null
  setRenaming: (path: string | null) => void
  setCreating: (v: CreatingState | null) => void
  setMoving: (path: string | null) => void
  setCustomizingFolder: (node: TreeNodeT | null) => void
  onCreateFile: (
    parent: string,
    name: string,
    metadata: { type: string; description: string }
  ) => Promise<void>
  onCreateFolder: (parent: string, name: string, appearance: FolderAppearance) => void
  folderAppearances: Record<string, FolderAppearance>
  hiddenFolders: HiddenFolders
  onHideFolder: (path: string) => void
  onShowFolder: (path: string) => void
  onRenamePath: (from: string, to: string) => Promise<void>
  onDeletePath: (path: string) => Promise<void>
  conceptCatalog: Record<string, OkfConceptSummary>
}

function VaultSwitcher({
  vaults,
  activeVaultId,
  switchingVaultId,
  onSwitch,
  onManage,
  onCloseAll,
  className,
}: {
  vaults: StoredVault[]
  activeVaultId: string | null
  switchingVaultId: string | null
  onSwitch: (id: string) => Promise<void>
  onManage: () => void
  onCloseAll: () => void
  className?: string
}) {
  const activeVault = vaults.find((vault) => vault.id === activeVaultId) ?? vaults[0]
  const fullLabel = activeVault ? vaultLabel(activeVault.state) : 'Vault'
  // The sidebar has room for the repository name; the owner is in the menu and the tooltip.
  const label = activeVault?.state.type === 'github' ? activeVault.state.githubRepo : fullLabel

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn(
            'hover:bg-sidebar-accent flex h-8 min-w-0 flex-1 items-center justify-between gap-2 rounded-md px-2 text-left text-sm',
            className
          )}
          aria-label="Switch vault"
          title={fullLabel}
        >
          <span className="flex min-w-0 items-center gap-2">
            {activeVault && <VaultKindInlineIcon state={activeVault.state} />}
            <span className="truncate font-medium">{label}</span>
          </span>
          <ChevronsUpDown className="text-muted-foreground size-3.5 shrink-0" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="w-64">
        {vaults.length > 0 ? (
          vaults.map((vault) => {
            const isActive = vault.id === activeVaultId
            const isSwitching = vault.id === switchingVaultId
            return (
              <DropdownMenuItem
                key={vault.id}
                onSelect={(event) => {
                  event.preventDefault()
                  void onSwitch(vault.id)
                }}
                disabled={isActive || !!switchingVaultId}
                className="flex items-center gap-2"
              >
                {vault.state.type === 'github' ? (
                  <Github className="text-muted-foreground size-4" />
                ) : vault.state.type === 'browser' ? (
                  <Database className="text-muted-foreground size-4" />
                ) : (
                  <FolderOpen className="text-muted-foreground size-4" />
                )}
                <span className="min-w-0 flex-1 truncate">
                  {vaultLabel(vault.state)}
                </span>
                {isSwitching && <Loader2 className="size-3.5 animate-spin" />}
              </DropdownMenuItem>
            )
          })
        ) : (
          <DropdownMenuItem disabled>No saved vaults</DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={(event) => {
            event.preventDefault()
            onManage()
          }}
        >
          <Wrench className="text-muted-foreground size-4" />
          Manage vaults
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={(event) => {
            event.preventDefault()
            onCloseAll()
          }}
        >
          <LogOut className="text-muted-foreground size-4" />
          Close all vaults
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function vaultLabel(state: PersistedVaultState): string {
  if (state.type === 'github') return `${state.githubOwner}/${state.githubRepo}`
  if (state.type === 'browser') return state.browserBundleName ?? 'Browser vault'
  return state.directoryHandle?.name ?? 'Local vault'
}

function VaultKindInlineIcon({ state }: { state: PersistedVaultState }) {
  const Icon = state.type === 'github'
    ? Github
    : state.type === 'browser'
      ? Database
      : FolderOpen
  return <Icon className="text-muted-foreground size-4 shrink-0" />
}

// The context menu traps focus while open and hands it back to its trigger on
// close, so the inline rename input it opens has to be focused explicitly.
function useRenameFromMenu(setRenaming: (path: string | null) => void) {
  const renameRequested = useRef(false)
  return {
    startRename: (path: string) => {
      renameRequested.current = true
      setRenaming(path)
    },
    keepRenameFocus: (event: Event) => {
      if (!renameRequested.current) return
      renameRequested.current = false
      event.preventDefault()
      document.querySelector<HTMLInputElement>('input[data-inline-rename]')?.focus()
    },
  }
}

function TreeRow(props: TreeRowProps) {
  const { node, matches, hiddenFolders } = props
  if (node.type === 'dir' && !hiddenFolders.showHidden && isFolderHidden(node.path, hiddenFolders)) {
    return null
  }
  if (matches && !containsMatch(node, matches)) return null
  if (node.type === 'dir') return <FolderRow {...props} />
  return <FileRow {...props} />
}

function FolderRow(props: TreeRowProps) {
  const {
    node,
    renaming,
    setRenaming,
    setCreating,
    setCustomizingFolder,
    folderAppearances,
    hiddenFolders,
    onHideFolder,
    onShowFolder,
    onRenamePath,
    onDeletePath,
  } = props
  const [open, setOpen] = useState(true)
  const hidden = isFolderHidden(node.path, hiddenFolders)
  const hiddenItself = isFolderHiddenItself(node.path, hiddenFolders)
  const isRenaming = renaming === node.path
  const { startRename, keepRenameFocus } = useRenameFromMenu(setRenaming)
  const appearance = folderAppearances[node.path] ?? suggestedFolderAppearance(node.path)
  const Icon = folderIconComponent(appearance.icon)

  return (
    <SidebarMenuItem>
      <Collapsible
        open={open}
        onOpenChange={setOpen}
        className="group/collapsible [&[data-state=open]>div>button>svg:first-child]:rotate-90"
      >
        <ContextMenu>
          <ContextMenuTrigger asChild>
            <div className="relative">
              <CollapsibleTrigger asChild>
                <SidebarMenuButton
                  className={cn((node.pending || hidden) && 'opacity-55')}
                  data-hidden={hidden || undefined}
                >
                  <ChevronRight className="transition-transform" />
                  <Icon style={{ color: folderColorValue(appearance.color) }} />
                  {isRenaming ? (
                    <InlineInput
                      initial={node.name}
                      onSubmit={async (name) => {
                        setRenaming(null)
                        const parent = node.path.split('/').slice(0, -1).join('/')
                        const to = parent ? `${parent}/${name}` : name
                        if (to !== node.path) await onRenamePath(node.path, to)
                      }}
                      onCancel={() => setRenaming(null)}
                    />
                  ) : (
                    <span className="truncate">{node.name}</span>
                  )}
                  {node.pending && <Loader2 className="ml-auto size-3 animate-spin" />}
                </SidebarMenuButton>
              </CollapsibleTrigger>
            </div>
          </ContextMenuTrigger>
          <ContextMenuContent onCloseAutoFocus={keepRenameFocus}>
            <ContextMenuItem
              onSelect={() => {
                setOpen(true)
                setCreating({
                  parent: node.path,
                  kind: 'file',
                  defaultName: nextUntitledFromTree(node.children, 'file'),
                })
              }}
            >
              <FilePlus />
              New file
            </ContextMenuItem>
            <ContextMenuItem
              onSelect={() => {
                setOpen(true)
                setCreating({
                  parent: node.path,
                  kind: 'folder',
                  defaultName: nextUntitledFromTree(node.children, 'folder'),
                  appearance: randomFolderAppearance(node.path),
                })
              }}
            >
              <FolderPlus />
              New folder
            </ContextMenuItem>
            <ContextMenuSeparator />
            <ContextMenuItem onSelect={() => startRename(node.path)}>
              <Pencil />
              Rename
            </ContextMenuItem>
            <ContextMenuItem onSelect={() => setCustomizingFolder(node)}>
              <Palette />
              Set icon and colour
            </ContextMenuItem>
            {hiddenItself ? (
              <ContextMenuItem onSelect={() => onShowFolder(node.path)}>
                <Eye />
                Show folder
              </ContextMenuItem>
            ) : (
              <ContextMenuItem onSelect={() => onHideFolder(node.path)}>
                <EyeOff />
                Hide folder
              </ContextMenuItem>
            )}
            <ContextMenuItem
              variant="destructive"
              onSelect={() => {
                void onDeletePath(node.path)
              }}
            >
              <Trash2 />
              Delete
            </ContextMenuItem>
          </ContextMenuContent>
        </ContextMenu>

        <CollapsibleContent>
          <SidebarMenuSub className="mx-0 ml-3.5 px-0 pl-2.5">
            {node.children.map((c) => {
              const { node: _n, ...rest } = props
              void _n
              return <TreeRow key={c.path} node={c} {...rest} />
            })}
          </SidebarMenuSub>
        </CollapsibleContent>
      </Collapsible>
    </SidebarMenuItem>
  )
}

function FileRow(props: TreeRowProps) {
  const {
    node,
    selected,
    pinned,
    onTogglePin,
    onSelect,
    renaming,
    setRenaming,
    setMoving,
    onRenamePath,
    onDeletePath,
    conceptCatalog,
    hiddenFolders,
  } = props
  const hidden = isInHiddenFolder(node.path, hiddenFolders)
  const isRenaming = renaming === node.path
  const { startRename, keepRenameFocus } = useRenameFromMenu(setRenaming)
  const isSel = selected === node.path
  const isPinned = pinned.has(node.path)
  const isLocked = isLockedPath(node.path)
  const isIndex = isIndexPath(node.path)
  const concept = conceptCatalog[node.path]
  const label = isIndex ? 'Index' : concept?.title ?? displayName(node.name)

  return (
    <SidebarMenuItem className="group/file">
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <SidebarMenuButton
            isActive={isSel}
            className={cn(
              'pr-7',
              isIndex && 'h-7 gap-1.5 rounded-sm text-xs text-muted-foreground',
              (node.pending || hidden) && 'opacity-55'
            )}
            onClick={() => {
              if (!isRenaming) onSelect(node.path)
            }}
          >
            {isIndex ? <ListTree className="size-3.5" /> : <ConceptIcon type={concept?.type} />}
            {isRenaming ? (
              <InlineInput
                initial={displayName(node.name)}
                onSubmit={async (name) => {
                  setRenaming(null)
                  const parent = node.path.split('/').slice(0, -1).join('/')
                  const rawName = name.endsWith('.md') ? name : `${name}.md`
                  const to = parent ? `${parent}/${rawName}` : rawName
                  if (to !== node.path) await onRenamePath(node.path, to)
                }}
                onCancel={() => setRenaming(null)}
              />
            ) : (
              <span className={cn('min-w-0 truncate', isIndex && 'font-normal')}>
                {label}
              </span>
            )}
            {node.pending && <Loader2 className="ml-auto size-3 animate-spin" />}
          </SidebarMenuButton>
        </ContextMenuTrigger>
        <ContextMenuContent onCloseAutoFocus={keepRenameFocus}>
          {isIndex && (
            <ContextMenuItem disabled>
              <ListTree />
              Generated index
            </ContextMenuItem>
          )}
          {!node.pending && !isIndex && (
            <ContextMenuItem onSelect={() => onTogglePin(node.path)}>
              <Star className={cn(isPinned && 'fill-current')} />
              {isPinned ? 'Unpin' : 'Pin'}
            </ContextMenuItem>
          )}
          {!isLocked && (
            <>
              <ContextMenuSeparator />
              <ContextMenuItem onSelect={() => startRename(node.path)}>
                <Pencil />
                Rename
              </ContextMenuItem>
              <ContextMenuItem onSelect={() => setMoving(node.path)}>
                <FolderInput />
                Move to folder...
              </ContextMenuItem>
              <ContextMenuSeparator />
              <ContextMenuItem
                variant="destructive"
                onSelect={() => {
                  void onDeletePath(node.path)
                }}
              >
                <Trash2 />
                Delete
              </ContextMenuItem>
            </>
          )}
        </ContextMenuContent>
      </ContextMenu>
      {!isRenaming && !node.pending && !isIndex && (
        <button
          type="button"
          aria-label={isPinned ? 'Unpin' : 'Pin'}
          onClick={(e) => {
            e.stopPropagation()
            onTogglePin(node.path)
          }}
          className={cn(
            'text-muted-foreground hover:text-foreground absolute top-1/2 right-1.5 flex size-5 -translate-y-1/2 items-center justify-center rounded-sm transition focus-visible:opacity-100 group-hover/file:opacity-100 opacity-0 [@media(hover:none)]:opacity-100',
            isPinned && 'text-primary opacity-100'
          )}
        >
          <Star className={cn('size-3', isPinned && 'fill-current')} />
        </button>
      )}
    </SidebarMenuItem>
  )
}

function InlineInput({
  initial = '',
  placeholder,
  onSubmit,
  onCancel,
}: {
  initial?: string
  placeholder?: string
  onSubmit: (name: string) => void | Promise<void>
  onCancel: () => void
}) {
  const [value, setValue] = useState(initial)
  return (
    <input
      type="text"
      autoFocus
      data-inline-rename
      value={value}
      placeholder={placeholder}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setValue(e.target.value)}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          const trimmed = value.trim()
          if (trimmed) void onSubmit(trimmed)
          else onCancel()
        } else if (e.key === 'Escape') {
          e.preventDefault()
          onCancel()
        }
      }}
      onBlur={() => {
        const trimmed = value.trim()
        if (trimmed && trimmed !== initial) void onSubmit(trimmed)
        else onCancel()
      }}
      className={cn(
        'bg-background h-6 flex-1 rounded-sm border px-1 text-sm outline-hidden',
        'focus-visible:ring-ring focus-visible:ring-2'
      )}
    />
  )
}

function FolderAppearanceDialog({
  folder,
  appearance,
  onSubmit,
  onClose,
}: {
  folder: TreeNodeT | null
  appearance: FolderAppearance | null
  onSubmit: (appearance: FolderAppearance) => void
  onClose: () => void
}) {
  const [draft, setDraft] = useState<FolderAppearance>(appearance ?? randomFolderAppearance())

  useEffect(() => {
    if (folder && appearance) setDraft(appearance)
  }, [appearance, folder])

  return (
    <Dialog open={!!folder} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Palette className="size-4" />
            Folder appearance
          </DialogTitle>
          <DialogDescription>
            {folder ? `Set the colour and icon for "${folder.name}".` : 'Set the folder colour and icon.'}
          </DialogDescription>
        </DialogHeader>
        <FolderAppearanceFields appearance={draft} onChange={setDraft} />
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" onClick={() => onSubmit(draft)}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function FolderAppearanceFields({
  appearance,
  onChange,
}: {
  appearance: FolderAppearance
  onChange: (appearance: FolderAppearance) => void
}) {
  const Icon = folderIconComponent(appearance.icon)

  return (
    <div className="grid gap-4">
      <div className="flex items-center gap-3 rounded-md border px-3 py-2">
        <Icon className="size-5" style={{ color: folderColorValue(appearance.color) }} />
        <span className="text-sm">{appearanceLabel(appearance)}</span>
      </div>

      <div className="grid gap-2">
        <Label>Colour</Label>
        <div className="flex flex-wrap gap-2">
          {FOLDER_COLORS.map((color) => {
            const selected = appearance.color === color.id
            return (
              <button
                key={color.id}
                type="button"
                onClick={() => onChange({ ...appearance, color: color.id })}
                className={cn(
                  'flex size-8 items-center justify-center rounded-md border transition',
                  selected ? 'border-foreground' : 'border-border hover:border-foreground/50'
                )}
                aria-label={`Use ${color.name}`}
                title={color.name}
              >
                <span
                  className="size-4 rounded-full"
                  style={{ backgroundColor: color.value }}
                />
              </button>
            )
          })}
        </div>
      </div>

      <div className="grid gap-2">
        <Label>Icon</Label>
        <div className="grid grid-cols-8 gap-1.5">
          {FOLDER_ICONS.map((item) => {
            const selected = appearance.icon === item.id
            const OptionIcon = item.icon
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChange({ ...appearance, icon: item.id })}
                className={cn(
                  'flex size-8 items-center justify-center rounded-md border transition',
                  selected ? 'border-foreground bg-accent' : 'border-border hover:border-foreground/50'
                )}
                aria-label={`Use ${item.name} icon`}
                title={item.name}
              >
                {selected ? (
                  <Check className="size-3.5" />
                ) : (
                  <OptionIcon className="size-3.5" />
                )}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function appearanceLabel(appearance: FolderAppearance): string {
  const color = FOLDER_COLORS.find((item) => item.id === appearance.color)?.name ?? 'Custom'
  const icon = FOLDER_ICONS.find((item) => item.id === appearance.icon)?.name ?? 'Folder'
  return `${color} ${icon}`
}

function CreateItemDialog({
  creating,
  folders,
  conceptTypes,
  onSubmit,
  onClose,
}: {
  creating: CreatingState | null
  folders: string[]
  conceptTypes: string[]
  onSubmit: (
    parent: string,
    name: string,
    options: {
      type: string
      description: string
      appearance?: FolderAppearance
    }
  ) => Promise<void>
  onClose: () => void
}) {
  const [value, setValue] = useState('')
  const [parent, setParent] = useState('')
  const [appearance, setAppearance] = useState<FolderAppearance>(randomFolderAppearance())
  const [conceptType, setConceptType] = useState('Reference')
  const [conceptDescription, setConceptDescription] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (creating) {
      setValue(creating.defaultName)
      setParent('')
      setAppearance(creating.appearance ?? randomFolderAppearance(creating.defaultName))
      setConceptType('Reference')
      setConceptDescription('')
      setError(null)
      setBusy(false)
      // Only select the default name if focus is still on it, otherwise a
      // quick typist who has moved on to another field loses their text.
      const t = setTimeout(() => {
        const input = inputRef.current
        const active = document.activeElement
        if (input && (active === input || active === document.body)) input.select()
      }, 80)
      return () => clearTimeout(t)
    }
  }, [creating])

  const isFile = creating?.kind === 'file'
  const label = isFile ? 'Concept title' : 'Folder name'
  const title = isFile ? 'New concept' : 'New folder'
  const dialogDescription = isFile
    ? 'Define the concept metadata now; the path becomes its stable OKF identity.'
    : 'Choose where to create the folder.'

  async function handleSubmit(e?: React.FormEvent) {
    e?.preventDefault()
    const trimmed = value.trim()
    if (!trimmed) return
    setBusy(true)
    setError(null)
    try {
      await onSubmit(parent, trimmed, {
        type: conceptType.trim(),
        description: conceptDescription.trim(),
        appearance: isFile ? undefined : appearance,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
      setBusy(false)
    }
  }

  return (
    <Dialog open={!!creating} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {isFile ? <FileText className="size-4" /> : <Folder className="size-4" />}
            {title}
          </DialogTitle>
          <DialogDescription>{dialogDescription}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="create-item-name">{label}</Label>
            <Input
              ref={inputRef}
              id="create-item-name"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={isFile ? 'Customer orders' : 'My folder'}
              autoComplete="off"
              disabled={busy}
            />
            {error && <p className="text-destructive text-xs">{error}</p>}
          </div>
          {isFile && (
            <>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="create-concept-type">Type</Label>
                <Input
                  id="create-concept-type"
                  list="create-concept-types"
                  value={conceptType}
                  onChange={(event) => setConceptType(event.target.value)}
                  placeholder="Reference"
                  disabled={busy}
                  required
                />
                <datalist id="create-concept-types">
                  {conceptTypes.map((type) => (
                    <option key={type} value={type} />
                  ))}
                </datalist>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="create-concept-description">Description</Label>
                <textarea
                  id="create-concept-description"
                  value={conceptDescription}
                  onChange={(event) => setConceptDescription(event.target.value)}
                  placeholder="One sentence describing this concept."
                  rows={3}
                  disabled={busy}
                  className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 min-h-20 rounded-md border px-3 py-2 text-sm outline-none focus-visible:ring-[3px]"
                />
              </div>
            </>
          )}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="create-item-parent">Location</Label>
            <select
              id="create-item-parent"
              value={parent}
              onChange={(e) => setParent(e.target.value)}
              disabled={busy}
              className={cn(
                'border-input bg-background ring-offset-background h-9 rounded-md border px-3 text-sm shadow-xs outline-hidden',
                'focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]'
              )}
            >
              <option value=""></option>
              {folders.map((folder) => (
                <option key={folder} value={folder}>
                  {folder}
                </option>
              ))}
            </select>
          </div>
          {!isFile && (
            <FolderAppearanceFields
              appearance={appearance}
              onChange={setAppearance}
            />
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={busy || !value.trim() || (isFile && !conceptType.trim())}
            >
              {isFile ? 'Create concept' : 'Create folder'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function MoveDialog({
  filePath,
  folders,
  onMove,
  onClose,
}: {
  filePath: string
  folders: string[]
  onMove: (toFolder: string) => Promise<void>
  onClose: () => void
}) {
  const [selected, setSelected] = useState<string>('')
  const [busy, setBusy] = useState(false)
  const currentFolder = filePath.includes('/')
    ? filePath.split('/').slice(0, -1).join('/')
    : ''
  const fileName = filePath.split('/').pop() ?? filePath
  const options = ['', ...folders].filter((f) => f !== currentFolder)

  async function handleMove() {
    setBusy(true)
    try {
      await onMove(selected)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FolderInput className="size-4" />
            Move &ldquo;{displayName(fileName)}&rdquo;
          </DialogTitle>
          <DialogDescription>Choose where to move this concept.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1">
          {options.map((folder) => (
            <button
              key={folder || '__root__'}
              type="button"
              onClick={() => setSelected(folder)}
              className={cn(
                'flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors text-left',
                selected === folder
                  ? 'bg-primary text-primary-foreground'
                  : 'hover:bg-accent text-foreground'
              )}
            >
              <Folder className="size-3.5 shrink-0" />
              <span className="truncate">{folder || '/ (root)'}</span>
            </button>
          ))}
          {options.length === 0 && (
            <p className="text-muted-foreground py-3 text-center text-sm">
              No other folders to move to.
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={handleMove} disabled={busy || options.length === 0}>
            Move here
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function treeFolders(node: TreeNodeT): string[] {
  return node.children
    .filter((child) => child.type === 'dir')
    .flatMap((child) => [child.path, ...treeFolders(child)])
}

function containsMatch(node: TreeNodeT, matches: Set<string>): boolean {
  if (matches.has(node.path)) return true
  return node.children.some((c) => containsMatch(c, matches))
}

/** Dashboards and Datasets get their own icons so they stand out from notes. */
function ConceptIcon({ type }: { type?: string }) {
  const kind = type?.trim().toLowerCase()
  if (kind === 'dashboard') {
    return <LayoutDashboard aria-label="Dashboard" className="text-chart-3" />
  }
  if (kind === 'dataset') {
    return <Sheet aria-label="Data file" className="text-chart-1" />
  }
  return <FileText />
}
