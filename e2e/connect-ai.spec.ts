import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { FakeGitHub, openGitHubVault } from './github'
import { createBrowserVault, sidebarConcept } from './helpers'

const NOTE = '---\ntype: Note\ntitle: Welcome\n---\n\nHello.\n'
const MINE = '---\ntype: Agent Instructions\ntitle: House rules\n---\n\nNever edit the ledger.\n'

async function openDialog(page: Page) {
  await page.getByRole('button', { name: 'Connect external AI' }).click()
  const dialog = page.getByRole('dialog', { name: 'Connect external AI' })
  await expect(dialog).toBeVisible()
  return dialog
}

test('a browser vault explains the export step and gives settings for both assistants', async ({ page }) => {
  await createBrowserVault(page, 'AI setup')
  const dialog = await openDialog(page)
  await expect(dialog.getByText('Export OKF folder')).toBeVisible()
  await expect(dialog.getByRole('region', { name: 'Claude on the web and phone' })).toHaveCount(0)

  await dialog.getByText('Claude Code', { exact: true }).click()
  await expect(dialog.getByText(/"mcpServers"/)).toContainText('--read-only')
  await dialog.getByRole('tab', { name: 'ChatGPT' }).click()
  const codex = dialog.getByText(/mcp_servers.caedora/)
  await expect(codex).toContainText('--bundle')
  await expect(codex).toContainText('--read-only')
  await dialog.getByRole('checkbox', { name: /change notes/ }).check()
  await expect(codex).not.toContainText('--read-only')

  await dialog.getByText('Use a local MCP build').click()
  await dialog.getByLabel(/Path to the built/).fill('/local/dist/cli.js')
  await expect(codex).toContainText('command = "node"')
})

test('a GitHub vault names the repository, links the right token and never shows the stored one', async ({ page }) => {
  await openGitHubVault(page, new FakeGitHub('demo', 'research', { 'welcome.md': NOTE }), 'welcome.md')
  const dialog = await openDialog(page)
  const desktop = dialog.getByRole('region', { name: 'Claude on your computer' })
  await expect(desktop).toContainText('demo/research')
  const token = desktop.getByRole('link', { name: 'Create a GitHub token' })
  await expect(token).toHaveAttribute('href', /contents=read/)
  await dialog.getByRole('checkbox', { name: /change notes/ }).check()
  await expect(token).toHaveAttribute('href', /contents=write/)
  await expect(dialog.getByRole('region', { name: 'Claude on the web and phone' })).toContainText('Add from GitHub')

  await dialog.getByRole('tab', { name: 'ChatGPT' }).click()
  await expect(dialog.getByRole('region', { name: 'ChatGPT on the web and phone' })).toBeVisible()
  await expect(dialog.getByRole('region', { name: 'Teach ChatGPT how the vault works' })).toContainText('GitHub repository demo/research')
  await expect(dialog).not.toContainText('test-token')
  await expect(dialog).not.toContainText('Export OKF folder')
})

test('the skill and the Claude extension download as zips', async ({ page, request }) => {
  await createBrowserVault(page, 'Downloads')
  const dialog = await openDialog(page)
  const started = page.waitForEvent('download')
  await dialog.getByRole('button', { name: 'Download the skill' }).click()
  const download = await started
  expect(download.suggestedFilename()).toBe('caedora-vault.zip')
  const skill = await readFile(await download.path())
  expect(skill.subarray(0, 2).toString()).toBe('PK')
  // Claude only accepts a skill whose folder has the skill's own name.
  expect(skill.toString()).toContain('caedora-vault/SKILL.md---\nname: caedora-vault\n')

  const href = await dialog.getByRole('link', { name: 'Download the Claude extension' }).getAttribute('href')
  const extension = await request.get(href!)
  expect(extension.ok()).toBe(true)
  expect((await extension.body()).subarray(0, 2).toString()).toBe('PK')
})

test('the ChatGPT instructions can be copied', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await createBrowserVault(page, 'Copying')
  const dialog = await openDialog(page)
  await dialog.getByRole('tab', { name: 'ChatGPT' }).click()
  await dialog.getByRole('button', { name: 'Copy Project instructions' }).click()
  await expect(dialog.getByText('Copied')).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('Never add a second row with the same key.')
})

test('adding the rules shows the change, keeps what the owner wrote and makes one commit', async ({ page }) => {
  const github = new FakeGitHub('demo', 'research', { 'welcome.md': NOTE, 'AGENTS.md': MINE })
  await openGitHubVault(page, github, 'welcome.md')
  const dialog = await openDialog(page)
  await dialog.getByRole('tab', { name: 'This vault' }).click()
  await expect(dialog.getByRole('region', { name: 'Changes to AGENTS.md' })).toContainText('## Datasets')
  expect(github.commits).toHaveLength(0)

  await dialog.getByRole('button', { name: 'Update AGENTS.md' }).click()
  await expect(dialog.getByText('AGENTS.md is up to date.')).toBeVisible()
  expect(github.commits.filter((commit) => commit.path === 'AGENTS.md')).toHaveLength(1)
  expect(github.read('AGENTS.md')).toContain('Never edit the ledger.')

  const check = dialog.getByRole('link', { name: 'Review and commit on GitHub' })
  await expect(check).toHaveAttribute('href', /^https:\/\/github\.com\/demo\/research\/new\/main\?filename=.*caedora\.yml/)
})

test('a new vault already has the rules, in a note its owner can edit', async ({ page }) => {
  await createBrowserVault(page, 'Fresh')
  await expect(sidebarConcept(page, 'Agent instructions')).toBeVisible()
  const dialog = await openDialog(page)
  await dialog.getByRole('tab', { name: 'This vault' }).click()
  await expect(dialog.getByText('AGENTS.md is up to date.')).toBeVisible()
})
