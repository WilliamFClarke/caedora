import { expect, test } from '@playwright/test'
import sharp from 'sharp'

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

test('the homepage arrives as finished HTML before any script runs', async ({ browser, baseURL }) => {
  const page = await (await browser.newContext({ baseURL, javaScriptEnabled: false })).newPage()
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: /Your knowledge/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /Start now/i }).first()).toBeVisible()
  await expect(page.getByRole('heading', { name: 'You decide where it lives.' })).toBeVisible()
  await page.context().close()
})

test('the desktop app gets its launcher instead of the product page', async ({ page }) => {
  await page.addInitScript(() => {
    Object.assign(window, { caedoraDesktop: { isDesktop: true, platform: 'linux', window: { setTransparency: async () => {} } } })
  })
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Open existing vault' })).toBeVisible()
  await expect(page.getByRole('heading', { name: /Your knowledge/ })).toBeHidden()
})

test('phone visitors can move around the homepage from the menu', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Privacy' }).click()
  await expect(page).toHaveURL(/#privacy$/)
  await expect(page.getByRole('heading', { name: 'You decide where it lives.' })).toBeInViewport()
  await expect(page.getByRole('menu')).toBeHidden()
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Download' }).click()
  await expect(page.getByRole('heading', { level: 1, name: /Get Caedora for/ })).toBeVisible()
})

test('product screenshots follow the theme and the screen size', async ({ page }) => {
  const shown = () => page.getByRole('button', { name: /Enlarge A map/ }).getByRole('img')
    .evaluate(image => decodeURIComponent((image as HTMLImageElement).currentSrc))
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  await page.getByRole('button', { name: /Enlarge A map/ }).scrollIntoViewIfNeeded()
  await expect.poll(shown).toContain('/landing/graph.webp')
  await page.getByRole('button', { name: 'Toggle theme' }).click()
  await page.getByRole('button', { name: 'Toggle theme' }).click()
  await expect.poll(shown).toContain('/landing/graph-dark.webp')
  await page.setViewportSize({ width: 375, height: 740 })
  await expect.poll(shown).toContain('/landing/graph-phone-dark.webp')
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

for (const colorScheme of ['light', 'dark'] as const) {
  test(`the glow behind the product tour fades out smoothly on an ultrawide screen, ${colorScheme}`, async ({ page }) => {
    await page.setViewportSize({ width: 3440, height: 1300 })
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await page.goto('/')
    const frame = page.getByRole('button', { name: /Enlarge A map/ })
    await frame.scrollIntoViewIfNeeded()
    const box = (await frame.boundingBox())!
    // A band from the edge of the window to just short of the screenshot, averaged down
    // each column so that the browser's gradient dithering does not count as a step.
    const height = 40
    const band = await page.screenshot({
      clip: { x: 0, y: Math.round(box.y + box.height / 2), width: Math.floor(box.x) - 40, height },
    })
    const { data, info } = await sharp(band).greyscale().raw().toBuffer({ resolveWithObject: true })
    const columns = Array.from({ length: info.width }, (_, x) => {
      let sum = 0
      for (let y = 0; y < height; y++) sum += data[(y * info.width + x) * info.channels]
      return sum / height
    })
    const step = Math.max(...columns.slice(1).map((value, x) => Math.abs(value - columns[x])))
    // About 1.5 when it fades out, more than 11 when the glow is cut off.
    expect(step).toBeLessThan(4)
  })
}
