/**
 * Subset-JSONPath response mapping. Supported grammar:
 *
 *   path     := '$' segment*
 *   segment  := '.' identifier | '[' digits ']'
 *
 * Examples: `$`, `$.data.items`, `$.a[0].b`, `$[1].a`.
 *
 * Hand-rolled parser — no dependencies, no dynamic evaluation.
 */

type PathSegment =
  | { kind: 'key'; key: string }
  | { kind: 'index'; index: number };

const IDENTIFIER_CHAR_RE = /[A-Za-z0-9_$-]/;

function syntaxError(path: string, reason: string): Error {
  return new Error(`MAPPING_SYNTAX: invalid mapping path "${path}" — ${reason}`);
}

/** Parses a mapping path into traversal segments. Throws on invalid syntax. */
export function parseMappingPath(path: string): PathSegment[] {
  if (path[0] !== '$') {
    throw syntaxError(path, 'path must start with "$"');
  }
  const segments: PathSegment[] = [];
  let i = 1;
  while (i < path.length) {
    const ch = path[i];
    if (ch === '.') {
      i += 1;
      const start = i;
      while (i < path.length && IDENTIFIER_CHAR_RE.test(path[i])) {
        i += 1;
      }
      if (i === start) {
        throw syntaxError(path, `expected a property name after "." at position ${start}`);
      }
      segments.push({ kind: 'key', key: path.slice(start, i) });
    } else if (ch === '[') {
      i += 1;
      const start = i;
      while (i < path.length && path[i] >= '0' && path[i] <= '9') {
        i += 1;
      }
      if (i === start) {
        throw syntaxError(path, `expected an array index after "[" at position ${start}`);
      }
      if (path[i] !== ']') {
        throw syntaxError(path, `expected "]" at position ${i}`);
      }
      segments.push({ kind: 'index', index: Number(path.slice(start, i)) });
      i += 1;
    } else {
      throw syntaxError(path, `unexpected character "${ch}" at position ${i}`);
    }
  }
  return segments;
}

/**
 * Applies a mapping path to a parsed response body. A null/empty path returns
 * the data unchanged; a path that traverses into missing data returns null;
 * invalid path syntax throws.
 */
export function applyMapping(data: unknown, path: string | null): unknown {
  if (path === null) {
    return data;
  }
  const trimmed = path.trim();
  if (trimmed === '') {
    return data;
  }
  const segments = parseMappingPath(trimmed);
  let current: unknown = data;
  for (const segment of segments) {
    if (current === null || current === undefined) {
      return null;
    }
    if (segment.kind === 'index') {
      if (!Array.isArray(current)) {
        return null;
      }
      current = current[segment.index];
    } else {
      if (
        typeof current !== 'object' ||
        current === null ||
        Array.isArray(current)
      ) {
        return null;
      }
      current = (current as Record<string, unknown>)[segment.key];
    }
  }
  return current === undefined ? null : current;
}
