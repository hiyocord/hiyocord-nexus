import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { createManifest } from "@hiyocord/hiyocord-nexus-core";
import { defineCommand } from "./command.js";

/** ビルド済みのサービスを、配布用の成果物(bundle.tar.gzとrelease.json)にまとめる */
export default defineCommand(
  "pack",
  { positionals: ["packageDir", "outDir"], options: {} },
  async ({ positionals: [packageDir, outDir] }) => {
    const readJson = (path: string) => JSON.parse(readFileSync(path, "utf8"));

    const { version, healthPath, inputs = [] } = readJson(join(packageDir, "package.json"));
    const { id } = readJson("hiyocord-service.json");
    const deployDir = join(packageDir, ".wrangler/deploy");
    const configPath = join(deployDir, readJson(join(deployDir, "config.json")).configPath);
    const config = readJson(configPath);
    const workerDir = dirname(configPath);

    // 利用者ごとに違う値や、release.jsonで表現できない設定が含まれている場合は中止する
    const problems: string[] = [];
    if (!version) problems.push("package.jsonにversionがありません");
    if (!healthPath || !config.version_metadata) problems.push("動作確認に使うhealthPathとversion_metadataが必要です");
    if (config.routes?.length || config.route) problems.push("routesは指定できません");
    if (config.kv_namespaces?.some((it: { id?: string }) => it.id)) problems.push("KVのIDは指定できません");
    const databases: { binding: string; database_id?: string }[] = config.d1_databases ?? [];
    if (databases.some((it) => it.database_id)) problems.push("D1のIDは指定できません");
    if (Object.keys(config.vars ?? {}).length) problems.push("varsは使えません。利用者に入力してもらう値はinputsに書いてください");
    if (config.triggers?.crons?.length) problems.push("cronには対応していません");
    // manifest.jsはコマンドの一覧を作るためのもので、Viteが自動でアセットに含める。配信はしない
    const clientDir = join(packageDir, "dist/client");
    const assets = readdirSync(clientDir, { recursive: true, withFileTypes: true })
      .filter((it) => it.isFile())
      .map((it) => relative(clientDir, join(it.parentPath, it.name)))
      .filter((it) => !/^(manifest\.js(\.map)?|\.assetsignore)$/.test(it));
    // updaterは、/ の内容がindex.htmlと一致するかで、新しいバージョンに切り替わったか確かめる
    if (assets.length && !assets.includes("index.html")) problems.push(`静的アセットにはindex.htmlが必要です: ${assets.join(", ")}`);
    if (config.assets?.binding) problems.push("assetsのbindingには対応していません");
    for (const [key, value] of Object.entries<any>(config)) {
      const items = Array.isArray(value) ? value : (value?.bindings ?? value?.producers ?? []);
      const known = ["kv_namespaces", "d1_databases", "compatibility_flags", "rules", "definedEnvironments", "routes"];
      if (!known.includes(key) && items.length) problems.push(`${key}には対応していません`);
    }
    const modules = readdirSync(workerDir, { recursive: true, encoding: "utf8" }).filter((it) => /\.(m?js|wasm)$/.test(it));
    if (!modules.includes(config.main) || modules.some((it) => !it.endsWith(".js"))) problems.push(`対応していないファイルがあります: ${modules.join(", ")}`);
    if (problems.length) throw new Error(`配布できません:\n- ${problems.join("\n- ")}`);

    // コマンドの一覧は、コードから作る。デプロイ時に決まる値は含めない
    const { default: { registry, service } } = await import(pathToFileURL(resolve(packageDir, "dist/client/manifest.js")).href);
    const { id: _id, base_url, public_key, signature_algorithm, ...manifest } = createManifest(registry, {
      ...service, id, baseUrl: "https://example.com", publicKey: "", signatureAlgorithm: "ed25519",
    });

    const staging = mkdtempSync(join(tmpdir(), "release-"));
    try {
      for (const it of modules) cpSync(join(workerDir, it), join(staging, "worker", it));
      for (const it of assets) cpSync(join(clientDir, it), join(staging, "assets", it));
      for (const { binding } of databases) {
        const source = join(packageDir, "migrations", binding);
        if (existsSync(source)) cpSync(source, join(staging, "migrations", binding), { recursive: true });
      }
      // 同じ入力から常に同じファイルが生成されるように、順序と属性を固定する
      const tar = execFileSync(
        "tar",
        ["--sort=name", "--mtime=@0", "--owner=0", "--group=0", "--numeric-owner", "--mode=u=rwX,go=rX", "--format=ustar", "-cf", "-", "-C", staging, ...readdirSync(staging).sort()],
        { maxBuffer: 256 * 1024 * 1024 }
      );
      const bundle = gzipSync(tar, { level: 9 });
      const release = {
        schema_version: 1,
        id,
        version,
        health_path: healthPath,
        commit: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
        inputs,
        manifest,
        worker: {
          main_module: config.main,
          compatibility_date: config.compatibility_date,
          compatibility_flags: config.compatibility_flags,
          observability: config.observability,
          bindings: [
            ...(config.kv_namespaces ?? []).map((it: { binding: string }) => ({ type: "kv_namespace", name: it.binding })),
            ...databases.map((it) => ({ type: "d1", name: it.binding })),
            { type: "version_metadata", name: config.version_metadata.binding },
          ],
          ...(assets.length && {
            assets: {
              html_handling: config.assets?.html_handling,
              not_found_handling: config.assets?.not_found_handling,
              run_worker_first: config.assets?.run_worker_first,
            },
          }),
        },
        bundle: { file: "bundle.tar.gz", size: bundle.length, sha256: createHash("sha256").update(bundle).digest("hex") },
      };
      mkdirSync(outDir, { recursive: true });
      writeFileSync(join(outDir, "bundle.tar.gz"), bundle);
      writeFileSync(join(outDir, "release.json"), `${JSON.stringify(release, null, 2)}\n`);
      console.log(JSON.stringify(release, null, 2));
    } finally {
      rmSync(staging, { recursive: true });
    }
  }
);
