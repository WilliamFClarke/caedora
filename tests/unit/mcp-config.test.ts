import { expect, test } from '@playwright/test'
import { mcpConfig } from '@/lib/mcp-config'

test('MCP settings escape Windows paths and never include a token in arguments', () => {
  const path = 'C:\\My Vault\\notes'
  const local = mcpConfig({ path })
  expect(JSON.parse(local.desktop).mcpServers.caedora.args).toContain(path)
  expect(local.codex).toContain(JSON.stringify(path))
  const remote = mcpConfig({ repo: 'me/wiki' })
  expect(remote.codex).toContain('env_vars = ["GITHUB_TOKEN"]')
  for (const value of Object.values(remote)) {
    expect(value).toContain('--read-only')
    expect(value).not.toContain('--pat')
  }
})
