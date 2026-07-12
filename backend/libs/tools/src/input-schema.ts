import { z } from 'zod';
import type { ToolInputField } from '@forge/contracts';

/** Field names double as template placeholders and model-facing parameter names. */
export const FIELD_NAME_RE = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

/** Throws when any field name is invalid or duplicated. */
export function validateFieldNames(fields: ToolInputField[]): void {
  const seen = new Set<string>();
  for (const field of fields) {
    if (!FIELD_NAME_RE.test(field.name)) {
      throw new Error(
        `INVALID_FIELD_NAME: "${field.name}" must match ${FIELD_NAME_RE.source}`,
      );
    }
    if (seen.has(field.name)) {
      throw new Error(`DUPLICATE_FIELD_NAME: "${field.name}" is declared twice`);
    }
    seen.add(field.name);
  }
}

/**
 * Builds the zod object schema the model's arguments must satisfy for a
 * stored tool definition.
 */
export function buildZodFromInputFields(
  fields: ToolInputField[],
): z.ZodObject<Record<string, z.ZodType>> {
  validateFieldNames(fields);
  const shape: Record<string, z.ZodType> = {};
  for (const field of fields) {
    let schema: z.ZodType;
    switch (field.type) {
      case 'string':
        schema = z.string();
        break;
      case 'number':
        schema = z.number();
        break;
      case 'boolean':
        schema = z.boolean();
        break;
      case 'enum': {
        const values = field.enumValues ?? [];
        if (values.length === 0) {
          throw new Error(
            `ENUM_VALUES_REQUIRED: enum field "${field.name}" declares no enumValues`,
          );
        }
        schema = z.enum(values as [string, ...string[]]);
        break;
      }
    }
    schema = schema.describe(field.description);
    shape[field.name] = field.required ? schema : schema.optional();
  }
  return z.object(shape);
}
