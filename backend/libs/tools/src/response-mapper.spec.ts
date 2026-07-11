import { applyMapping } from './response-mapper';

describe('applyMapping', () => {
  const data = {
    a: { b: 'nested' },
    items: [{ id: 1 }, { id: 2 }],
    count: 0,
    flag: false,
    nil: null,
  };

  describe('identity', () => {
    it.each([null, '', '   ', '$'])('path %p returns data unchanged', (path) => {
      expect(applyMapping(data, path as string | null)).toBe(data);
    });
  });

  describe('traversal', () => {
    it.each<[string, unknown]>([
      ['$.a.b', 'nested'],
      ['$.items[0].id', 1],
      ['$.items[1]', { id: 2 }],
      ['$.count', 0],
      ['$.flag', false],
      ['$.nil', null],
    ])('%s → %p', (path, expected) => {
      expect(applyMapping(data, path)).toEqual(expected);
    });

    it('supports a leading array index', () => {
      expect(applyMapping([{ a: 'x' }, { a: 'y' }], '$[1].a')).toBe('y');
    });
  });

  describe('missing traversal returns null', () => {
    it.each([
      ['$.missing'],
      ['$.a.b.c'],
      ['$.items[9]'],
      ['$.items[0].missing'],
      ['$.a[0]'], // indexing a non-array
      ['$.count.x'], // key on a primitive
      ['$.nil.x'], // key on null
      ['$.items.id'], // named key on an array
    ])('%s → null', (path) => {
      expect(applyMapping(data, path)).toBeNull();
    });

    it('returns null for any path over undefined data', () => {
      expect(applyMapping(undefined, '$.a')).toBeNull();
    });
  });

  describe('invalid syntax throws MAPPING_SYNTAX', () => {
    it.each([
      ['a.b'],
      ['.a'],
      ['$.'],
      ['$..a'],
      ['$['],
      ['$[]'],
      ['$[abc]'],
      ['$[1'],
      ['$x'],
      ['$.a b'],
      ['$.a["b"]'],
    ])('%s', (path) => {
      expect(() => applyMapping(data, path)).toThrow(/^MAPPING_SYNTAX/);
    });
  });
});
