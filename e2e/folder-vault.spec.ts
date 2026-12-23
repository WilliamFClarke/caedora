import { expect, test } from '@playwright/test'
import { conceptTitle, editorBody } from './helpers'

test('a folder vault opens, saves to disk and commits to its own git repository', async ({ page }) => {
  await page.goto('/')
  // The origin's private file system gives a real directory handle without the
  // native picker, which a test cannot drive.
  await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory()
    const handle = await root.getDirectoryHandle('notes', { create: true })
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open('caedora', 4)
      // The page can be ready before the app has created its database.
      open.onupgradeneeded = () => {
        for (const store of ['vault-state', 'pinned', 'vaults', 'vault-meta', 'app-settings']) {
          if (!open.result.objectStoreNames.contains(store)) open.result.createObjectStore(store)
        }
      }
      open.onsuccess = () => resolve(open.result)
      open.onerror = () => reject(open.error)
    })
    const tx = db.transaction(['vaults', 'vault-meta', 'app-settings'], 'readwrite')
    tx.objectStore('vaults').put(
      { type: 'local', directoryHandle: handle, lastOpenedAt: Date.now() },
      'local:notes'
    )
    tx.objectStore('vault-meta').put('local:notes', 'activeVaultId')
    tx.objectStore('app-settings').put({ syncIntervalMs: 1_000 }, 'current')
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  })

  await page.goto('/vault')
  await expect(conceptTitle(page)).toHaveValue('Welcome to Caedora', { timeout: 30_000 })

  await editorBody(page).getByText('write down one thing you want to remember').click()
  await page.keyboard.press('End')
  await page.keyboard.type(' Kept on disk.')

  const read = (path: string) =>
    page.evaluate(async (path) => {
      const parts = path.split('/')
      const name = parts.pop()!
      try {
        let dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('notes')
        for (const part of parts) dir = await dir.getDirectoryHandle(part)
        return await (await (await dir.getFileHandle(name)).getFile()).text()
      } catch {
        return ''
      }
    }, path)

  await expect.poll(() => read('welcome.md')).toContain('Kept on disk.')
  await expect.poll(async () => {
    const branch = (await read('.git/HEAD')).replace('ref: ', '').trim()
    return read(`.git/${branch}`)
  }).toMatch(/^[0-9a-f]{40}/)
})
