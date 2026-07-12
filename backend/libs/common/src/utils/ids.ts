import { createHash, randomBytes, randomUUID } from 'node:crypto';

const UUID_HEX_RE = /^[0-9a-f]{32}$/i;
const TOKEN_RE = /^[A-Za-z0-9_-]{22}$/;
const BASE62_ALPHABET =
  '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
/** Largest multiple of 62 that fits in a byte; higher values are rejected. */
const BASE62_REJECTION_BOUND = 248;

const PUBLIC_TOKEN_PREFIX = 'pub_';
const TENANT_TOKEN_LENGTH = 22;
const PUBLIC_TOKEN_RANDOM_LENGTH = 32;
const PUBLIC_TOKEN_LENGTH =
  PUBLIC_TOKEN_PREFIX.length + TENANT_TOKEN_LENGTH + 1 + PUBLIC_TOKEN_RANDOM_LENGTH;

export function newId(): string {
  return randomUUID();
}

/**
 * Encodes the 16 raw bytes of a UUID as unpadded base64url (RFC 4648 §5),
 * yielding a 22-character token.
 */
export function tenantIdToToken(uuid: string): string {
  const hex = uuid.replace(/-/g, '');
  if (!UUID_HEX_RE.test(hex)) {
    throw new Error(`Invalid UUID: ${uuid}`);
  }
  return Buffer.from(hex, 'hex').toString('base64url');
}

/**
 * Decodes a 22-character base64url token back into a canonical lowercase
 * UUID string. Returns null when the token is malformed or not canonical.
 */
export function tokenToTenantId(token: string): string | null {
  if (!TOKEN_RE.test(token)) {
    return null;
  }
  const bytes = Buffer.from(token, 'base64url');
  if (bytes.length !== 16) {
    return null;
  }
  // Reject non-canonical encodings (base64 decoding ignores trailing bits).
  if (bytes.toString('base64url') !== token) {
    return null;
  }
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Uniform random base62 string via rejection sampling over crypto bytes. */
function randomBase62(length: number): string {
  let out = '';
  while (out.length < length) {
    const bytes = randomBytes(length * 2);
    for (const byte of bytes) {
      if (byte < BASE62_REJECTION_BOUND) {
        out += BASE62_ALPHABET[byte % 62];
        if (out.length === length) {
          break;
        }
      }
    }
  }
  return out;
}

/** Mints a widget public token of shape `pub_<22 char tenant>_<32 char random>`. */
export function mintPublicToken(tenantId: string): string {
  return `${PUBLIC_TOKEN_PREFIX}${tenantIdToToken(tenantId)}_${randomBase62(PUBLIC_TOKEN_RANDOM_LENGTH)}`;
}

/**
 * Validates a public token of shape `pub_<22>_<32>` and extracts the tenant
 * id. Returns null when the shape or tenant segment is invalid.
 */
export function parsePublicToken(
  token: string,
): { tenantId: string; token: string } | null {
  if (
    token.length !== PUBLIC_TOKEN_LENGTH ||
    !token.startsWith(PUBLIC_TOKEN_PREFIX)
  ) {
    return null;
  }
  const tenantPart = token.slice(
    PUBLIC_TOKEN_PREFIX.length,
    PUBLIC_TOKEN_PREFIX.length + TENANT_TOKEN_LENGTH,
  );
  const separator = token[PUBLIC_TOKEN_PREFIX.length + TENANT_TOKEN_LENGTH];
  const randomPart = token.slice(
    PUBLIC_TOKEN_PREFIX.length + TENANT_TOKEN_LENGTH + 1,
  );
  if (separator !== '_' || !/^[A-Za-z0-9]{32}$/.test(randomPart)) {
    return null;
  }
  const tenantId = tokenToTenantId(tenantPart);
  if (!tenantId) {
    return null;
  }
  return { tenantId, token };
}

export function sha256Hex(input: string): string {
  return createHash('sha256').update(input).digest('hex');
}
