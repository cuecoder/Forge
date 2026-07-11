import { Injectable } from '@nestjs/common';
import { EnvService, guardedFetch } from '@app/common';
import type { KeyValuePair, ToolInputField } from '@forge/contracts';
import { buildZodFromInputFields } from './input-schema';
import { applyMapping } from './response-mapper';
import { renderSecrets, renderTemplate } from './template';

/** Replacement for secret values in request previews and error messages. */
export const SECRET_MASK = '•••';
/** Hard ceiling applied to per-tool timeouts. */
export const MAX_TIMEOUT_MS = 30000;
/** Response bodies are truncated beyond this size. */
export const MAX_RESPONSE_BYTES = 262144;

const BODY_METHODS = new Set(['POST', 'PUT', 'PATCH']);

/**
 * The subset of a `tools` row the executor needs. Matches the tenant-schema
 * `ToolRow` shape with jsonb columns narrowed to their contract types.
 */
export interface ExecutableTool {
  name: string;
  description: string;
  method: string;
  urlTemplate: string;
  headers: KeyValuePair[];
  queryParams: KeyValuePair[];
  bodyTemplate: string | null;
  authType: string;
  authConfig: Record<string, unknown> | null;
  inputFields: ToolInputField[];
  responseMapping: string | null;
  timeoutMs: number;
}

export interface ToolExecuteInput {
  tool: ExecutableTool;
  args: Record<string, unknown>;
  secrets: Record<string, string>;
}

export interface ToolExecuteResult {
  /** HTTP status returned by the upstream endpoint. */
  status: number;
  durationMs: number;
  /** Outgoing request preview with secret values masked. */
  request: { method: string; url: string; headers: Record<string, string> };
  rawBody: unknown;
  mappedResult: unknown;
}

/**
 * Every string derived from a secret that may surface in URLs, headers, or
 * upstream error messages: the raw values, their URI-encoded forms, and the
 * basic-auth credential encoding.
 */
function secretScrubCandidates(secrets: Record<string, string>): string[] {
  const candidates = new Set<string>();
  for (const value of Object.values(secrets)) {
    if (!value) continue;
    candidates.add(value);
    const encoded = encodeURIComponent(value);
    if (encoded !== value) {
      candidates.add(encoded);
    }
  }
  if (secrets.username !== undefined && secrets.password !== undefined) {
    candidates.add(
      Buffer.from(`${secrets.username}:${secrets.password}`).toString('base64'),
    );
  }
  // Longest first so substrings of longer secrets do not leave fragments.
  return [...candidates].sort((a, b) => b.length - a.length);
}

/** Replaces every occurrence of any secret-derived value with the mask. */
export function scrubSecrets(
  text: string,
  secrets: Record<string, string>,
): string {
  let out = text;
  for (const candidate of secretScrubCandidates(secrets)) {
    out = out.split(candidate).join(SECRET_MASK);
  }
  return out;
}

function requireSecret(secrets: Record<string, string>, key: string): string {
  const value = secrets[key];
  if (value === undefined || value === '') {
    throw new Error(`MISSING_SECRET: no value stored for secret "${key}"`);
  }
  return value;
}

function hasHeader(headers: Record<string, string>, name: string): boolean {
  const lower = name.toLowerCase();
  return Object.keys(headers).some((key) => key.toLowerCase() === lower);
}

function findHeader(
  headers: Record<string, string>,
  name: string,
): string | undefined {
  const lower = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === lower) {
      return value;
    }
  }
  return undefined;
}

/**
 * Executes a stored HTTP tool definition: validates arguments, renders the
 * request template, injects auth secrets, fires the SSRF-guarded request, and
 * maps the response. Secret values never appear in the returned request
 * preview or in thrown errors.
 */
@Injectable()
export class ToolExecutorService {
  constructor(private readonly envService: EnvService) {}

  async execute(input: ToolExecuteInput): Promise<ToolExecuteResult> {
    const startedAt = Date.now();
    try {
      return await this.run(input, startedAt);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(scrubSecrets(message, input.secrets));
    }
  }

