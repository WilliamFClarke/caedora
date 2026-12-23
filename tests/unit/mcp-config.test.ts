import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { VAULT_WORKFLOW_PATH, vaultWorkflow } from '@/lib/assistant-guidance'
import { MCP_VERSION, githubNewFileUrl, githubTokenUrl, mcpConfig } from '@/lib/mcp-config'
import { parse } from 'yaml'

test('MCP settings escape Windows paths and never include a token in arguments', () => {
  const path = 'C:\\My Vault\\notes'
  const local = mcpConfig({ path })
  expect(JSON.parse(local.claudeCode).mcpServers.caedora.args).toContain(path)
  expect(local.codex).toContain(JSON.stringify(path))
  const remote = mcpConfig({ repo: 'me/wiki' })
  expect(remote.codex).toContain('env_vars = ["GITHUB_TOKEN"]')
  for (const value of Object.values(remote)) {
    expect(value).toContain('--read-only')
    expect(value).not.toContain('--pat')
  }
  expect(mcpConfig({ path }, { allowEdits: true }).codex).not.toContain('--read-only')
})

test('GitHub links carry the least access needed and the whole workflow', () => {
  expect(new URL(githubTokenUrl('me/wiki', false)).searchParams.get('contents')).toBe('read')
  expect(new URL(githubTokenUrl('me/wiki', true)).searchParams.get('contents')).toBe('write')

  const workflow = vaultWorkflow(MCP_VERSION)
  const url = new URL(githubNewFileUrl('me/wiki', 'main', VAULT_WORKFLOW_PATH, workflow))
  expect(url.pathname).toBe('/me/wiki/new/main')
  expect(url.searchParams.get('value')).toBe(workflow)
  expect(parse(workflow).jobs.check.steps).toHaveLength(4)
})

test('the Claude extension packs a server that starts by itself', () => {
  const dir = mkdtempSync(join(tmpdir(), 'caedora-mcpb-'))
  try {
    const file = join(dir, 'caedora.mcpb')
    execFileSync(process.execPath, ['scripts/build-extension.mjs', file])
    const files = readStoredZip(readFileSync(file))
    expect(Object.keys(files)).toEqual(['manifest.json', 'icon.png', 'server/index.mjs'])
    const manifest = JSON.parse(files['manifest.json'].toString())
    expect(manifest.version).toBe(MCP_VERSION)
    expect(manifest.user_config.token.sensitive).toBe(true)
    expect(manifest.user_config.allow_edits.default).toBe(false)
    const server = join(dir, 'index.mjs')
    writeFileSync(server, files['server/index.mjs'])
    expect(execFileSync(process.execPath, [server, '--version']).toString().trim()).toBe(MCP_VERSION)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

/** Reads the uncompressed entries createZip writes. */
function readStoredZip(zip: Buffer): Record<string, Buffer> {
  const files: Record<string, Buffer> = {}
  for (let at = 0; zip.readUInt32LE(at) === 0x04034b50; ) {
    const size = zip.readUInt32LE(at + 18)
    const nameLength = zip.readUInt16LE(at + 26)
    const start = at + 30 + nameLength
    files[zip.subarray(at + 30, start).toString()] = zip.subarray(start, start + size)
    at = start + size
  }
  return files
}
