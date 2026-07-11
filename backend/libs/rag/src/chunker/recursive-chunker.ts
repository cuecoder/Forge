/**
 * Recursive character text chunker.
 *
 * Splits text along a hierarchy of separators (paragraph, line, sentence,
 * word) and falls back to a hard code-point split for unbroken tokens.
 * Consecutive chunks share an overlap taken from the previous chunk's tail,
 * snapped to a whitespace boundary when possible.
 */

export interface ChunkOptions {
  /** Maximum chunk length in characters (UTF-16 code units). Default 1000. */
  chunkSize?: number;
  /** Approximate overlap carried between consecutive chunks. Default 150. */
  chunkOverlap?: number;
}

const SEPARATORS = ['\n\n', '\n', '. ', ' '] as const;

const DEFAULT_CHUNK_SIZE = 1000;
const DEFAULT_CHUNK_OVERLAP = 150;

function isHighSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdbff;
}

function isLowSurrogate(code: number): boolean {
  return code >= 0xdc00 && code <= 0xdfff;
}

/**
 * Splits a string into pieces of at most `size` code units without ever
 * splitting a surrogate pair. A single astral character with `size === 1`
 * is emitted whole (2 code units) since a pair must never be broken.
 */
function hardSplit(text: string, size: number): string[] {
  const out: string[] = [];
  let index = 0;
  while (index < text.length) {
    let end = Math.min(index + size, text.length);
    if (
      end < text.length &&
      isHighSurrogate(text.charCodeAt(end - 1)) &&
      isLowSurrogate(text.charCodeAt(end))
    ) {
      end -= 1;
    }
    if (end <= index) {
      // size === 1 landed inside a surrogate pair; emit the whole pair.
      end = index + 2;
    }
    out.push(text.slice(index, end));
    index = end;
  }
  return out;
}

/**
 * Recursively splits `text` into segments no longer than `chunkSize`,
 * trying separators in order and hard-splitting as a last resort.
 * Separators are kept attached to the preceding segment so that
 * concatenating all segments reproduces the input exactly.
 */
function splitSegments(
  text: string,
  chunkSize: number,
  separatorIndex: number,
): string[] {
  if (text.length === 0) {
    return [];
  }
  if (text.length <= chunkSize) {
    return [text];
  }
  if (separatorIndex >= SEPARATORS.length) {
    return hardSplit(text, chunkSize);
  }
  const separator = SEPARATORS[separatorIndex];
  if (!text.includes(separator)) {
    return splitSegments(text, chunkSize, separatorIndex + 1);
  }
  const rawParts = text.split(separator);
  const out: string[] = [];
  for (let i = 0; i < rawParts.length; i += 1) {
    const part =
      i < rawParts.length - 1 ? rawParts[i] + separator : rawParts[i];
    if (part.length === 0) {
      continue;
    }
    if (part.length <= chunkSize) {
      out.push(part);
    } else {
      out.push(...splitSegments(part, chunkSize, separatorIndex + 1));
    }
  }
  return out;
}

/**
 * Takes up to `overlap` trailing characters from `previous`, moving the
 * start forward to the nearest whitespace boundary when one exists inside
 * the window, and never starting on the low half of a surrogate pair.
 */
function takeOverlap(previous: string, overlap: number): string {
  if (overlap <= 0 || previous.length === 0) {
    return '';
  }
  if (previous.length <= overlap) {
    return previous;
  }
  let start = previous.length - overlap;
  const window = previous.slice(start);
  const whitespaceMatch = /\s/.exec(window);
  if (whitespaceMatch) {
    let boundary = start + whitespaceMatch.index;
    while (boundary < previous.length && /\s/.test(previous[boundary])) {
      boundary += 1;
    }
    return boundary < previous.length ? previous.slice(boundary) : '';
  }
  if (isLowSurrogate(previous.charCodeAt(start))) {
    start += 1;
  }
  return previous.slice(start);
}

/**
 * Splits `text` into chunks of at most `chunkSize` characters with roughly
 * `chunkOverlap` characters of overlap between consecutive chunks.
 * Returns [] for empty or whitespace-only input. Chunks are trimmed and
 * empty chunks are dropped.
 */
export function chunkText(text: string, options: ChunkOptions = {}): string[] {
  const chunkSize = Math.max(1, Math.floor(options.chunkSize ?? DEFAULT_CHUNK_SIZE));
  let chunkOverlap = Math.max(
    0,
    Math.floor(options.chunkOverlap ?? DEFAULT_CHUNK_OVERLAP),
  );
  if (chunkOverlap >= chunkSize) {
    chunkOverlap = Math.floor(chunkSize / 4);
  }

  if (!text || text.trim().length === 0) {
    return [];
  }

  const segments = splitSegments(text, chunkSize, 0);
  const chunks: string[] = [];
  let current = '';

  const flush = (): void => {
    const trimmed = current.trim();
    if (trimmed.length > 0) {
      chunks.push(trimmed);
    }
  };

  for (const segment of segments) {
    if (current.length === 0 || current.length + segment.length <= chunkSize) {
      current += segment;
      continue;
    }
    flush();
    let overlapText = takeOverlap(current, chunkOverlap);
    if (overlapText.length + segment.length > chunkSize) {
      const allowed = chunkSize - segment.length;
      overlapText = allowed > 0 ? takeOverlap(current, allowed) : '';
    }
    current = overlapText + segment;
  }
  flush();

  return chunks;
}
