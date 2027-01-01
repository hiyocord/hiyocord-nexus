import { describe, it, expect } from 'vitest';
import { Hono } from 'hono';
import type { HonoEnv } from '../../types';
import nexusHealth from './nexus-health';

describe('nexus health', () => {
  const env = {
    KV: {},
    DISCORD_APPLICATION_ID: 'x',
    DISCORD_BOT_TOKEN: 'x',
    DISCORD_CLIENT_SECRET: 'x',
    DISCORD_PUBLIC_KEY: 'x',
    NEXUS_PRIVATE_KEY: 'x',
    NEXUS_PUBLIC_KEY: 'x',
    JWT_SECRET: 'x',
    CF_VERSION_METADATA: { id: 'version-id', tag: '1.2.3', timestamp: '' },
  };
  const call = (bindings: object) => {
    const app = new Hono<HonoEnv>();
    nexusHealth(app);
    return app.request('/.well-known/nexus-health', {}, bindings);
  };

  it('returns the version that handled the request', async () => {
    const res = await call(env);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, version_id: 'version-id', version: '1.2.3' });
  });

  it('fails without revealing which setting is missing', async () => {
    const res = await call({ ...env, JWT_SECRET: undefined });
    expect(res.status).toBe(503);
    expect(await res.text()).not.toContain('JWT_SECRET');
  });
});
