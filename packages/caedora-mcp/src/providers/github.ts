import { COMMIT_AUTHOR, commitMessage, type FileEntry, type TransactOptions, type VaultProvider } from './types.js'

const API = 'https://api.github.com'
/** How many times a change is replayed when someone else commits first. */
const MAX_ATTEMPTS = 5

interface TreeItem {
  path: string
  mode: string
  type: string
  sha: string
  size?: number
}

/** The vault at one commit. */
interface Snapshot {
  commit: string
  tree: string
  /** Blob SHA by path. */
  blobs: Map<string, string>
  /** Entries by the folder that holds them. */
  folders: Map<string, FileEntry[]>
}

const EMPTY: Snapshot = { commit: '', tree: '', blobs: new Map(), folders: new Map() }

/**
 * A vault in a GitHub repository, reached with the Git Data API.
 *
 * A read costs one request to see whether anything changed. File contents are
 * kept by blob SHA, so only files that changed since are fetched again. Each
 * transaction lands as one commit, without force, and is replayed on the newer
 * version when another writer commits first.
 */
export class GitHubNodeProvider implements VaultProvider {
  readonly type = 'github' as const
  readonly writesAreCommits = true
  private branch?: Promise<string>
  private latest: Snapshot = EMPTY
  private contents = new Map<string, Promise<string>>()

  constructor(
    private token: string,
    public readonly owner: string,
    public readonly repo: string
  ) {}

  readFile(path: string): Promise<string> {
    return this.transact((vault) => vault.readFile(path))
  }

  listFiles(dir = ''): Promise<FileEntry[]> {
    return this.transact((vault) => vault.listFiles(dir))
  }

  writeFile(path: string, content: string): Promise<void> {
    return this.transact((vault) => vault.writeFile(path, content))
  }

  renamePath(from: string, to: string): Promise<void> {
    return this.transact((vault) => vault.renamePath(from, to))
  }

  deletePath(path: string): Promise<void> {
    return this.transact((vault) => vault.deletePath(path))
  }

  /** Writes outside a transaction are already commits. */
  async commit(): Promise<string> {
    return ''
  }

