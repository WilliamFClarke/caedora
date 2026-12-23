import { expect, test, type Page } from '@playwright/test'
import { FakeGitHub, openGitHubVault } from './github'
import { conceptTitle, createBrowserVault, editorBody } from './helpers'
import { PORTFOLIO_FILES } from '../tests/fixtures/portfolio'

const FILES = {
  'welcome.md': `---
type: Note
title: Field journal
description: Start here.
---

[Rock pools](/pools.md)

| Habitat | Species | Location | Observer | Count |
| --- | --- | --- | --- | --- |
| Upper shore | Common limpet | North Point | Rowan | 24 |
`,
  'pools.md': '---\ntype: Note\ntitle: Rock pools\ndescription: Survey.\n---\n\nPools.\n',
  ...PORTFOLIO_FILES,
}

const vault = () => new FakeGitHub('demo', 'atlas', FILES)
const details = (page: Page) => page.getByRole('main').getByRole('button', { name: /^Note details/ })

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('a tick by the title replaces the status bar and opens the note details', async ({ page }) => {
    await createBrowserVault(page, 'Pocket')
    await expect(page.getByRole('button', { name: 'OKF compliant' })).toBeHidden()
    await expect(details(page)).toHaveAccessibleName('Note details, saved')

    await conceptTitle(page).fill('Shore notes')
    await expect(details(page)).toHaveAccessibleName('Note details, saving')
    await expect(details(page)).toHaveAccessibleName('Note details, saved')

    await details(page).click()
    const sheet = page.getByRole('dialog', { name: 'Note details' })
    await expect(sheet.getByText('welcome.md')).toBeVisible()
    await expect(sheet.getByText(/^Saved /)).toBeVisible()
    await expect(sheet.getByText(/^\d+ words?$/)).toBeVisible()
    await expect(sheet.getByText('OKF v0.2 compliant')).toBeVisible()
  })

  test('the link map opens from the note details and a tapped concept can be opened', async ({ page }) => {
    await openGitHubVault(page, vault(), 'welcome.md')
    await details(page).click()
    await page.getByRole('button', { name: 'Open link map' }).click()
    const map = page.getByRole('img', { name: 'Concept link map' })
    await expect(map).toBeInViewport()
    await map.locator('g', { hasText: 'Rock pools' }).click()
    await page.getByRole('button', { name: 'Open concept' }).click()
    await expect(conceptTitle(page)).toHaveValue('Rock pools')
  })

  test('a wide note table scrolls inside the note and keeps words whole', async ({ page }) => {
    await openGitHubVault(page, vault(), 'welcome.md')
    const table = editorBody(page).getByRole('table')
    await expect(table).toBeVisible()
    const overflow = await table.evaluate((el) => ({
      table: el.parentElement!.scrollWidth - el.parentElement!.clientWidth,
      page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }))
    expect(overflow.table).toBeGreaterThan(0)
    expect(overflow.page).toBeLessThanOrEqual(0)
    const heading = table.getByRole('columnheader', { name: 'Location' }).getByRole('paragraph')
    expect((await heading.boundingBox())!.height).toBeLessThan(30)
  })

  test('dashboard stat cards sit two to a line and show the saved tick', async ({ page }) => {
    await openGitHubVault(page, vault(), 'isa/portfolio.md')
    const stats = page.getByTestId('dashboard-view').locator('[data-slot="dashboard-stat"]')
    await expect(stats.nth(1)).toBeVisible()
    const [first, second] = [(await stats.nth(0).boundingBox())!, (await stats.nth(1).boundingBox())!]
    expect(second.y).toBe(first.y)
    expect(second.x).toBeGreaterThan(first.x)
    await details(page).click()
    const sheet = page.getByRole('dialog', { name: 'Note details' })
    await expect(sheet.getByText('isa/portfolio.md')).toBeVisible()
    await expect(sheet.getByText(/words?$/)).toHaveCount(0)
  })

  test('settings switches sit beside a readable description', async ({ page }) => {
    await createBrowserVault(page, 'Pocket')
    await page.getByRole('button', { name: 'Toggle Sidebar' }).first().click()
    await page.getByRole('button', { name: 'Settings', exact: true }).click()
    const text = page.getByText('Automatically save and commit changes while you type.')
    await expect(text).toBeVisible()
    const textBox = (await text.boundingBox())!
    const switchBox = (await page.getByRole('switch', { name: 'Toggle auto-sync' }).boundingBox())!
    expect(textBox.width).toBeGreaterThan(200)
    expect(switchBox.x).toBeGreaterThanOrEqual(textBox.x + textBox.width)
  })
})

test('desktop keeps the status bar and auto-sync is a switch', async ({ page }) => {
  // The mobile WebKit project runs this file too, on an iPhone sized screen.
  await page.setViewportSize({ width: 1280, height: 800 })
  await createBrowserVault(page, 'Desk')
  await expect(details(page)).toBeHidden()
  await expect(page.getByRole('main').getByText('Saved', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'OKF compliant' }).click()
  await expect(page.getByText('OKF v0.2 compliant')).toBeVisible()
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  const autoSync = page.getByRole('switch', { name: 'Toggle auto-sync' })
  await expect(autoSync).toBeChecked()
  await autoSync.click()
  await expect(autoSync).not.toBeChecked()
  await expect(page.getByText('Manual sync is enabled')).toBeVisible()
})
