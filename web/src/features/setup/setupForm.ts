import { z } from 'zod'
import type { SetupRequest } from '@forge/contracts'
import type { FieldPath } from 'react-hook-form'

/** Mirrors the contracts zSlug pattern so violations surface before submit. */
const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/

export const providerChoices = ['anthropic', 'openai', 'skip'] as const
export type ProviderChoice = (typeof providerChoices)[number]

/**
 * Superset of the contracts SetupRequest: same fields with the same-or-stricter
 * constraints plus confirm-password and the optional first-run provider
 * fields. Declared standalone (rather than extending SetupRequestSchema)
 * because the contracts dist is CommonJS and its star re-exports defeat the
 * bundler's named-export detection; the type assertion below keeps the two in
 * lockstep at compile time.
 */
export const setupFormSchema = z.object({
  adminName: z.string().min(1, 'Enter your name'),
  email: z.email('Enter a valid email address'),
  password: z.string().min(8, 'Use at least 8 characters'),
  confirmPassword: z.string().min(1, 'Repeat your password'),
  tenantName: z.string().min(1, 'Enter a workspace name'),
  tenantSlug: z
    .string()
    .min(1, 'Enter a workspace URL')
    .regex(SLUG_PATTERN, 'Use lowercase letters, numbers, and hyphens'),
  provider: z.enum(providerChoices),
  apiKey: z.string(),
}).superRefine((values, ctx) => {
  if (values.confirmPassword && values.confirmPassword !== values.password) {
    ctx.addIssue({
      code: 'custom',
      path: ['confirmPassword'],
      message: 'Passwords do not match',
    })
  }
  if (values.provider !== 'skip' && values.apiKey.trim().length === 0) {
    ctx.addIssue({
      code: 'custom',
      path: ['apiKey'],
      message: 'Enter an API key, or pick skip for now',
    })
  }
})

export type SetupFormValues = z.infer<typeof setupFormSchema>

/** Narrow the wizard values to the contract payload; typechecks the superset. */
export function toSetupRequest(values: SetupFormValues): SetupRequest {
  return {
    adminName: values.adminName,
    email: values.email,
    password: values.password,
    tenantName: values.tenantName,
    tenantSlug: values.tenantSlug,
  }
}

export const setupFormDefaults: SetupFormValues = {
  adminName: '',
  email: '',
  password: '',
  confirmPassword: '',
  tenantName: '',
  tenantSlug: '',
  provider: 'skip',
  apiKey: '',
}

/** Fields validated before each step advances, in step order. */
export const stepFields: FieldPath<SetupFormValues>[][] = [
  ['adminName', 'email', 'password', 'confirmPassword'],
  ['tenantName', 'tenantSlug'],
  ['provider', 'apiKey'],
]

/** Lowercase kebab slug from a display name, capped at the 48-char contract limit. */
export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, 48)
    .replace(/-+$/, '')
}
