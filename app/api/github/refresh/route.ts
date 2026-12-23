import { NextRequest, NextResponse } from 'next/server'

interface GithubRefreshResponse {
  access_token?: string
  refresh_token?: string
  expires_in?: number
  error?: string
  error_description?: string
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null) as { refreshToken?: string } | null
  if (typeof body?.refreshToken !== 'string' || !body.refreshToken.trim()) {
    return noStoreJson({ error: 'Missing refresh token.' }, { status: 400 })
  }

  const clientId = process.env.GITHUB_APP_CLIENT_ID
  const clientSecret = process.env.GITHUB_APP_CLIENT_SECRET
  if (!clientId || !clientSecret) {
    return noStoreJson(
      { error: 'GitHub App OAuth credentials are not configured.' },
      { status: 500 }
    )
  }

  const response = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'refresh_token',
      refresh_token: body.refreshToken,
    }),
  })

  const data = await response.json().catch(() => ({})) as GithubRefreshResponse
  if (!response.ok || !data.access_token) {
    // GitHub answers a spent or revoked refresh token with 200 and an error
    // code, so retrying cannot help and the person has to connect again.
    const permanent = data.error === 'bad_refresh_token' || data.error === 'invalid_grant'
    return noStoreJson(
      {
        error: data.error_description || data.error || 'Could not refresh GitHub token.',
        permanent,
      },
      { status: permanent ? 401 : response.ok ? 400 : response.status }
    )
  }

  return noStoreJson({
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: data.expires_in ? Date.now() + data.expires_in * 1000 : undefined,
  })
}

function noStoreJson(body: unknown, init?: ResponseInit) {
  const response = NextResponse.json(body, init)
  response.headers.set('Cache-Control', 'no-store')
  return response
}
