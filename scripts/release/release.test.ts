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

  const setup = (config = {}, packageJson = {}) => {
    const files = {
      'package.json': JSON.stringify({ version: '1.2.3', ...packageJson }),
      '.wrangler/deploy/config.json': JSON.stringify({ configPath: '../../dist/worker/wrangler.json' }),
      'dist/worker/wrangler.json': JSON.stringify({
        name: 'example',
        main: 'index.js',
        kv_namespaces: [{ binding: 'KV' }],
        assets: { directory: '../client' },
        ...config,
      }),
      'dist/worker/index.js': 'export default {}',
      'dist/client/index.html': '<html></html>',
      'dist/client/.assetsignore': '',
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
    run('pack.mjs', [dir, out()]);
    const first = readFileSync(join(out(), 'release.json'), 'utf8');
    run('pack.mjs', [dir, out()]);
    expect(readFileSync(join(out(), 'release.json'), 'utf8')).toBe(first);

    expect(JSON.parse(first)).toMatchObject({ id: 'example', version: '1.2.3' });
    const files = execFileSync('tar', ['-tzf', join(out(), 'bundle.tar.gz')], { encoding: 'utf8' }).trim().split('\n');
    expect(files).toEqual(['assets/', 'assets/index.html', 'worker/', 'worker/index.js']);
  });

  it('includes the health check and version metadata', () => {
    setup({ version_metadata: { binding: 'VERSION' } }, { healthPath: '/health' });
    run('pack.mjs', [dir, out()]);
    const release = JSON.parse(readFileSync(join(out(), 'release.json'), 'utf8'));
    expect(release.health_path).toBe('/health');
    expect(release.worker.bindings).toContainEqual({ type: 'version_metadata', name: 'VERSION' });
  });

  it('rejects a health check without version metadata', () => {
    setup({}, { healthPath: '/health' });
    expect(() => run('pack.mjs', [dir, out()])).toThrow('version_metadata');
  });

  it.each([
    ['routes', { routes: [{ pattern: 'example.com' }] }],
    ['KV id', { kv_namespaces: [{ binding: 'KV', id: 'x' }] }],
    ['d1_databases', { d1_databases: [{ binding: 'DB' }] }],
    ['durable_objects', { durable_objects: { bindings: [{ name: 'DO' }] } }],
  ])('rejects a config with %s', (message, config) => {
    setup(config);
    expect(() => run('pack.mjs', [dir, out()])).toThrow(message);
  });
});
