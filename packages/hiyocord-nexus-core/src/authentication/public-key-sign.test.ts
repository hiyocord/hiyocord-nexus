import { describe, it, expect, beforeAll } from 'vitest';
import { signRequest, verifyRequest } from './public-key-sign';
import { getAlgorithm } from './signature-algorithm';

describe('public-key-sign', () => {
  const target = { method: 'POST', url: 'https://service.example/interactions?a=1' };
  let publicKey: string;
  let privateKey: string;

  beforeAll(async () => {
    const algorithm = getAlgorithm('ed25519');
    const keyPair = await algorithm.generateKeyPair();
    publicKey = keyPair.publicKey;
    privateKey = keyPair.privateKey;
  });

  describe('signRequest and verifyRequest', () => {
    it('should sign and verify request successfully', async () => {
      const headers = {
        'Content-Type': 'application/json',
        'X-Custom-Header': 'test',
      };
      const body = new TextEncoder().encode('{"message":"hello"}').buffer;

      const signedHeaders = await signRequest('ed25519', privateKey, target, headers, body);

      // 署名ヘッダーが追加されていることを確認
      expect(signedHeaders['X-Hiyocord-Signature']).toBeDefined();
      expect(signedHeaders['X-Hiyocord-Timestamp']).toBeDefined();
      expect(signedHeaders['X-Hiyocord-Algorithm']).toBe('ed25519');

      // 元のヘッダーも含まれていることを確認
      expect(signedHeaders['Content-Type']).toBe('application/json');
      expect(signedHeaders['X-Custom-Header']).toBe('test');

      // 検証
      const isValid = await verifyRequest('ed25519', publicKey, target, signedHeaders, body);
      expect(isValid).toBe(true);
    });

    it('should verify request with no body', async () => {
      const headers = {
        'Content-Type': 'application/json',
      };

      const signedHeaders = await signRequest('ed25519', privateKey, target, headers, undefined);
      const isValid = await verifyRequest('ed25519', publicKey, target, signedHeaders, undefined);

      expect(isValid).toBe(true);
    });

    it('should fail verification with wrong public key', async () => {
      const headers = { 'Content-Type': 'application/json' };
      const body = new TextEncoder().encode('test').buffer;

      const signedHeaders = await signRequest('ed25519', privateKey, target, headers, body);

      // 別の公開鍵を生成
      const algorithm = getAlgorithm('ed25519');
      const { publicKey: wrongPublicKey } = await algorithm.generateKeyPair();

      const isValid = await verifyRequest('ed25519', wrongPublicKey, target, signedHeaders, body);
      expect(isValid).toBe(false);
    });

    it('should fail verification with tampered body', async () => {
      const headers = { 'Content-Type': 'application/json' };
      const originalBody = new TextEncoder().encode('original').buffer;
      const tamperedBody = new TextEncoder().encode('tampered').buffer;

      const signedHeaders = await signRequest('ed25519', privateKey, target, headers, originalBody);
      const isValid = await verifyRequest('ed25519', publicKey, target, signedHeaders, tamperedBody);

      expect(isValid).toBe(false);
    });

    it('should fail verification when a signed header is changed', async () => {
      const headers = { 'X-Hiyocord-Manifest-Id': 'original' };
      const signedHeaders = await signRequest('ed25519', privateKey, target, headers, undefined);

      const tamperedHeaders = { ...signedHeaders, 'X-Hiyocord-Manifest-Id': 'tampered' };
      expect(await verifyRequest('ed25519', publicKey, target, tamperedHeaders, undefined)).toBe(false);
    });

    it.each([
      ['method', { method: 'DELETE' }],
      ['path', { url: 'https://service.example/other?a=1' }],
      ['query', { url: 'https://service.example/interactions?a=2' }],
      ['host', { url: 'https://other.example/interactions?a=1' }],
    ])('should fail verification for another %s', async (_, override) => {
      const signedHeaders = await signRequest('ed25519', privateKey, target, {}, undefined);
      expect(await verifyRequest('ed25519', publicKey, { ...target, ...override }, signedHeaders, undefined)).toBe(false);
    });

    it('should verify behind TLS termination', async () => {
      const signedHeaders = await signRequest('ed25519', privateKey, target, {}, undefined);
      const received = { ...target, url: target.url.replace('https:', 'http:') };
      expect(await verifyRequest('ed25519', publicKey, received, signedHeaders, undefined)).toBe(true);
    });

    it('should fail verification with missing signature', async () => {
      const headers = {
        'Content-Type': 'application/json',
        'X-Hiyocord-Timestamp': Date.now().toString(),
        'X-Hiyocord-Signature-Algorithm': 'ed25519',
      };
      const body = new TextEncoder().encode('test').buffer;

      const isValid = await verifyRequest('ed25519', publicKey, target, headers, body);
      expect(isValid).toBe(false);
    });

    it('should fail verification with expired timestamp', async () => {
      const headers = { 'Content-Type': 'application/json' };
      const body = new TextEncoder().encode('test').buffer;

      const signedHeaders = await signRequest('ed25519', privateKey, target, headers, body);

      // タイムスタンプを60秒以上前に設定
      const expiredHeaders = {
        ...signedHeaders,
        'X-Hiyocord-Timestamp': (Date.now() - 61000).toString(),
      };

      const isValid = await verifyRequest('ed25519', publicKey, target, expiredHeaders, body);
      expect(isValid).toBe(false);
    });

    it('should fail verification with missing timestamp', async () => {
      const headers = { 'Content-Type': 'application/json' };
      const body = new TextEncoder().encode('test').buffer;

      const signedHeaders = await signRequest('ed25519', privateKey, target, headers, body);
      delete signedHeaders['X-Hiyocord-Timestamp'];

      const isValid = await verifyRequest('ed25519', publicKey, target, signedHeaders, body);
      expect(isValid).toBe(false);
    });

    it('should handle large request body', async () => {
      const headers = { 'Content-Type': 'application/octet-stream' };
      // 1MBのボディ
      const largeBody = new Uint8Array(1024 * 1024).fill(42).buffer;

      const signedHeaders = await signRequest('ed25519', privateKey, target, headers, largeBody);
      const isValid = await verifyRequest('ed25519', publicKey, target, signedHeaders, largeBody);

      expect(isValid).toBe(true);
    });

    it('should preserve all original headers', async () => {
      const headers = {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer token',
        'X-Custom-1': 'value1',
        'X-Custom-2': 'value2',
        'User-Agent': 'test-agent',
      };
      const body = new TextEncoder().encode('test').buffer;

      const signedHeaders = await signRequest('ed25519', privateKey, target, headers, body);

      // すべての元のヘッダーが保持されていることを確認
      expect(signedHeaders['Content-Type']).toBe('application/json');
      expect(signedHeaders['Authorization']).toBe('Bearer token');
      expect(signedHeaders['X-Custom-1']).toBe('value1');
      expect(signedHeaders['X-Custom-2']).toBe('value2');
      expect(signedHeaders['User-Agent']).toBe('test-agent');
    });
  });

  describe('error handling', () => {
    it('should throw error when signing with invalid private key', async () => {
      const headers = { 'Content-Type': 'application/json' };
      const body = new TextEncoder().encode('test').buffer;

      await expect(
        signRequest('ed25519', 'invalid-key', target, headers, body)
      ).rejects.toThrow();
    });

    it('should return false when verifying with invalid public key format', async () => {
      const headers = {
        'Content-Type': 'application/json',
        'X-Hiyocord-Signature': 'some-signature',
        'X-Hiyocord-Timestamp': Date.now().toString(),
        'X-Hiyocord-Signature-Algorithm': 'ed25519',
      };
      const body = new TextEncoder().encode('test').buffer;

      const isValid = await verifyRequest('ed25519', 'invalid-key', target, headers, body);
      expect(isValid).toBe(false);
    });
  });
});
