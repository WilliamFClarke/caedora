/**
 * The IndexedDB tables behind browser vaults. Kept apart from the provider,
 * which needs the OKF validator, so listing vaults stays cheap to load.
 */
import { openDB, type IDBPDatabase } from 'idb'

const DB_NAME = 'caedora-browser-bundles'
const DB_VERSION = 2
export const BUNDLES_STORE = 'bundles'
export const FILES_STORE = 'files'
export const COMMITS_STORE = 'commits'

export interface BrowserBundleRecord {
  bundleId: string
  name: string
  updatedAt: number
}

export interface BrowserFileRecord {
  key: string
  bundleId: string
  path: string
  content: string
  size: number
  lastModified: number
}

export interface BrowserCommitRecord {
  key: string
  bundleId: string
  oid: string
  message: string
  paths: string[]
  timestamp: number
}

export async function listBrowserBundles(): Promise<BrowserBundleRecord[]> {
  const db = await openBrowserBundleDB()
  const saved = (await db.getAll(BUNDLES_STORE) as BrowserBundleRecord[])
    .filter((bundle) => bundle.bundleId)
  const byId = new Map(saved.map((bundle) => [bundle.bundleId, bundle]))

  const files = await db.getAll(FILES_STORE) as BrowserFileRecord[]
  for (const file of files) {
    if (byId.has(file.bundleId)) continue
    byId.set(file.bundleId, {
      bundleId: file.bundleId,
      name: `Recovered browser vault ${file.bundleId.slice(0, 8)}`,
      updatedAt: file.lastModified,
    })
  }

  return [...byId.values()].sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function deleteBrowserBundle(bundleId: string): Promise<void> {
  const db = await openBrowserBundleDB()
  await db.delete(BUNDLES_STORE, bundleId)

  const files = await db.getAll(FILES_STORE) as BrowserFileRecord[]
  const fileTx = db.transaction(FILES_STORE, 'readwrite')
  for (const file of files) {
    if (file.bundleId === bundleId) await fileTx.store.delete(file.key)
  }
  await fileTx.done

  const commits = await db.getAll(COMMITS_STORE) as BrowserCommitRecord[]
  const commitTx = db.transaction(COMMITS_STORE, 'readwrite')
  for (const commit of commits) {
    if (commit.bundleId === bundleId) await commitTx.store.delete(commit.key)
  }
  await commitTx.done
}

export async function openBrowserBundleDB(): Promise<IDBPDatabase> {
  return openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(BUNDLES_STORE)) {
        db.createObjectStore(BUNDLES_STORE, { keyPath: 'bundleId' })
      }
      if (!db.objectStoreNames.contains(FILES_STORE)) {
        db.createObjectStore(FILES_STORE, { keyPath: 'key' })
      }
      if (!db.objectStoreNames.contains(COMMITS_STORE)) {
        db.createObjectStore(COMMITS_STORE, { keyPath: 'key' })
      }
    },
  })
}
