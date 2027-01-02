import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const HOST = "127.0.0.1";
export const PORT = 8799;

export interface ReleaseWorker {
  main_module: string;
  compatibility_date: string;
  compatibility_flags?: string[];
  bindings: { type: string; name: string }[];
  assets?: { html_handling?: string; not_found_handling?: string; run_worker_first?: boolean | string[] };
}

/** 成果物を展開したディレクトリを、ローカルで起動する方法 */
export interface Runtime {
  name: string;
  /** 設定を書き込み、起動するコマンドの引数(npxに渡すもの)を返す */
  prepare: (vars: Record<string, string>, options?: { withCaller: boolean }) => string[];
  migrate: (binding: string) => void;
}

const SERVICE = "smoke";
// Setupには公開URLがないため、updaterと同じようにservice bindingで呼び出す
const CALLER = `export default {
  fetch: (request, env) => (new URL(request.url).pathname === "/setup" ? env.SETUP : env.SERVICE).fetch(request),
};`;

const bindingsOf = (worker: ReleaseWorker, type: string) => worker.bindings.filter((it) => it.type === type).map((it) => it.name);
const write = (path: string, content: string | object) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, typeof content === "string" ? content : JSON.stringify(content));
};
const npx = (args: string[]) => execFileSync("npx", args, { stdio: "inherit", env: { ...process.env, CI: "true" } });

/** 実行したディレクトリから使えるパッケージを探す */
function findPackage(name: string, from = process.cwd()): { dir: string; version: string } | undefined {
  const dir = join(from, "node_modules", name);
  if (existsSync(join(dir, "package.json"))) {
    return { dir, version: JSON.parse(readFileSync(join(dir, "package.json"), "utf8")).version };
  }
  const parent = dirname(from);
  return parent === from ? undefined : findPackage(name, parent);
}

/** cfのプロジェクトにはwranglerが入らないので、インストールされているものから判断する */
export function detectRuntime(): (root: string, worker: ReleaseWorker) => Runtime {
  const vitePlugin = findPackage("@cloudflare/vite-plugin");
  if (vitePlugin && Number.parseInt(vitePlugin.version) >= 2) return (root, worker) => createCfRuntime(root, worker, vitePlugin.dir);
  if (findPackage("wrangler")) return createWranglerRuntime;
  throw new Error("成果物を起動できません。@cloudflare/vite-plugin 2以降かwranglerをインストールしてください");
}

function createWranglerRuntime(root: string, worker: ReleaseWorker): Runtime {
  const configPath = join(root, "wrangler.json");
  const callerPath = join(root, "caller/wrangler.json");
  return {
    name: "wrangler",
    prepare: (vars, { withCaller } = { withCaller: false }) => {
      write(configPath, {
        name: SERVICE,
        main: `worker/${worker.main_module}`,
        no_bundle: true,
        find_additional_modules: true,
        base_dir: "worker",
        rules: [{ type: "ESModule", globs: ["**/*.js"] }],
        compatibility_date: worker.compatibility_date,
        compatibility_flags: worker.compatibility_flags,
        ...(worker.assets && { assets: { ...worker.assets, directory: "assets" } }),
        version_metadata: { binding: bindingsOf(worker, "version_metadata")[0] },
        kv_namespaces: bindingsOf(worker, "kv_namespace").map((it) => ({ binding: it, id: it })),
        d1_databases: bindingsOf(worker, "d1").map((it) => ({
          binding: it, database_name: it, database_id: it, migrations_dir: `migrations/${it}`,
        })),
        vars,
      });
      if (withCaller) {
        write(join(root, "caller/index.js"), CALLER);
        write(callerPath, {
          name: "smoke-caller", main: "index.js", compatibility_date: worker.compatibility_date,
          services: [{ binding: "SERVICE", service: SERVICE }, { binding: "SETUP", service: SERVICE, entrypoint: "Setup" }],
        });
      }
      // 先頭の設定のWorkerだけがリクエストを受け付ける
      const configs = withCaller ? [callerPath, configPath] : [configPath];
      return ["wrangler", "dev", ...configs.flatMap((it) => ["--config", it]), "--ip", HOST, "--port", String(PORT)];
    },
    migrate: (binding) => npx(["wrangler", "d1", "migrations", "apply", binding, "--local", "--config", configPath]),
  };
}

