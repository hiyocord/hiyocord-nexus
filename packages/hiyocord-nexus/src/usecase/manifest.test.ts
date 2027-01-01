import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { KVNamespace } from '@cloudflare/workers-types';
import type { ManifestAnyVersion } from '@hiyocord/hiyocord-nexus-types';
import type { ApplicationContext } from '../application-context';
import { ServiceStateStore } from '../infrastructure/service-state';
import { ManifestStore } from '../infrastructure/manifest';
import { ManifestConflictError, ManifestDeleteService, ManifestEnableService, ManifestRegisterService } from './manifest';

const createKV = () => {
  const storage = new Map<string, string>();
  return {
    get: async (key: string, type?: string) => {
      const value = storage.get(key);
      if (value === undefined) return null;
      return type === 'json' ? JSON.parse(value) : value;
    },
    put: async (key: string, value: string) => { storage.set(key, value); },
    delete: async (key: string) => { storage.delete(key); },
  } as unknown as KVNamespace;
};

const createContext = (kv: KVNamespace) => ({
  getManifestKv: () => kv,
  discord: {
    getApplicationId: () => 'app-id',
    getToken: () => 'token',
  },
}) as unknown as ApplicationContext;

const createManifest = (id: string, override: Partial<ManifestAnyVersion> = {}) => ({
  version: '1.0.0',
  id,
  name: id,
  base_url: `https://${id}.example.com`,
  icon_url: null,
  description: 'test',
  signature_algorithm: 'ed25519',
  public_key: 'key',
  application_commands: {
    global: [{ name: `${id}-command`, description: 'test', type: 1 }],
    guild: [],
  },
  message_component_ids: [],
  modal_submit_ids: [],
  permissions: [],
  ...override,
}) as ManifestAnyVersion;

describe('registered services', () => {
  const GUILD = '100';
  let ctx: ApplicationContext;
  const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response('[]'));

  const register = (manifest: ManifestAnyVersion) => ManifestRegisterService(ctx, manifest);
  const isEnabled = (id: string) => ServiceStateStore(ctx).isEnabled(id);
  const withGuild = (id: string) => createManifest(id, {
    application_commands: { global: [], guild: [{ name: `${id}-command`, description: 'test', type: 1, guild_id: [GUILD] }] },
  } as Partial<ManifestAnyVersion>);
  /** Names of the commands left on Discord, by URL suffix */
  const commands = () => Object.fromEntries(fetchMock.mock.calls.map(([url, init]) => [
    url.replace(/^.*app-id\//, ''),
    JSON.parse(init.body as string).map((it: { name: string }) => it.name),
  ]));

  beforeEach(async () => {
    vi.stubGlobal('fetch', fetchMock);
    ctx = createContext(createKV());
    await register(createManifest('target'));
    await register(createManifest('other'));
    fetchMock.mockClear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('enables a new service and registers its commands', async () => {
    await register(createManifest('new'));
    expect(await isEnabled('new')).toBe(true);
    expect(commands()).toEqual({ commands: ['target-command', 'other-command', 'new-command'] });
  });

  it('replaces the manifest on update', async () => {
    const permissions = [{ type: 'DISCORD_BOT' }] as ManifestAnyVersion['permissions'];
    await register(createManifest('target', { permissions }));
    expect((await ManifestStore(ctx).findById('target'))?.permissions).toEqual(permissions);
  });

  it('removes only the commands of a disabled service, and restores them', async () => {
    await ManifestEnableService(ctx, 'target', false);
    expect(await isEnabled('target')).toBe(false);
    expect(commands()).toEqual({ commands: ['other-command'] });

    await ManifestEnableService(ctx, 'target', true);
    expect(await isEnabled('target')).toBe(true);
    expect(commands()).toEqual({ commands: ['other-command', 'target-command'] });
  });

  it('keeps a service disabled on update until it is installed again', async () => {
    await ManifestEnableService(ctx, 'target', false);
    fetchMock.mockClear();
    await register(createManifest('target', { description: 'updated' }));
    expect(await isEnabled('target')).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();

    await register(createManifest('target', { public_key: 'new-key' }));
    expect(await isEnabled('target')).toBe(true);
  });

  it.each([['pending', false], ['rejected', false], ['approved', true]])('treats a service left as %s as enabled: %s', async (status, expected) => {
    await ctx.getManifestKv().put('approval:target', JSON.stringify({ status, updated_at: 0 }));
    expect(await isEnabled('target')).toBe(expected);
  });

  it('returns false for an unknown service', async () => {
    expect(await ManifestDeleteService(ctx, 'unknown')).toBe(false);
    expect(await ManifestEnableService(ctx, 'unknown', true)).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects registering a command name owned by another service', async () => {
    // 'target' は 'target-command' を占有している。別サービスがそれを横取りしようとする
    const evil = createManifest('evil', {
      application_commands: { global: [{ name: 'target-command', description: 'x', type: 1 }], guild: [] },
    } as Partial<ManifestAnyVersion>);
    await expect(register(evil)).rejects.toBeInstanceOf(ManifestConflictError);
    // 横取りは保存されず、元の所有者も保たれる
    expect(await ManifestStore(ctx).findById('evil')).toBeNull();
    expect(await ManifestStore(ctx).findById('target')).not.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ['disabled', () => ManifestEnableService(ctx, 'guild', false)],
    ['deleted', () => ManifestDeleteService(ctx, 'guild')],
    ['updated', () => register({ ...withGuild('guild'), application_commands: { global: [], guild: [] } })],
  ])('removes commands from a guild that has no more commands when %s', async (_, change) => {
    await register(withGuild('guild'));
    await change();
    expect(commands()).toEqual({ commands: ['target-command', 'other-command'], [`guilds/${GUILD}/commands`]: [] });
  });
});
