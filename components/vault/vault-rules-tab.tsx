'use client'

import { useCallback, useEffect, useState } from 'react'
import { Check, ExternalLink, FilePlus2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AGENTS_PATH, VAULT_WORKFLOW_PATH, agentsFile, vaultWorkflow } from '@/lib/assistant-guidance'
import { buildDiffResult } from '@/lib/diff'
import { MCP_VERSION, githubNewFileUrl } from '@/lib/mcp-config'
import type { VaultProvider } from '@/lib/types'
import { cn } from '@/lib/utils'

interface VaultFiles {
  /** AGENTS.md as it is now, or null when the vault has none. */
  current: string | null
  next: string
  hasWorkflow: boolean
  branch: string
}

/** Puts the rules assistants follow into the vault itself, showing the change before it is made. */
export function VaultRulesTab({ provider, onVaultChange }: { provider: VaultProvider; onVaultChange?: () => Promise<void> }) {
  const repo = provider.githubRepository
  const [files, setFiles] = useState<VaultFiles | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    const root = await provider.listFiles('')
    const current = root.some((entry) => entry.path === AGENTS_PATH)
      ? await provider.readFile(AGENTS_PATH, { fresh: true })
      : null
    const workflows = repo ? await provider.listFiles('.github/workflows') : []
    return {
      current,
      next: agentsFile(current),
      hasWorkflow: workflows.some((entry) => entry.path === VAULT_WORKFLOW_PATH),
      branch: repo ? await provider.currentBranch() : '',
    }
  }, [provider, repo])

  useEffect(() => {
    let stale = false
    load().then(
      (loaded) => !stale && setFiles(loaded),
      () => !stale && setError('Could not read the vault. Close this and try again.')
    )
    return () => {
      stale = true
    }
  }, [load])

  const save = async () => {
    if (!files) return
    setSaving(true)
    setError('')
    try {
      const message = files.current === null ? 'Add rules for assistants' : 'Update Caedora rules for assistants'
      await provider.writeFile(AGENTS_PATH, files.next, { baseContent: files.current ?? undefined, message })
      if (!provider.writesAreCommits) await provider.commit(message, [AGENTS_PATH])
      setFiles({ ...files, current: files.next })
      await onVaultChange?.()
    } catch {
      setError('AGENTS.md was not saved. It may have just changed, so close this and try again.')
    } finally {
      setSaving(false)
    }
  }

  const upToDate = files !== null && files.current === files.next
  return (
    <div className="space-y-6 text-sm">
      <section aria-labelledby="vault-rules" className="space-y-3">
        <h3 id="vault-rules" className="font-medium">Rules in the vault</h3>
        <p className="text-muted-foreground">
          AGENTS.md tells any assistant how your notes and Datasets are laid out and what to leave alone.
          Anything you write in it yourself is kept.
        </p>
        {!files && !error && <p role="status" className="text-muted-foreground">Checking AGENTS.md</p>}
        {upToDate && (
          <p role="status" className="flex items-center gap-2">
            <Check className="size-4 text-emerald-600 dark:text-emerald-400" />
            AGENTS.md is up to date.
          </p>
        )}
        {files && !upToDate && (
          <>
            <ChangePreview before={files.current ?? ''} after={files.next} />
            <Button type="button" size="sm" onClick={save} disabled={saving}>
              <FilePlus2 className="size-4" />
              {saving ? 'Saving' : files.current === null ? 'Add AGENTS.md' : 'Update AGENTS.md'}
            </Button>
            {repo && (
              <p className="text-xs text-muted-foreground">
                This makes one commit to {files.branch} in {repo}.
              </p>
            )}
          </>
        )}
        {error && <p role="alert" className="text-destructive">{error}</p>}
      </section>

      {repo && files && (
        <section aria-labelledby="vault-check" className="space-y-3">
          <h3 id="vault-check" className="font-medium">Check every change</h3>
          <p className="text-muted-foreground">
            A GitHub Action rebuilds the indexes after each commit and fails if a note or Dataset is
            broken, whoever changed it, so GitHub lets you know. It runs in your own repository.
          </p>
          {files.hasWorkflow ? (
            <p className="flex items-center gap-2">
              <Check className="size-4 text-emerald-600 dark:text-emerald-400" />
              The vault check is set up.
            </p>
          ) : (
            <Button asChild size="sm" variant="outline">
              <a
                href={githubNewFileUrl(repo, files.branch, VAULT_WORKFLOW_PATH, vaultWorkflow(MCP_VERSION))}
                target="_blank"
                rel="noopener noreferrer"
              >
                Review and commit on GitHub
                <ExternalLink className="size-3.5" />
              </a>
            </Button>
          )}
        </section>
      )}
    </div>
  )
}

function ChangePreview({ before, after }: { before: string; after: string }) {
  const lines = buildDiffResult(before, after, AGENTS_PATH).hunks.flatMap((hunk) => hunk.lines)
  return (
    <div
      role="region"
      aria-label="Changes to AGENTS.md"
      tabIndex={0}
      className="max-h-56 overflow-auto rounded-lg border bg-muted/40 py-2 font-mono text-xs leading-relaxed"
    >
      {lines.map((line, index) => (
        <div
          key={index}
          className={cn(
            'px-3 whitespace-pre-wrap [overflow-wrap:anywhere]',
            line.type === 'add' && 'bg-emerald-500/10',
            line.type === 'remove' && 'bg-red-500/10 line-through'
          )}
        >
          <span aria-hidden className="mr-2 text-muted-foreground select-none">
            {line.type === 'add' ? '+' : line.type === 'remove' ? '-' : ' '}
          </span>
          {line.content}
        </div>
      ))}
    </div>
  )
}
