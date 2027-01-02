import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const script = (name: string) => join(__dirname, name);

describe('release scripts', () => {
  let dir: string;
  const out = () => join(dir, 'out');
  const run = (name: string, args: string[]) => execFileSync('node', [script(name), ...args], { stdio: 'pipe', encoding: 'utf8' });

  const output = '.cloudflare/output/v1/workers/default';
  const VERSION = { type: 'version-metadata' };
  const setup = (config = {}, packageJson = {}) => {
    const files = {
      'package.json': JSON.stringify({ version: '1.2.3', ...packageJson }),
      [`${output}/worker.config.json`]: JSON.stringify({
        name: 'example',
        compatibilityDate: '2025-10-08',
        env: { KV: { type: 'kv' } },
        assets: { notFoundHandling: 'single-page-application', runWorkerFirst: ['/api/*'] },
        manifest: { type: 'partial', mainModule: 'index.js', modules: {} },
        ...config,
      }),
      [`${output}/bundle/index.js`]: 'export default {}',
      [`${output}/assets/index.html`]: '<html></html>',
      [`${output}/assets/.assetsignore`]: '',
    };
    for (const [path, content] of Object.entries(files)) {
      mkdirSync(join(dir, path, '..'), { recursive: true });
      writeFileSync(join(dir, path), content);
    }
  };

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'release-test-'));
  });
  afterEach(() => {
    rmSync(dir, { recursive: true });
  });

  it('packs the worker and assets reproducibly', () => {
    setup();
    run('pack.ts', [dir, out()]);
    const first = readFileSync(join(out(), 'release.json'), 'utf8');
    run('pack.ts', [dir, out()]);
    expect(readFileSync(join(out(), 'release.json'), 'utf8')).toBe(first);

    expect(JSON.parse(first)).toMatchObject({
      id: 'example',
      version: '1.2.3',
      worker: {
        main_module: 'index.js',
        compatibility_date: '2025-10-08',
        bindings: [{ type: 'kv_namespace', name: 'KV' }],
        assets: { not_found_handling: 'single-page-application', run_worker_first: ['/api/*'] },
      },
    });
    const files = execFileSync('tar', ['-tzf', join(out(), 'bundle.tar.gz')], { encoding: 'utf8' }).trim().split('\n');
    expect(files).toEqual(['assets/', 'assets/index.html', 'worker/', 'worker/index.js']);
  });

  it('includes the health check and version metadata', () => {
    setup({ env: { VERSION } }, { healthPath: '/health' });
    run('pack.ts', [dir, out()]);
    const release = JSON.parse(readFileSync(join(out(), 'release.json'), 'utf8'));
    expect(release.health_path).toBe('/health');
    expect(release.worker.bindings).toContainEqual({ type: 'version_metadata', name: 'VERSION' });
  });

  it('rejects a health check without version metadata', () => {
    setup({}, { healthPath: '/health' });
    expect(() => run('pack.ts', [dir, out()])).toThrow('version_metadata');
  });

  it.each([
    ['triggers', { triggers: [{ type: 'fetch', pattern: 'example.com/*' }] }],
    ['domains', { domains: ['example.com'] }],
    ['KV id', { env: { KV: { type: 'kv', id: 'x' } } }],
    ['d1', { env: { DB: { type: 'd1' } } }],
    ['exports', { exports: { Counter: { type: 'durable-object', storage: 'sqlite' } } }],
  ])('rejects a config with %s', (message, config) => {
    setup(config);
    expect(() => run('pack.ts', [dir, out()])).toThrow(message);
  });
});
