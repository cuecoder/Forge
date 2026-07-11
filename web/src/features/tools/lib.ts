import type {
  ConnectorToolTemplate,
  ToolAuth,
  ToolAuthType,
} from '@forge/contracts'

/** `{placeholder}` or `{{placeholder}}` tokens. Secret refs (`{{secret:key}}`) never match. */
const PLACEHOLDER_PATTERN = /\{{1,2}([a-zA-Z_][a-zA-Z0-9_]*)\}{1,2}/g

/** `{{params.key}}` tokens declared by connector templates. */
const TEMPLATE_PARAM_PATTERN = /\{\{\s*params\.([a-zA-Z_][a-zA-Z0-9_]*)\s*\}\}/g

/** Convert a display name into a machine-safe snake_case tool name. */
export function slugifyToolName(displayName: string): string {
  return displayName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^[^a-z]+/, '')
    .replace(/_+/g, '_')
    .replace(/_+$/, '')
}

/** Unique placeholder names found in a template string, in order of appearance. */
export function extractPlaceholders(template: string): string[] {
  const names = new Set<string>()
  for (const match of template.matchAll(PLACEHOLDER_PATTERN)) {
    names.add(match[1])
  }
  return [...names]
}

/**
 * Parameter keys a connector template expects, derived from `{{params.key}}`
 * tokens in its tool definition (the contract does not declare them directly).
 */
export function extractTemplateParams(tool: ConnectorToolTemplate): string[] {
  const sources = [
    tool.urlTemplate,
    tool.bodyTemplate ?? '',
    ...tool.headers.map((pair) => pair.value),
    ...tool.queryParams.map((pair) => pair.value),
  ]
  const keys = new Set<string>()
  for (const source of sources) {
    for (const match of source.matchAll(TEMPLATE_PARAM_PATTERN)) {
      keys.add(match[1])
    }
  }
  return [...keys]
}

export const AUTH_TYPE_LABELS: Record<ToolAuthType, string> = {
  none: 'No auth',
  api_key: 'API key',
  bearer: 'Bearer',
  basic: 'Basic',
}

/** Secret inputs shown per auth type; keys match what the executor expects. */
export const AUTH_SECRET_FIELDS: Record<
  Exclude<ToolAuthType, 'none'>,
  { key: string; label: string }[]
> = {
  api_key: [{ key: 'api_key', label: 'API key' }],
  bearer: [{ key: 'token', label: 'Bearer token' }],
  basic: [
    { key: 'username', label: 'Username' },
    { key: 'password', label: 'Password' },
  ],
}

/** Auth object for a newly selected type, keeping api_key details when unchanged. */
export function authForType(type: ToolAuthType, current: ToolAuth): ToolAuth {
  if (type === 'api_key') {
    return current.type === 'api_key'
      ? current
      : { type: 'api_key', in: 'header', name: 'X-API-Key' }
  }
  if (type === 'bearer') return { type: 'bearer' }
  if (type === 'basic') return { type: 'basic' }
  return { type: 'none' }
}
