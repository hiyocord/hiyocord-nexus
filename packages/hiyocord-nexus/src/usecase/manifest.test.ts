import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { KVNamespace } from '@cloudflare/workers-types';
import type { ManifestAnyVersion } from '@hiyocord/hiyocord-nexus-types';
import type { ApplicationContext } from '../application-context';
import { ApprovalStore } from '../infrastructure/approval';
import { ManifestStore } from '../infrastructure/manifest';
import { ManifestDeleteService, ManifestRegisterService, ManifestTrustedRegisterService } from './manifest';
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

  describe('ManifestTrustedRegisterService', () => {
    const permissions = [{ type: 'DISCORD_BOT' }] as ManifestAnyVersion['permissions'];

    it('approves a new service and registers its commands', async () => {
      await ManifestTrustedRegisterService(ctx, createManifest('service'));
      expect(await status('service')).toBe('approved');
      expect(JSON.parse(fetchMock.mock.calls[0]![1].body as string)).toEqual([expect.objectContaining({ name: 'service-command' })]);
    });

    it.each([['approved'], ['pending']] as const)('approves changed permissions of an %s service', async (before) => {
      await ApprovalStore(ctx).set('target', { status: before, updated_at: 0 });
      await ManifestTrustedRegisterService(ctx, createManifest('target', { permissions }));
      expect(await status('target')).toBe('approved');
      expect((await ManifestStore(ctx).findById('target'))?.permissions).toEqual(permissions);
    });

    it('keeps a rejected service rejected until it is installed again', async () => {
      await ApprovalStore(ctx).set('target', { status: 'rejected', updated_at: 0 });
      await ManifestTrustedRegisterService(ctx, createManifest('target', { permissions }));
      expect(await status('target')).toBe('rejected');
      expect(fetchMock).not.toHaveBeenCalled();

      await ManifestTrustedRegisterService(ctx, createManifest('target', { public_key: 'new-key' }));
      expect(await status('target')).toBe('approved');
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
