import { expect, test } from '@playwright/test'

// Exercise the real production handlers locally. No account, tokens or outbound requests.
for (const [route, field, error] of [
  ['repositories', 'accessToken', 'Missing GitHub access token.'],
  ['refresh', 'refreshToken', 'Missing refresh token.'],
] as const) {
  test.describe(route, () => {
    for (const [label, data] of [
      ['missing', {}],
      ['blank', { [field]: '  ' }],
      ['wrong type', { [field]: [] }],
      ['malformed JSON', '{'],
    ] as const) {
      test('rejects ' + label + ' input without caching', async ({ request }) => {
        const response = await request.post('/api/github/' + route, {
          data,
          headers: { 'Content-Type': 'application/json' },
          maxRedirects: 0,
        })
        expect(response.status()).toBe(400)
        expect(response.headers()['cache-control']).toContain('no-store')
        expect(await response.json()).toEqual({ error })
      })
    }

    test('requires POST', async ({ request }) => {
      expect((await request.get('/api/github/' + route)).status()).toBe(405)
    })
  })
}

test('unsupported GitHub mode does not start an installation', async ({ request }) => {
  const response = await request.get('/api/github/start?mode=create', { maxRedirects: 0 })
  expect(response.status()).toBe(400)
  expect(await response.json()).toEqual({ error: 'GitHub can only open an existing Caedora vault.' })
  expect(response.headers()['set-cookie']).toBeUndefined()
})

test('an incomplete callback returns a non-cacheable cancellation page', async ({ request }) => {
  const response = await request.get('/api/github/callback', { maxRedirects: 0 })
  expect(response.status()).toBe(200)
  expect(response.headers()['content-type']).toContain('text/html')
  expect(response.headers()['cache-control']).toContain('no-store')
  expect(await response.text()).toContain('GitHub authorization could not be verified')
})

test('installation and setup preserve the same browser state without following GitHub redirects', async ({ request }) => {
  const options = { maxRedirects: 0 }
  const start = await request.get('/api/github/start?mode=open', options)
  expect(start.status()).toBe(307)
  expect(start.headers().location).toBe('https://github.com/apps/playwright-app/installations/new')
  const cookie = (await request.storageState()).cookies.find(c => c.name === 'caedora_github_state')
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Lax', path: '/' })

  const setup = await request.get('/api/github/setup', options)
  expect(setup.status()).toBe(307)
  const target = new URL(setup.headers().location)
  expect(target.origin + target.pathname).toBe('https://github.com/login/oauth/authorize')
  expect(target.searchParams.get('client_id')).toBe('playwright-client')
  expect(target.searchParams.get('redirect_uri')).toBe(new URL('/api/github/callback', start.url()).href)
  expect(target.searchParams.get('state')).toBeTruthy()

  await request.get('/api/github/callback', options)
  const after = await request.get('/api/github/setup', options)
  expect(new URL(after.headers().location).searchParams.get('github')).toBe('installed')
})
