import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Hono } from 'hono';
import { getAlgorithm, signRequest } from '@hiyocord/hiyocord-nexus-core';
import type { HonoEnv } from '../../types';
import discordApiProxy from './discord-api-proxy';

describe('discord api proxy', () => {
  const fetchMock = vi.fn(async () => new Response('{"id":"1"}'));

  beforeEach(() => {
    fetchMock.mockClear();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const call = async (approval: string | null) => {
    const { publicKey, privateKey } = await getAlgorithm('ed25519').generateKeyPair();
    const stored: Record<string, unknown> = {
      'manifest:target': {
        id: 'target',
        public_key: publicKey,
        signature_algorithm: 'ed25519',
        permissions: [{ type: 'DISCORD_BOT' }],
      },
      'approval:target': approval && { status: approval, updated_at: 0 },
    };
    const headers = await signRequest(
      'ed25519',
      privateKey,
      { 'X-Hiyocord-Manifest-Id': 'target' },
      new ArrayBuffer(0)
    );
    const app = new Hono<HonoEnv>();
    discordApiProxy(app);
    return app.request('http://localhost/proxy/discord/api/v10/users/@me', { headers }, {
      KV: { get: async (key: string) => stored[key] ?? null },
      DISCORD_BOT_TOKEN: 'token',
    } as unknown as HonoEnv['Bindings']);
  };

  it.each(['pending', 'rejected'])('rejects a %s service', async (approval) => {
    expect((await call(approval)).status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(['approved', null])('accepts a service whose approval is %s', async (approval) => {
    expect((await call(approval)).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});
