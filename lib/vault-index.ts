import { INDEX_FILENAME, LOG_FILENAME, isReservedPath, rebuildIndexes, type IndexEntry } from './okf'
import type { FileEntry, VaultProvider } from './types'

export const INDEX_PATH = INDEX_FILENAME
export const LOG_PATH = LOG_FILENAME
export const isLockedPath = isReservedPath

/**
 * Rebuild every hierarchical index.md required for progressive disclosure.
 * Errors are swallowed so indexing never blocks editing.
 */
export async function rebuildBundleIndexes(
  provider: VaultProvider,
  entries: FileEntry[],
  catalog?: IndexEntry[]
): Promise<void> {
  try {
    const versions = new Map(entries.map((entry) => [entry.path, entry.version]))
    await rebuildIndexes(
      {
        type: provider.type,
        writesAreCommits: provider.writesAreCommits,
        // Most indexes are already right, so let the provider check them from cache.
        readFile: (path) => provider.readFile(path, { version: versions.get(path) }),
        writeFile: (path, content) => provider.writeFile(path, content),
        listFiles: (dir) => provider.listFiles(dir),
        renamePath: (from, to) => provider.renamePath(from, to),
        deletePath: (path) => provider.deletePath(path),
        commit: (message, paths) => provider.commit(message, paths),
      },
      entries,
      catalog
    )
  } catch {
    // A malformed or temporarily unavailable concept must not block the editor.
  }
}
