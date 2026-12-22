import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { conceptTitle, createBrowserVault, editorBody, sidebarConcept } from './helpers'

test('a new concept is created, edited and still there after a reload', async ({ page }) => {
  await createBrowserVault(page, 'Editing vault')

  await page.getByRole('button', { name: 'New concept' }).click()
  const dialog = page.getByRole('dialog', { name: 'New concept' })
  await dialog.getByLabel('Concept title').fill('Garden plans')
  await dialog.getByLabel('Description').fill('What to plant this spring.')
  await dialog.getByRole('button', { name: 'Create concept' }).click()
  await expect(dialog).toBeHidden()

  await expect(page).toHaveURL(/\/vault\/garden-plans\.md$/)
  await expect(conceptTitle(page)).toHaveValue('Garden plans')
  await expect(sidebarConcept(page, 'Garden plans')).toBeVisible()

  await editorBody(page).click()
  await page.keyboard.press('Control+End')
  await page.keyboard.type('Plant tomatoes near the fence.')
  await expect(page.getByRole('main').getByText('Saved', { exact: true })).toBeVisible()

  await page.reload()
  await expect(conceptTitle(page)).toHaveValue('Garden plans')
  await expect(editorBody(page)).toContainText('Plant tomatoes near the fence.')
})

test('a concept is renamed and deleted from the sidebar', async ({ page }) => {
  await createBrowserVault(page, 'Tidy vault')

  await page.getByRole('button', { name: 'New concept' }).click()
  const dialog = page.getByRole('dialog', { name: 'New concept' })
  await dialog.getByLabel('Concept title').fill('Scratch')
  await dialog.getByRole('button', { name: 'Create concept' }).click()
  await expect(page).toHaveURL(/\/vault\/scratch\.md$/)

  await sidebarConcept(page, 'Scratch').click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Rename' }).click()
  const renameInput = page.getByRole('listitem').getByRole('textbox')
  await expect(renameInput).toBeFocused()
  await renameInput.fill('Kept notes')
  await renameInput.press('Enter')
  await expect(page).toHaveURL(/\/vault\/kept-notes\.md$/)

  await sidebarConcept(page, 'Scratch').click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  await expect(sidebarConcept(page, 'Scratch')).toBeHidden()
  await expect(page).toHaveURL(/\/vault$/)

  await page.reload()
  await expect(sidebarConcept(page, 'Welcome to Caedora').first()).toBeVisible()
  await expect(sidebarConcept(page, 'Scratch')).toBeHidden()
})

test('a concept link in the editor opens the linked concept in the vault', async ({ page }) => {
  await createBrowserVault(page, 'Links vault')

  await editorBody(page).getByRole('link', { name: 'Home Base' }).click()
  await expect(page).toHaveURL(/\/vault\/personal\/home-base\.md$/)
  await expect(conceptTitle(page)).toHaveValue('Home Base')
})

test('Ctrl+K searches note content and opens the matching concept', async ({ page }) => {
  await createBrowserVault(page, 'Search vault')

  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog', { name: 'Search vault' })
  await expect(dialog).toBeVisible()

  // "portable" only appears in the body of the welcome concept.
  await dialog.getByRole('combobox', { name: 'Search vault' }).fill('portable')
  const result = dialog.getByRole('option', { name: /Welcome to Caedora/ })
  await expect(result).toBeVisible()
  await expect(result.locator('mark')).toHaveText(['portable'])

  await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden()
  await expect(page).toHaveURL(/\/vault\/welcome\.md$/)
})

test('browser vault exports as a zipped OKF folder', async ({ page }) => {
  await createBrowserVault(page, 'Export vault')

  await page.getByRole('button', { name: 'Switch vault' }).click()
  await page.getByRole('menuitem', { name: 'Manage vaults' }).click()
  await page.getByRole('button', { name: 'Options for Export vault' }).click()

  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('menuitem', { name: 'Export OKF folder' }).click()
  const download = await downloadPromise

  expect(download.suggestedFilename()).toBe('export-vault.zip')
  const zip = await readFile(await download.path())
  const listing = zip.toString('latin1')
  expect(zip.readUInt32LE(0)).toBe(0x04034b50)
  expect(listing).toContain('export-vault/index.md')
  expect(listing).toContain('export-vault/welcome.md')
  expect(listing).toContain('okf_version')
})

