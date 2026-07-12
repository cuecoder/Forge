import {
  extractPlaceholders,
  renderSecrets,
  renderTemplate,
} from './template';

describe('renderTemplate', () => {
  it('replaces placeholders with string, number, and boolean values', () => {
    expect(
      renderTemplate('/users/{id}?limit={limit}&active={active}', {
        id: 'u1',
        limit: 25,
        active: true,
      }),
    ).toBe('/users/u1?limit=25&active=true');
  });

  it('replaces repeated placeholders everywhere they appear', () => {
    expect(renderTemplate('{a}-{a}-{b}', { a: 'x', b: 'y' })).toBe('x-x-y');
  });

  it('throws MISSING_TEMPLATE_VAR for an unknown placeholder', () => {
    expect(() => renderTemplate('/users/{id}', {})).toThrow(
      /^MISSING_TEMPLATE_VAR/,
    );
    expect(() => renderTemplate('/users/{id}', { other: 'x' })).toThrow(
      /"\{id\}"/,
    );
  });

  it('URI-encodes values when uriEncode is set', () => {
    expect(
      renderTemplate('/search/{q}', { q: 'a b/c&d' }, { uriEncode: true }),
    ).toBe('/search/a%20b%2Fc%26d');
  });

  it('does not encode values by default', () => {
    expect(renderTemplate('/search/{q}', { q: 'a b' })).toBe('/search/a b');
  });

  it('leaves secret placeholders untouched', () => {
    expect(renderTemplate('{{secret:key}}/{id}', { id: '7' })).toBe(
      '{{secret:key}}/7',
    );
  });
});

describe('renderSecrets', () => {
  it('replaces {{secret:key}} placeholders', () => {
    expect(
      renderSecrets('Bearer {{secret:token}} at {{secret:webhook_url}}', {
        token: 't-1',
        webhook_url: 'https://hooks.example.com/x',
      }),
    ).toBe('Bearer t-1 at https://hooks.example.com/x');
  });

  it('throws MISSING_SECRET for an unstored secret', () => {
    expect(() => renderSecrets('{{secret:api_key}}', {})).toThrow(
      /^MISSING_SECRET/,
    );
  });

  it('leaves plain {name} placeholders untouched', () => {
    expect(renderSecrets('/users/{id}', { id: 'nope' })).toBe('/users/{id}');
  });
});

describe('extractPlaceholders', () => {
  it('returns unique placeholder names in order of appearance', () => {
    expect(extractPlaceholders('/a/{x}/{y}?x={x}&z={z}')).toEqual([
      'x',
      'y',
      'z',
    ]);
  });

  it('returns an empty list when there are no placeholders', () => {
    expect(extractPlaceholders('/plain/path')).toEqual([]);
  });

  it('ignores secret placeholders', () => {
    expect(extractPlaceholders('{{secret:key}}/{id}')).toEqual(['id']);
  });
});