  async transact<T>(work: (vault: VaultProvider) => Promise<T>, options?: TransactOptions): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      const base = await this.snapshot()
      const change = new ChangeSet(base, (path, sha) => this.readBlob(path, sha))
      const result = await work(change)
      if (change.files.size === 0) return result
      if (await this.push(base, change, options)) return result
      if (attempt === MAX_ATTEMPTS) {
        throw new Error('The vault kept changing on GitHub while saving. Nothing was written. Try again.')
      }
      await new Promise((resolve) => setTimeout(resolve, 200 * attempt))
    }
  }

  /** Commits the change on top of `base`. False when another commit got there first. */
  private async push(base: Snapshot, change: ChangeSet, options?: TransactOptions): Promise<boolean> {
    const branch = await this.defaultBranch()
    const message = commitMessage(change.message, options)
    if (!base.commit) {
      // The Git Data API refuses a repository with no commits, so the first
      // file goes through the Contents API and the rest follow in one commit.
      const [path, content] = [...change.files].find(([, text]) => text !== null) ?? []
      if (!path || content == null) return true
      await this.api(`/contents/${encodePath(path)}`, {
        method: 'PUT',
        body: { message, content: Buffer.from(content, 'utf8').toString('base64') },
      })
      change.files.delete(path)
      if (change.files.size === 0) return true
      base = await this.snapshot()
    }

    const tree = await this.api<{ sha: string }>('/git/trees', {
      method: 'POST',
      body: {
        base_tree: base.tree,
        tree: [...change.files].map(([path, content]) =>
          content === null
            ? { path, mode: '100644', type: 'blob', sha: null }
            : { path, mode: '100644', type: 'blob', content }
        ),
      },
    })
    const commit = await this.api<{ sha: string }>('/git/commits', {
      method: 'POST',
      body: { message, tree: tree.sha, parents: [base.commit], author: { ...COMMIT_AUTHOR, date: new Date().toISOString() } },
    })
    const res = await this.request(`/git/refs/heads/${encodePath(branch)}`, {
      method: 'PATCH',
      body: { sha: commit.sha, force: false },
    })
    if (res.ok) return true
    if (res.status === 409) return false
    // 422 is also how GitHub reports a protected branch, so only a branch that
    // has really moved is worth another attempt.
    if (res.status === 422 && (await this.head())?.commit !== base.commit) return false
    throw await this.failure(res, `save to ${branch}`)
  }

  private defaultBranch(): Promise<string> {
    this.branch ??= this.api<{ default_branch: string }>('').then(
      (repo) => repo.default_branch,
      (error: unknown) => {
        this.branch = undefined
        throw error
      }
    )
    return this.branch
  }

  /** The newest commit and its tree, or null in a repository with no commits. */
  private async head(): Promise<{ commit: string; tree: string } | null> {
    const res = await this.request(`/branches/${encodePath(await this.defaultBranch())}`)
    if (res.status === 404) return null
    if (!res.ok) throw await this.failure(res, 'open the vault')
    const data = (await res.json()) as { commit: { sha: string; commit: { tree: { sha: string } } } }
    return { commit: data.commit.sha, tree: data.commit.commit.tree.sha }
  }

  private async snapshot(): Promise<Snapshot> {
    const head = await this.head()
    if (!head) return EMPTY
    if (head.tree === this.latest.tree) return (this.latest = { ...this.latest, commit: head.commit })

    const data = await this.api<{ tree: TreeItem[]; truncated: boolean }>(`/git/trees/${head.tree}?recursive=1`)
    if (data.truncated) throw new Error('This repository is too large for GitHub to list in one go. Clone it and use --bundle instead.')
    const blobs = new Map<string, string>()
    const folders = new Map<string, FileEntry[]>()
    for (const item of data.tree) {
      const isFolder = item.type === 'tree'
      // Links and submodules are not files a vault can hold.
      if (!isFolder && (item.type !== 'blob' || item.mode === '120000')) continue
      if (!isFolder) blobs.set(item.path, item.sha)
      const slash = item.path.lastIndexOf('/')
      const parent = item.path.slice(0, Math.max(slash, 0))
      const entry: FileEntry = { path: item.path, name: item.path.slice(slash + 1), type: isFolder ? 'dir' : 'file', size: item.size }
      const siblings = folders.get(parent)
      if (siblings) siblings.push(entry)
      else folders.set(parent, [entry])
    }
    const live = new Set(blobs.values())
    for (const sha of this.contents.keys()) if (!live.has(sha)) this.contents.delete(sha)
    return (this.latest = { ...head, blobs, folders })
  }

  private readBlob(path: string, sha: string): Promise<string> {
    const known = this.contents.get(sha)
    if (known) return known
    const reading = this.api<{ content: string }>(`/git/blobs/${sha}`, { what: `read ${path}` }).then(
      (blob) => Buffer.from(blob.content, 'base64').toString('utf8')
    )
    this.contents.set(sha, reading)
    reading.catch(() => this.contents.delete(sha))
    return reading
  }

  private request(path: string, { method = 'GET', body }: { method?: string; body?: unknown } = {}): Promise<Response> {
    return fetch(`${API}/repos/${this.owner}/${this.repo}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  }

  private async api<T>(
    path: string,
    { what = 'open the vault', ...init }: { method?: string; body?: unknown; what?: string } = {}
  ): Promise<T> {
    const res = await this.request(path, init)
    if (!res.ok) throw await this.failure(res, init.method ? 'save the change' : what)
    return (await res.json()) as T
  }

  /** An error that says what to do about it, since the reader is an assistant or its user. */
  private async failure(res: Response, what: string): Promise<Error> {
    const name = `${this.owner}/${this.repo}`
    const detail = await res.json().then((data: { message?: string }) => data.message ?? '', () => '')
    let hint = detail
    if (res.status === 401) hint = 'The GitHub token was rejected. It may have expired, so create a new one.'
    else if (res.status === 404) hint = `The token cannot see ${name}. Check the name and that the token includes this repository.`
    else if (res.headers.get('x-ratelimit-remaining') === '0') hint = 'The GitHub rate limit is used up. Wait and try again.'
    else if (res.status === 403) hint = `The token needs Contents access to ${name}: read to open it, read and write to change it. ${detail}`
    return new Error(`GitHub: could not ${what} (${res.status}). ${hint}`.trim())
  }
}

/** A snapshot plus the edits made to it so far. */
class ChangeSet implements VaultProvider {
  readonly type = 'github' as const
  // Tools call commit() on this, which names the single commit made at the end.
  readonly writesAreCommits = false
  message = ''
  private named = false
  /** New text by path, or null for a deleted file. */
  readonly files = new Map<string, string | null>()

  constructor(
    private base: Snapshot,
    private readBlob: (path: string, sha: string) => Promise<string>
  ) {}

  async readFile(path: string): Promise<string> {
    const edited = this.files.get(path)
    if (typeof edited === 'string') return edited
    const sha = this.base.blobs.get(path)
    if (edited === null || !sha) throw Object.assign(new Error(`Missing concept: ${path}`), { code: 'ENOENT' })
    return this.readBlob(path, sha)
  }

  async writeFile(path: string, content: string): Promise<void> {
    if (!path || path.split('/').some((part) => !part || part === '.' || part === '..' || part.toLowerCase() === '.git')) {
      throw new Error(`Invalid vault path: ${path}`)
    }
    this.files.set(path, content)
    this.message ||= `Update ${path}`
  }

  async listFiles(dir = ''): Promise<FileEntry[]> {
    const entries = new Map((this.base.folders.get(dir) ?? []).map((entry) => [entry.path, entry]))
    const prefix = dir ? `${dir}/` : ''
    for (const [path, content] of this.files) {
      if (!path.startsWith(prefix)) continue
      const [name, ...rest] = path.slice(prefix.length).split('/')
      const child = prefix + name
      if (content === null) {
        if (rest.length === 0) entries.delete(child)
      } else if (!entries.has(child)) {
        entries.set(child, { path: child, name, type: rest.length > 0 ? 'dir' : 'file' })
      }
    }
    // Git has no empty folders, so a folder goes with its last file.
    return [...entries.values()].filter((entry) => entry.type === 'file' || this.holdsFiles(entry.path))
  }

  private holdsFiles(dir: string): boolean {
    if (![...this.files.values()].includes(null)) return true
    const prefix = `${dir}/`
    for (const [path, content] of this.files) if (content !== null && path.startsWith(prefix)) return true
    for (const path of this.base.blobs.keys()) if (path.startsWith(prefix) && this.files.get(path) !== null) return true
    return false
  }

  async renamePath(from: string, to: string): Promise<void> {
    const content = await this.readFile(from)
    await this.writeFile(to, content)
    await this.deletePath(from)
    this.message = `Move ${from} to ${to}`
  }

  async deletePath(path: string): Promise<void> {
    await this.readFile(path)
    if (this.base.blobs.has(path)) this.files.set(path, null)
    else this.files.delete(path)
    this.message ||= `Delete ${path}`
  }

  async commit(message: string): Promise<string> {
    if (!this.named) this.message = message
    this.named = true
    return ''
  }
}

function encodePath(path: string): string {
  return path.split('/').map(encodeURIComponent).join('/')
}
