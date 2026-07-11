import { HttpResponse, delay, http } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { server } from '@/test/mswServer'
import { ApiError } from './errors'
import { request } from './http'
import { AUTH_LOGOUT_EVENT } from './refresh'
import { tokenStore } from './tokenStore'

const API = '/api/v1'

const unauthorized = () =>
  HttpResponse.json(
    { statusCode: 401, code: 'UNAUTHORIZED', message: 'Token expired' },
    { status: 401 },
  )

describe('request()', () => {
  beforeEach(() => {
    tokenStore.clear()
  })

  it('performs a single refresh for three concurrent 401s, then replays each request', async () => {
    const refreshSpy = vi.fn()
    const seenAuthHeaders: (string | null)[] = []

    server.use(
      http.get(`${API}/things`, ({ request: req }) => {
        const auth = req.headers.get('authorization')
        if (auth !== 'Bearer fresh-token') {
          seenAuthHeaders.push(auth)
          return unauthorized()
        }
        return HttpResponse.json({ ok: true })
      }),
      http.post(`${API}/auth/refresh`, async () => {
        refreshSpy()
        // Hold the refresh open long enough for all three 401s to land and
        // pile onto the same in-flight refresh promise.
        await delay(50)
        return HttpResponse.json({ accessToken: 'fresh-token' })
      }),
    )

    tokenStore.set('stale-token')

    const results = await Promise.all([
      request<{ ok: boolean }>('/things'),
      request<{ ok: boolean }>('/things'),
      request<{ ok: boolean }>('/things'),
    ])

    expect(results).toEqual([{ ok: true }, { ok: true }, { ok: true }])
    expect(refreshSpy).toHaveBeenCalledTimes(1)
    // All three first attempts carried the stale token and got 401.
    expect(seenAuthHeaders).toEqual([
      'Bearer stale-token',
      'Bearer stale-token',
      'Bearer stale-token',
    ])
    expect(tokenStore.get()).toBe('fresh-token')
  })

  it('fires auth:logout and clears the token store when the refresh itself 401s', async () => {
    server.use(
      http.get(`${API}/things`, () => unauthorized()),
      http.post(`${API}/auth/refresh`, () =>
        HttpResponse.json(
          { statusCode: 401, code: 'UNAUTHORIZED', message: 'Refresh expired' },
          { status: 401 },
        ),
      ),
    )

    tokenStore.set('stale-token')
    const onLogout = vi.fn()
    window.addEventListener(AUTH_LOGOUT_EVENT, onLogout)

    try {
      const pending = request('/things')
      await expect(pending).rejects.toBeInstanceOf(ApiError)
      await expect(pending).rejects.toMatchObject({
        statusCode: 401,
        code: 'UNAUTHORIZED',
        message: 'Refresh expired',
      })
      expect(onLogout).toHaveBeenCalledTimes(1)
      expect(tokenStore.get()).toBeNull()
    } finally {
      window.removeEventListener(AUTH_LOGOUT_EVENT, onLogout)
    }
  })

  it('surfaces a 401 directly when the request carried no bearer token', async () => {
    const refreshSpy = vi.fn()
    server.use(
      http.get(`${API}/things`, () => unauthorized()),
      http.post(`${API}/auth/refresh`, () => {
        refreshSpy()
        return HttpResponse.json({ accessToken: 'fresh-token' })
      }),
    )

    const onLogout = vi.fn()
    window.addEventListener(AUTH_LOGOUT_EVENT, onLogout)

    try {
      await expect(request('/things')).rejects.toMatchObject({
        statusCode: 401,
        code: 'UNAUTHORIZED',
      })
      expect(refreshSpy).not.toHaveBeenCalled()
      expect(onLogout).not.toHaveBeenCalled()
    } finally {
      window.removeEventListener(AUTH_LOGOUT_EVENT, onLogout)
    }
  })

  it('surfaces a failed login without attempting a refresh', async () => {
    const refreshSpy = vi.fn()
    server.use(
      http.post(`${API}/auth/login`, () =>
        HttpResponse.json(
          {
            statusCode: 401,
            code: 'INVALID_CREDENTIALS',
            message: 'Invalid email or password',
          },
          { status: 401 },
        ),
      ),
      http.post(`${API}/auth/refresh`, () => {
        refreshSpy()
        return HttpResponse.json({ accessToken: 'fresh-token' })
      }),
    )

    // Even a lingering token must not reroute a credential endpoint's 401.
    tokenStore.set('stale-token')
    const onLogout = vi.fn()
    window.addEventListener(AUTH_LOGOUT_EVENT, onLogout)

    try {
      await expect(
        request('/auth/login', {
          method: 'POST',
          body: { email: 'user@example.com', password: 'wrong' },
        }),
      ).rejects.toMatchObject({
        statusCode: 401,
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password',
      })
      expect(refreshSpy).not.toHaveBeenCalled()
      expect(onLogout).not.toHaveBeenCalled()
    } finally {
      window.removeEventListener(AUTH_LOGOUT_EVENT, onLogout)
    }
  })

  it('keeps the session when the refresh fails transiently (5xx)', async () => {
    server.use(
      http.get(`${API}/things`, () => unauthorized()),
      http.post(`${API}/auth/refresh`, () =>
        HttpResponse.json(
          { statusCode: 500, code: 'INTERNAL_ERROR', message: 'Server error' },
          { status: 500 },
        ),
      ),
    )

    tokenStore.set('stale-token')
    const onLogout = vi.fn()
    window.addEventListener(AUTH_LOGOUT_EVENT, onLogout)

    try {
      await expect(request('/things')).rejects.toMatchObject({ statusCode: 500 })
      expect(onLogout).not.toHaveBeenCalled()
      expect(tokenStore.get()).toBe('stale-token')
    } finally {
      window.removeEventListener(AUTH_LOGOUT_EVENT, onLogout)
    }
  })

  it('does not retry a request that 401s again after a successful refresh', async () => {
    let attempts = 0
    server.use(
      http.get(`${API}/things`, () => {
        attempts += 1
        return unauthorized()
      }),
      http.post(`${API}/auth/refresh`, () =>
        HttpResponse.json({ accessToken: 'fresh-token' }),
      ),
    )

    tokenStore.set('stale-token')

    await expect(request('/things')).rejects.toMatchObject({ statusCode: 401 })
    expect(attempts).toBe(2)
  })

  it('parses error envelopes into ApiError with details', async () => {
    server.use(
      http.post(`${API}/things`, () =>
        HttpResponse.json(
          {
            statusCode: 422,
            code: 'VALIDATION_ERROR',
            message: 'Invalid payload',
            details: { name: ['Required'] },
          },
          { status: 422 },
        ),
      ),
    )

    tokenStore.set('fresh-token')

    await expect(
      request('/things', { method: 'POST', body: { nope: true } }),
    ).rejects.toMatchObject({
      statusCode: 422,
      code: 'VALIDATION_ERROR',
      message: 'Invalid payload',
      details: { name: ['Required'] },
    })
  })
})
