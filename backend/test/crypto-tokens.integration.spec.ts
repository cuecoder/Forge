import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CryptoService,
  EnvService,
  decodeSecretsEncryptionKey,
  mintPublicToken,
  parsePublicToken,
  sha256Hex,
} from '@app/common';

/**
 * Verifies the secrets/token crypto stack end to end:
 * - CryptoService constructed through the real EnvService path, keyed with
 *   the SECRETS_ENCRYPTION_KEY shipped in .env.example (64 hex chars).
 * - mintPublicToken / parsePublicToken / sha256Hex behave consistently with
 *   how agents.service stores tokens (sha256Hex hash + 12-char prefix) and
 *   how PublicTokenGuard looks them up (parse -> tenant db -> sha256Hex).
 */

/** Reads SECRETS_ENCRYPTION_KEY out of the repo-root .env.example. */
function envExampleKey(): string {
  const raw = readFileSync(join(__dirname, '..', '..', '.env.example'), 'utf8');
  const match = raw.match(/^SECRETS_ENCRYPTION_KEY=(\S+)$/m);
  if (!match) {
    throw new Error('SECRETS_ENCRYPTION_KEY not found in .env.example');
  }
  return match[1];
}

function buildCryptoService(secretsKey: string): CryptoService {
  process.env.SECRETS_ENCRYPTION_KEY = secretsKey;
  process.env.CONTROL_DATABASE_URL ??=
    'postgres://forge:forge@127.0.0.1:5432/forge_control';
  process.env.TENANT_DB_ADMIN_URL ??=
    'postgres://forge:forge@127.0.0.1:5432/postgres';
  process.env.JWT_SECRET ??= 'integration-test-jwt-secret-0123456789abcdef';
  return new CryptoService(new EnvService());
}

describe('CryptoService with the .env.example key format', () => {
  const hexKey = envExampleKey();
  let crypto: CryptoService;

  beforeAll(() => {
    crypto = buildCryptoService(hexKey);
  });

  it('.env.example ships a 64-hex-char key that decodes to 32 bytes', () => {
    expect(hexKey).toMatch(/^[0-9a-fA-F]{64}$/);
    expect(decodeSecretsEncryptionKey(hexKey)?.length).toBe(32);
  });

  it('round-trips plaintext through the v1 AES-256-GCM envelope', () => {
    const plain = 'postgres://tenant:s3cr3t@db.internal:5432/forge_t_abc';
    const payload = crypto.encrypt(plain);

    expect(payload).toMatch(
      /^v1\.[A-Za-z0-9+/]+={0,2}\.[A-Za-z0-9+/]+={0,2}\.[A-Za-z0-9+/]+={0,2}$/,
    );
    expect(crypto.decrypt(payload)).toBe(plain);
  });

  it('uses a fresh IV per encryption but both payloads decrypt', () => {
    const plain = 'same-secret';
    const a = crypto.encrypt(plain);
    const b = crypto.encrypt(plain);
    expect(a).not.toBe(b);
    expect(crypto.decrypt(a)).toBe(plain);
    expect(crypto.decrypt(b)).toBe(plain);
  });

  it('accepts the same key material in base64 form', () => {
    const base64Key = Buffer.from(hexKey, 'hex').toString('base64');
    const viaBase64 = buildCryptoService(base64Key);
    try {
      // Same 32 bytes -> ciphertexts are interchangeable between forms.
      expect(viaBase64.decrypt(crypto.encrypt('cross-form'))).toBe(
        'cross-form',
      );
    } finally {
      process.env.SECRETS_ENCRYPTION_KEY = hexKey;
    }
  });

  it('rejects tampered payloads and foreign keys', () => {
    const payload = crypto.encrypt('do-not-touch');
    const parts = payload.split('.');
    const flipped = Buffer.from(parts[3], 'base64');
    flipped[0] ^= 0xff;
    parts[3] = flipped.toString('base64');
    expect(() => crypto.decrypt(parts.join('.'))).toThrow(/Decryption failed/);

    const otherKey = 'f'.repeat(64);
    const stranger = buildCryptoService(otherKey);
    try {
      expect(() => stranger.decrypt(payload)).toThrow(/Decryption failed/);
    } finally {
      process.env.SECRETS_ENCRYPTION_KEY = hexKey;
    }
  });

  it('rejects malformed envelopes', () => {
    expect(() => crypto.decrypt('v2.a.b.c')).toThrow(/Invalid encrypted/);
    expect(() => crypto.decrypt('not-an-envelope')).toThrow(
      /Invalid encrypted/,
    );
  });
});

