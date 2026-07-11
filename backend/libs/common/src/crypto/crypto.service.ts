import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { EnvService } from '../config/env.service';
import { decodeSecretsEncryptionKey } from '../config/env.schema';

const PAYLOAD_VERSION = 'v1';
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;

/**
 * AES-256-GCM encryption for tenant secrets. Payload format:
 * `v1.<base64 iv>.<base64 auth tag>.<base64 ciphertext>`.
 */
@Injectable()
export class CryptoService {
  private readonly key: Buffer;

  constructor(envService: EnvService) {
    const key = decodeSecretsEncryptionKey(
      envService.env.SECRETS_ENCRYPTION_KEY,
    );
    if (!key) {
      throw new Error(
        'SECRETS_ENCRYPTION_KEY must be 64 hex characters or a base64 string decoding to 32 bytes',
      );
    }
    this.key = key;
  }

  encrypt(plain: string): string {
    const iv = randomBytes(IV_LENGTH);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    const ciphertext = Buffer.concat([
      cipher.update(plain, 'utf8'),
      cipher.final(),
    ]);
    const authTag = cipher.getAuthTag();
    return [
      PAYLOAD_VERSION,
      iv.toString('base64'),
      authTag.toString('base64'),
      ciphertext.toString('base64'),
    ].join('.');
  }

  decrypt(payload: string): string {
    const parts = payload.split('.');
    if (parts.length !== 4 || parts[0] !== PAYLOAD_VERSION) {
      throw new Error(
        'Invalid encrypted payload: expected format "v1.<iv>.<authTag>.<ciphertext>"',
      );
    }
    const iv = Buffer.from(parts[1], 'base64');
    const authTag = Buffer.from(parts[2], 'base64');
    const ciphertext = Buffer.from(parts[3], 'base64');
    if (iv.length !== IV_LENGTH || authTag.length !== AUTH_TAG_LENGTH) {
      throw new Error('Invalid encrypted payload: malformed IV or auth tag');
    }
    const decipher = createDecipheriv('aes-256-gcm', this.key, iv);
    decipher.setAuthTag(authTag);
    try {
      return Buffer.concat([
        decipher.update(ciphertext),
        decipher.final(),
      ]).toString('utf8');
    } catch {
      throw new Error(
        'Decryption failed: payload was tampered with or encrypted with a different key',
      );
    }
  }

  mask(secret: string): string {
    return secret.length >= 8 ? `••••${secret.slice(-4)}` : '••••••••';
  }

  static timingSafeEqualStr(a: string, b: string): boolean {
    const digestA = createHash('sha256').update(a).digest();
    const digestB = createHash('sha256').update(b).digest();
    return timingSafeEqual(digestA, digestB);
  }
}
