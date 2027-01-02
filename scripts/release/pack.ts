/**
 * ビルド済みのWorkerを、配布用の成果物(bundle.tar.gzとrelease.json)にまとめる
 *
 * Usage: node scripts/release/pack.ts <パッケージのディレクトリ> <出力先>
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { gzipSync } from "node:zlib";

const [packageDir, outDir] = process.argv.slice(2);
if (!packageDir || !outDir) {
  throw new Error("Usage: pack.ts <packageDir> <outDir>");
}
const readJson = (path: string) => JSON.parse(readFileSync(path, "utf8"));

const { version, healthPath } = readJson(join(packageDir, "package.json"));
const deployDir = join(packageDir, ".wrangler/deploy");
const configPath = join(deployDir, readJson(join(deployDir, "config.json")).configPath);
const config = readJson(configPath);
const workerDir = dirname(configPath);

// 配布先に依存する値や、release.jsonで表現できない設定が含まれている場合は中止する
const problems: string[] = [];
if (!version) problems.push("package.json has no version");
if (healthPath && !config.version_metadata) problems.push("healthPath requires version_metadata");
if (config.routes?.length || config.route) problems.push("routes must not be included");
if (config.kv_namespaces.some((it: { id?: string }) => it.id)) problems.push("KV id must not be included");
if (Object.keys(config.vars ?? {}).length) problems.push("vars are not supported");
if (config.triggers?.crons?.length) problems.push("crons are not supported");
for (const [key, value] of Object.entries<any>(config)) {
  const items = Array.isArray(value) ? value : (value?.bindings ?? value?.producers ?? []);
  const known = ["kv_namespaces", "compatibility_flags", "rules", "definedEnvironments", "routes"];
  if (!known.includes(key) && items.length) problems.push(`${key} is not supported`);
}
const modules = readdirSync(workerDir, { recursive: true, encoding: "utf8" }).filter((it) => /\.(m?js|wasm)$/.test(it));
if (modules.length !== 1 || modules[0] !== config.main) {
  problems.push(`expected a single module, but found: ${modules.join(", ")}`);
}
if (problems.length) {
  throw new Error(`Cannot pack ${packageDir}:\n- ${problems.join("\n- ")}`);
}

const assetsDir = config.assets && resolve(workerDir, config.assets.directory);
if (assetsDir && !existsSync(join(assetsDir, "index.html"))) {
  throw new Error(`index.html is not found in ${assetsDir}`);
}

const staging = mkdtempSync(join(tmpdir(), "release-"));
try {
  mkdirSync(join(staging, "worker"));
  cpSync(join(workerDir, config.main), join(staging, "worker", config.main));
  if (assetsDir) {
    cpSync(assetsDir, join(staging, "assets"), {
      recursive: true,
      filter: (path) => !path.endsWith(".assetsignore"),
    });
  }

  // 同じ入力から常に同じファイルが生成されるように、順序と属性を固定する
  const tar = execFileSync(
    "tar",
    ["--sort=name", "--mtime=@0", "--owner=0", "--group=0", "--numeric-owner", "--mode=u=rwX,go=rX", "--format=ustar",
      "-cf", "-", "-C", staging, ...readdirSync(staging).sort()],
    { maxBuffer: 256 * 1024 * 1024 }
  );
  const bundle = gzipSync(tar, { level: 9 });

  const release = {
    schema_version: 1,
    id: config.name,
    version,
    // updaterが、新しいバージョンの動作を確認するためのパス
    ...(healthPath && { health_path: healthPath }),
    commit: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
    worker: {
      main_module: config.main,
      compatibility_date: config.compatibility_date,
      compatibility_flags: config.compatibility_flags,
      observability: config.observability,
      bindings: [
        ...config.kv_namespaces.map((it: { binding: string }) => ({ type: "kv_namespace", name: it.binding })),
        ...(config.version_metadata ? [{ type: "version_metadata", name: config.version_metadata.binding }] : []),
      ],
      ...(config.assets && {
        assets: {
          not_found_handling: config.assets.not_found_handling,
          run_worker_first: config.assets.run_worker_first,
        },
      }),
    },
    bundle: {
      file: "bundle.tar.gz",
      size: bundle.length,
      sha256: createHash("sha256").update(bundle).digest("hex"),
    },
  };

  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "bundle.tar.gz"), bundle);
  writeFileSync(join(outDir, "release.json"), `${JSON.stringify(release, null, 2)}\n`);
  console.log(`${release.id}@${version} ${release.bundle.sha256} (${bundle.length} bytes)`);
} finally {
  rmSync(staging, { recursive: true });
}