describe('public token mint/parse/hash consistency', () => {
  const tenantId = randomUUID();

  it('mints pub_<22 char tenant>_<32 char base62 random> tokens', () => {
    const token = mintPublicToken(tenantId);
    expect(token).toMatch(/^pub_[A-Za-z0-9_-]{22}_[A-Za-z0-9]{32}$/);
    expect(token).toHaveLength(59);
  });

  it('parsePublicToken recovers the tenant id the guard resolves', () => {
    const token = mintPublicToken(tenantId);
    const parsed = parsePublicToken(token);
    expect(parsed).toEqual({ tenantId, token });
  });

  it('the stored hash (agents.service) matches the guard lookup hash', () => {
    const token = mintPublicToken(tenantId);

    // agents.service mintToken(): tokenHash = sha256Hex(publicToken)
    const storedHash = sha256Hex(token);
    // public-token.guard canActivate(): tokenHash = sha256Hex(presented token)
    const lookupHash = sha256Hex(token);

    expect(lookupHash).toBe(storedHash);
    // And it is plain sha256-hex, nothing salted or truncated.
    expect(storedHash).toBe(
      createHash('sha256').update(token).digest('hex'),
    );
    expect(storedHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('two mints for the same tenant produce different tokens and hashes', () => {
    const a = mintPublicToken(tenantId);
    const b = mintPublicToken(tenantId);
    expect(a).not.toBe(b);
    expect(sha256Hex(a)).not.toBe(sha256Hex(b));
  });

  it('the displayed prefix (agents.service) never reveals the random tail', () => {
    const token = mintPublicToken(tenantId);
    // agents.service: publicTokenPrefix = token.slice(0, 12) + ellipsis
    const prefix = `${token.slice(0, 12)}…`;
    expect(prefix).toHaveLength(13);
    // 'pub_' (4) + tenant segment (22) + '_' separator at index 26 means the
    // secret tail occupies indices 27..58; a 12-char prefix stays inside the
    // public tenant segment. (The tenant segment is base64url and may itself
    // contain '_', so the separator position is fixed, not searched.)
    expect(token[26]).toBe('_');
    expect(token.slice(27)).toMatch(/^[A-Za-z0-9]{32}$/);
    expect(prefix.startsWith('pub_')).toBe(true);
  });

  it('rejects malformed or tampered tokens like the guard would', () => {
    const token = mintPublicToken(tenantId);

    expect(parsePublicToken('')).toBeNull();
    expect(parsePublicToken(token.slice(0, -1))).toBeNull();
    expect(parsePublicToken(`sk_${token.slice(4)}`)).toBeNull();
    // Random segment must be base62 (no '-' or '_').
    expect(parsePublicToken(`${token.slice(0, -1)}-`)).toBeNull();

    // A tampered tenant segment either fails to parse or maps to a different
    // tenant — never the original one.
    const flipped = token[4] === 'A' ? 'B' : 'A';
    const tampered = `pub_${flipped}${token.slice(5)}`;
    const parsed = parsePublicToken(tampered);
    if (parsed !== null) {
      expect(parsed.tenantId).not.toBe(tenantId);
    }
    // Even when the shape still parses, the hash lookup can never match.
    expect(sha256Hex(tampered)).not.toBe(sha256Hex(token));
  });
});
