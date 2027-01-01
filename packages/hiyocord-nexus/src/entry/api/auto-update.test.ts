import { describe, it, expect } from 'vitest';
import { Hono } from 'hono';
import { sign } from 'hono/jwt';
import type { HonoEnv } from '../../types';
import autoUpdate from './auto-update';

describe('auto update status', () => {
  const call = async (data: Record<string, unknown>, authenticated = true) => {
    const app = new Hono<HonoEnv>();
    autoUpdate(app);
    const token = await sign({ user_id: '1', exp: Math.floor(Date.now() / 1000) + 60 }, 'secret', 'HS256');
    const KV = {
      list: async ({ prefix }: { prefix: string }) => ({
        keys: Object.keys(data).filter((name) => name.startsWith(prefix)).map((name) => ({ name })),
      }),
      get: async (key: string) => data[key] ?? null,
    };
    const headers: Record<string, string> = authenticated ? { Cookie: `nexus_token=${token}` } : {};
    return app.request('/api/auto-update', { headers }, { KV, JWT_SECRET: 'secret' });
  };

  it('returns the last result of each worker', async () => {
    const res = await call({
      'updater:status:nexus': { at: 1, ok: true, version: '0.2.0' },
      'updater:status:deleted': null,
      'updater:seen:nexus': { version: '0.2.0' },
      'manifest:x': {},
    });
    expect(await res.json()).toEqual([{ name: 'nexus', at: 1, ok: true, version: '0.2.0' }]);
  });

  it('requires login', async () => {
    expect((await call({}, false)).status).toBe(401);
  });
});
