import { promises as fs } from 'node:fs'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { COMMIT_AUTHOR, commitMessage, type FileEntry, type TransactOptions, type VaultProvider } from './types.js'

const execFileAsync = promisify(execFile)

/**
 * Node-based VaultProvider that reads and writes an on-disk vault folder.
 * Commits are performed by shelling out to `git` — small, stateless, and
 * avoids pulling in isomorphic-git for Node where real git is already
 * installed.
 *
 * If the folder isn't a git repo, writes still succeed; commits become no-ops
 * so the MCP works on folders the user hasn't
 * initialised yet.
 */
export class LocalNodeProvider implements VaultProvider {
  readonly type = 'local' as const
  readonly writesAreCommits = false

  constructor(private readonly root: string) {}

  private async abs(rel: string, allowRoot = false): Promise<string> {
    if (path.isAbsolute(rel) || (!rel && !allowRoot)) throw new Error('Expected a relative vault path.')
    let current = path.resolve(this.root)
    if (!rel) return current
    for (const part of rel.split(/[\\/]/)) {
      if (!part || part === '.' || part === '..' || part.toLowerCase() === '.git' || part.includes(':')) {
        throw new Error('Invalid vault path: ' + rel)
      }
      current = path.join(current, part)
      const stat = await fs.lstat(current).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT') throw error
        return null
      })
      if (stat?.isSymbolicLink()) throw new Error('Vault links are not supported: ' + rel)
    }
    return current
  }

  async readFile(rel: string): Promise<string> {
    return fs.readFile(await this.abs(rel), 'utf8')
  }

  async writeFile(rel: string, content: string): Promise<void> {
    const full = await this.abs(rel)
    await fs.mkdir(path.dirname(full), { recursive: true })
    await fs.writeFile(full, content, 'utf8')
  }

  async listFiles(rel = ''): Promise<FileEntry[]> {
    const dirAbs = await this.abs(rel, true)
    let entries: Array<{ name: string; isDirectory: () => boolean; isFile: () => boolean }>
    try {
      entries = await fs.readdir(dirAbs, { withFileTypes: true })
    } catch (e: unknown) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return []
      throw e
    }
    const out: FileEntry[] = []
    for (const dirent of entries) {
      if (dirent.name === '.git') continue
      const p = rel ? `${rel}/${dirent.name}` : dirent.name
      if (dirent.isDirectory()) {
        out.push({ path: p, name: dirent.name, type: 'dir' })
      } else if (dirent.isFile()) {
        const stat = await fs.stat(path.join(dirAbs, dirent.name))
        out.push({
          path: p,
          name: dirent.name,
          type: 'file',
          size: stat.size,
          lastModified: stat.mtimeMs,
        })
      }
    }
    return out
  }

  async renamePath(from: string, to: string): Promise<void> {
    const fromAbs = await this.abs(from)
    const toAbs = await this.abs(to)
    await fs.mkdir(path.dirname(toAbs), { recursive: true })
    if (!(await fs.stat(fromAbs)).isFile()) throw new Error('Only files can be moved.')
    await fs.rename(fromAbs, toAbs)
  }

  async deletePath(rel: string): Promise<void> {
    const full = await this.abs(rel)
    await fs.unlink(full)
  }

  async commit(message: string, paths: string[]): Promise<string> {
    // If the folder isn't a git repo, silently skip — LocalNodeProvider still
    // functions as a plain filesystem backend in that case.
    try {
      await execFileAsync('git', ['rev-parse', '--git-dir'], { cwd: this.root })
    } catch {
      return ''
    }
    if (!paths.length) return ''
    for (const file of paths) await this.abs(file)
    const literal = paths.map(file => ':(literal)' + file)
    await execFileAsync('git', ['add', '--', ...literal], { cwd: this.root })
    try {
      const { stdout } = await execFileAsync(
        'git',
        ['commit', '--only', '-m', message, '--author', `${COMMIT_AUTHOR.name} <${COMMIT_AUTHOR.email}>`, '--', ...literal],
        { cwd: this.root }
      )
      const match = stdout.match(/\[[^\]]*\s([0-9a-f]{7,})\]/)
      return match ? match[1] : ''
    } catch (e: unknown) {
      const { stdout, stderr } = e as { stdout?: string; stderr?: string }
      // Nothing to commit is not an error for our callers.
      if (/nothing to commit|no changes added to commit/i.test([stdout, stderr].join(' '))) return ''
      throw e
    }
  }

  /** Files are written as `work` goes; the commits it asks for become one at the end. */
  async transact<T>(work: (vault: VaultProvider) => Promise<T>, options?: TransactOptions): Promise<T> {
    const paths = new Set<string>()
    let message = ''
    const result = await work({
      type: this.type,
      writesAreCommits: false,
      readFile: (path) => this.readFile(path),
      writeFile: (path, content) => this.writeFile(path, content),
      listFiles: (dir) => this.listFiles(dir),
      renamePath: (from, to) => this.renamePath(from, to),
      deletePath: (path) => this.deletePath(path),
      commit: async (text, changed) => {
        message ||= text
        changed.forEach((path) => paths.add(path))
        return ''
      },
    })
    if (paths.size > 0) await this.commit(commitMessage(message, options), [...paths])
    return result
  }
}
