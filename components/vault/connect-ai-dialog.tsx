'use client'

import { useState, type ReactNode } from 'react'
import { Download, ExternalLink, Sparkles } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { SKILL_NAME, pasteInstructions, skillMarkdown } from '@/lib/assistant-guidance'
import { githubTokenUrl, mcpConfig } from '@/lib/mcp-config'
import type { VaultProvider } from '@/lib/types'
import { downloadBlob } from '@/lib/vault-export'
import { createZip } from '@/lib/zip'
import { SetupSnippet } from './setup-snippet'
import { VaultRulesTab } from './vault-rules-tab'

const PLACEHOLDER_PATH = '/absolute/path/to/vault'

interface ConnectAiDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  provider: VaultProvider
  /** Called after this dialog writes to the vault. */
  onVaultChange?: () => Promise<void>
}

export function ConnectAiDialog({ open, onOpenChange, provider, onVaultChange }: ConnectAiDialogProps) {
  const { githubRepository: repo, directoryPath: localPath } = provider
  const [allowEdits, setAllowEdits] = useState(false)
  const [localServer, setLocalServer] = useState('')
  const config = mcpConfig(repo ? { repo } : { path: localPath ?? PLACEHOLDER_PATH }, {
    allowEdits,
    localServer: localServer.trim(),
  })

  const access = allowEdits ? 'Reads and edits' : 'Reads only'
  const token = repo && (
    <>
      <ExternalAnchor href={githubTokenUrl(repo, allowEdits)}>Create a GitHub token</ExternalAnchor>{' '}
      for {repo} only. The form is filled in, but choose the repository yourself.
    </>
  )
  const pathNote = !repo && !localPath && (
    <p className="text-xs text-muted-foreground">
      Replace {PLACEHOLDER_PATH} with the full path of the folder. Use forward slashes on Windows.
    </p>
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="size-4" />
            Connect external AI
          </DialogTitle>
          <DialogDescription>
            Use this vault from Claude or ChatGPT. Notes an assistant reads are sent to the company that
            runs it, never to Caedora.
          </DialogDescription>
        </DialogHeader>

        {provider.requiresSnapshotExport && (
          <p className="rounded-lg border bg-muted/40 p-3 text-sm">
            This vault is stored in your browser, where assistants cannot reach it. Open the vault menu,
            choose <strong>Export OKF folder</strong> and unzip it. The assistant works on that copy, so
            export again to include later changes.
          </p>
        )}

        <label htmlFor="allow-edits" className="flex items-start gap-2 text-sm">
          <Checkbox
            id="allow-edits"
            className="mt-0.5"
            checked={allowEdits}
            onCheckedChange={(value) => setAllowEdits(value === true)}
          />
          Let the assistant change notes, not only read them
        </label>

        <Tabs defaultValue="claude" className="min-w-0 gap-4">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="claude">Claude</TabsTrigger>
            <TabsTrigger value="chatgpt">ChatGPT</TabsTrigger>
            <TabsTrigger value="vault">This vault</TabsTrigger>
          </TabsList>

          <TabsContent value="claude" className="min-w-0 space-y-6 text-sm">
            <Section title="Claude on your computer" note={access}>
              <Button asChild size="sm">
                <a href="/downloads/caedora.mcpb" download>
                  <Download className="size-4" />
                  Download the Claude extension
                </a>
              </Button>
              <Steps>
                <li>In the Claude desktop app, open Settings, then Extensions, and drag the file in.</li>
                {repo ? (
                  <>
                    <li>{token}</li>
                    <li>Enter <Value>{repo}</Value> as the GitHub repository and paste the token.</li>
                  </>
                ) : (
                  <li>Choose {localPath ? <Value>{localPath}</Value> : 'the vault folder'} as the vault folder.</li>
                )}
                {allowEdits && <li>Turn on Allow edits in the extension&apos;s settings.</li>}
              </Steps>
            </Section>

            {repo && (
              <Section title="Claude on the web and phone" note="Reads only">
                <Steps>
                  <li>
                    <ExternalAnchor href="https://claude.ai/customize/connectors/integration-github">
                      Connect GitHub in Claude
                    </ExternalAnchor>{' '}
                    and allow {repo}.
                  </li>
                  <li>In a chat, press +, choose Add from GitHub and pick the repository.</li>
                </Steps>
              </Section>
            )}

            <Section title="Teach Claude how the vault works">
              <SkillButton />
              <p className="text-muted-foreground">
                In Claude, open{' '}
                <ExternalAnchor href="https://claude.ai/customize/skills">Customize, then Skills</ExternalAnchor>,
                and upload the zip as it is. It works in every chat.
              </p>
            </Section>

            <Details summary="Claude Code">
              <p className="text-muted-foreground">
                Merge this into the .mcp.json of the project you work in.
                {repo && ' Set GITHUB_TOKEN in your shell first. '}
                {token}
              </p>
              <SetupSnippet label=".mcp.json" value={config.claudeCode} />
              {pathNote}
              <LocalBuild value={localServer} onChange={setLocalServer} />
            </Details>
          </TabsContent>

          <TabsContent value="chatgpt" className="min-w-0 space-y-6 text-sm">
            <Section title="ChatGPT on your computer" note={access}>
              <Steps>
                <li>
                  Install <ExternalAnchor href="https://nodejs.org">Node.js</ExternalAnchor> if you do not have it.
                </li>
                {repo && <li>{token} Save it as GITHUB_TOKEN in your environment variables.</li>}
                <li>Add this to the file .codex/config.toml in your home folder. The ChatGPT desktop app and Codex share it.</li>
              </Steps>
              <SetupSnippet label="~/.codex/config.toml" value={config.codex} />
              {pathNote}
              <p className="text-muted-foreground">Restart the app, then ask it to search your vault.</p>
              <LocalBuild value={localServer} onChange={setLocalServer} />
            </Section>

            {repo && (
              <Section title="ChatGPT on the web and phone" note="Reads only">
                <p className="text-muted-foreground">
                  Connect GitHub in ChatGPT&apos;s settings and allow {repo}.{' '}
                  <ExternalAnchor href="https://help.openai.com/en/articles/11145903-connecting-github-to-chatgpt">
                    OpenAI&apos;s guide
                  </ExternalAnchor>{' '}
                  has the current steps for your plan. To change notes, use ChatGPT on your computer.
                </p>
              </Section>
            )}

            <Section title="Teach ChatGPT how the vault works">
              <p className="text-muted-foreground">
                Paste this into the instructions of a ChatGPT project. If your plan has skills, you can
                upload the skill instead.
              </p>
              <SetupSnippet label="Project instructions" value={pasteInstructions(repo)} />
              <SkillButton />
            </Section>
          </TabsContent>

          <TabsContent value="vault" className="min-w-0">
            <VaultRulesTab provider={provider} onVaultChange={onVaultChange} />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="font-medium">{title}</h3>
        {note && <span className="text-xs text-muted-foreground">{note}</span>}
      </div>
      {children}
    </section>
  )
}

