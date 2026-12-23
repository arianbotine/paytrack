import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;
const VERSION_PREFIX = 'v1';

/**
 * Criptografa e descriptografa tokens OAuth em repouso com AES-256-GCM
 * e assina payloads curtos (ex.: state OAuth) com HMAC-SHA256.
 */
@Injectable()
export class TokenCryptoService {
  private readonly key: Buffer | null;

  constructor(private readonly configService: ConfigService) {
    const rawKey = this.configService.get<string>(
      'GOOGLE_CALENDAR_TOKEN_ENCRYPTION_KEY'
    );
    this.key = rawKey ? TokenCryptoService.parseKey(rawKey) : null;
  }

  static parseKey(rawKey: string): Buffer {
    const trimmed = rawKey.trim();
    const isHex = /^[0-9a-fA-F]{64}$/.test(trimmed);
    const buffer = isHex
      ? Buffer.from(trimmed, 'hex')
      : Buffer.from(trimmed, 'base64');

    if (buffer.length !== 32) {
      throw new Error(
        'GOOGLE_CALENDAR_TOKEN_ENCRYPTION_KEY deve representar exatamente 32 bytes (base64 ou hex de 64 caracteres).'
      );
    }

    return buffer;
  }

  isConfigured(): boolean {
    return this.key !== null;
  }

  encrypt(plaintext: string): string {
    const key = this.requireKey();
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, key, iv);
    const encrypted = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    const authTag = cipher.getAuthTag();

    return [
      VERSION_PREFIX,
      iv.toString('base64url'),
      authTag.toString('base64url'),
      encrypted.toString('base64url'),
    ].join('.');
  }

  decrypt(ciphertext: string): string {
    const key = this.requireKey();
    const parts = ciphertext.split('.');
    if (parts.length !== 4 || parts[0] !== VERSION_PREFIX) {
      throw new Error('Formato de token criptografado inválido.');
    }

    const iv = Buffer.from(parts[1], 'base64url');
    const authTag = Buffer.from(parts[2], 'base64url');
    const encrypted = Buffer.from(parts[3], 'base64url');

    if (iv.length !== IV_BYTES || authTag.length !== AUTH_TAG_BYTES) {
      throw new Error('Metadados de criptografia inválidos.');
    }

    const decipher = createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);

    return Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]).toString('utf8');
  }

  signState(payload: Record<string, unknown>): string {
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString(
      'base64url'
    );
    const encrypted = this.encrypt(encoded);
    const signature = this.computeHmac(encrypted);
    return `${encrypted}.${signature}`;
  }

  verifyState<T = Record<string, unknown>>(token: string): T {
    const lastDot = token.lastIndexOf('.');
    if (lastDot <= 0) {
      throw new Error('Estado OAuth inválido.');
    }

    const encrypted = token.slice(0, lastDot);
    const providedSig = Buffer.from(token.slice(lastDot + 1), 'base64url');
    const expectedSig = Buffer.from(this.computeHmac(encrypted), 'base64url');

    if (
      providedSig.length !== expectedSig.length ||
      !timingSafeEqual(providedSig, expectedSig)
    ) {
      throw new Error('Assinatura do estado OAuth inválida.');
    }

    const encoded = this.decrypt(encrypted);
    return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T;
  }

  private computeHmac(value: string): string {
    const key = this.requireKey();
    return createHmac('sha256', key).update(value).digest('base64url');
  }

  private requireKey(): Buffer {
    if (!this.key) {
      throw new Error(
        'Chave de criptografia do Google Calendar não configurada.'
      );
    }
    return this.key;
  }
}
