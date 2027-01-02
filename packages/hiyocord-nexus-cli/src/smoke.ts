import assert from "node:assert/strict";
import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { getAlgorithm, signRequest } from "@hiyocord/hiyocord-nexus-core";
import { defineCommand } from "./command.js";
import { detectRuntime, HOST, PORT, type ReleaseWorker } from "./runtime.js";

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

const toUrl = (path: string) => `http://${HOST}:${PORT}${path}`;
const request: Request = (path, init) => fetch(toUrl(path), { ...init, signal: AbortSignal.timeout(10_000) });

/** 配布用の成果物を実際に動かし、updaterの動作確認とnexusからの操作に応答するか確認する */
export default defineCommand(
  "smoke",
  { positionals: ["releaseDir"], options: { scenario: { type: "string" } }, usage: "[--scenario <file>]" },
  async ({ positionals: [dir], values }) => {
    const scenario: Scenario = values.scenario ? await import(pathToFileURL(resolve(values.scenario)).href) : {};
    const release = JSON.parse(readFileSync(join(dir, "release.json"), "utf8"));
    const { manifest, health_path: healthPath, inputs } = release;
    const worker: ReleaseWorker = release.worker;
    const namesOf = (setup: boolean): string[] =>
      inputs.filter((it: { setup?: boolean }) => Boolean(it.setup) === setup).map((it: { name: string }) => it.name);

    const createRuntime = detectRuntime();
    const root = mkdtempSync(join(tmpdir(), "smoke-"));
    const runtime = createRuntime(root, worker);
    // 実行する環境のAS番号によって結果が変わらないように、request.cfを固定する
    const cfPath = join(root, "cf.json");
    let nexus: Nexus | undefined;
    let dev: ChildProcess | undefined;
    let output = "";

    const start = async (args: string[]) => {
      const child = spawn("npx", args, {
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
    const createValues = async (vars: Record<string, string>, names: string[]): Promise<Record<string, string>> => {
      await start(runtime.prepare(vars, { withCaller: true }));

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
      const vars = {
        ...Object.fromEntries(namesOf(false).map((it) => [it, scenario.inputs?.[it] ?? "dummy"])),
        NEXUS_PUBLIC_KEY: publicKey, NEXUS_URL: nexus?.url ?? "https://nexus.example", HIYOCORD_MANIFEST_ID: "smoke", HIYOCORD_PRIVATE_KEY: privateKey, HIYOCORD_KEY_ALGORITHM: "ed25519",
      };
      console.log(`${runtime.name}で起動する`);
      runtime.prepare(vars);
      for (const { type, name } of worker.bindings) {
        if (type === "d1" && existsSync(join(root, "migrations", name))) runtime.migrate(name);
      }
      const names = namesOf(true);
      if (names.length > 0) {
        Object.assign(vars, await createValues(vars, names));
        await stop();
      }
      await start(runtime.prepare(vars));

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
