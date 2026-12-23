import { expect, test, type Locator, type Page } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import sharp from 'sharp'
import { FakeGitHub, openGitHubVault } from '../e2e/github'
import { FITNESS_PLANNER_FILES } from '../lib/templates/fitness-planner'
import { fragment } from '../components/landing/mascot-shader'

function note(title: string, tags: string[], body: string, description = '') {
  return ['---', 'type: Note', 'title: ' + title, 'tags: [' + tags.join(', ') + ']',
    'description: ' + description, '---', '', body].join('\n')
}

const files = {
    'welcome.md': note('Field journal', ['journal'], '[Tide pools](/tide-pools.md)'),
    'tide-pools.md': note('Life between tides', ['coast', 'fieldwork', 'ecology'], `## A morning on the reef

At low tide, the rocks below [North Point](/north-point.md) become a chain of tiny islands. Each pool holds a different piece of the sea.

> The shallowest pools changed colour first. By noon they were almost gold.

## Notes from the transect

| Habitat | Species | Count |
| --- | --- | --- |
| Upper shore | Common limpet | 24 |
| Rock pools | Beadlet anemone | 16 |
| Kelp bed | Painted topshell | 8 |

Compare the [species survey](/species.md) with last spring’s [water temperatures](/temperature.md).`,
      'Observations from the spring survey at North Point.'),
    'north-point.md': note('North Point', ['coast'], '[Life between tides](/tide-pools.md)'),
    'species.md': note('Species survey', ['ecology'], '[Kelp forests](/kelp.md)'),
    'temperature.md': note('Water temperatures', ['fieldwork'], '[Sampling sites](/sampling.md)'),
    'kelp.md': note('Kelp forests', ['ecology'], '[North Point](/north-point.md)'),
    'sampling.md': note('Sampling sites', ['fieldwork'], '[North Point](/north-point.md)'),
    'seagrass.md': note('Seagrass meadows', ['coast'], '[Species survey](/species.md)'),
    'maps.md': note('Coastal atlas', ['coast'], '[Sampling sites](/sampling.md)'),
}

// The app shell on a phone is the viewport below; the landing page shows it at 390 px or so.
const PHONE = { width: 390, height: 580 }

async function save(target: Page | Locator, name: string) {
  const page = 'goto' in target ? target : target.page()
  await page.evaluate(() => document.fonts.ready)
  await page.mouse.move(0, 0)
  let frame = await target.screenshot({ animations: 'disabled', caret: 'hide' })
  if (target !== page) {
    // Trim the dialog's hairline edge, where the dimmed page behind it shows through.
    const { width, height } = await sharp(frame).metadata()
    frame = await sharp(frame).extract({ left: 4, top: 4, width: width - 8, height: height - 8 }).png().toBuffer()
  }
  await mkdir('public/landing', { recursive: true })
  await sharp(frame).webp({ quality: 88, smartSubsample: true }).toFile('public/landing/' + name + '.webp')
}

async function openDashboard(page: Page) {
  await openGitHubVault(page, new FakeGitHub('demo', 'fitness',
    Object.fromEntries(FITNESS_PLANNER_FILES.map(({ path, content }) => [path, content]))), 'fitness/dashboard.md')
  const dashboard = page.getByTestId('dashboard-view')
  await expect(dashboard.getByText('Strength, best lift (kg)', { exact: true }).first()).toBeVisible()
  await expect(dashboard.locator('.recharts-line-curve').first()).toHaveAttribute('d', /L|C/)
  await page.waitForFunction(() => Array.from(document.querySelectorAll('.recharts-line-curve'))
    .every(path => !path.getAttribute('stroke-dasharray') || path.getAttribute('stroke-dasharray')?.endsWith(' 0px')))
}

