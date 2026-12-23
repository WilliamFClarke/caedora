import { afterEach, beforeEach, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { buildServer } from '../server.js'
import { readDataset, updateRow } from '../tools/datasets.js'
import { searchConcepts } from '../tools/search.js'
import { createConcept } from '../tools/write.js'
import { GitHubNodeProvider } from './github.js'

const DECISIONS = `---
type: Dataset
title: Decisions
dataset:
  key: [ticker]
  columns:
    ticker: { type: text }
    status: { type: enum, values: [proposed, approved, placed] }
---

| Ticker | Status   |
| ------ | -------- |
| AAA    | proposed |
| BBB    | proposed |
`
const NOTE = '---\ntype: Note\ntitle: Garden\n---\n\nGrow tomatoes.\n'

interface Commit {
  sha: string
  tree: string
  message: string
  author?: { name: string }
  files: Map<string, string>
}

/** The parts of GitHub's Git Data API the provider uses, over an in-memory repository. */
class FakeGitHub {
  commits: Commit[] = []
  requests: string[] = []
  /** Runs once, just before the branch is next moved. */
  beforePush?: () => void
  private trees = new Map<string, Map<string, string>>()
  private pending = new Map<string, Commit>()

  constructor(files?: Record<string, string>) {
    if (files) this.commit(new Map(Object.entries(files)), 'Start')
  }

  get head() {
    return this.commits[this.commits.length - 1]
  }

  commit(files: Map<string, string>, message: string) {
    this.commits.push({ sha: hash(message + this.commits.length), tree: this.tree(files), message, files })
  }

  /** Another writer changes one file. */
  edit(path: string, content: string) {
    this.commit(new Map(this.head.files).set(path, content), `Someone else changed ${path}`)
  }

  private tree(files: Map<string, string>) {
    const sha = hash(JSON.stringify([...files].sort()))
    this.trees.set(sha, files)
    return sha
  }

  fetch = async (input: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(String(input))
    const path = url.pathname.replace('/repos/me/vault', '')
    const method = init.method ?? 'GET'
    this.requests.push(`${method} ${path}`)
    const body = init.body ? JSON.parse(String(init.body)) : {}
    const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status })

    if ((init.headers as Record<string, string>).Authorization !== 'Bearer good') return json({ message: 'Bad credentials' }, 401)
    if (path === '') return json({ default_branch: 'main' })
    if (path === '/branches/main') {
      return this.head ? json({ commit: { sha: this.head.sha, commit: { tree: { sha: this.head.tree } } } }) : json({}, 404)
    }
    if (method === 'PUT') {
      const file = decodeURIComponent(path.replace('/contents/', ''))
      this.commit(new Map([[file, Buffer.from(body.content, 'base64').toString()]]), body.message)
      return json({}, 201)
    }
    if (method === 'GET' && path.startsWith('/git/trees/')) {
      const files = this.trees.get(path.split('/').pop()!)!
      const folders = new Set([...files.keys()].flatMap((file) => file.split('/').slice(0, -1).map((_, i, all) => all.slice(0, i + 1).join('/'))))
      return json({
        truncated: false,
        tree: [
          ...[...folders].map((folder) => ({ path: folder, mode: '040000', type: 'tree', sha: hash(folder) })),
          ...[...files].map(([file, text]) => ({ path: file, mode: '100644', type: 'blob', sha: hash(text), size: text.length })),
        ],
      })
    }
    if (path.startsWith('/git/blobs/')) {
      const sha = path.split('/').pop()
      const text = [...this.trees.values()].flatMap((files) => [...files.values()]).find((value) => hash(value) === sha)!
      return json({ content: Buffer.from(text).toString('base64') })
    }
    if (path === '/git/trees') {
      const files = new Map(this.trees.get(body.base_tree))
      for (const item of body.tree) {
        if (item.sha === null) files.delete(item.path)
        else files.set(item.path, item.content)
      }
      return json({ sha: this.tree(files) }, 201)
    }
    if (path === '/git/commits') {
      const sha = hash(JSON.stringify(body) + this.requests.length)
      this.pending.set(sha, { sha, tree: body.tree, message: body.message, author: body.author, files: this.trees.get(body.tree)! })
      ;(this.pending.get(sha) as Commit & { parent?: string }).parent = body.parents[0]
      return json({ sha }, 201)
    }
    if (method === 'PATCH') {
      this.beforePush?.()
      this.beforePush = undefined
      const commit = this.pending.get(body.sha) as Commit & { parent?: string }
      assert.equal(body.force, false)
      if (commit.parent !== this.head.sha) return json({ message: 'Update is not a fast forward' }, 422)
      this.commits.push(commit)
      return json({})
    }
    return json({ message: 'Not Found' }, 404)
  }
}

function hash(text: string) {
  return createHash('sha1').update(text).digest('hex')
}

