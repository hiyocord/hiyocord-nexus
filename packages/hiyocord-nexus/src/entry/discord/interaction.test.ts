import { describe, it, expect, vi } from 'vitest';
import { Hono } from 'hono';
import { getAlgorithm, verifyRequest } from '@hiyocord/hiyocord-nexus-core';
import type { HonoEnv } from '../../types';
import interaction from './interaction';

describe('discord interactions', () => {
  const setup = async (env: object = {}) => {
    const keys = (await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify'])) as CryptoKeyPair;
    const hex = (data: ArrayBuffer) => Buffer.from(data).toString('hex');
    const DISCORD_PUBLIC_KEY = hex((await crypto.subtle.exportKey('raw', keys.publicKey)) as ArrayBuffer);
    const app = new Hono<HonoEnv>();
    interaction(app);
    return async (payload: object, tampered = payload) => {
      const timestamp = '1';
      const signature = hex(await crypto.subtle.sign('Ed25519', keys.privateKey, new TextEncoder().encode(timestamp + JSON.stringify(payload))));
      return app.request(
        '/interactions',
        {
          method: 'POST',
          headers: { 'X-Signature-Ed25519': signature, 'X-Signature-Timestamp': timestamp, 'Content-Type': 'application/json' },
          body: JSON.stringify(tampered),
        },
        { DISCORD_PUBLIC_KEY, ...env }
      );
    };
  };

  it('acknowledges PING so that Discord can save the endpoint URL', async () => {
    const res = await (await setup())({ type: 1 });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ type: 1 });
  });

  it('rejects an invalid signature, even for PING', async () => {
    expect((await (await setup())({ type: 2 }, { type: 1 })).status).toBe(401);
  });

  it('sends a command to the approved service with the original body', async () => {
    const { publicKey, privateKey } = await getAlgorithm('ed25519').generateKeyPair();
    const data: Record<string, unknown> = {
      'cmd:global:sample': 'nexus-sample',
      'manifest:nexus-sample': { id: 'nexus-sample', base_url: 'https://service.example' },
      'approval:nexus-sample': { status: 'approved', updated_at: 0 },
    };
    const service = vi.fn(async (_request: Request) => Response.json({ type: 4, data: { content: 'ok' } }));
    const send = await setup({
      KV: { get: async (key: string) => data[key] ?? null },
      NEXUS_PRIVATE_KEY: privateKey,
      SERVICE_NEXUS_SAMPLE: { fetch: service },
    });
    const command = { type: 2, data: { name: 'sample' } };
    expect(await (await send(command)).json()).toEqual({ type: 4, data: { content: 'ok' } });

    const request = service.mock.calls[0]![0];
    const body = await request.clone().arrayBuffer();
    expect(JSON.parse(new TextDecoder().decode(body))).toEqual(command);
    expect(await verifyRequest('ed25519', publicKey, request, Object.fromEntries(request.headers), body)).toBe(true);
  });
});
