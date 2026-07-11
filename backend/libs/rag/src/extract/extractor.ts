import * as cheerio from 'cheerio';

export interface ExtractInput {
  buffer: Buffer;
  mimeType: string;
  filename?: string;
}

export interface ExtractResult {
  text: string;
  title?: string;
}

interface PdfParseResult {
  text: string;
  info?: Record<string, unknown>;
}

type PdfParseFn = (data: Buffer | Uint8Array) => Promise<PdfParseResult>;

interface MammothModule {
  extractRawText(input: { buffer: Buffer }): Promise<{ value: string }>;
}

const TEXTUAL_MIME_TYPES = new Set([
  'text/plain',
  'text/markdown',
  'application/json',
]);

const WORDPROCESSINGML_MARKER = 'openxmlformats-officedocument.wordprocessingml';

/** Elements whose contents are never useful as extracted text. */
const HTML_DROP_SELECTOR = 'script, style, noscript, nav, footer';

/** Block-level elements that should produce line breaks in extracted text. */
const HTML_BLOCK_SELECTOR = [
  'p',
  'div',
  'section',
  'article',
  'header',
  'main',
  'aside',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'ul',
  'ol',
  'li',
  'table',
  'tr',
  'blockquote',
  'pre',
  'form',
  'hr',
].join(', ');

function unsupportedMediaTypeError(mimeType: string): Error & { code: string } {
  const error = new Error(
    `Unsupported media type: ${mimeType}`,
  ) as Error & { code: string };
  error.code = 'UNSUPPORTED_MEDIA_TYPE';
  return error;
}

function normalizeMimeType(mimeType: string): string {
  return mimeType.split(';')[0].trim().toLowerCase();
}

function titleFromFilename(filename?: string): string | undefined {
  if (!filename) {
    return undefined;
  }
  const base = filename.replace(/\\/g, '/').split('/').pop() ?? filename;
  const withoutExtension = base.replace(/\.[^.]+$/, '').trim();
  return withoutExtension.length > 0 ? withoutExtension : undefined;
}

async function extractPdf(input: ExtractInput): Promise<ExtractResult> {
  const imported = (await import('pdf-parse')) as unknown as
    | PdfParseFn
    | { default: PdfParseFn };
  const pdfParse = typeof imported === 'function' ? imported : imported.default;
  // The bundled pdf.js misreads Buffers that are views into Node's shared
  // allocation pool (nonzero byteOffset), so pass a zero-offset copy.
  const data = await pdfParse(Uint8Array.from(input.buffer));
  const infoTitle =
    typeof data.info?.Title === 'string' && data.info.Title.trim().length > 0
      ? data.info.Title.trim()
      : undefined;
  return {
    text: data.text,
    title: infoTitle ?? titleFromFilename(input.filename),
  };
}

async function extractDocx(input: ExtractInput): Promise<ExtractResult> {
  const imported = (await import('mammoth')) as unknown as
    | MammothModule
    | { default: MammothModule };
  const mammoth = 'extractRawText' in imported ? imported : imported.default;
  const result = await mammoth.extractRawText({ buffer: input.buffer });
  return {
    text: result.value,
    title: titleFromFilename(input.filename),
  };
}

function extractHtml(input: ExtractInput): ExtractResult {
  const $ = cheerio.load(input.buffer.toString('utf8'));

  const titleTag = $('title').first().text().trim();
  const firstH1 = $('h1').first().text().trim();
  const title =
    titleTag.length > 0 ? titleTag : firstH1.length > 0 ? firstH1 : undefined;

  $(HTML_DROP_SELECTOR).remove();
  $('br').replaceWith('\n');
  $(HTML_BLOCK_SELECTOR).each((_, element) => {
    const node = $(element);
    node.prepend('\n');
    node.append('\n');
  });

  const body = $('body');
  const rawText = body.length > 0 ? body.text() : $.root().text();
  const text = rawText
    .split('\n')
    .map((line) => line.replace(/[ \t\u00a0]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { text, title };
}

/**
 * Heuristic: content looks textual when fewer than 5% of the bytes in the
 * first 1 KiB are non-printable control characters.
 */
function looksTextual(buffer: Buffer): boolean {
  if (buffer.length === 0) {
    return true;
  }
  const sample = buffer.subarray(0, 1024);
  let nonPrintable = 0;
  for (const byte of sample) {
    const isControl =
      (byte < 0x20 && byte !== 0x09 && byte !== 0x0a && byte !== 0x0d) ||
      byte === 0x7f;
    if (isControl) {
      nonPrintable += 1;
    }
  }
  return nonPrintable / sample.length < 0.05;
}

/**
 * Extracts plain text (and a best-effort title) from a document buffer.
 * Throws an Error with `code = 'UNSUPPORTED_MEDIA_TYPE'` when the content
 * cannot be interpreted as text.
 */
export async function extractText(input: ExtractInput): Promise<ExtractResult> {
  const mimeType = normalizeMimeType(input.mimeType);

  if (mimeType === 'application/pdf') {
    return extractPdf(input);
  }
  if (mimeType.includes(WORDPROCESSINGML_MARKER)) {
    return extractDocx(input);
  }
  if (mimeType === 'text/html' || mimeType === 'application/xhtml+xml') {
    return extractHtml(input);
  }
  if (TEXTUAL_MIME_TYPES.has(mimeType) || mimeType.startsWith('text/')) {
    return {
      text: input.buffer.toString('utf8'),
      title: titleFromFilename(input.filename),
    };
  }
  if (looksTextual(input.buffer)) {
    return {
      text: input.buffer.toString('utf8'),
      title: titleFromFilename(input.filename),
    };
  }
  throw unsupportedMediaTypeError(input.mimeType);
}
