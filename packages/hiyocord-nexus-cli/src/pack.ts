import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { createManifest } from "@hiyocord/hiyocord-nexus-core";
import { readBuildOutput } from "./build-output.js";
import { defineCommand } from "./command.js";
import { findDuplicates, validateCommands, validateDescriptor, validateInputs, validateService } from "./validate.js";

const assertNoProblems = (problems: string[]) => {
  if (problems.length) throw new Error(`配布できません:\n- ${problems.join("\n- ")}`);
};

/** ビルド済みのサービスを、配布用の成果物(bundle.tar.gzとrelease.json)にまとめる */
export default defineCommand(
  "pack",
  { positionals: ["packageDir", "outDir"], options: {} },
  async ({ positionals: [packageDir, outDir] }) => {
    const readJson = (path: string) => JSON.parse(readFileSync(path, "utf8"));

    const { version, healthPath, inputs = [] } = readJson(join(packageDir, "package.json"));
    const descriptor = readJson("hiyocord-service.json");
    const { id } = descriptor;
    const { workerDir, clientDir, worker, kv, d1, versionMetadata, ...output } = readBuildOutput(packageDir);

    const problems = [...output.problems, ...validateDescriptor(descriptor)];
    const inputProblems = validateInputs(inputs);
    problems.push(...inputProblems);
    if (!inputProblems.length) {
      problems.push(...findDuplicates([...kv, ...d1, ...(versionMetadata ? [versionMetadata] : []), ...inputs.map((it: { name: string }) => it.name)]));
    }
    if (!version) problems.push("package.jsonにversionがありません");
    if (!healthPath || !versionMetadata) problems.push("動作確認に使うhealthPathとversion_metadataが必要です");
    // manifest.jsはコマンドの一覧を作るためのもので、Viteが自動でアセットに含める。配信はしない
    const assets = readdirSync(clientDir, { recursive: true, withFileTypes: true })
      .filter((it) => it.isFile())
      .map((it) => relative(clientDir, join(it.parentPath, it.name)))
      .filter((it) => !/^(manifest\.js(\.map)?|\.assetsignore)$/.test(it));
    // updaterは、/ の内容がindex.htmlと一致するかで、新しいバージョンに切り替わったか確かめる
    if (assets.length && !assets.includes("index.html")) problems.push(`静的アセットにはindex.htmlが必要です: ${assets.join(", ")}`);
    const modules = readdirSync(workerDir, { recursive: true, encoding: "utf8" }).filter((it) => /\.(m?js|wasm)$/.test(it));
    if (!modules.includes(worker.main_module) || modules.some((it) => !it.endsWith(".js"))) problems.push(`対応していないファイルがあります: ${modules.join(", ")}`);
    assertNoProblems(problems);

    // コマンドの一覧は、コードから作る。デプロイ時に決まる値は含めない
    const { default: { registry, service } } = await import(pathToFileURL(resolve(clientDir, "manifest.js")).href);
    assertNoProblems(validateService(service));
    const { id: _id, base_url, public_key, signature_algorithm, ...manifest } = createManifest(registry, {
      ...service, id, baseUrl: "https://example.com", publicKey: "", signatureAlgorithm: "ed25519",
    });
    assertNoProblems(validateCommands(manifest.application_commands));

    const staging = mkdtempSync(join(tmpdir(), "release-"));
    try {
      for (const it of modules) cpSync(join(workerDir, it), join(staging, "worker", it));
      for (const it of assets) cpSync(join(clientDir, it), join(staging, "assets", it));
      for (const binding of d1) {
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
          main_module: worker.main_module,
          compatibility_date: worker.compatibility_date,
          compatibility_flags: worker.compatibility_flags,
          observability: worker.observability,
          bindings: [
            ...kv.map((name) => ({ type: "kv_namespace", name })),
            ...d1.map((name) => ({ type: "d1", name })),
            { type: "version_metadata", name: versionMetadata },
          ],
          ...(assets.length && {
            assets: {
              html_handling: output.assets?.html_handling,
              not_found_handling: output.assets?.not_found_handling,
              run_worker_first: output.assets?.run_worker_first,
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
