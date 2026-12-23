import { expect, test } from '@playwright/test'

test('landing page renders the main product shell', async ({ page }) => {
  await page.goto('/')

  await expect(
    page.getByRole('heading', { level: 1, name: /Your knowledge,\s*open and entirely yours\./i })
  ).toBeVisible()
  await expect(page.getByRole('link', { name: /^Caedora$/ })).toBeVisible()
  const nav = page.getByRole('navigation')
  await expect(nav.getByRole('link', { name: 'Download' })).toBeVisible()
  await expect(nav.getByRole('link', { name: 'Pricing' })).toBeVisible()
})

test('start now opens the browser vault dialog', async ({ page }) => {
  await page.goto('/')

  await page.getByRole('button', { name: /Start now/i }).first().click()

  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Start a new vault' })).toBeVisible()
  await expect(page.getByLabel('Vault name')).toBeVisible()
  await expect(page.getByRole('button', { name: /Create browser vault/i })).toBeVisible()
})

test('account route renders the account settings page', async ({ page }) => {
  await page.goto('/account')

  await expect(page.getByRole('heading', { level: 1, name: 'Account settings' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 2, name: 'Profile' })).toBeVisible()

  await page.getByRole('button', { name: 'GitHub access' }).click()
  await expect(page.getByRole('heading', { level: 2, name: 'GitHub access' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Data and privacy' })).toBeVisible()
})

test('download page links to GitHub Release assets', async ({ page }) => {
  await page.goto('/download')

  await expect(page.getByRole('link', { name: /Apple Silicon/i })).toHaveAttribute(
    'href',
    'https://github.com/WilliamFClarke/caedora/releases/latest/download/Caedora-macOS-arm64.dmg'
  )
  await expect(page.getByRole('link', { name: /Windows installer/i })).toHaveAttribute(
    'href',
    'https://github.com/WilliamFClarke/caedora/releases/latest/download/Caedora-Windows-x64-Setup.exe'
  )
  await expect(page.getByRole('link', { name: /AppImage/i })).toHaveAttribute(
    'href',
    'https://github.com/WilliamFClarke/caedora/releases/latest/download/Caedora-Linux-x64.AppImage'
  )
})

test('the mobile homepage keeps the primary action in view', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 })
  await page.goto('/')
  await expect(page.getByText(/A second brain for your notes/)).toBeVisible()
  await expect(page.getByRole('button', { name: /Start now/i }).first()).toBeInViewport()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('visitors can explore the product and enlarge a screenshot with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.locator('.mascot canvas')).toBeHidden()
  await expect(page.locator('.mascot img')).toBeVisible()
  const views = page.getByRole('group', { name: 'Product views' })
  for (const label of ['Editor', 'Related', 'Dashboard', 'Link map']) {
    const button = views.getByRole('button', { name: label, exact: true })
    await button.click()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
  }
  await page.getByRole('button', { name: /Enlarge A map/ }).click()
  const preview = page.getByRole('dialog', { name: /A map of links/ })
  await expect(preview.getByRole('img')).toBeVisible()
  await expect.poll(() => preview.getByRole('img').evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(1000)
  await page.keyboard.press('Escape')
  await expect(preview).toBeHidden()
})