function Steps({ children }: { children: ReactNode }) {
  return <ol className="list-outside list-decimal space-y-1.5 pl-5 text-muted-foreground">{children}</ol>
}

function Details({ summary, children }: { summary: string; children: ReactNode }) {
  return (
    <details className="border-t pt-4">
      <summary className="cursor-pointer font-medium">{summary}</summary>
      <div className="mt-3 space-y-3">{children}</div>
    </details>
  )
}

function Value({ children }: { children: ReactNode }) {
  return <code className="rounded bg-muted px-1 py-0.5 text-xs text-foreground [overflow-wrap:anywhere]">{children}</code>
}

function ExternalAnchor({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="text-foreground underline underline-offset-2">
      {children}
      <ExternalLink aria-hidden className="ml-0.5 inline size-3" />
    </a>
  )
}

function SkillButton() {
  const download = () => {
    const zip = createZip([{ path: `${SKILL_NAME}/SKILL.md`, content: skillMarkdown() }])
    downloadBlob(new Blob([zip.buffer as ArrayBuffer], { type: 'application/zip' }), `${SKILL_NAME}.zip`)
  }
  return (
    <Button type="button" size="sm" variant="outline" onClick={download}>
      <Download className="size-4" />
      Download the skill
    </Button>
  )
}

function LocalBuild({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <details className="text-xs text-muted-foreground">
      <summary className="cursor-pointer">Use a local MCP build</summary>
      <label className="mt-2 block">
        Path to the built caedora-mcp/dist/cli.js
        <input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="/absolute/path/to/caedora-mcp/dist/cli.js"
          className="mt-1 w-full rounded-md border bg-transparent px-3 py-2 text-foreground"
        />
      </label>
    </details>
  )
}
