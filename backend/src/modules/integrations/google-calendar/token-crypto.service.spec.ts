import { describe, it, expect } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'node:crypto';
import { TokenCryptoService } from './token-crypto.service';

describe('TokenCryptoService', () => {
  const validBase64Key = randomBytes(32).toString('base64');
  const validHexKey = randomBytes(32).toString('hex');

  const createService = (key?: string) => {
    const configService = {
      get: (name: string) =>
        name === 'GOOGLE_CALENDAR_TOKEN_ENCRYPTION_KEY' ? key : undefined,
    } as unknown as ConfigService;
    return new TokenCryptoService(configService);
  };

  it('criptografa e descriptografa tokens com IV aleatório usando chave base64', () => {
    const service = createService(validBase64Key);
    const first = service.encrypt('refresh-token-secreto');
    const second = service.encrypt('refresh-token-secreto');

    expect(service.isConfigured()).toBe(true);
    expect(first).not.toBe(second);
    expect(service.decrypt(first)).toBe('refresh-token-secreto');
    expect(service.decrypt(second)).toBe('refresh-token-secreto');
  });

  it('aceita chave válida em formato hex de 64 caracteres', () => {
    const service = createService(validHexKey);
    const encrypted = service.encrypt('access-token-123');
    expect(service.decrypt(encrypted)).toBe('access-token-123');
  });

  it('rejeita payload adulterado na descriptografia AES-256-GCM', () => {
    const service = createService(validBase64Key);
    const encrypted = service.encrypt('token-original');
    const parts = encrypted.split('.');
    parts[3] = `${parts[3].slice(0, -2)}AA`;

    expect(() => service.decrypt(parts.join('.'))).toThrow();
  });

  it('assina e valida state OAuth e rejeita assinatura modificada', () => {
    const service = createService(validBase64Key);
    const token = service.signState({
      userId: 'user-1',
      codeVerifier: 'verifier-abc',
      exp: Date.now() + 60_000,
    });

    const parsed = service.verifyState<{ userId: string }>(token);
    expect(parsed.userId).toBe('user-1');

    const tampered = `${token.slice(0, -1)}${token.endsWith('a') ? 'b' : 'a'}`;
    expect(() => service.verifyState(tampered)).toThrow();
  });

  it('falha ao instanciar com chave de tamanho inválido', () => {
    expect(() => createService('chave-curta')).toThrow();
  });

  it('reporta isConfigured() = false quando a chave não está definida', () => {
    const service = createService(undefined);
    expect(service.isConfigured()).toBe(false);
    expect(() => service.encrypt('teste')).toThrow();
  });
});
