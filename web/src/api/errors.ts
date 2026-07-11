/** Field-level validation errors keyed by field path. */
export type ApiErrorDetails = Record<string, string[]>

export interface ApiErrorInit {
  statusCode: number
  code: string
  message: string
  details?: ApiErrorDetails
}

/**
 * Normalized error thrown by every API helper. Mirrors the backend error
 * envelope `{ statusCode, code, message, details? }`.
 */
export class ApiError extends Error {
  readonly statusCode: number
  readonly code: string
  readonly details?: ApiErrorDetails

  constructor(init: ApiErrorInit) {
    super(init.message)
    this.name = 'ApiError'
    this.statusCode = init.statusCode
    this.code = init.code
    this.details = init.details
  }
}

/** Coerce any thrown value into an ApiError (fallback code NETWORK_ERROR). */
export function normalizeError(error: unknown): ApiError {
  if (error instanceof ApiError) return error
  if (error instanceof Error) {
    return new ApiError({
      statusCode: 0,
      code: 'NETWORK_ERROR',
      message: error.message || 'Network request failed',
    })
  }
  return new ApiError({
    statusCode: 0,
    code: 'NETWORK_ERROR',
    message: 'Network request failed',
  })
}

/** Parse a non-2xx response body into an ApiError, tolerating non-JSON bodies. */
export async function errorFromResponse(res: Response): Promise<ApiError> {
  let payload: unknown = null
  try {
    payload = await res.json()
  } catch {
    // Non-JSON error body; fall through to the generic error below.
  }
  if (payload !== null && typeof payload === 'object') {
    const p = payload as {
      statusCode?: unknown
      code?: unknown
      message?: unknown
      details?: unknown
    }
    if (typeof p.code === 'string' || typeof p.message === 'string') {
      return new ApiError({
        statusCode: typeof p.statusCode === 'number' ? p.statusCode : res.status,
        code: typeof p.code === 'string' ? p.code : 'UNKNOWN_ERROR',
        message:
          typeof p.message === 'string'
            ? p.message
            : `Request failed with status ${res.status}`,
        details:
          p.details !== null && typeof p.details === 'object'
            ? (p.details as ApiErrorDetails)
            : undefined,
      })
    }
  }
  return new ApiError({
    statusCode: res.status,
    code: 'UNKNOWN_ERROR',
    message: `Request failed with status ${res.status}`,
  })
}
