import assert from "node:assert/strict";
import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { getAlgorithm, signRequest } from "@hiyocord/hiyocord-nexus-core";
import { defineCommand } from "./command.js";

type Request = (path: string, init?: RequestInit) => Promise<Response>;
type Nexus = { url: string; close: () => void };

/** サービスごとの確認。すべて省略できる */
export interface Scenario<T extends Nexus = Nexus> {
  /** 利用者に入力してもらう値。省略した値は "dummy" になる */
  inputs?: Record<string, string>;
  /** nexusの代わりに、サービスからのリクエストを受け付けるサーバーを起動する */
  startNexus?: () => Promise<T>;
  /** 共通の確認が終わった後に呼び出される */
  run?: (context: {
    /** nexusと同じように、署名した操作を送る */
    interact: (interaction: object, sign?: boolean) => Promise<Response>;
    request: Request;
    nexus: T | undefined;
  }) => Promise<void>;
}

const PORT = 8799;
const toUrl = (path: string) => `http://127.0.0.1:${PORT}${path}`;
const request: Request = (path, init) => fetch(toUrl(path), { ...init, signal: AbortSignal.timeout(10_000) });

// Setupには公開URLがないため、updaterと同じようにservice bindingで呼び出す
const CALLER = `export default {
  fetch: (request, env) => (new URL(request.url).pathname === "/setup" ? env.SETUP : env.SERVICE).fetch(request),
};`;

