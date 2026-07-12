import { API_BASE } from './config'
import { errorFromResponse, normalizeError } from './errors'
import { refreshAccessToken } from './refresh'
import { tokenStore } from './tokenStore'

/** Standard paginated list envelope returned by list endpoints. */
export interface Paginated<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

/** Common list-query parameters accepted by paginated endpoints. */
export interface ListParams {
  page?: number
  pageSize?: number
  sort?: string
  order?: 'asc' | 'desc'
  q?: string
}

/** Serialize query params, dropping empty values. Returns '' or '?a=b&…'. */
export function buildQuery(params?: object): string {
  if (!params) return ''
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params) as [string, unknown][]) {
    if (value === undefined || value === null || value === '') continue
    if (
      typeof value !== 'string' &&
      typeof value !== 'number' &&
      typeof value !== 'boolean'
    ) {
      continue
    }
    search.set(key, String(value))
  }
  const qs = search.toString()
  return qs ? `?${qs}` : ''
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  signal?: AbortSignal
  isRetry?: boolean
}

async function send(
  path: string,
  init: RequestInit,
  headers: Record<string, string>,
  isRetry: boolean,
): Promise<Response> {
  const finalHeaders = { ...headers }
  const token = tokenStore.get()
  if (token) finalHeaders['Authorization'] = `Bearer ${token}`

  let res: Response
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: finalHeaders,
      credentials: 'include',
    })
  } catch (error) {
    throw normalizeError(error)
  }

  // Only a bearer-authenticated request can have failed due to a stale access
  // token. Anonymous 401s (failed login, invalid invite) and credential
  // endpoints under /auth/ must surface their error directly.
  if (res.status === 401 && !isRetry && token && !path.startsWith('/auth/')) {
    await refreshAccessToken()
    return send(path, init, headers, true)
  }
  if (!res.ok) throw await errorFromResponse(res)
  return res
}

/**
 * JSON request against the admin API. Attaches the bearer token when present,
 * refreshes it once on 401, and throws ApiError on any failure.
 */
export async function request<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const { method = 'GET', body, signal, isRetry = false } = options
  const headers: Record<string, string> = { Accept: 'application/json' }
  const init: RequestInit = { method, signal }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    init.body = JSON.stringify(body)
  }
  const res = await send(path, init, headers, isRetry)
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}

/**
 * Multipart upload with the same auth/retry semantics as request().
 * Content-Type is left to the browser so the multipart boundary is set.
 */
export async function uploadFiles<T>(
  path: string,
  files: File[],
  fieldName = 'files',
  options: { signal?: AbortSignal } = {},
): Promise<T> {
  const form = new FormData()
  for (const file of files) form.append(fieldName, file, file.name)
  const res = await send(
    path,
    { method: 'POST', body: form, signal: options.signal },
    { Accept: 'application/json' },
    false,
  )
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}
