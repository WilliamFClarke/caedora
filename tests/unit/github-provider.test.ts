import { expect, test } from '@playwright/test'
import { GitHubProvider, gitBlobSha } from '@/lib/storage/github-provider'
import { loadConceptCatalog, type ConceptCache } from '@/lib/okf'
import type { FileEntry } from '@/lib/types'

const note = (title: string) => `---\ntype: Note\ntitle: ${title}\n---\n\n# ${title}\n`

const realFetch = globalThis.fetch
test.afterEach(() => {
  globalThis.fetch = realFetch
})

/** Answers each GitHub path under the repository from `routes`; anything else is a 404. */
function stubGitHub(routes: Record<string, unknown | (() => { status: number; body: unknown })>) {
  const requests: string[] = []
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = new URL(String(input))
    const path = decodeURIComponent(url.pathname.replace('/repos/will/vault', ''))
    requests.push(path)
    const route = routes[path]
    if (typeof route === 'function') {
      const { status, body } = route()
      return Response.json(body, { status })
    }
    return route === undefined ? Response.json({}, { status: 404 }) : Response.json(route)
  }) as typeof fetch
  return requests
}

const provider = () => new GitHubProvider('token', 'will', 'vault')
const base64 = (text: string) => Buffer.from(text).toString('base64')

test('lists a whole repository with one request, shallow files first', async () => {
  const requests = stubGitHub({
    '/git/trees/HEAD': {
      truncated: false,
      tree: [
        { path: 'isa', type: 'tree', sha: 't1' },
        { path: 'isa/holdings.md', type: 'blob', size: 12, sha: 'b1' },
        { path: 'welcome.md', type: 'blob', size: 7, sha: 'b2' },
      ],
    },
  })
  expect(await provider().listTree()).toEqual([
    { path: 'isa', name: 'isa', type: 'dir', size: undefined, version: 't1' },
    { path: 'welcome.md', name: 'welcome.md', type: 'file', size: 7, version: 'b2' },
    { path: 'isa/holdings.md', name: 'holdings.md', type: 'file', size: 12, version: 'b1' },
  ])
  expect(requests).toEqual(['/git/trees/HEAD'])
})

test('walks the folders when GitHub cuts the tree short', async () => {
  stubGitHub({
    '/git/trees/HEAD': { truncated: true, tree: [] },
    '/contents': [{ path: 'isa', name: 'isa', type: 'dir', size: 0, sha: 't1' }],
    '/contents/isa': [{ path: 'isa/holdings.md', name: 'holdings.md', type: 'file', size: 12, sha: 'b1' }],
  })
  expect((await provider().listTree()).map((entry) => entry.path)).toEqual(['isa', 'isa/holdings.md'])
})

test('an empty repository is an empty vault, and other failures are errors', async () => {
  stubGitHub({ '/git/trees/HEAD': () => ({ status: 409, body: {} }) })
  expect(await provider().listTree()).toEqual([])
  stubGitHub({ '/git/trees/HEAD': () => ({ status: 403, body: {} }) })
  await expect(provider().listTree()).rejects.toThrow('403')
})

test('reads a known version by its blob, and asks for the latest once versions disagree', async () => {
  const first = note('First')
  const second = note('Second')
  const [v1, v2] = await Promise.all([gitBlobSha(first), gitBlobSha(second)])
  const requests = stubGitHub({
    [`/git/blobs/${v1}`]: { content: base64(first) },
    '/contents/a.md': { path: 'a.md', sha: v2, content: base64(second) },
  })
  const github = provider()
  expect(await github.readFile('a.md', { version: v1 })).toBe(first)
  expect(await github.readFile('a.md')).toBe(second)
  // The listing still reports v1, but this provider has since seen v2.
  expect(await github.readFile('a.md', { version: v1 })).toBe(second)
  expect(requests).toEqual([`/git/blobs/${v1}`, '/contents/a.md', '/contents/a.md'])
})

test('falls back to the file itself when its blob cannot be read', async () => {
  stubGitHub({ '/contents/a.md': { path: 'a.md', sha: 'x', content: base64(note('A')) } })
  expect(await provider().readFile('a.md', { version: 'gone' })).toBe(note('A'))
})

test.describe('concept catalogue cache', () => {
  const entry = (path: string, version?: string): FileEntry => ({ path, name: path, type: 'file', version })

  function vault(files: Record<string, string>) {
    const reads: string[] = []
    return {
      files,
      reads,
      readFile: async (path: string) => {
        reads.push(path)
        if (!(path in files)) throw new Error('missing')
        return files[path]
      },
    }
  }

  test('re-reads only the notes whose version changed', async () => {
    const source = vault({ 'a.md': note('A'), 'b.md': note('B') })
    const cache: ConceptCache = new Map()
    const before = await loadConceptCatalog(source, [entry('a.md', '1'), entry('b.md', '1')], undefined, cache)
    source.reads.length = 0
    source.files['b.md'] = note('B two')

    const after = await loadConceptCatalog(source, [entry('a.md', '1'), entry('b.md', '2')], undefined, cache)
    expect(source.reads).toEqual(['b.md'])
    expect(after['b.md'].title).toBe('B two')
    expect(after['a.md']).toBe(before['a.md'])
  })

  test('forgets deleted notes, and never keeps a failed or unversioned read', async () => {
    const source = vault({ 'a.md': note('A'), 'new.md': note('New') })
    const cache: ConceptCache = new Map()
    const failed: string[] = []
    const listing = [entry('a.md', '1'), entry('gone.md', '1'), entry('new.md')]
    await loadConceptCatalog(source, listing, (path) => failed.push(path), cache)
    expect(failed).toEqual(['gone.md'])
    expect([...cache.keys()]).toEqual(['a.md'])

    expect(await loadConceptCatalog(source, [], undefined, cache)).toEqual({})
    expect(cache.size).toBe(0)
  })
})
