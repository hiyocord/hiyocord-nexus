/**
 * ビルド済みのWorkerを、配布用の成果物(bundle.tar.gzとrelease.json)にまとめる
 *
 * Usage: node scripts/release/pack.ts <パッケージのディレクトリ> <出力先>
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const [packageDir, outDir] = process.argv.slice(2);
if (!packageDir || !outDir) {
  throw new Error("Usage: pack.ts <packageDir> <outDir>");
}
const readJson = (path: string) => JSON.parse(readFileSync(path, "utf8"));

const { version, healthPath } = readJson(join(packageDir, "package.json"));
// cf buildの出力
const buildDir = join(packageDir, ".cloudflare/output/v1");
const outputDir = join(buildDir, "workers/default");
const config = readJson(join(outputDir, "worker.config.json"));
const workerDir = join(outputDir, "bundle");
const mainModule: string = config.manifest.mainModule;
const env = Object.entries<{ type: string; id?: string }>(config.env ?? {});
const namesOf = (type: string) => env.filter(([, it]) => it.type === type).map(([name]) => name);
const [versionMetadata] = namesOf("version-metadata");

// 配布先に依存する値や、release.jsonで表現できない設定が含まれている場合は中止する
const problems: string[] = [];
if (!version) problems.push("package.json has no version");
if (healthPath && !versionMetadata) problems.push("healthPath requires version_metadata");
if (env.some(([, it]) => it.type === "kv" && it.id)) problems.push("KV id must not be included");
// secretは値を含まない宣言なので、無視してよい
for (const [name, { type }] of env) {
  if (!["kv", "version-metadata", "secret"].includes(type)) problems.push(`${type} is not supported: ${name}`);
}
for (const key of ["triggers", "domains", "exports", "tailConsumers", "streamingTailConsumers"]) {
  if (Object.keys(config[key] ?? {}).length) problems.push(`${key} is not supported`);
}
if (readdirSync(join(buildDir, "workers")).length > 1 || existsSync(join(buildDir, "containers"))) {
  problems.push("expected a single Worker");
}
const modules = readdirSync(workerDir, { recursive: true, encoding: "utf8" }).filter((it) => /\.(m?js|wasm)$/.test(it));
if (modules.length !== 1 || modules[0] !== mainModule) {
  problems.push(`expected a single module, but found: ${modules.join(", ")}`);
}
if (problems.length) {
  throw new Error(`Cannot pack ${packageDir}:\n- ${problems.join("\n- ")}`);
}

const assetsDir = config.assets && join(outputDir, "assets");
if (assetsDir && !existsSync(join(assetsDir, "index.html"))) {
  throw new Error(`index.html is not found in ${assetsDir}`);
}

const staging = mkdtempSync(join(tmpdir(), "release-"));
try {
  mkdirSync(join(staging, "worker"));
  cpSync(join(workerDir, mainModule), join(staging, "worker", mainModule));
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
      main_module: mainModule,
      compatibility_date: config.compatibilityDate,
      compatibility_flags: config.compatibilityFlags,
      observability: config.observability,
      bindings: [
        ...namesOf("kv").map((name) => ({ type: "kv_namespace", name })),
        ...(versionMetadata ? [{ type: "version_metadata", name: versionMetadata }] : []),
      ],
      ...(config.assets && {
        assets: {
          not_found_handling: config.assets.notFoundHandling,
          run_worker_first: config.assets.runWorkerFirst,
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
