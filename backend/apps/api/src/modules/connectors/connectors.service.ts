import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { CryptoService } from '@app/common';
import {
  TenantConnectionManager,
  tenantContext,
  tenantSchema,
} from '@app/db';
import { findConnectorTemplate } from '@app/tools';
import type {
  ConnectorTemplate,
  InstantiateConnectorRequest,
  Tool,
} from '@forge/contracts';
import {
  authToRow,
  isUniqueViolation,
  toToolResponse,
} from '../tools/tool-mapper';

const { tools, toolSecrets } = tenantSchema;

/** Template string fields a caller may override through `params`. */
const OVERRIDABLE_FIELDS = [
  'displayName',
  'description',
  'urlTemplate',
  'bodyTemplate',
  'responseMapping',
] as const;

/** Derives a valid machine tool name (snake_case) from a human name. */
function toToolName(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const machine = /^[a-z]/.test(slug) ? slug : `tool_${slug}`;
  return machine.replace(/_{2,}/g, '_');
}

@Injectable()
export class ConnectorsService {
  constructor(
    private readonly tenantManager: TenantConnectionManager,
    private readonly crypto: CryptoService,
  ) {}

  async instantiate(
    slug: string,
    dto: InstantiateConnectorRequest,
  ): Promise<Tool> {
    const template = findConnectorTemplate(slug);
    if (!template) {
      throw new NotFoundException({
        code: 'CONNECTOR_NOT_FOUND',
        message: `Unknown connector template "${slug}"`,
      });
    }
    this.assertRequiredSecrets(template, dto.secrets);

    const toolDef = { ...template.tool };
    const params = dto.params ?? {};
    for (const field of OVERRIDABLE_FIELDS) {
      const value = params[field];
      if (typeof value === 'string') {
        toolDef[field] = value;
      }
    }

    const { tenantId } = tenantContext.require();
    const db = await this.tenantManager.get(tenantId);
    const secretEntries = Object.entries(dto.secrets);

    try {
      const row = await db.transaction(async (tx) => {
        const [inserted] = await tx
          .insert(tools)
          .values({
            name: toToolName(dto.name),
            displayName:
              typeof params.displayName === 'string'
                ? params.displayName
                : dto.name,
            description: toolDef.description,
            method: toolDef.method,
            urlTemplate: toolDef.urlTemplate,
            headers: toolDef.headers,
            queryParams: toolDef.queryParams,
            bodyTemplate: toolDef.bodyTemplate,
            ...authToRow(toolDef.auth),
            inputFields: toolDef.inputFields,
            responseMapping: toolDef.responseMapping,
            timeoutMs: toolDef.timeoutMs,
            connectorSlug: template.slug,
            enabled: toolDef.enabled,
          })
          .returning();
        if (secretEntries.length > 0) {
          await tx.insert(toolSecrets).values(
            secretEntries.map(([key, value]) => ({
              toolId: inserted.id,
              key,
              valueEncrypted: this.crypto.encrypt(value),
            })),
          );
        }
        return inserted;
      });
      return toToolResponse(row, secretEntries.length > 0);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException({
          code: 'TOOL_NAME_TAKEN',
          message: `A tool named "${toToolName(dto.name)}" already exists`,
        });
      }
      throw error;
    }
  }

  private assertRequiredSecrets(
    template: ConnectorTemplate,
    secrets: Record<string, string>,
  ): void {
    const missing = template.requiredSecrets
      .filter((secret) => !secrets[secret.key])
      .map((secret) => secret.key);
    if (missing.length > 0) {
      throw new UnprocessableEntityException({
        code: 'MISSING_SECRETS',
        message: `Missing required secrets: ${missing.join(', ')}`,
        details: Object.fromEntries(
          missing.map((key) => [`secrets.${key}`, ['Required']]),
        ),
      });
    }
  }
}
