import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Hono } from 'hono';
import { sign } from 'hono/jwt';
import type { HonoEnv } from '../../types';
import service from './service';

const REPOSITORY = 'https://github.com/someone/weather';
const descriptor = { schema_version: 1, id: 'weather', channel: 'weather-stable' };
const release = {
  id: 'weather',
  version: '1.0.0',
  inputs: [{ name: 'API_KEY', label: 'APIキー', secret: true }],
  manifest: { name: '天気', permissions: [{ type: 'DISCORD_BOT' }] },
};

describe('service install', () => {
  let files: Record<string, unknown>;
  let data: Map<string, string>;
  const notify = vi.fn(async () => ({}));
  const update = vi.fn(async () => 'instance');
  const settings = { inputs: [{ name: 'API_KEY', label: 'APIキー', help: '', secret: true, required: true, configured: false }] };
  const getSettings = vi.fn(async () => settings);
  const configure = vi.fn(async () => 'instance');
  const getDomains = vi.fn(async () => ['app.example.com']);
  const addDomain = vi.fn(async (): Promise<{ error?: string }> => ({}));
  const removeDomain = vi.fn(async (): Promise<{ error?: string }> => ({}));

  beforeEach(() => {
    notify.mockClear();
    update.mockClear();
    configure.mockClear();
    addDomain.mockClear();
    removeDomain.mockClear();
    data = new Map();
    files = {
      'https://raw.githubusercontent.com/someone/weather/HEAD/hiyocord-service.json': descriptor,
      'https://github.com/someone/weather/releases/download/weather-stable/release.json': release,
    };
    vi.stubGlobal('fetch', async (url: string) => (files[url] ? Response.json(files[url]) : new Response('', { status: 404 })));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const call = async (path: string, body?: object, { updater = true, login = true, method = body ? 'POST' : 'GET' } = {}) => {
    const app = new Hono<HonoEnv>();
    service(app);
    const token = await sign({ user_id: '1', exp: Math.floor(Date.now() / 1000) + 60 }, 'secret', 'HS256');
    const headers: Record<string, string> = { 'Content-Type': 'application/json', ...(login && { Cookie: `nexus_token=${token}` }) };
    const KV = {
      get: async (key: string) => JSON.parse(data.get(key) ?? 'null'),
      put: async (key: string, value: string) => void data.set(key, value),
      delete: async (key: string) => void data.delete(key),
      list: async ({ prefix }: { prefix: string }) => ({
        keys: [...data.keys()].filter((name) => name.startsWith(prefix)).sort().map((name) => ({ name })),
      }),
    };
    const res = await app.request(
      path,
      { method, headers, ...(body && { body: JSON.stringify(body) }) },
      { KV, JWT_SECRET: 'secret', ...(updater && { UPDATER: { notify, update, getSettings, configure, getDomains, addDomain, removeDomain } }) }
    );
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
  };
  const preview = (repository = REPOSITORY) => call(`/api/services/preview?repository=${encodeURIComponent(repository)}`);
  const request = { repository: REPOSITORY, values: { API_KEY: 'k', UNKNOWN: 'x' } };

  it('shows what will be installed', async () => {
    const { status, body } = await preview(`${REPOSITORY}.git`);
    expect(status).toBe(200);
    expect(body).toMatchObject({ id: 'weather', repository: REPOSITORY, version: '1.0.0', name: '天気' });
    expect(body.inputs).toEqual([{ name: 'API_KEY', label: 'APIキー', help: '', secret: true, required: true }]);
  });

  it('asks only for the values the user can set', async () => {
    files['https://github.com/someone/weather/releases/download/weather-stable/release.json'] = {
      ...release,
      inputs: [...release.inputs, { name: 'JWT_KEY', setup: true }, { name: 'TOKEN', setup: true, editable: true }],
    };
    expect((await preview()).body.inputs).toEqual([
      expect.objectContaining({ name: 'API_KEY', required: true }),
      { name: 'TOKEN', label: 'TOKEN', help: '', secret: false, required: false },
    ]);
    await call('/api/services', { ...request, values: { API_KEY: 'k', JWT_KEY: 'x', TOKEN: 't' } });
    expect(JSON.parse([...data.values()][0]!).values).toEqual({ API_KEY: 'k', TOKEN: 't' });
  });

  it.each(['https://evil.example/a/b', 'https://github.com/a', 'https://github.com/a/b/c', 'https://github.com/a/missing', ''])(
    'rejects %s',
    async (repository) => {
      expect((await preview(repository)).status).toBe(400);
    }
  );

  it('rejects a release of another service', async () => {
    files['https://github.com/someone/weather/releases/download/weather-stable/release.json'] = { ...release, id: 'other' };
    expect((await preview()).status).toBe(400);
  });

  it('leaves a request with only the declared inputs and notifies the updater', async () => {
    const { status, body } = await call('/api/services', request);
    expect(status).toBe(202);
    expect(body.id).toBe('weather');
    const [[key, value]] = [...data] as [[string, string]];
    expect(key).toMatch(/^updater:request:weather:/);
    expect(JSON.parse(value)).toEqual({
      source: { id: 'weather', repository: 'someone/weather' },
      values: { API_KEY: 'k' },
      version: '1.0.0',
    });
    expect(notify).toHaveBeenCalledWith(key);
  });

  it('does not leave a request when an input is missing', async () => {
    expect((await call('/api/services', { ...request, values: {} })).body.error).toContain('APIキー');
    expect(data.size).toBe(0);
    expect(notify).not.toHaveBeenCalled();
  });

  it('ignores the result of an older request', async () => {
    data.set('updater:install:weather', JSON.stringify({ at: 10, ok: true, name: 'nexus-weather', version: '1.0.0' }));
    expect((await call('/api/services/installs/weather?since=11')).body).toEqual({ result: null });
    expect((await call('/api/services/installs/weather?since=9')).body).toEqual({ result: { ok: true, manifest_id: 'nexus-weather' } });
  });

  it('passes only the permissions the user has seen to the updater', async () => {
    const permissions = [{ type: 'DISCORD_API_SCOPE', scopes: { '/channels/:id/messages': ['POST'] } }];
    expect((await call('/api/services/nexus-weather/consent', { permissions })).status).toBe(202);
    expect(update).toHaveBeenCalledWith('nexus-weather', permissions);
  });

  it.each([
    ['without login', { permissions: [] }, { login: false }, 401],
    ['without an updater', { permissions: [] }, { updater: false }, 409],
    ['for unknown permissions', { permissions: [{ type: 'OTHER' }] }, {}, 400],
  ])('refuses consent %s', async (_, body, options, status) => {
    expect((await call('/api/services/nexus-weather/consent', body, options)).status).toBe(status);
    expect(update).not.toHaveBeenCalled();
  });

  it('starts an update without consenting to any permissions', async () => {
    data.set('manifest:nexus-weather', JSON.stringify({ id: 'nexus-weather' }));
    const before = Date.now();
    const { status, body } = await call('/api/services/nexus-weather/update', {});
    expect(status).toBe(202);
    expect(body.requested_at).toBeGreaterThanOrEqual(before);
    expect(update).toHaveBeenCalledWith('nexus-weather', []);
  });

  it.each([
    ['without login', 'nexus-weather', { login: false }, 401],
    ['without an updater', 'nexus-weather', { updater: false }, 409],
    ['an unknown service', 'nexus', {}, 404],
  ])('refuses to update %s', async (_, name, options, status) => {
    data.set('manifest:nexus-weather', JSON.stringify({ id: 'nexus-weather' }));
    expect((await call(`/api/services/${name}/update`, {}, options)).status).toBe(status);
    expect(update).not.toHaveBeenCalled();
  });

  it('lists the settings without their values', async () => {
    expect(await call('/api/services/nexus-weather/settings')).toEqual({ status: 200, body: settings });
    expect(getSettings).toHaveBeenCalledWith('nexus-weather');
  });

  it('explains that an old updater cannot return the settings', async () => {
    getSettings.mockRejectedValueOnce(new TypeError('The RPC receiver does not implement the method "getSettings".'));
    const { status, body } = await call('/api/services/nexus-weather/settings');
    expect(status).toBe(502);
    expect(body.error).toContain('updaterが古い');
  });

  it.each([[undefined], [[]], [[{ type: 'DISCORD_BOT' }]]])('passes only the key of the values to the updater (permissions: %j)', async (permissions) => {
    const { status, body } = await call('/api/services/nexus-weather/settings', { values: { API_KEY: 'k' }, permissions });
    expect(status).toBe(202);
    expect(body).toEqual({ requested_at: expect.any(Number) });
    const [[key, value]] = [...data] as [[string, string]];
    expect(key).toMatch(/^updater:values:nexus-weather:/);
    expect(JSON.parse(value)).toEqual({ API_KEY: 'k' });
    expect(configure).toHaveBeenCalledWith('nexus-weather', key, permissions);
  });

  it('does not leave the values when the updater cannot be called', async () => {
    configure.mockRejectedValueOnce(new Error('failed'));
    expect((await call('/api/services/nexus-weather/settings', { values: { API_KEY: 'k' } })).status).toBe(502);
    expect(data.size).toBe(0);
  });

  it.each([
    ['without login', { values: { API_KEY: 'k' } }, { login: false }, 401],
    ['without an updater', { values: { API_KEY: 'k' } }, { updater: false }, 409],
    ['without values', { values: {} }, {}, 400],
  ])('refuses to change settings %s', async (_, body, options, status) => {
    expect((await call('/api/services/nexus-weather/settings', body, options)).status).toBe(status);
    expect(data.size).toBe(0);
    expect(configure).not.toHaveBeenCalled();
  });

  it('returns the result of the latest change, ignoring older ones', async () => {
    data.set('updater:configure:nexus-weather', JSON.stringify({ at: 10, ok: false, error: 'failed' }));
    expect((await call('/api/services/nexus-weather/settings/result?since=11')).body).toEqual({ result: null });
    expect((await call('/api/services/nexus-weather/settings/result?since=9')).body).toEqual({ result: { ok: false, error: 'failed' } });
  });

  it('passes the custom domain to the updater, and returns whether it was assigned', async () => {
    expect((await call('/api/services', { ...request, domain: ' App.example.com ' })).status).toBe(202);
    const [[, value]] = [...data] as [[string, string]];
    expect(JSON.parse(value).domain).toBe('app.example.com');
    data.set('updater:install:weather', JSON.stringify({ at: 10, ok: true, name: 'nexus-weather', warning: '使用中' }));
    expect((await call('/api/services/installs/weather')).body).toEqual({ result: { ok: true, manifest_id: 'nexus-weather', warning: '使用中' } });
  });

  it.each(['https://app.example.com', 'app', 'app.example.com/x', ''])('refuses an invalid custom domain: %j', async (domain) => {
    expect((await call('/api/services', { ...request, domain })).status).toBe(400);
    expect((await call('/api/services/nexus-weather/domains', { hostname: domain })).status).toBe(400);
    expect(data.size).toBe(0);
    expect(addDomain).not.toHaveBeenCalled();
  });

  it('lists, adds and removes the custom domains of the service', async () => {
    const path = '/api/services/nexus-weather/domains';
    expect(await call(path)).toEqual({ status: 200, body: { domains: ['app.example.com'] } });
    expect(await call(path, { hostname: 'b.example.com' })).toEqual({ status: 200, body: {} });
    expect(addDomain).toHaveBeenCalledWith('nexus-weather', 'b.example.com');
    expect(await call(`${path}/b.example.com`, undefined, { method: 'DELETE' })).toEqual({ status: 200, body: {} });
    expect(removeDomain).toHaveBeenCalledWith('nexus-weather', 'b.example.com');
  });

  it('shows why the custom domain cannot be assigned', async () => {
    addDomain.mockResolvedValueOnce({ error: '使われています' });
    const path = '/api/services/nexus-weather/domains';
    expect(await call(path, { hostname: 'b.example.com' })).toEqual({ status: 400, body: { error: '使われています' } });
    addDomain.mockRejectedValueOnce(new Error('failed'));
    expect((await call(path, { hostname: 'b.example.com' })).status).toBe(502);
    getDomains.mockRejectedValueOnce(new TypeError('The RPC receiver does not implement the method "getDomains".'));
    expect((await call(path)).body.error).toContain('updaterが古い');
  });

  it.each([[{ login: false }, 401], [{ updater: false }, 409]])('refuses to change custom domains: %j', async (options, status) => {
    const path = '/api/services/nexus-weather/domains';
    expect((await call(path, undefined, options)).status).toBe(status);
    expect((await call(path, { hostname: 'b.example.com' }, options)).status).toBe(status);
    expect((await call(`${path}/b.example.com`, undefined, { ...options, method: 'DELETE' })).status).toBe(status);
    expect(addDomain).not.toHaveBeenCalled();
    expect(removeDomain).not.toHaveBeenCalled();
  });

  it('returns the last result and the recent logs of the service', async () => {
    data.set('updater:status:nexus-weather', JSON.stringify({ at: 99, ok: true, version: '0.2.0' }));
    for (let at = 10; at < 35; at++) data.set(`updater:log:nexus-weather:${at}`, JSON.stringify({ at, ok: true }));
    data.set('updater:log:nexus-weather-2:50', JSON.stringify({ at: 50, ok: true }));
    const { body } = await call('/api/services/nexus-weather/updates');
    expect(body.status).toEqual({ name: 'nexus-weather', at: 99, ok: true, version: '0.2.0' });
    expect((body.logs as { at: number }[]).map((it) => it.at)).toEqual(Array.from({ length: 20 }, (_, i) => 34 - i));
  });

  it('returns no results before the first run, and requires login', async () => {
    expect((await call('/api/services/nexus-weather/updates')).body).toEqual({ status: null, logs: [] });
    expect((await call('/api/services/nexus-weather/updates', undefined, { login: false })).status).toBe(401);
  });

  it('requires login and an updater', async () => {
    expect((await call('/api/services', request, { login: false })).status).toBe(401);
    expect((await call('/api/services', request, { updater: false })).status).toBe(409);
    expect(data.size).toBe(0);
  });
});
