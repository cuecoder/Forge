import type { ToolInputField } from '@forge/contracts';
import { buildZodFromInputFields, validateFieldNames } from './input-schema';

function field(overrides: Partial<ToolInputField>): ToolInputField {
  return {
    name: 'value',
    type: 'string',
    description: 'A value.',
    required: true,
    ...overrides,
  };
}

describe('buildZodFromInputFields', () => {
  it('validates string, number, and boolean fields', () => {
    const schema = buildZodFromInputFields([
      field({ name: 's', type: 'string' }),
      field({ name: 'n', type: 'number' }),
      field({ name: 'b', type: 'boolean' }),
    ]);
    expect(schema.parse({ s: 'x', n: 1.5, b: false })).toEqual({
      s: 'x',
      n: 1.5,
      b: false,
    });
    expect(schema.safeParse({ s: 1, n: 1, b: true }).success).toBe(false);
    expect(schema.safeParse({ s: 'x', n: 'nan', b: true }).success).toBe(false);
    expect(schema.safeParse({ s: 'x', n: 1, b: 'yes' }).success).toBe(false);
  });

  it('rejects missing required fields and allows omitted optional fields', () => {
    const schema = buildZodFromInputFields([
      field({ name: 'must', required: true }),
      field({ name: 'may', required: false }),
    ]);
    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.parse({ must: 'x' })).toEqual({ must: 'x' });
    expect(schema.parse({ must: 'x', may: 'y' })).toEqual({
      must: 'x',
      may: 'y',
    });
  });

  it('restricts enum fields to their enumValues', () => {
    const schema = buildZodFromInputFields([
      field({ name: 'unit', type: 'enum', enumValues: ['metric', 'imperial'] }),
    ]);
    expect(schema.parse({ unit: 'metric' })).toEqual({ unit: 'metric' });
    expect(schema.safeParse({ unit: 'kelvin' }).success).toBe(false);
  });

  it('throws when an enum field declares no values', () => {
    expect(() =>
      buildZodFromInputFields([field({ name: 'unit', type: 'enum' })]),
    ).toThrow(/^ENUM_VALUES_REQUIRED/);
    expect(() =>
      buildZodFromInputFields([
        field({ name: 'unit', type: 'enum', enumValues: [] }),
      ]),
    ).toThrow(/^ENUM_VALUES_REQUIRED/);
  });

  it('attaches field descriptions', () => {
    const schema = buildZodFromInputFields([
      field({ name: 'city', description: 'City to look up.' }),
    ]);
    expect(schema.shape.city.description).toBe('City to look up.');
  });

  it('produces an empty object schema for no fields', () => {
    expect(buildZodFromInputFields([]).parse({})).toEqual({});
  });
});

describe('validateFieldNames', () => {
  it('accepts valid identifiers', () => {
    expect(() =>
      validateFieldNames([
        field({ name: 'valid_name' }),
        field({ name: '_leading' }),
        field({ name: 'camelCase9' }),
      ]),
    ).not.toThrow();
  });

  it.each(['1bad', 'has space', 'has-dash', '', 'emoji✨'])(
    'rejects %p',
    (name) => {
      expect(() => validateFieldNames([field({ name })])).toThrow(
        /^INVALID_FIELD_NAME/,
      );
    },
  );

  it('rejects duplicate names', () => {
    expect(() =>
      validateFieldNames([field({ name: 'dup' }), field({ name: 'dup' })]),
    ).toThrow(/^DUPLICATE_FIELD_NAME/);
  });
});