  private async run(
    { tool, args, secrets }: ToolExecuteInput,
    startedAt: number,
  ): Promise<ToolExecuteResult> {
    const vars = this.validateArgs(tool, args);
    const method = tool.method.toUpperCase();

    // URL: secrets first (templates may embed whole-URL secrets), then args
    // with per-segment URI encoding.
    const rendered = renderTemplate(
      renderSecrets(tool.urlTemplate, secrets),
      vars,
      { uriEncode: true },
    );
    let url: URL;
    try {
      url = new URL(rendered);
    } catch {
      throw new Error(`INVALID_URL: rendered URL is not valid: ${rendered}`);
    }

    for (const param of tool.queryParams) {
      url.searchParams.append(
        param.name,
        renderTemplate(renderSecrets(param.value, secrets), vars),
      );
    }

    const headers: Record<string, string> = {};
    for (const header of tool.headers) {
      headers[header.name] = renderTemplate(
        renderSecrets(header.value, secrets),
        vars,
      );
    }

    this.injectAuth(tool, secrets, url, headers);

    let body: string | undefined;
    if (BODY_METHODS.has(method) && tool.bodyTemplate) {
      body = renderTemplate(renderSecrets(tool.bodyTemplate, secrets), vars);
      if (!hasHeader(headers, 'content-type')) {
        headers['content-type'] = 'application/json';
      }
    }

    const allowlist = (this.envService.env.TOOL_EGRESS_ALLOWLIST ?? '')
      .split(',')
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0);
    const timeoutMs = Math.min(Math.max(tool.timeoutMs, 1), MAX_TIMEOUT_MS);

    const response = await guardedFetch(
      url.toString(),
      { method, headers, body },
      { timeoutMs, maxBytes: MAX_RESPONSE_BYTES, allowlist },
    );

    const contentType = findHeader(response.headers, 'content-type') ?? '';
    let rawBody: unknown = response.body;
    if (/\bjson\b/i.test(contentType)) {
      try {
        rawBody = JSON.parse(response.body);
      } catch {
        rawBody = response.body;
      }
    }

    return {
      status: response.status,
      durationMs: Date.now() - startedAt,
      request: {
        method,
        url: scrubSecrets(url.toString(), secrets),
        headers: Object.fromEntries(
          Object.entries(headers).map(([name, value]) => [
            name,
            scrubSecrets(value, secrets),
          ]),
        ),
      },
      rawBody,
      mappedResult: applyMapping(rawBody, tool.responseMapping),
    };
  }

  private validateArgs(
    tool: ExecutableTool,
    args: Record<string, unknown>,
  ): Record<string, string | number | boolean> {
    const schema = buildZodFromInputFields(tool.inputFields);
    const result = schema.safeParse(args);
    if (!result.success) {
      const issues = result.error.issues
        .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
        .join('; ');
      throw new Error(`INVALID_ARGS: ${issues}`);
    }
    const vars: Record<string, string | number | boolean> = {};
    for (const [key, value] of Object.entries(result.data)) {
      if (
        typeof value === 'string' ||
        typeof value === 'number' ||
        typeof value === 'boolean'
      ) {
        vars[key] = value;
      }
    }
    return vars;
  }

  private injectAuth(
    tool: ExecutableTool,
    secrets: Record<string, string>,
    url: URL,
    headers: Record<string, string>,
  ): void {
    switch (tool.authType) {
      case 'none':
        return;
      case 'api_key': {
        const key = requireSecret(secrets, 'api_key');
        const config = tool.authConfig ?? {};
        const name = typeof config.name === 'string' ? config.name : '';
        if (!name) {
          throw new Error(
            'AUTH_CONFIG_INVALID: api_key auth requires a header or query parameter name',
          );
        }
        if (config.in === 'query') {
          url.searchParams.set(name, key);
        } else {
          headers[name] = key;
        }
        return;
      }
      case 'bearer': {
        headers['Authorization'] = `Bearer ${requireSecret(secrets, 'token')}`;
        return;
      }
      case 'basic': {
        const username = requireSecret(secrets, 'username');
        const password = requireSecret(secrets, 'password');
        const encoded = Buffer.from(`${username}:${password}`).toString(
          'base64',
        );
        headers['Authorization'] = `Basic ${encoded}`;
        return;
      }
      default:
        throw new Error(`UNSUPPORTED_AUTH_TYPE: "${tool.authType}"`);
    }
  }
}
