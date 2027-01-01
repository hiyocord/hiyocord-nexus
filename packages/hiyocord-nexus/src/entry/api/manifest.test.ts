import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Hono } from 'hono';
import type { HonoEnv } from '../../types';
import manifest from './manifest';

const ID = 'nexus-weather';
const createManifest = (override: object = {}) => ({
  id: ID,
  name: 'weather',
  version: '1.0.0',
  base_url: 'https://weather.example',
  application_commands: { global: [], guild: [] },
  message_component_ids: [],
  modal_submit_ids: [],
  permissions: [],
  signature_algorithm: 'ed25519',
  public_key: 'key',
  ...override,
});

describe('manifest registration', () => {
  let data: Map<string, string>;

  beforeEach(() => {
    data = new Map();
    vi.stubGlobal('fetch', async () => new Response('[]'));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const post = async (path: string, body?: object) => {
    const app = new Hono<HonoEnv>();
    manifest(app);
    const KV = {
      get: async (key: string, type?: string) => {
        const value = data.get(key) ?? null;
        return type === 'json' && value ? JSON.parse(value) : value;
      },
      put: async (key: string, value: string) => void data.set(key, value),
      delete: async (key: string) => void data.delete(key),
    };
    const res = await app.request(
      path,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, ...(body && { body: JSON.stringify(body) }) },
      { KV, SERVICE_NEXUS_WEATHER: {}, DISCORD_APPLICATION_ID: 'app', DISCORD_BOT_TOKEN: 'token' }
    );
    return res.status;
  };
  const approval = (id = ID) => JSON.parse(data.get(`approval:${id}`) ?? 'null')?.status;

  it('has no endpoint to register services from outside', async () => {
    expect(await post('/api/manifests', createManifest())).toBe(404);
    expect(data.size).toBe(0);
  });

  it('registers only what the updater left, once', async () => {
    expect(await post(`/api/manifests/${ID}/register?sha256=abc`, createManifest())).toBe(403);
    data.set(`updater:manifest:${ID}:abc`, JSON.stringify(createManifest()));
    expect(await post(`/api/manifests/${ID}/register?sha256=abc`, createManifest({ public_key: 'attacker' }))).toBe(200);
    expect(approval()).toBe('approved');
    expect(JSON.parse(data.get(`manifest:${ID}`)!).public_key).toBe('key');
    expect(await post(`/api/manifests/${ID}/register?sha256=abc`)).toBe(403);
  });

  it('keeps the release version of the service', async () => {
    data.set(`updater:manifest:${ID}:abc`, JSON.stringify(createManifest({ service_version: '0.2.0' })));
    expect(await post(`/api/manifests/${ID}/register?sha256=abc`)).toBe(200);
    expect(JSON.parse(data.get(`manifest:${ID}`)!)).toMatchObject({ version: '1.0.0', service_version: '0.2.0' });
  });

  it.each([['another id', { id: 'other' }], ['a missing field', { public_key: undefined }]])('refuses %s', async (_, override) => {
    data.set(`updater:manifest:${ID}:abc`, JSON.stringify(createManifest(override)));
    expect(await post(`/api/manifests/${ID}/register?sha256=abc`)).toBe(400);
    expect(approval()).toBeUndefined();
  });

  it('refuses a registration that claims another service\'s identifier', async () => {
    data.set('updater:manifest:first:h1', JSON.stringify(createManifest({ id: 'first', message_component_ids: ['shared'] })));
    expect(await post('/api/manifests/first/register?sha256=h1')).toBe(200);

    data.set('updater:manifest:second:h2', JSON.stringify(createManifest({ id: 'second', message_component_ids: ['shared'] })));
    expect(await post('/api/manifests/second/register?sha256=h2')).toBe(409);
    // 横取りは登録されず、依頼も消費される(再試行ループにしない)
    expect(data.get('manifest:second')).toBeUndefined();
    expect(data.get('updater:manifest:second:h2')).toBeUndefined();
    // 元の所有者は保たれる
    expect(data.get('component:shared')).toBe('first');
  });

  it('discards a registration only with the permission of the updater', async () => {
    data.set(`updater:manifest:${ID}:abc`, JSON.stringify(createManifest()));
    await post(`/api/manifests/${ID}/register?sha256=abc`);
    expect(await post(`/api/manifests/${ID}/discard`)).toBe(403);
    expect(approval()).toBe('approved');

    data.set(`updater:discard:${ID}`, '1');
    expect(await post(`/api/manifests/${ID}/discard`)).toBe(200);
    expect(data.get(`manifest:${ID}`)).toBeUndefined();
    expect(approval()).toBeUndefined();

    data.set(`updater:discard:${ID}`, '1');
    expect(await post(`/api/manifests/${ID}/discard`)).toBe(200);
  });
});
