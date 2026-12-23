import { expect, test } from '@playwright/test'
import { listAccessibleRepos } from '@/lib/server/github-app-repositories'

const originalFetch = globalThis.fetch
test.afterEach(() => { globalThis.fetch = originalFetch })

function repo(name: string, day: number, permissions: Record<string, boolean>) {
  return { full_name: 'example/' + name, updated_at: '2026-01-0' + day + 'T00:00:00Z', permissions }
}

test('repository discovery paginates, deduplicates writable repositories and sorts newest first', async () => {
  const first = repo('alpha', 1, { push: true })
  const second = repo('beta', 2, { maintain: true })
  const third = repo('gamma', 3, { admin: true })
  const readOnly = repo('read-only', 4, { pull: true })
  const calls: string[] = []
  globalThis.fetch = async (input) => {
    const url = new URL(String(input))
    const key = url.pathname + ':' + url.searchParams.get('page')
    calls.push(key)
    switch (key) {
      case '/user/installations:1':
        return Response.json({ installations: [{ id: 1 }, { id: 2 }] })
      case '/user/installations/1/repositories:1':
        return Response.json({ repositories: [first, ...Array(99).fill(readOnly)] })
      case '/user/installations/1/repositories:2':
        return Response.json({ repositories: [second] })
      case '/user/installations/2/repositories:1':
        return Response.json({ repositories: [third, first] })
      default:
        throw new Error('Unexpected lookup ' + key)
    }
  }
  expect(await listAccessibleRepos('fixture')).toEqual([third, second, first])
  expect(calls).toHaveLength(4)
})

test('a failed repository lookup is distinguishable from an empty account', async () => {
  globalThis.fetch = async (input) => new URL(String(input)).pathname === '/user/installations'
    ? Response.json({ installations: [{ id: 1 }] })
    : new Response('temporarily unavailable', { status: 503 })
  await expect(listAccessibleRepos('fixture')).rejects.toThrow('GitHub returned 503')
})