for (const colorScheme of ['light', 'dark'] as const) {
  const theme = colorScheme === 'dark' ? '-dark' : ''

  test(`desktop captures, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    await openGitHubVault(page, new FakeGitHub('demo', 'atlas', files), 'tide-pools.md')
    await expect(page.getByRole('heading', { name: 'A morning on the reef' })).toBeVisible()
    await expect(page.getByText('Species survey', { exact: true }).first()).toBeVisible()
    await save(page, 'editor' + theme)
    await page.getByRole('button', { name: 'Search vault', exact: true }).click()
    await page.getByRole('button', { name: 'Related', exact: true }).click()
    await expect(page.getByRole('option', { name: /North Point/ })).toBeVisible()
    await save(page, 'search' + theme)
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Open concept link map' }).click()
    await expect(page.getByRole('img', { name: 'Concept link map' })).toBeVisible()
    const handle = page.getByRole('separator', { name: 'Resize link map' })
    await handle.hover()
    const box = await handle.boundingBox()
    if (!box) throw new Error('Link map resize handle missing')
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 2, 165)
    await page.mouse.up()
    await expect.poll(async () => (await handle.boundingBox())?.y).toBeLessThan(215)
    await save(page, 'graph' + theme)
    await page.getByRole('button', { name: 'Close link map' }).click()
    await page.getByRole('button', { name: 'Templates', exact: true }).first().click()
    await expect(page.getByRole('button', { name: /Import / }).first()).toBeVisible()
    await save(page.getByRole('dialog'), 'templates' + theme)
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Connect external AI' }).click()
    await expect(page.getByRole('tab', { name: 'ChatGPT' })).toBeVisible()
    await save(page.getByRole('dialog'), 'assistant' + theme)
    await openDashboard(page)
    await save(page, 'dashboard' + theme)
  })

  test.describe('phone', () => {
    test.use({ viewport: PHONE, hasTouch: true, isMobile: true })
    test(`phone captures, ${colorScheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme })
      await openGitHubVault(page, new FakeGitHub('demo', 'atlas', files), 'tide-pools.md')
      await expect(page.getByRole('heading', { name: 'A morning on the reef' })).toBeVisible()
      await save(page, 'editor-phone' + theme)
      await page.getByRole('button', { name: 'Toggle Sidebar' }).first().click()
      await page.getByRole('button', { name: 'Search vault', exact: true }).click()
      await page.getByRole('dialog').last().getByRole('button', { name: 'Related' }).click()
      await expect(page.getByRole('option', { name: /North Point/ })).toBeVisible()
      await save(page, 'search-phone' + theme)
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')
      await page.getByRole('button', { name: /^Note details/ }).click()
      await page.getByRole('button', { name: 'Open link map' }).click()
      await expect(page.getByRole('img', { name: 'Concept link map' })).toBeVisible()
      await save(page, 'graph-phone' + theme)
      await page.getByRole('button', { name: 'Close link map' }).click()
      await page.getByRole('button', { name: 'Toggle Sidebar' }).first().click()
      await page.getByRole('button', { name: 'Templates', exact: true }).first().click()
      await expect(page.getByRole('button', { name: /Import / }).first()).toBeVisible()
      await save(page.getByRole('dialog').last(), 'templates-phone' + theme)
      await openDashboard(page)
      await save(page, 'dashboard-phone' + theme)
    })
  })
}

test('logo and social card', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => document.fonts.ready)
  // Drawn four times too large, then scaled down, so every edge is smooth.
  const drawn = await page.evaluate(({ fragment, size }) => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true })!
    const program = gl.createProgram()
    const vertex = `#version 300 es
      void main() {
        vec2 xy = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
        gl_Position = vec4(xy, 0., 1.);
      }`
    for (const [kind, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(kind)!
      gl.shaderSource(shader, code)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'link failed')
    gl.useProgram(program)
    gl.uniform1f(gl.getUniformLocation(program, 'size'), size)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    return canvas.toDataURL('image/png')
  }, { fragment, size: 2048 })
  const logo = await sharp(Buffer.from(drawn.split(',')[1], 'base64')).resize(512, 512).png().toBuffer()
  await sharp(logo).toFile('public/caedora-logo.png')

  await page.setViewportSize({ width: 1200, height: 630 })
  await page.evaluate((src) => {
    document.body.innerHTML = `
      <div style="position:fixed;inset:0;display:flex;align-items:center;gap:56px;padding:0 84px;color:#101a2a;
        background:radial-gradient(circle at 22% 46%,#cfe2ff,transparent 46%),linear-gradient(120deg,#f4f8ff,#ffffff)">
        <img alt="" src="${src}" width="372" height="372" style="flex:none;filter:drop-shadow(0 26px 34px #1c4d9038)">
        <div>
          <p style="font-size:34px;font-weight:600;letter-spacing:-.03em;color:#1556b4">Caedora</p>
          <p style="margin-top:18px;font-size:74px;line-height:1.03;font-weight:600;letter-spacing:-.05em">Your knowledge, open and entirely yours.</p>
          <p style="margin-top:26px;font-size:27px;color:#586577">Notes in Markdown, kept where you choose.</p>
        </div>
      </div>`
  }, 'data:image/png;base64,' + logo.toString('base64'))
  await expect.poll(() => page.locator('img').evaluate(image => (image as HTMLImageElement).complete)).toBe(true)
  const card = await page.screenshot({ scale: 'css' })
  await sharp(card).png({ palette: true, quality: 90 }).toFile('app/opengraph-image.png')
})
