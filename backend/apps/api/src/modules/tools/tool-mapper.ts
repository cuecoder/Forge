import { z } from 'zod';
import {
  KeyValuePairSchema,
  ToolInputFieldSchema,
  type HttpMethod,
  type Tool,
  type ToolAuth,
} from '@forge/contracts';
import type { tenantSchema } from '@app/db';
import type { ExecutableTool } from '@app/tools';

type ToolRow = tenantSchema.ToolRow;

const KeyValueListSchema = z.array(KeyValuePairSchema).catch([]);
const InputFieldListSchema = z.array(ToolInputFieldSchema).catch([]);

export function rowAuth(row: ToolRow): ToolAuth {
  switch (row.authType) {
    case 'api_key': {
      const config = row.authConfig ?? {};
      return {
        type: 'api_key',
        in: config.in === 'query' ? 'query' : 'header',
        name: typeof config.name === 'string' ? config.name : '',
      };
    }
    case 'bearer':
      return { type: 'bearer' };
    case 'basic':
      return { type: 'basic' };
    default:
      return { type: 'none' };
  }
}

/** Maps auth from the contract shape to the row's authType/authConfig pair. */
export function authToRow(auth: ToolAuth): {
  authType: string;
  authConfig: Record<string, unknown> | null;
} {
  return {
    authType: auth.type,
    authConfig:
      auth.type === 'api_key' ? { in: auth.in, name: auth.name } : null,
  };
}

/** Maps a tenant `tools` row to the contract Tool response shape. */
export function toToolResponse(row: ToolRow, hasSecrets: boolean): Tool {
  return {
    id: row.id,
    name: row.name,
    displayName: row.displayName,
    description: row.description,
    method: row.method as HttpMethod,
    urlTemplate: row.urlTemplate,
    headers: KeyValueListSchema.parse(row.headers),
    queryParams: KeyValueListSchema.parse(row.queryParams),
    bodyTemplate: row.bodyTemplate,
    auth: rowAuth(row),
    inputFields: InputFieldListSchema.parse(row.inputFields),
    responseMapping: row.responseMapping,
    timeoutMs: row.timeoutMs,
    connectorSlug: row.connectorSlug,
    enabled: row.enabled,
    hasSecrets,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Narrows a tenant `tools` row into the executor's tool definition. */
export function toExecutableTool(row: ToolRow): ExecutableTool {
  return {
    name: row.name,
    description: row.description,
    method: row.method,
    urlTemplate: row.urlTemplate,
    headers: KeyValueListSchema.parse(row.headers),
    queryParams: KeyValueListSchema.parse(row.queryParams),
    bodyTemplate: row.bodyTemplate,
    authType: row.authType,
    authConfig: row.authConfig,
    inputFields: InputFieldListSchema.parse(row.inputFields),
    responseMapping: row.responseMapping,
    timeoutMs: row.timeoutMs,
  };
}

/** True when the error (or its cause) is a Postgres unique violation. */
export function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const candidate = error as { code?: unknown; cause?: unknown };
  if (candidate.code === '23505') {
    return true;
  }
  return (
    typeof candidate.cause === 'object' &&
    candidate.cause !== null &&
    (candidate.cause as { code?: unknown }).code === '23505'
  );
}
