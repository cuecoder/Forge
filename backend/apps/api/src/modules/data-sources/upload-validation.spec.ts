import { Readable } from 'node:stream';
import {
  ALLOWED_UPLOAD_MIME_TYPES,
  decideUploadFile,
  isAllowedUploadMime,
  isDuplicate,
  magicBytesMatchClaim,
  normalizeMimeType,
  sanitizeExtension,
  sha256OfStream,
} from './upload-validation';

const PDF_MIME = 'application/pdf';
const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

describe('normalizeMimeType', () => {
  it('strips parameters and lowercases', () => {
    expect(normalizeMimeType('Text/Plain; charset=UTF-8')).toBe('text/plain');
    expect(normalizeMimeType('application/pdf')).toBe('application/pdf');
  });
});

describe('isAllowedUploadMime', () => {
  it.each([...ALLOWED_UPLOAD_MIME_TYPES])('allows %s', (mime) => {
    expect(isAllowedUploadMime(mime)).toBe(true);
  });

  it('allows allowlisted types with parameters', () => {
    expect(isAllowedUploadMime('text/plain; charset=utf-8')).toBe(true);
  });

  it.each([
    'application/zip',
    'image/png',
    'application/x-msdownload',
    'video/mp4',
    'application/octet-stream',
  ])('rejects %s', (mime) => {
    expect(isAllowedUploadMime(mime)).toBe(false);
  });
});

describe('magicBytesMatchClaim', () => {
  it('accepts pdf when the sniffed type is pdf', () => {
    expect(magicBytesMatchClaim(PDF_MIME, PDF_MIME)).toBe(true);
  });

  it('rejects pdf when the sniffed type differs', () => {
    expect(magicBytesMatchClaim(PDF_MIME, 'application/zip')).toBe(false);
  });

  it('rejects pdf when nothing was sniffed', () => {
    expect(magicBytesMatchClaim(PDF_MIME, undefined)).toBe(false);
  });

  it('accepts docx only when the sniffed type is docx', () => {
    expect(magicBytesMatchClaim(DOCX_MIME, DOCX_MIME)).toBe(true);
    expect(magicBytesMatchClaim(DOCX_MIME, 'application/zip')).toBe(false);
    expect(magicBytesMatchClaim(DOCX_MIME, undefined)).toBe(false);
  });

  it.each(['text/plain', 'text/html', 'text/markdown', 'application/json'])(
    'accepts %s when no signature was detected',
    (mime) => {
      expect(magicBytesMatchClaim(mime, undefined)).toBe(true);
    },
  );

  it('rejects text types hiding binary content', () => {
    expect(magicBytesMatchClaim('text/plain', 'application/pdf')).toBe(false);
    expect(magicBytesMatchClaim('application/json', 'image/png')).toBe(false);
  });
});

describe('sanitizeExtension', () => {
  it('keeps simple lowercase extensions', () => {
    expect(sanitizeExtension('report.PDF')).toBe('.pdf');
    expect(sanitizeExtension('notes.md')).toBe('.md');
    expect(sanitizeExtension('archive.docx')).toBe('.docx');
  });

  it('drops missing or unsafe extensions', () => {
    expect(sanitizeExtension('README')).toBe('');
    expect(sanitizeExtension('weird.pdf ')).toBe('');
    expect(sanitizeExtension('trailing.')).toBe('');
    expect(sanitizeExtension('evil.p/df')).toBe('');
    expect(sanitizeExtension('long.aaaaaaaaaaa')).toBe('');
  });
});

describe('isDuplicate', () => {
  it('flags hashes already known', () => {
    expect(isDuplicate('abc', new Set(['abc']))).toBe(true);
    expect(isDuplicate('abc', new Set(['def']))).toBe(false);
    expect(isDuplicate('abc', new Set())).toBe(false);
  });
});

describe('decideUploadFile', () => {
  const base = {
    claimedMime: 'text/plain',
    detectedMime: undefined,
    contentHash: 'hash-1',
    knownHashes: new Set<string>(),
  };

  it('accepts a clean allowlisted file', () => {
    expect(decideUploadFile(base)).toEqual({ action: 'accept' });
  });

  it('rejects disallowed mime types first', () => {
    const decision = decideUploadFile({
      ...base,
      claimedMime: 'application/zip',
      knownHashes: new Set(['hash-1']),
    });
    expect(decision.action).toBe('reject');
    if (decision.action === 'reject') {
      expect(decision.reason).toContain('application/zip');
    }
  });

  it('rejects magic-byte mismatches before deduping', () => {
    const decision = decideUploadFile({
      ...base,
      claimedMime: PDF_MIME,
      detectedMime: 'application/zip',
      knownHashes: new Set(['hash-1']),
    });
    expect(decision.action).toBe('reject');
  });

  it('skips duplicates of existing documents', () => {
    expect(
      decideUploadFile({ ...base, knownHashes: new Set(['hash-1']) }),
    ).toEqual({ action: 'skip_duplicate' });
  });

  it('skips duplicates within the same batch as hashes are accumulated', () => {
    const knownHashes = new Set<string>();
    expect(decideUploadFile({ ...base, knownHashes })).toEqual({
      action: 'accept',
    });
    knownHashes.add(base.contentHash);
    expect(decideUploadFile({ ...base, knownHashes })).toEqual({
      action: 'skip_duplicate',
    });
  });

  it('accepts a pdf whose signature matches', () => {
    expect(
      decideUploadFile({
        ...base,
        claimedMime: PDF_MIME,
        detectedMime: PDF_MIME,
      }),
    ).toEqual({ action: 'accept' });
  });
});

describe('sha256OfStream', () => {
  it('hashes stream contents to the known sha256 vector', async () => {
    await expect(sha256OfStream(Readable.from(['abc']))).resolves.toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('hashes multi-chunk streams identically to concatenated input', async () => {
    const chunked = await sha256OfStream(Readable.from(['a', 'b', 'c']));
    expect(chunked).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('hashes the empty stream', async () => {
    await expect(sha256OfStream(Readable.from([]))).resolves.toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
  });
});
