import type { FieldValues, Path, UseFormSetError } from 'react-hook-form'
import { ApiError } from '@/api/errors'

/**
 * Map ApiError.details (field path → messages) onto react-hook-form field
 * errors so server-side validation shows up inline under the inputs.
 */
export function applyFieldErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
): void {
  if (!(error instanceof ApiError) || !error.details) return
  for (const [field, messages] of Object.entries(error.details)) {
    const message = messages[0]
    if (message) setError(field as Path<T>, { type: 'server', message })
  }
}
