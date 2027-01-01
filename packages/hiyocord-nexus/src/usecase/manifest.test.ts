import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { KVNamespace } from '@cloudflare/workers-types';
import type { ManifestAnyVersion } from '@hiyocord/hiyocord-nexus-types';
import type { ApplicationContext } from '../application-context';
import { ApprovalStore } from '../infrastructure/approval';
import { ManifestStore } from '../infrastructure/manifest';
import { ManifestDeleteService, ManifestDiscardService, ManifestRegisterService } from './manifest';
import { ManifestApprovalService, ManifestRejectionService } from './manifest-approval';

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

describe('ManifestRegisterService', () => {
  let ctx: ApplicationContext;
  const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response('[]'));

  const register = async (manifest: ManifestAnyVersion) => (await ManifestRegisterService(ctx, manifest))();
  const approve = (id: string) => ApprovalStore(ctx).set(id, { status: 'approved', updated_at: 0 });
  const status = async (id: string) => (await ApprovalStore(ctx).get(id))?.status;

  beforeEach(async () => {
    fetchMock.mockClear();
    vi.stubGlobal('fetch', fetchMock);
    ctx = createContext(createKV());
    await register(createManifest('target'));
    await register(createManifest('other'));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('registers a new manifest as pending', async () => {
    expect(await status('target')).toBe('pending');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps the approval when nothing relevant changed', async () => {
    await approve('target');
    await register(createManifest('target', { description: 'updated' }));
    expect(await status('target')).toBe('approved');
  });

  it.each([
    ['public_key', { public_key: 'other-key' }],
    ['base_url', { base_url: 'https://attacker.example.com' }],
    ['signature_algorithm', { signature_algorithm: 'rsa-pss-2048' }],
    ['permissions', { permissions: [{ type: 'DISCORD_BOT' }] }],
  ] as [string, Partial<ManifestAnyVersion>][])('requires approval again when %s changed', async (_, override) => {
    await approve('target');
    await register(createManifest('target', override));
    expect(await status('target')).toBe('pending');
  });

  it('is already pending when the changed manifest is saved', async () => {
    await approve('target');
    const kv = ctx.getManifestKv();
    const put = kv.put.bind(kv);
    let statusAtSave: string | undefined;
    kv.put = (async (key: string, value: string) => {
      if (key === 'manifest:target') statusAtSave = await status('target');
      await put(key, value);
    }) as typeof kv.put;

    await register(createManifest('target', { public_key: 'other-key' }));
    expect(statusAtSave).toBe('pending');
    expect((await ManifestStore(ctx).findById('target'))?.public_key).toBe('other-key');
  });

  it('keeps the commands of other approved services', async () => {
    await approve('target');
    await approve('other');
    await register(createManifest('target', { public_key: 'other-key' }));

    const commands = fetchMock.mock.calls.map(([url, init]) => [url, JSON.parse(init.body as string)]);
    expect(commands).toEqual([[
      'https://discord.com/api/v10/applications/app-id/commands',
      [expect.objectContaining({ name: 'other-command' })],
    ]]);
  });

  describe('ManifestDiscardService', () => {
    const permit = (id: string) => ctx.getManifestKv().put(`updater:discard:${id}`, '1');
    const exists = async (id: string) => (await ManifestStore(ctx).findById(id)) !== null;

    it('removes a pending manifest without touching Discord commands', async () => {
      await permit('target');
      expect(await ManifestDiscardService(ctx, 'target')).toBe(true);
      expect(await exists('target')).toBe(false);
      expect(await status('target')).toBeUndefined();
      expect(await exists('other')).toBe(true);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('requires the permission left by the updater, which can be used once', async () => {
      expect(await ManifestDiscardService(ctx, 'target')).toBe(false);
      await permit('other');
      expect(await ManifestDiscardService(ctx, 'target')).toBe(false);
      expect(await exists('target')).toBe(true);

      await ManifestDiscardService(ctx, 'other');
      await register(createManifest('other'));
      expect(await ManifestDiscardService(ctx, 'other')).toBe(false);
      expect(await exists('other')).toBe(true);
    });

    it('keeps an approved manifest', async () => {
      await approve('target');
      await permit('target');
      expect(await ManifestDiscardService(ctx, 'target')).toBe(true);
      expect(await exists('target')).toBe(true);
      expect(await status('target')).toBe('approved');
    });

    it('succeeds when nothing was registered', async () => {
      await permit('missing');
      expect(await ManifestDiscardService(ctx, 'missing')).toBe(true);
    });
  });

  describe('Discord commands', () => {
    const GUILD = '100';
    const withGuild = (id: string) => createManifest(id, {
      application_commands: { global: [], guild: [{ name: `${id}-command`, description: 'test', type: 1, guild_id: [GUILD] }] },
    } as Partial<ManifestAnyVersion>);
    /** Names of the commands left on Discord, by URL suffix */
    const registered = () => Object.fromEntries(fetchMock.mock.calls.map(([url, init]) => [
      url.replace(/^.*app-id\//, ''),
      JSON.parse(init.body as string).map((it: { name: string }) => it.name),
    ]));

    it('does not register commands of services waiting for approval', async () => {
      await ManifestApprovalService(ctx, 'target');
      expect(registered()).toEqual({ commands: ['target-command'] });
    });

    it('keeps the commands of other approved services on rejection', async () => {
      await register(withGuild('guild'));
      await approve('other');
      await approve('guild');
      await ManifestRejectionService(ctx, 'target');
      expect(registered()).toEqual({ commands: ['other-command'], [`guilds/${GUILD}/commands`]: ['guild-command'] });
    });

    it.each([
      ['rejection', () => ManifestRejectionService(ctx, 'guild')],
      ['deletion', async () => (await ManifestDeleteService(ctx, 'guild'))?.()],
      ['update', () => register({ ...withGuild('guild'), application_commands: { global: [], guild: [] } })],
    ])('removes commands from a guild that has no more commands on %s', async (_, change) => {
      await register(withGuild('guild'));
      await approve('guild');
      await change();
      expect(registered()).toEqual({ commands: [], [`guilds/${GUILD}/commands`]: [] });
    });
  });
});
