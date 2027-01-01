import { describe, it, expect, vi, afterEach } from 'vitest';
import type { Context } from 'hono';
import { getAlgorithm, verifyRequest } from '@hiyocord/hiyocord-nexus-core';
import { createApplicationContext } from '../../application-context';
import type { HonoEnv } from '../../types';
import { InteractionTransfer } from './interaction-transfer';

describe('interaction transfer', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const transfer = async (env: object) => {
    const { publicKey, privateKey } = await getAlgorithm('ed25519').generateKeyPair();
    const ctx = createApplicationContext({ env: { NEXUS_PRIVATE_KEY: privateKey, ...env } } as unknown as Context<HonoEnv>);
    const request = new Request('https://nexus.example/interactions', { method: 'POST', body: '{"a":1}' });
    const manifest = { id: 'my-nexus-weather', base_url: 'https://service.example' };
    await InteractionTransfer(ctx).transfer(manifest as never, {} as never, request);
    return publicKey;
  };
  const respond = () => vi.fn(async (_request: Request) => Response.json({ type: 1 }));

  it('uses the service binding with a signed request', async () => {
    const [bound, http] = [respond(), respond()];
    vi.stubGlobal('fetch', http);
    const publicKey = await transfer({ SERVICE_MY_NEXUS_WEATHER: { fetch: bound }, SERVICE_WEATHER: { fetch: http } });
    expect(http).not.toHaveBeenCalled();
    const request = bound.mock.calls[0]![0];
    expect(request.url).toBe('https://service.example/interactions');
    const body = await request.clone().arrayBuffer();
    expect(await verifyRequest('ed25519', publicKey, request, Object.fromEntries(request.headers), body)).toBe(true);
  });

  it('uses HTTP for services hosted elsewhere', async () => {
    const http = respond();
    vi.stubGlobal('fetch', http);
    await transfer({});
    expect(http).toHaveBeenCalledOnce();
  });
});
