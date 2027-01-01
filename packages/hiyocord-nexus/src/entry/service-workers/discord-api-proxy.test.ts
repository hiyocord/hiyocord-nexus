import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Hono } from 'hono';
import { type Env, getAlgorithm, signRequest, useNexusFetch } from '@hiyocord/hiyocord-nexus-core';
import type { HonoEnv } from '../../types';
import discordApiProxy from './discord-api-proxy';

describe('discord api proxy', () => {
  const fetchMock = vi.fn(async (_req: Request) => new Response('{"id":"1"}'));

  beforeEach(() => {
    fetchMock.mockClear();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const call = async (
    approval: string | null,
    { permissions = [{ type: 'DISCORD_BOT' }] as unknown[], path = '/users/@me', method = 'GET', body = '', signed = {} } = {}
  ) => {
    const { publicKey, privateKey } = await getAlgorithm('ed25519').generateKeyPair();
    const stored: Record<string, unknown> = {
      'manifest:target': {
        id: 'target',
        public_key: publicKey,
        signature_algorithm: 'ed25519',
        permissions,
      },
      'approval:target': approval && { status: approval, updated_at: 0 },
    };
    const url = `https://nexus.example.com/proxy/discord/api/v10${path}`;
    const headers = await signRequest(
      'ed25519',
      privateKey,
      { method, url, ...signed },
      { 'X-Hiyocord-Manifest-Id': 'target' },
      new TextEncoder().encode(body).buffer
    );
    const app = new Hono<HonoEnv>();
    discordApiProxy(app);
    return app.request(url, { method, headers, ...(body && { body }) }, {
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

  it.each([
    ['method', { method: 'GET' }],
    ['path', { url: 'https://nexus.example.com/proxy/discord/api/v10/channels/2' }],
    ['host', { url: 'https://other.example.com/proxy/discord/api/v10/channels/1' }],
  ])('rejects a signature for another %s', async (_, signed) => {
    expect((await call('approved', { method: 'DELETE', path: '/channels/1', signed })).status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  describe('DISCORD_API_SCOPE', () => {
    const permissions = [
      { type: 'DISCORD_API_SCOPE', scopes: { '/channels/:channel_id/messages': ['POST'] } },
      { type: 'DISCORD_API_SCOPE', scopes: { '/guilds/:guild_id/members/:user_id': ['GET'] } },
    ];

    it.each([
      ['POST', '/channels/1/messages'],
      ['GET', '/guilds/1/members/2'],
      ['GET', '/guilds/1/members/2?with_counts=true'],
    ])('allows %s %s', async (method, path) => {
      expect((await call('approved', { permissions, method, path })).status).toBe(200);
      expect(fetchMock).toHaveBeenCalledOnce();
    });

    it.each([
      ['GET', '/channels/1/messages'],
      ['DELETE', '/channels/1'],
      ['GET', '/users/@me'],
      ['GET', '/guilds/1/members/2%2F..%2F3'],
      ['GET', '/guilds/1/members/2/../../../../users/@me'],
    ])('rejects %s %s', async (method, path) => {
      expect((await call('approved', { permissions, method, path })).status).toBe(403);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('rejects everything without permissions', async () => {
      expect((await call('approved', { permissions: [] })).status).toBe(403);
    });
  });

  it('forwards method, query, and body to Discord', async () => {
    await call('approved', { method: 'POST', path: '/channels/1/messages?wait=true', body: '{"content":"hi"}' });
    const request = fetchMock.mock.calls[0]![0];
    expect(request.method).toBe('POST');
    expect(request.url).toBe('https://discord.com/api/v10/channels/1/messages?wait=true');
    expect(await request.text()).toBe('{"content":"hi"}');
    expect(request.headers.get('Authorization')).toBe('Bot token');
  });

  it('returns the status from Discord as is', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    expect((await call('approved', { method: 'DELETE', path: '/channels/1/messages/2' })).status).toBe(204);
  });

  it.each([
    ['GET', undefined],
    ['POST', '{"content":"hi"}'],
  ])('accepts %s requests from useNexusFetch', async (method, body) => {
    const { publicKey, privateKey } = await getAlgorithm('ed25519').generateKeyPair();
    const nexus = new Hono<HonoEnv>();
    discordApiProxy(nexus);
    const manifest = {
      id: 'target',
      public_key: publicKey,
      signature_algorithm: 'ed25519',
      permissions: [{ type: 'DISCORD_BOT' }],
    };
    // サービスからの通信はnexusへ、nexusからの通信はDiscordのモックへ渡す
    vi.stubGlobal('fetch', async (request: Request) =>
      new URL(request.url).host === 'nexus.example.com'
        ? nexus.request(request, undefined, {
            KV: { get: async (key: string) => (key === 'manifest:target' ? manifest : null) },
            DISCORD_BOT_TOKEN: 'token',
          } as unknown as HonoEnv['Bindings'])
        : fetchMock(request)
    );

    const service = new Hono<Env>().get('/', useNexusFetch, async (c) => {
      const params = { path: { channel_id: '1' } };
      const { response } = body
        ? await c.var.proxy.discord.POST('/channels/{channel_id}/messages', { params, body: JSON.parse(body) })
        : await c.var.proxy.discord.GET('/channels/{channel_id}/messages', { params });
      return c.body(null, response.status as 200);
    });
    const response = await service.request('/', undefined, {
      NEXUS_URL: 'https://nexus.example.com',
      HIYOCORD_PRIVATE_KEY: privateKey,
      HIYOCORD_KEY_ALGORITHM: 'ed25519',
      HIYOCORD_MANIFEST_ID: 'target',
    });

    expect(response.status).toBe(200);
    const request = fetchMock.mock.calls[0]![0];
    expect(request.method).toBe(method);
    expect(request.url).toBe('https://discord.com/api/v10/channels/1/messages');
    expect(await request.text()).toBe(body ?? '');
  });
});
