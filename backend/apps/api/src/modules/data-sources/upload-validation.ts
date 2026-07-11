import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { extname } from 'node:path';
import { pipeline } from 'node:stream/promises';

/** Mime types accepted for direct file uploads. */
export const ALLOWED_UPLOAD_MIME_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/html',
  'text/plain',
  'text/markdown',
  'application/json',
] as const;

const ALLOWED_MIME_SET: ReadonlySet<string> = new Set(
  ALLOWED_UPLOAD_MIME_TYPES,
);

/**
 * Allowlisted types carrying a reliable magic-byte signature: the sniffed
 * type must equal the claimed type. The remaining allowlisted types are
 * text-based and have no signature, so the sniffer must detect nothing.
 */
const SIGNATURE_ENFORCED_MIME_TYPES: ReadonlySet<string> = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

/** Strips parameters (e.g. `; charset=utf-8`) and lowercases a mime type. */
export function normalizeMimeType(mimeType: string): string {
  return mimeType.split(';')[0].trim().toLowerCase();
}

export function isAllowedUploadMime(mimeType: string): boolean {
  return ALLOWED_MIME_SET.has(normalizeMimeType(mimeType));
}

/**
 * Whether a magic-byte sniff result is consistent with the claimed mime type.
 * `detectedMime` is `undefined` when the sniffer found no known signature,
 * which is expected (and required) for the text-based allowlisted types.
 */
export function magicBytesMatchClaim(
  claimedMime: string,
  detectedMime: string | undefined,
): boolean {
  const claimed = normalizeMimeType(claimedMime);
  if (SIGNATURE_ENFORCED_MIME_TYPES.has(claimed)) {
    return (
      detectedMime !== undefined && normalizeMimeType(detectedMime) === claimed
    );
  }
  return detectedMime === undefined;
}

/**
 * Lowercased extension of `fileName` when it is a safe `.alphanumeric`
 * suffix (max 10 chars), otherwise an empty string. Used to build stored
 * filenames, so anything unusual is dropped rather than sanitized in place.
 */
export function sanitizeExtension(fileName: string): string {
  const ext = extname(fileName).toLowerCase();
  return /^\.[a-z0-9]{1,10}$/.test(ext) ? ext : '';
}

/** Dedupe decision: a hash already known for this data source is a duplicate. */
export function isDuplicate(
  contentHash: string,
  knownHashes: ReadonlySet<string>,
): boolean {
  return knownHashes.has(contentHash);
}

export type UploadFileDecision =
  | { action: 'accept' }
  | { action: 'skip_duplicate' }
  | { action: 'reject'; reason: string };

export interface UploadFileCheck {
  /** Mime type claimed by the client for this file part. */
  claimedMime: string;
  /** Mime type detected from magic bytes, or undefined when none matched. */
  detectedMime: string | undefined;
  /** sha256 hex digest of the file contents. */
  contentHash: string;
  /**
   * Content hashes already present for the target data source, plus hashes
   * accepted earlier in the same batch.
   */
  knownHashes: ReadonlySet<string>;
}

/**
 * Full acceptance decision for one uploaded file: mime allowlist, magic-byte
 * consistency, then content-hash dedupe (in that order).
 */
export function decideUploadFile(check: UploadFileCheck): UploadFileDecision {
  if (!isAllowedUploadMime(check.claimedMime)) {
    return {
      action: 'reject',
      reason: `unsupported file type '${normalizeMimeType(check.claimedMime)}'`,
    };
  }
  if (!magicBytesMatchClaim(check.claimedMime, check.detectedMime)) {
    return {
      action: 'reject',
      reason: 'file content does not match its declared type',
    };
  }
  if (isDuplicate(check.contentHash, check.knownHashes)) {
    return { action: 'skip_duplicate' };
  }
  return { action: 'accept' };
}

/** sha256 hex digest of a readable stream. */
export async function sha256OfStream(
  stream: NodeJS.ReadableStream,
): Promise<string> {
  const hash = createHash('sha256');
  await pipeline(stream, hash);
  return hash.digest('hex');
}

/** sha256 hex digest of a file on disk, streamed to bound memory usage. */
export function sha256File(filePath: string): Promise<string> {
  return sha256OfStream(createReadStream(filePath));
}
