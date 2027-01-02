import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

/** ビルドの出力のうち、配布に使う内容 */
export interface BuildOutput {
  workerDir: string;
  clientDir: string;
  worker: {
    main_module: string;
    compatibility_date: string;
    compatibility_flags?: string[];
    observability?: object;
  };
  assets?: { html_handling?: string; not_found_handling?: string; run_worker_first?: boolean | string[] };
  kv: string[];
  d1: string[];
  versionMetadata?: string;
  /** 利用者ごとに違う値や、release.jsonで表現できない設定 */
  problems: string[];
}

const readJson = (path: string) => JSON.parse(readFileSync(path, "utf8"));

const PROBLEMS = {
  kvId: "KVのIDは指定できません",
  d1Id: "D1のIDは指定できません",
  vars: "varsは使えません。利用者に入力してもらう値はinputsに書いてください",
  cron: "cronには対応していません",
  routes: "routesは指定できません",
  assetsBinding: "assetsのbindingには対応していません",
};

export function readBuildOutput(packageDir: string): BuildOutput {
  const wrangler = join(packageDir, ".wrangler/deploy/config.json");
  const cloudflare = join(packageDir, ".cloudflare/output/v1");
  const found = [wrangler, cloudflare].filter((it) => existsSync(it));
  if (found.length === 0) throw new Error("ビルドの出力がありません。先にビルドしてください");
  if (found.length > 1) throw new Error(`ビルドの出力が2つあります。古い方を削除してください:\n- ${found.join("\n- ")}`);
  return found[0] === wrangler ? readWranglerOutput(packageDir, wrangler) : readCloudflareOutput(cloudflare);
}

/** Cloudflare Vite plugin 1.xの出力。設定は、wrangler.jsonと同じ形式 */
function readWranglerOutput(packageDir: string, deployConfig: string): BuildOutput {
  const configPath = join(dirname(deployConfig), readJson(deployConfig).configPath);
  const config = readJson(configPath);
  const kv: { binding: string; id?: string }[] = config.kv_namespaces ?? [];
  const d1: { binding: string; database_id?: string }[] = config.d1_databases ?? [];

  const problems: string[] = [];
  if (config.routes?.length || config.route) problems.push(PROBLEMS.routes);
  if (kv.some((it) => it.id)) problems.push(PROBLEMS.kvId);
  if (d1.some((it) => it.database_id)) problems.push(PROBLEMS.d1Id);
  if (Object.keys(config.vars ?? {}).length) problems.push(PROBLEMS.vars);
  if (config.triggers?.crons?.length) problems.push(PROBLEMS.cron);
  if (config.assets?.binding) problems.push(PROBLEMS.assetsBinding);
  for (const [key, value] of Object.entries<any>(config)) {
    const items = Array.isArray(value) ? value : (value?.bindings ?? value?.producers ?? []);
    const known = ["kv_namespaces", "d1_databases", "compatibility_flags", "rules", "definedEnvironments", "routes"];
    if (!known.includes(key) && items.length) problems.push(`${key}には対応していません`);
  }

  return {
    workerDir: dirname(configPath),
    clientDir: join(packageDir, "dist/client"),
    worker: {
      main_module: config.main,
      compatibility_date: config.compatibility_date,
      compatibility_flags: config.compatibility_flags,
      observability: config.observability,
    },
    assets: config.assets,
    kv: kv.map((it) => it.binding),
    d1: d1.map((it) => it.binding),
    versionMetadata: config.version_metadata?.binding,
    problems,
  };
}

/**
 * cfと、Cloudflare Vite plugin 2.x以降の出力
 * @see https://developers.cloudflare.com/cf/projects/
 */
function readCloudflareOutput(dir: string): BuildOutput {
  const workerRoot = join(dir, "workers/default");
  const config = readJson(join(workerRoot, "worker.config.json"));
  const env = Object.entries<{ type: string; id?: string }>(config.env ?? {});
  const namesOf = (type: string) => env.filter(([, it]) => it.type === type).map(([name]) => name);
  const hasId = (type: string) => env.some(([, it]) => it.type === type && it.id);

  const problems: string[] = [];
  const workers = readdirSync(join(dir, "workers"));
  if (workers.length > 1) problems.push(`Workerは1つだけにしてください: ${workers.join(", ")}`);
  if (existsSync(join(dir, "containers"))) problems.push("containersには対応していません");
  if (hasId("kv")) problems.push(PROBLEMS.kvId);
  if (hasId("d1")) problems.push(PROBLEMS.d1Id);
  if (env.some(([, it]) => it.type === "text" || it.type === "json")) problems.push(PROBLEMS.vars);
  if (namesOf("assets").length) problems.push(PROBLEMS.assetsBinding);
  // secretは値を含まない宣言なので、無視してよい
  const known = ["kv", "d1", "version-metadata", "secret", "text", "json", "assets"];
  for (const [name, { type }] of env) if (!known.includes(type)) problems.push(`${type}には対応していません: ${name}`);
  const triggers: { type: string }[] = config.triggers ?? [];
  if (triggers.some((it) => it.type === "scheduled")) problems.push(PROBLEMS.cron);
  if (triggers.some((it) => it.type === "fetch") || config.domains?.length) problems.push(PROBLEMS.routes);
  for (const { type } of triggers) if (!["scheduled", "fetch"].includes(type)) problems.push(`${type}のトリガーには対応していません`);
  for (const key of ["exports", "tailConsumers", "streamingTailConsumers"]) {
    if (Object.keys(config[key] ?? {}).length) problems.push(`${key}には対応していません`);
  }

  const { htmlHandling, notFoundHandling, runWorkerFirst } = config.assets ?? {};
  return {
    workerDir: join(workerRoot, "bundle"),
    clientDir: join(workerRoot, "assets"),
    worker: {
      main_module: config.manifest?.mainModule,
      compatibility_date: config.compatibilityDate,
      compatibility_flags: config.compatibilityFlags,
      observability: toSnakeCase(config.observability),
    },
    assets: { html_handling: htmlHandling, not_found_handling: notFoundHandling, run_worker_first: runWorkerFirst },
    kv: namesOf("kv"),
    d1: namesOf("d1"),
    versionMetadata: namesOf("version-metadata")[0],
    problems,
  };
}

/** release.jsonでは、CloudflareのAPIと同じ形式のキーを使う */
function toSnakeCase<T>(value: T): T {
  if (Array.isArray(value)) return value.map(toSnakeCase) as T;
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, it]) => [key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`), toSnakeCase(it)])
  ) as T;
}
