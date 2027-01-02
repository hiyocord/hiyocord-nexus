import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const cli = join(__dirname, '../dist/index.js');

describe('hiyocord', () => {
  let dir: string;
  const run = (...args: string[]) => spawnSync('node', [cli, ...args], { cwd: dir, encoding: 'utf8' });
  const pack = () => run('pack', 'app', 'out');
  const readRelease = () => JSON.parse(readFileSync(join(dir, 'out/release.json'), 'utf8'));
  const listFiles = () => execFileSync('tar', ['-tzf', join(dir, 'out/bundle.tar.gz')], { encoding: 'utf8' }).trim().split('\n');

  const setup = (config = {}, files: Record<string, string> = {}) => {
    const all = {
      'hiyocord-service.json': JSON.stringify({ schema_version: 1, id: 'example', channel: 'example-stable' }),
      'app/package.json': JSON.stringify({ type: 'module', version: '1.2.3', healthPath: '/health' }),
      'app/.wrangler/deploy/config.json': JSON.stringify({ configPath: '../../dist/worker/wrangler.json' }),
      'app/dist/worker/wrangler.json': JSON.stringify({
        main: 'index.js',
        version_metadata: { binding: 'VERSION' },
        assets: { directory: '../client' },
        ...config,
      }),
      'app/dist/worker/index.js': 'export default {}',
      'app/dist/client/.assetsignore': '',
      'app/dist/client/manifest.js': `export default {
        registry: { get: () => [] },
        service: { name: 'Example', description: '', permissions: [], messageComponentIds: [], modalSubmitIds: [] },
      };`,
      ...files,
    };
    for (const [path, content] of Object.entries(all)) {
      mkdirSync(join(dir, path, '..'), { recursive: true });
      writeFileSync(join(dir, path), content);
    }
  };

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'cli-test-'));
    // release.jsonにコミットのハッシュを含めるため
    const git = ['-c', 'user.name=test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false'];
    execFileSync('git', ['init', '-q'], { cwd: dir });
    execFileSync('git', [...git, 'commit', '-q', '--allow-empty', '-m', 'test'], { cwd: dir });
  });
  afterEach(() => {
    rmSync(dir, { recursive: true });
  });

  it('packs a service without assets reproducibly', () => {
    setup();
    expect(pack()).toMatchObject({ status: 0 });
    const first = readRelease();
    expect(pack()).toMatchObject({ status: 0 });
    expect(readRelease()).toEqual(first);
    expect(first).toMatchObject({ id: 'example', version: '1.2.3', health_path: '/health', manifest: { name: 'Example' } });
    expect(first.worker).not.toHaveProperty('assets');
    expect(listFiles()).toEqual(['worker/', 'worker/index.js']);
  });

  it('packs assets and D1 migrations', () => {
    const assets = { not_found_handling: 'single-page-application', run_worker_first: ['/api/*'] };
    setup(
      { assets: { directory: '../client', ...assets }, d1_databases: [{ binding: 'DB' }], kv_namespaces: [{ binding: 'DATA' }] },
      { 'app/dist/client/index.html': '<html></html>', 'app/migrations/DB/0001_init.sql': 'SELECT 1;' }
    );
    expect(pack()).toMatchObject({ status: 0 });
    expect(listFiles()).toEqual([
      'assets/', 'assets/index.html',
      'migrations/', 'migrations/DB/', 'migrations/DB/0001_init.sql',
      'worker/', 'worker/index.js',
    ]);
    const { worker } = readRelease();
    expect(worker.assets).toEqual(assets);
    expect(worker.bindings).toEqual([
      { type: 'kv_namespace', name: 'DATA' },
      { type: 'd1', name: 'DB' },
      { type: 'version_metadata', name: 'VERSION' },
    ]);
  });

  it.each([
    ['assets without index.html', {}, { 'app/dist/client/app.js': '' }, 'index.html'],
    ['an assets binding', { assets: { binding: 'ASSETS' } }, {}, 'binding'],
    ['a KV id', { kv_namespaces: [{ binding: 'KV', id: 'x' }] }, {}, 'KV'],
    ['a D1 id', { d1_databases: [{ binding: 'DB', database_id: 'x' }] }, {}, 'D1'],
    ['vars', { vars: { A: 'x' } }, {}, 'vars'],
    ['crons', { triggers: { crons: ['* * * * *'] } }, {}, 'cron'],
    ['an unsupported binding', { r2_buckets: [{ binding: 'R2' }] }, {}, 'r2_buckets'],
  ])('rejects %s', (_, config, files, message) => {
    setup(config, files);
    const { status, stderr } = pack();
    expect(status).toBe(1);
    expect(stderr).toContain('配布できません');
    expect(stderr).toContain(message);
  });

  const packService = (service = {}, command = {}) => {
    const all = { name: 'Example', description: '', permissions: [], messageComponentIds: [], modalSubmitIds: [], ...service };
    const handler = { name: 'sample', description: 'x', ...command };
    setup({}, {
      'app/dist/client/manifest.js': `export default {
        registry: { get: () => [{ metadata: ${JSON.stringify(handler)} }] },
        service: ${JSON.stringify(all)},
      };`,
    });
    return pack();
  };

  it('accepts a valid manifest', () => {
    const permissions = [{ type: 'DISCORD_BOT' }, { type: 'DISCORD_API_SCOPE', scopes: { '/channels/:channel_id/messages': ['POST'] } }];
    expect(packService({ permissions, iconUrl: 'https://example.com/icon.png' }, { name: '認証-init', guildIds: ['1'] })).toMatchObject({ status: 0 });
    expect(readRelease().manifest.permissions).toEqual(permissions);
  });

  it.each([
    ['an empty name', { name: '' }, {}, 'service.name'],
    ['missing permissions', { permissions: undefined }, {}, 'service.permissions'],
    ['an unknown permission', { permissions: [{ type: 'DISCORD' }] }, {}, 'service.permissions.0.type'],
    ['missing scopes', { permissions: [{ type: 'DISCORD_API_SCOPE' }] }, {}, 'service.permissions.0.scopes'],
    ['a lowercase method', { permissions: [{ type: 'DISCORD_API_SCOPE', scopes: { '/users': ['get'] } }] }, {}, 'service.permissions.0.scopes./users.0'],
    ['a relative path', { permissions: [{ type: 'DISCORD_API_SCOPE', scopes: { users: ['GET'] } }] }, {}, 'service.permissions.0.scopes.users'],
    ['an invalid icon', { iconUrl: 'icon.png' }, {}, 'service.iconUrl'],
    ['an uppercase command', {}, { name: 'Sample' }, 'application_commands.global.0.name'],
    ['a command without a description', {}, { description: '' }, 'application_commands.global.0.description'],
  ])('rejects %s in the manifest', (_, service, command, message) => {
    const { status, stderr } = packService(service, command);
    expect(status).toBe(1);
    expect(stderr).toContain('配布できません');
    expect(stderr).toContain(`- ${message}: `);
  });

  it.each([
    ['an invalid id', { id: 'Example' }, [], 'hiyocord-service.json.id: '],
    ['a missing channel', { channel: undefined }, [], 'hiyocord-service.json.channel: '],
    ['a lowercase input', {}, [{ name: 'api_key' }], 'inputs.0.name: '],
    ['an input nobody can set', {}, [{ name: 'KEY', editable: false }], 'inputs.0: '],
    ['a duplicated name', {}, [{ name: 'VERSION' }], 'VERSIONが重複しています'],
  ])('rejects %s', (_, descriptor, inputs, message) => {
    setup({}, {
      'hiyocord-service.json': JSON.stringify({ schema_version: 1, id: 'example', channel: 'example-stable', ...descriptor }),
      'app/package.json': JSON.stringify({ type: 'module', version: '1.2.3', healthPath: '/health', inputs }),
    });
    const { status, stderr } = pack();
    expect(status).toBe(1);
    expect(stderr).toContain(`- ${message}`);
  });

  describe('with the build output of cf', () => {
    const output = 'app/.cloudflare/output/v1';
    const setupCf = (config = {}, files: Record<string, string> = {}) => {
      setup({}, {
        [`${output}/config.json`]: '{}',
        [`${output}/workers/default/worker.config.json`]: JSON.stringify({
          name: 'example',
          compatibilityDate: '2026-08-20',
          compatibilityFlags: ['nodejs_compat'],
          observability: { enabled: true, logs: { headSamplingRate: 1 } },
          env: { VERSION: { type: 'version-metadata' }, DATA: { type: 'kv' }, DB: { type: 'd1' }, KEY: { type: 'secret' } },
          manifest: { type: 'partial', mainModule: 'index.js', modules: {} },
          ...config,
        }),
        [`${output}/workers/default/bundle/index.js`]: 'export default {}',
        [`${output}/workers/default/assets/manifest.js`]: `export default {
          registry: { get: () => [] },
          service: { name: 'Example', description: '', permissions: [], messageComponentIds: [], modalSubmitIds: [] },
        };`,
        ...files,
      });
      rmSync(join(dir, 'app/.wrangler'), { recursive: true });
    };

    it('packs a service', () => {
      setupCf(
        { assets: { notFoundHandling: 'single-page-application', runWorkerFirst: ['/api/*'] } },
        { [`${output}/workers/default/assets/index.html`]: '<html></html>', 'app/migrations/DB/0001_init.sql': 'SELECT 1;' }
      );
      expect(pack()).toMatchObject({ status: 0 });
      expect(listFiles()).toEqual([
        'assets/', 'assets/index.html',
        'migrations/', 'migrations/DB/', 'migrations/DB/0001_init.sql',
        'worker/', 'worker/index.js',
      ]);
      expect(readRelease().worker).toEqual({
        main_module: 'index.js',
        compatibility_date: '2026-08-20',
        compatibility_flags: ['nodejs_compat'],
        observability: { enabled: true, logs: { head_sampling_rate: 1 } },
        bindings: [
          { type: 'kv_namespace', name: 'DATA' },
          { type: 'd1', name: 'DB' },
          { type: 'version_metadata', name: 'VERSION' },
        ],
        assets: { not_found_handling: 'single-page-application', run_worker_first: ['/api/*'] },
      });
    });

    const VERSION = { type: 'version-metadata' };
    it.each([
      ['an assets binding', { env: { VERSION, ASSETS: { type: 'assets' } } }, 'binding'],
      ['a KV id', { env: { VERSION, KV: { type: 'kv', id: 'x' } } }, 'KV'],
      ['a D1 id', { env: { VERSION, DB: { type: 'd1', id: 'x' } } }, 'D1'],
      ['vars', { env: { VERSION, A: { type: 'text', value: 'x' } } }, 'vars'],
      ['an unsupported binding', { env: { VERSION, R2: { type: 'r2' } } }, 'r2'],
      ['crons', { triggers: [{ type: 'scheduled', schedule: '* * * * *' }] }, 'cron'],
      ['routes', { triggers: [{ type: 'fetch', pattern: 'example.com/*' }] }, 'routes'],
      ['domains', { domains: ['example.com'] }, 'routes'],
      ['exports', { exports: { Counter: { type: 'durable-object', storage: 'sqlite' } } }, 'exports'],
    ])('rejects %s', (_, config, message) => {
      setupCf(config);
      const { status, stderr } = pack();
      expect(status).toBe(1);
      expect(stderr).toContain('配布できません');
      expect(stderr).toContain(message);
    });

    it('rejects ambiguous build outputs', () => {
      setup({}, { [`${output}/config.json`]: '{}' });
      const { status, stderr } = pack();
      expect(status).toBe(1);
      expect(stderr).toContain('2つあります');
    });
  });

  it('generates a key', () => {
    const { status, stdout } = run('gen-key', '--format', 'json');
    expect(status).toBe(0);
    expect(JSON.parse(stdout)).toMatchObject({ algorithm: 'ed25519', public_key: expect.any(String), private_key: expect.any(String) });
  });

  it.each([[[]], [['unknown']], [['pack', 'app']], [['gen-key', '--unknown']]])('shows the usage for %j', (args) => {
    const { status, stderr } = run(...args);
    expect(status).toBe(1);
    expect(stderr).toContain('Usage:');
  });
});