/**
 * cf devは、ソースコードを開発用に変換して動かすため、成果物の確認には使えない。
 * 成果物からビルドの出力を作り直し、cfが内部で使うViteのpreviewで、変換せずに動かす
 */
function createCfRuntime(root: string, worker: ReleaseWorker, vitePluginDir: string): Runtime {
  const output = join(root, ".cloudflare/output/v1");
  const viteConfigPath = join(root, "vite.config.mjs");
  // cfは、D1をUUIDのIDで指定する
  const databaseIds = new Map(bindingsOf(worker, "d1").map((it) => [it, randomUUID()]));
  const writeWorker = (name: string, config: object) => write(join(output, "workers", name, "worker.config.json"), config);
  return {
    name: "cf",
    prepare: (vars, { withCaller } = { withCaller: false }) => {
      // 前回の呼び出し用のWorkerを残さない
      rmSync(output, { recursive: true, force: true });
      const pluginPackage = JSON.parse(readFileSync(join(vitePluginDir, "package.json"), "utf8"));
      const plugin = pathToFileURL(resolve(vitePluginDir, findEntry(pluginPackage.exports)));
      write(viteConfigPath, `import { cloudflare } from ${JSON.stringify(plugin)};\nexport default { plugins: [cloudflare()] };\n`);
      write(join(root, "package.json"), { type: "module" });
      write(join(output, "config.json"), { buildContext: { isPreview: false, mode: "production" } });

      // リクエストを受け付けるのは、defaultのWorkerだけ
      const directory = withCaller ? "service" : "default";
      const { html_handling, not_found_handling, run_worker_first } = worker.assets ?? {};
      cpSync(join(root, "worker"), join(output, "workers", directory, "bundle"), { recursive: true });
      if (worker.assets) cpSync(join(root, "assets"), join(output, "workers", directory, "assets"), { recursive: true });
      writeWorker(directory, {
        name: SERVICE,
        compatibilityDate: worker.compatibility_date,
        compatibilityFlags: worker.compatibility_flags,
        ...(worker.assets && {
          assets: { htmlHandling: html_handling, notFoundHandling: not_found_handling, runWorkerFirst: run_worker_first },
        }),
        env: {
          ...Object.fromEntries(Object.entries(vars).map(([name, value]) => [name, { type: "text", value }])),
          ...Object.fromEntries(bindingsOf(worker, "kv_namespace").map((it) => [it, { type: "kv", id: it }])),
          ...Object.fromEntries([...databaseIds].map(([name, id]) => [name, { type: "d1", id, name }])),
          ...Object.fromEntries(bindingsOf(worker, "version_metadata").map((it) => [it, { type: "version-metadata" }])),
        },
        manifest: { type: "partial", mainModule: worker.main_module, modules: {} },
      });
      if (withCaller) {
        write(join(output, "workers/default/bundle/index.js"), CALLER);
        writeWorker("default", {
          name: "smoke-caller",
          compatibilityDate: worker.compatibility_date,
          env: { SERVICE: { type: "worker", worker: SERVICE }, SETUP: { type: "worker", worker: SERVICE, exportName: "Setup" } },
          manifest: { type: "partial", mainModule: "index.js", modules: {} },
        });
      }
      return ["vite", "preview", root, "--config", viteConfigPath, "--host", HOST, "--port", String(PORT), "--strictPort"];
    },
    migrate: (binding) => {
      if (!findPackage("cf")) throw new Error("D1のマイグレーションの適用には、cfのインストールが必要です");
      npx([
        "cf", "d1", "migrations", "apply", databaseIds.get(binding)!, "--local",
        "--persist-to", join(root, ".cloudflare/state"), "--dir", join(root, "migrations", binding),
      ]);
    },
  };
}

/** package.jsonのexportsから、ESMの入口を探す */
function findEntry(exports: any): string {
  const entry = exports?.["."] ?? exports;
  if (typeof entry === "string") return entry;
  const next = entry?.import ?? entry?.default;
  if (!next) throw new Error("@cloudflare/vite-pluginを読み込めません");
  return findEntry(next);
}