/** 配布用の成果物を実際に動かし、updaterの動作確認とnexusからの操作に応答するか確認する */
export default defineCommand(
  "smoke",
  { positionals: ["releaseDir"], options: { scenario: { type: "string" } }, usage: "[--scenario <file>]" },
  async ({ positionals: [dir], values }) => {
    const scenario: Scenario = values.scenario ? await import(pathToFileURL(resolve(values.scenario)).href) : {};
    const { worker, manifest, health_path: healthPath, inputs } = JSON.parse(readFileSync(join(dir, "release.json"), "utf8"));
    const bindingsOf = (type: string): string[] =>
      worker.bindings.filter((it: { type: string }) => it.type === type).map((it: { name: string }) => it.name);
    const namesOf = (setup: boolean): string[] =>
      inputs.filter((it: { setup?: boolean }) => Boolean(it.setup) === setup).map((it: { name: string }) => it.name);

    const root = mkdtempSync(join(tmpdir(), "smoke-"));
    const configPath = join(root, "wrangler.json");
    // 実行する環境のAS番号によって結果が変わらないように、request.cfを固定する
    const cfPath = join(root, "cf.json");
    let nexus: Nexus | undefined;
    let dev: ChildProcess | undefined;
    let output = "";

    /** 先頭の設定のWorkerだけがリクエストを受け付ける */
    const start = async (...configs: string[]) => {
      const args = configs.flatMap((it) => ["--config", it]);
      const child = spawn("npx", ["wrangler", "dev", ...args, "--ip", "127.0.0.1", "--port", String(PORT)], {
        detached: true,
        env: { ...process.env, CLOUDFLARE_CF_FETCH_PATH: cfPath },
      });
      dev = child;
      for (const stream of [child.stdout, child.stderr]) stream.on("data", (it) => (output += it));
      for (let i = 0; ; i++) {
        if (await request(healthPath).then(() => true, () => false)) break;
        if (i >= 30 || child.exitCode !== null) throw new Error("起動できない");
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    };

    /** npxが起動したプロセスもまとめて止め、ポートが空くまで待つ */
    const stop = async () => {
      const child = dev;
      if (!child?.pid || child.exitCode !== null) return;
      const closed = new Promise((resolve) => child.once("close", resolve));
      process.kill(-child.pid);
      await closed;
    };

    /** updaterと同じ手順で、healthPathが足りないと応答した値をSetupに作らせる */
    const createValues = async (names: string[]): Promise<Record<string, string>> => {
      const caller = join(root, "caller");
      mkdirSync(caller);
      writeFileSync(join(caller, "index.js"), CALLER);
      writeFileSync(join(caller, "wrangler.json"), JSON.stringify({
        name: "smoke-caller", main: "index.js", compatibility_date: worker.compatibility_date,
        services: [{ binding: "SERVICE", service: "smoke" }, { binding: "SETUP", service: "smoke", entrypoint: "Setup" }],
      }));
      await start(join(caller, "wrangler.json"), configPath);

      const health = await request(healthPath);
      const { version_id, missing = [] } = (await health.json()) as { version_id?: string; missing?: string[] };
      const unknown = missing.filter((it) => !names.includes(it));
      assert.deepEqual(unknown, [], `${healthPath} が、Setupで作れない値を足りないと応答した`);
      if (missing.length === 0) return {};
      assert.equal(health.status, 503, `値が足りないのに、${healthPath} が ${health.status} を返した`);

      const res = await request("/setup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ names: missing }) });
      assert.equal(res.status, 200, `Setupが ${res.status} を返した`);
      const { version_id: responded, values } = (await res.json()) as { version_id: string; values: Record<string, string> };
      assert.equal(responded, version_id, "Setupが自分のバージョンのIDを返さない");
      assert.deepEqual(Object.keys(values).sort(), [...missing].sort(), "Setupが返した値に過不足がある");
      for (const [name, value] of Object.entries(values)) assert.ok(value && typeof value === "string", `Setupが返した ${name} が空か、文字列ではない`);
      return values;
    };

    try {
      const { publicKey, privateKey } = await getAlgorithm("ed25519").generateKeyPair();
      nexus = await scenario.startNexus?.();
      execFileSync("tar", ["-xzf", join(dir, "bundle.tar.gz"), "-C", root]);
      writeFileSync(cfPath, JSON.stringify({ asn: 64496, asOrganization: "smoke", country: "JP" }));
      const databases = bindingsOf("d1");
      const config = {
        name: "smoke",
        main: `worker/${worker.main_module}`,
        no_bundle: true,
        find_additional_modules: true,
        base_dir: "worker",
        rules: [{ type: "ESModule", globs: ["**/*.js"] }],
        compatibility_date: worker.compatibility_date,
        compatibility_flags: worker.compatibility_flags,
        ...(worker.assets && { assets: { ...worker.assets, directory: "assets" } }),
        version_metadata: { binding: "CF_VERSION_METADATA" },
        kv_namespaces: bindingsOf("kv_namespace").map((it) => ({ binding: it, id: it })),
        d1_databases: databases.map((it) => ({ binding: it, database_name: it, database_id: it, migrations_dir: `migrations/${it}` })),
        vars: {
          ...Object.fromEntries(namesOf(false).map((it) => [it, scenario.inputs?.[it] ?? "dummy"])),
          NEXUS_PUBLIC_KEY: publicKey, NEXUS_URL: nexus?.url ?? "https://nexus.example", HIYOCORD_MANIFEST_ID: "smoke", HIYOCORD_PRIVATE_KEY: privateKey, HIYOCORD_KEY_ALGORITHM: "ed25519",
        },
      };
      writeFileSync(configPath, JSON.stringify(config));
      for (const binding of databases.filter((it) => existsSync(join(root, "migrations", it)))) {
        const args = ["wrangler", "d1", "migrations", "apply", binding, "--local", "--config", configPath];
        execFileSync("npx", args, { stdio: "inherit", env: { ...process.env, CI: "true" } });
      }
      const names = namesOf(true);
      if (names.length > 0) {
        Object.assign(config.vars, await createValues(names));
        writeFileSync(configPath, JSON.stringify(config));
        await stop();
      }
      await start(configPath);

      const health = await request(healthPath);
      const { version_id } = (await health.json()) as { version_id?: string };
      assert.equal(health.status, 200, `${healthPath} が ${health.status} を返した`);
      assert.ok(version_id, `${healthPath} がバージョンのIDを返さない`);

      if (worker.assets) {
        const res = await request("/", { redirect: "manual" });
        assert.equal(res.status, 200, `/ が ${res.status} を返した`);
        assert.equal(await res.text(), readFileSync(join(root, "assets/index.html"), "utf8"), "/ の内容がindex.htmlと一致しない");
      }

      const interact = async (interaction: object, sign = true) => {
        const body = JSON.stringify(interaction);
        const headers = { "content-type": "application/json" };
        const path = "/interactions";
        const target = { method: "POST", url: toUrl(path) };
        const signed = sign ? await signRequest("ed25519", privateKey, target, headers, new TextEncoder().encode(body).buffer) : headers;
        return request(path, { method: target.method, headers: signed, body });
      };
      const user = { id: "1", username: "smoke", discriminator: "0", global_name: null, avatar: null };
      const create = (name: string, guild_id = "1") => ({
        id: "1", application_id: "1", type: 2, token: "x", version: 1, guild_id, channel_id: "1", locale: "ja", entitlements: [],
        member: { user, roles: [], permissions: "0" }, data: { id: "1", name, type: 1, guild_id },
      });
      type AppCommand = { name: string; options?: { type: number; required?: boolean }[] | null; guild_id?: string[] };
      const commands: AppCommand[] = [...manifest.application_commands.global, ...manifest.application_commands.guild];
      for (const { name, options, guild_id } of commands) {
        const interaction = create(name, guild_id?.[0]);
        assert.equal((await interact(interaction, false)).status, 401, "署名のない操作を拒否しない");
        // 引数が必要なコマンドは、値を決められないので呼び出さない
        if (options?.some((it) => it.required || it.type <= 2)) continue;
        const res = await interact(interaction);
        const text = await res.text();
        assert.equal(res.status, 200, `/${name} が ${res.status} を返した: ${text}`);
        console.log(`/${name} ${text}`);
      }
      await scenario.run?.({ interact, request, nexus });
      console.log("OK");
    } catch (e) {
      console.error(output);
      throw e;
    } finally {
      nexus?.close();
      await stop();
      rmSync(root, { recursive: true, force: true });
    }
  }
);
