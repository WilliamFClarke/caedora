import { expect, test } from '@playwright/test'
import sharp from 'sharp'
import { FakeGitHub, openGitHubVault } from '../e2e/github'
import { PORTFOLIO_FILES } from '../tests/fixtures/portfolio'

function note(title: string, tags: string[], body: string, description = '') {
  return ['---', 'type: Note', 'title: ' + title, 'tags: [' + tags.join(', ') + ']',
    'description: ' + description, '---', '', body].join('\n')
}

test('capture a fictional research vault', async ({ page }) => {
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
  const save = async (name: string) => {
    await page.evaluate(() => document.fonts.ready)
    await page.mouse.move(0, 0)
    const frame = await page.screenshot({ animations: 'disabled', caret: 'hide' })
    await sharp(frame).webp({ quality: 92, smartSubsample: true }).toFile('public/landing/' + name + '.webp')
  }
  await openGitHubVault(page, new FakeGitHub('demo', 'atlas', files), 'tide-pools.md')
  await expect(page.getByRole('heading', { name: 'A morning on the reef' })).toBeVisible()
  await expect(page.getByText('Species survey', { exact: true }).first()).toBeVisible()
  await save('editor')
  await page.getByRole('button', { name: 'Search vault', exact: true }).click()
  await page.getByRole('button', { name: 'Related', exact: true }).click()
  await expect(page.getByRole('option', { name: /North Point/ })).toBeVisible()
  await save('search')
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
  await save('graph')
  await page.getByRole('button', { name: 'Close link map' }).click()
  await page.getByRole('button', { name: 'Templates', exact: true }).first().click()
  await expect(page.getByRole('button', { name: /Import / }).first()).toBeVisible()
  await save('templates')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Connect external AI' }).click()
  await expect(page.getByRole('tab', { name: 'ChatGPT' })).toBeVisible()
  await save('assistant')
  await page.emulateMedia({ colorScheme: 'dark' })
  await openGitHubVault(page, new FakeGitHub('demo', 'fund', {
    'welcome.md': files['welcome.md'], ...PORTFOLIO_FILES,
  }), 'isa/portfolio.md')
  await expect(page.getByTestId('dashboard-view').getByText('Change this month').first()).toBeVisible()
  await expect(page.getByText('Value against paid in').first()).toBeVisible()
  await expect(page.locator('.recharts-line-curve').first()).toHaveAttribute('d', /L|C/)
  await page.waitForFunction(() => Array.from(document.querySelectorAll('.recharts-line-curve'))
    .every(path => !path.getAttribute('stroke-dasharray') || path.getAttribute('stroke-dasharray')?.endsWith(' 0px')))
  await save('dashboard')
})
