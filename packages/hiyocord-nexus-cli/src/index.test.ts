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
      'hiyocord-service.json': JSON.stringify({ id: 'example' }),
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
        service: { name: 'Example', description: '', permissions: [] },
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