test('review filters narrow the vault and reset on reopening', async ({ page }) => {
  await createBrowserVault(page, 'Review vault')
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog', { name: 'Search vault' })
  await expect(dialog.getByText('Recently updated')).toBeVisible()
  await page.setViewportSize({ width: 375, height: 740 })
  await dialog.getByRole('button', { name: 'Related' }).click()
  await expect(dialog.getByRole('option', { name: /Home Base/ })).toContainText('Linked both ways')
  const title = dialog.getByText('Home Base', { exact: true })
  await expect(title).toBeVisible()
  expect(await title.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
  await expect(dialog.getByRole('option', { name: /Welcome to Caedora/ })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Overdue' }).click()
  await expect(dialog.getByText('No notes are past their review date.')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Control+k')
  await expect(dialog.getByRole('option', { name: /Welcome to Caedora/ })).toBeVisible()
})

test('an embedded image survives a reload', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  await createBrowserVault(page, 'Image vault')
  await editorBody(page).click()
  await page.keyboard.press('Control+End')
  await page.getByRole('button', { name: 'Insert image' }).click()
  await page.getByText('Choose an image or enter a URL').click()
  await page.getByLabel(/Choose a file or drop it here/).setInputFiles({
    name: 'pixel.png', mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'),
  })
  const image = editorBody(page).getByRole('img', { name: 'pixel.png' })
  await expect(image).toBeAttached()
  await expect(page.getByRole('main').getByText('Saved', { exact: true })).toBeVisible()
  await page.reload()
  await expect(image).toHaveAttribute('src', /^data:image\/png;base64,/)
  await expect(image).toHaveJSProperty('naturalWidth', 1)
})

test('external AI explains browser snapshots and supplies read-only client settings', async ({ page }) => {
  await createBrowserVault(page, 'AI setup')
  await page.getByRole('button', { name: 'Connect external AI' }).click()
  const dialog = page.getByRole('dialog', { name: 'Connect external AI' })
  await expect(dialog.getByText('Export OKF folder')).toBeVisible()
  await expect(dialog.getByText(/mcp_servers.caedora/)).toContainText('--read-only')
  await dialog.getByRole('tab', { name: 'Claude Code' }).click()
  await expect(dialog.getByText(/"mcpServers"/)).toContainText('--bundle')
  await expect(dialog).not.toContainText('undefined')
  await expect(dialog).not.toContainText('--pat')
  await dialog.getByText('Use a local MCP build').click()
  await dialog.getByLabel(/Path to the built/).fill('/local/dist/cli.js')
  await expect(dialog.getByText(/"mcpServers"/)).toContainText('/local/dist/cli.js')
  await dialog.getByRole('tab', { name: 'Codex' }).click()
  await expect(dialog.getByText(/mcp_servers.caedora/)).toContainText('command = "node"')
})

test('the sidebar separates vault search from filtering the note tree', async ({ page }) => {
  await createBrowserVault(page, 'Quick access')
  await expect(editorBody(page).getByRole('heading', { name: 'Find your way back' })).toBeVisible()
  const filter = page.getByRole('button', { name: 'Filter sidebar' })
  await filter.click()
  await page.getByRole('searchbox', { name: 'Filter notes in sidebar' }).fill('no-match-123')
  await expect(sidebarConcept(page, 'Home Base')).toHaveCount(0)
  await filter.click()
  await expect(sidebarConcept(page, 'Home Base')).toBeVisible()
  await page.getByRole('button', { name: 'Search vault', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Search vault' })
  await dialog.getByRole('option', { name: /Home Base/ }).click()
  await expect(conceptTitle(page)).toHaveValue('Home Base')
})
