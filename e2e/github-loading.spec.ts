import { expect, test } from '@playwright/test'
import { FakeGitHub, openGitHubVault, pollVault } from './github'

const NOTE = `---
type: Note
title: ISA plan
description: How the ISA is run.
---

# ISA plan

Keep VWRP above its floor.
`

test.describe('GitHub vault loading', () => {
  test('shows a spinner while the repository loads, then the note', async ({ page }) => {
    const github = new FakeGitHub('will', 'trading', { 'plan.md': NOTE })
    const release = github.hold()

    const opening = openGitHubVault(page, github, 'plan.md')

    await expect(page.getByRole('status').filter({ hasText: 'Loading your notes' })).toBeVisible({
      timeout: 15_000,
    })
    release()
    await opening
    await expect(page.getByRole('heading', { name: 'ISA plan', level: 1 })).toBeVisible({ timeout: 20_000 })
    await expect(page.getByRole('status').filter({ hasText: 'Loading your notes' })).toBeHidden()
  })
})

test('external AI setup uses the repository name without exposing credentials', async ({ page }) => {
  await openGitHubVault(page, new FakeGitHub('demo', 'research', { 'welcome.md': NOTE }), 'welcome.md')
  await page.getByRole('button', { name: 'Connect external AI' }).click()
  const dialog = page.getByRole('dialog', { name: 'Connect external AI' })
  await expect(dialog).toContainText('demo/research')
  await expect(dialog).not.toContainText('test-token')
  await expect(dialog).not.toContainText('Export OKF folder')
  await dialog.getByRole('tab', { name: 'claude.ai' }).click()
  await expect(dialog).toContainText('https://github.com/demo/research')
})

test('a new commit costs one listing and one read, not the whole vault again', async ({ page }) => {
  const files: Record<string, string> = { 'welcome.md': NOTE }
  for (let i = 0; i < 30; i++) files[`area-${i % 6}/note-${i}.md`] = NOTE.replaceAll('ISA plan', `Note ${i}`)
  const github = new FakeGitHub('will', 'trading', files)
  await openGitHubVault(page, github, 'welcome.md')
  const sidebar = page.locator('[data-sidebar="content"]')
  await expect(sidebar.getByText('ISA plan', { exact: true })).toBeVisible()
  // Caedora writes the missing index files once it has read everything.
  await expect.poll(() => github.files.has('area-5/index.md'), { timeout: 15_000 }).toBe(true)
  expect(github.requests.filter((request) => request === 'GET /git/trees/HEAD').length).toBeLessThan(5)

  // Settle on the listing that includes those index files, then commit one change.
  await pollVault(page)
  github.requests.length = 0
  github.commit('area-0/note-0.md', NOTE.replaceAll('ISA plan', 'Renamed elsewhere'))
  await pollVault(page)

  await page.keyboard.press('Control+k')
  await page.getByRole('combobox', { name: 'Search vault' }).fill('Renamed elsewhere')
  await expect(page.getByRole('option', { name: /Renamed elsewhere/ })).toBeVisible()
  const noteReads = github.requests.filter((request) => /^GET .*(blobs|note-)/.test(request))
  expect(noteReads.length).toBeLessThan(15)
  expect(github.requests.filter((request) => request.startsWith('GET /contents/area')).length).toBeLessThan(3)
})