describe('GitHub vaults', () => {
  const realFetch = globalThis.fetch
  let github: FakeGitHub
  let provider: GitHubNodeProvider

  function open(files?: Record<string, string>) {
    github = new FakeGitHub(files)
    globalThis.fetch = github.fetch as typeof fetch
    provider = new GitHubNodeProvider('good', 'me', 'vault')
  }

  beforeEach(() => open({ 'notes/garden.md': NOTE, 'decisions.md': DECISIONS }))
  afterEach(() => {
    globalThis.fetch = realFetch
  })

  async function connect() {
    const client = new Client({ name: 'test', version: '1' })
    const [a, b] = InMemoryTransport.createLinkedPair()
    await Promise.all([buildServer({ provider }).connect(b), client.connect(a)])
    return client
  }

  it('reads each file once, then only asks whether anything changed', async () => {
    const search = () => provider.transact((vault) => searchConcepts(vault, { query: 'tomatoes' }))
    assert.equal((await search())[0].path, 'notes/garden.md')
    github.requests = []
    assert.equal((await search()).length, 1)
    assert.deepEqual(github.requests, ['GET /branches/main'])

    github.edit('notes/garden.md', NOTE.replace('tomatoes', 'beans'))
    github.requests = []
    assert.equal((await search()).length, 0)
    assert.equal(github.requests.filter((line) => line.includes('/git/blobs/')).length, 1)
  })

  it('lands a new note, its index and the log as one commit', async () => {
    const client = await connect()
    const result = await client.callTool({
      name: 'create_concept',
      arguments: { path: 'notes/shed.md', type: 'Note', body: 'Tidy it.', generatedBy: 'claude/opus' },
    })
    assert.ok(!result.isError, JSON.stringify(result.content))
    assert.equal(github.commits.length, 2)
    assert.equal(github.head.message, 'Create notes/shed.md\n\nGenerated-By: claude/opus')
    assert.equal(github.head.author?.name, 'caedora-mcp')
    assert.match(github.head.files.get('notes/index.md')!, /shed\.md/)
    assert.match(github.head.files.get('log.md')!, /Creation/)
    assert.equal(github.head.files.get('notes/garden.md'), NOTE)
    await client.close()
  })

  it('replays a row change when someone else commits to the same Dataset first', async () => {
    github.beforePush = () => github.edit('decisions.md', DECISIONS.replace('| AAA    | proposed |', '| AAA    | approved |'))
    await provider.transact((vault) => updateRow(vault, { path: 'decisions.md', key: { ticker: 'BBB' }, fields: { status: 'placed' } }))
    const { rows } = await readDataset(provider, { path: 'decisions.md' })
    assert.deepEqual(rows.map((row) => row.status), ['approved', 'placed'])
    assert.equal(github.commits.length, 3)
  })

  it('never replaces text someone else changed since the note was read', async () => {
    const client = await connect()
    const theirs = NOTE.replace('Grow tomatoes.', 'Grow beans.')
    github.beforePush = () => github.edit('notes/garden.md', theirs)
    const result = await client.callTool({ name: 'update_concept', arguments: { path: 'notes/garden.md', body: 'Grow peas.' } })
    assert.ok(result.isError)
    assert.match(JSON.stringify(result.content), /changed since you read it/)
    assert.equal(github.head.files.get('notes/garden.md'), theirs)
    await client.close()
  })

  it('keeps both edits when a client calls two tools at once', async () => {
    const client = await connect()
    await Promise.all(['AAA', 'BBB'].map((ticker) =>
      client.callTool({ name: 'update_row', arguments: { path: 'decisions.md', key: { ticker }, fields: { status: 'approved' } } })))
    const { rows } = await readDataset(provider, { path: 'decisions.md' })
    assert.deepEqual(rows.map((row) => row.status), ['approved', 'approved'])
    await client.close()
  })

  it('moves and deletes files, and drops a folder with its last file', async () => {
    await provider.transact(async (vault) => {
      await vault.renamePath('notes/garden.md', 'garden.md')
      assert.deepEqual((await vault.listFiles()).map((entry) => entry.path).sort(), ['decisions.md', 'garden.md'])
    })
    assert.deepEqual([...github.head.files.keys()].sort(), ['decisions.md', 'garden.md'])
    assert.equal(github.head.message, 'Move notes/garden.md to garden.md')
  })

  it('writes to a repository with no commits yet', async () => {
    open()
    assert.deepEqual(await provider.listFiles(), [])
    await provider.transact((vault) => createConcept(vault, { path: 'one.md', type: 'Note', body: 'First.' }))
    assert.deepEqual([...github.head.files.keys()].sort(), ['index.md', 'log.md', 'one.md'])
  })

  it('says what to do when the token is refused', async () => {
    await assert.rejects(new GitHubNodeProvider('old', 'me', 'vault').listFiles(), /401.*create a new one/)
  })
})
