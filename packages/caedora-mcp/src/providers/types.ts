/**
 * Trimmed VaultProvider interface for the MCP server. Mirrors
 * `lib/types.ts` in the web app but only declares the subset the MCP
 * actually needs (no diff/log helpers).
 */

export interface FileEntry {
  path: string
  name: string
  type: 'file' | 'dir'
  size?: number
  lastModified?: number
}

export interface VaultProvider {
  readonly type: string
  readonly writesAreCommits: boolean

  readFile(path: string): Promise<string>
  writeFile(path: string, content: string): Promise<void>
  listFiles(dir?: string): Promise<FileEntry[]>
  renamePath(from: string, to: string): Promise<void>
  deletePath(path: string): Promise<void>
  commit(message: string, paths: string[]): Promise<string>

  /**
   * Runs `work` against one consistent view of the vault and lands everything
   * it wrote as a single commit. The commit takes its message from the first
   * `commit()` call `work` makes. On GitHub `work` runs again on the newer
   * version when someone else commits first, so it must be safe to repeat.
   */
  transact?<T>(work: (vault: VaultProvider) => Promise<T>, options?: TransactOptions): Promise<T>
}

export interface TransactOptions {
  /** OKF actor making the change, recorded as a Generated-By trailer. */
  generatedBy?: string
}

/** Runs `work` as one change where the provider supports it, or directly where it does not. */
export function transact<T>(
  provider: VaultProvider,
  work: (vault: VaultProvider) => Promise<T>,
  options?: TransactOptions
): Promise<T> {
  return provider.transact ? provider.transact(work, options) : work(provider)
}

/** Commits made for an assistant are authored as caedora-mcp, so history shows who wrote what. */
export const COMMIT_AUTHOR = { name: 'caedora-mcp', email: 'mcp@caedora' }

export function commitMessage(message: string, { generatedBy }: TransactOptions = {}): string {
  const actor = generatedBy?.replace(/\s+/g, ' ').trim()
  return actor ? `${message}\n\nGenerated-By: ${actor}` : message
}

/** Reads many files, a few at a time, keeping their order. Unreadable files become null. */
export async function readFiles(
  provider: Pick<VaultProvider, 'readFile'>,
  paths: string[]
): Promise<Array<string | null>> {
  const out = new Array<string | null>(paths.length).fill(null)
  let next = 0
  async function worker() {
    while (next < paths.length) {
      const index = next++
      out[index] = await provider.readFile(paths[index]).catch(() => null)
    }
  }
  await Promise.all(Array.from({ length: Math.min(8, paths.length) }, worker))
  return out
}

/** Walks a provider and returns every file/dir underneath root. */
export async function listFilesRecursive(provider: VaultProvider): Promise<FileEntry[]> {
  const out: FileEntry[] = []
  const queue: string[] = ['']
  while (queue.length) {
    const dir = queue.shift()!
    const entries = await provider.listFiles(dir)
    for (const e of entries) {
      out.push(e)
      if (e.type === 'dir') queue.push(e.path)
    }
  }
  return out
}
