import { Hono, type Context } from "hono";
import { z } from "zod";
import { sValidator } from "@hono/standard-validator";
import { HonoEnv } from "../../types";
import { requireAuth } from "../../middlewares/auth";
import { createApplicationContext } from "../../application-context";
import { ManifestStore } from "../../infrastructure/manifest";
import { findService, permissionSchema, ServiceSourceError } from "../../usecase/service-source";

const REQUEST_PREFIX = "updater:request:";
const RESULT_PREFIX = "updater:install:";
const STATUS_PREFIX = "updater:status:";
const VALUES_PREFIX = "updater:values:";
const CONFIGURE_PREFIX = "updater:configure:";
const LOG_PREFIX = "updater:log:";

const MAX_LOGS = 20;

// シークレットが残り続けないように、1日で失効させる
const SECRET_OPTIONS = { expirationTtl: 24 * 60 * 60 };

const valuesSchema = z.record(z.string(), z.string().max(4096));

// 詳しい形式はupdaterが確認する
const hostnameSchema = z.string().trim().toLowerCase().max(253).regex(/^[a-z0-9.-]+\.[a-z0-9-]+$/);

const requestSchema = z.object({
  repository: z.string(),
  values: valuesSchema,
  /** サービスに割り当てる独自ドメイン */
  domain: hostnameSchema.optional(),
});

const domainSchema = z.object({ hostname: hostnameSchema });

const settingsSchema = z.object({
  values: valuesSchema.refine((it) => Object.keys(it).length > 0),
  /** 保留中の更新を再開する場合に、画面で確認した権限 */
  permissions: z.array(permissionSchema).optional(),
});

const consentSchema = z.object({ permissions: z.array(permissionSchema) });

const fail = (c: Context, e: unknown) => {
  if (e instanceof ServiceSourceError) return c.json({ error: e.message }, 400);
  throw e;
};

type Updater = NonNullable<HonoEnv["Bindings"]["UPDATER"]>;

const changeDomain = async (c: Context<HonoEnv>, change: (updater: Updater) => Promise<{ error?: string }>) => {
  if (!c.env.UPDATER) return c.json({ error: "updaterが接続されていないため、独自ドメインを変更できません" }, 409);
  try {
    const { error } = await change(c.env.UPDATER);
    return error ? c.json({ error }, 400) : c.json({}, 200);
  } catch (e) {
    console.error(e);
    return c.json({ error: "独自ドメインを変更できませんでした" }, 502);
  }
};

/**
 * サービスの追加。nexusはCloudflareを操作する権限を持たず、KVに依頼を書き込んでupdaterに処理を任せる
 */
export default (app: Hono<HonoEnv>) => {
  app.get("/api/services/preview", requireAuth, async (c) => {
    if (!c.env.UPDATER) return c.json({ error: "updaterが接続されていないため、サービスを追加できません" }, 409);
    try {
      return c.json((await findService(c.req.query("repository") ?? "")).preview, 200);
    } catch (e) {
      return fail(c, e);
    }
  });

  app.post("/api/services", requireAuth, sValidator("json", requestSchema), async (c) => {
    if (!c.env.UPDATER) return c.json({ error: "updaterが接続されていないため、サービスを追加できません" }, 409);
    const { repository, values, domain } = c.req.valid("json");
    try {
      const { source, preview } = await findService(repository);
      const missing = preview.inputs.filter((it) => it.required && !values[it.name]).map((it) => it.label);
      if (missing.length) throw new ServiceSourceError(`入力が足りません: ${missing.join("、")}`);

      const requested_at = Date.now();
      // KVにキャッシュされた古い内容が読まれないように、依頼ごとに異なるキーを使う
      const key = `${REQUEST_PREFIX}${source.id}:${crypto.randomUUID()}`;
      const inputs = Object.fromEntries(preview.inputs.flatMap(({ name }) => (values[name] ? [[name, values[name]]] : [])));
      // 画面に表示したバージョンを固定して導入する。updaterが別のバージョン(最新など)を入れて、
      // 同意した権限と実体がずれるのを防ぐ。更新時はupdater側で最新を解決する(ここでは固定しない)
      await c.env.KV.put(key, JSON.stringify({ source, values: inputs, domain, version: preview.version }), SECRET_OPTIONS);
      await c.env.UPDATER.notify(key);
      return c.json({ id: source.id, requested_at }, 202);
    } catch (e) {
      return fail(c, e);
    }
  });

  /** 権限が増えるため保留中の更新に同意する。画面に表示した権限だけをupdaterに伝え、それ以上に増えていれば、再び同意を求める */
  app.post("/api/services/:name/consent", requireAuth, sValidator("json", consentSchema), async (c) => {
    if (!c.env.UPDATER) return c.json({ error: "updaterが接続されていません" }, 409);
    await c.env.UPDATER.update(c.req.param("name"), c.req.valid("json").permissions);
    return c.json({}, 202);
  });

  /** 定期実行を待たずに更新する。更新中の場合、updaterは新しい更新を開始しない。どちらの場合も、requested_atより後に結果が記録される */
  app.post("/api/services/:name/update", requireAuth, async (c) => {
    if (!c.env.UPDATER) return c.json({ error: "updaterが接続されていません" }, 409);
    const name = c.req.param("name");
    if (!(await ManifestStore(createApplicationContext(c)).findById(name))) return c.json({ error: "サービスが見つかりません" }, 404);
    const requested_at = Date.now();
    await c.env.UPDATER.update(name, []);
    return c.json({ requested_at }, 202);
  });

  /** サービスが求める値と、設定済みかどうか。値はnexusからも取得できない */
  app.get("/api/services/:name/settings", requireAuth, async (c) => {
    if (!c.env.UPDATER) return c.json({ error: "updaterが接続されていないため、設定を変更できません" }, 409);
    try {
      const { inputs } = await c.env.UPDATER.getSettings(c.req.param("name"));
      return c.json({ inputs }, 200);
    } catch (e) {
      console.error(e);
      return c.json({ error: "設定を取得できませんでした。updaterが古い場合は、自動で更新された後に設定できます" }, 502);
    }
  });

  app.post("/api/services/:name/settings", requireAuth, sValidator("json", settingsSchema), async (c) => {
    if (!c.env.UPDATER) return c.json({ error: "updaterが接続されていないため、設定を変更できません" }, 409);
    const name = c.req.param("name");
    const { values, permissions } = c.req.valid("json");
    const requested_at = Date.now();
    const key = `${VALUES_PREFIX}${name}:${crypto.randomUUID()}`;
    await c.env.KV.put(key, JSON.stringify(values), SECRET_OPTIONS);
    try {
      await c.env.UPDATER.configure(name, key, permissions);
    } catch (e) {
      console.error(e);
      await c.env.KV.delete(key);
      return c.json({ error: "設定の変更を開始できませんでした" }, 502);
    }
    return c.json({ requested_at }, 202);
  });

  /** 設定を変更した結果。完了していなければnullを返す */
  app.get("/api/services/:name/settings/result", requireAuth, async (c) => {
    const since = Number(c.req.query("since")) || 0;
    const result = await c.env.KV.get<{ at: number; ok: boolean; error?: string }>(`${CONFIGURE_PREFIX}${c.req.param("name")}`, "json");
    if (!result || result.at < since) return c.json({ result: null }, 200);
    return c.json({ result: { ok: result.ok, ...(result.error && { error: result.error }) } }, 200);
  });

  /** 最新の更新結果と、新しい順の履歴。履歴を残さない古いupdaterでは、履歴は空になる */
  app.get("/api/services/:name/updates", requireAuth, async (c) => {
    const name = c.req.param("name");
    const status = await c.env.KV.get<Record<string, unknown>>(`${STATUS_PREFIX}${name}`, "json");
    // キーの末尾は更新の開始日時(ミリ秒)なので、名前の順が古い順になる
    const { keys } = await c.env.KV.list({ prefix: `${LOG_PREFIX}${name}:` });
    const logs = await Promise.all(keys.slice(-MAX_LOGS).reverse().map((it) => c.env.KV.get(it.name, "json")));
    return c.json({ status: status && { ...status, name }, logs: logs.filter((it) => it !== null) }, 200);
  });

  app.get("/api/services/:name/domains", requireAuth, async (c) => {
    if (!c.env.UPDATER) return c.json({ error: "updaterが接続されていないため、独自ドメインを変更できません" }, 409);
    try {
      return c.json({ domains: await c.env.UPDATER.getDomains(c.req.param("name")) }, 200);
    } catch (e) {
      console.error(e);
      return c.json({ error: "独自ドメインを取得できませんでした。updaterが古い場合は、自動で更新された後に設定できます" }, 502);
    }
  });

  app.post("/api/services/:name/domains", requireAuth, sValidator("json", domainSchema), (c) =>
    changeDomain(c, (updater) => updater.addDomain(c.req.param("name"), c.req.valid("json").hostname)));

  app.delete("/api/services/:name/domains/:hostname", requireAuth, (c) =>
    changeDomain(c, (updater) => updater.removeDomain(c.req.param("name"), c.req.param("hostname"))));

  /** 追加の結果。完了していなければnullを返す */
  app.get("/api/services/installs/:id", requireAuth, async (c) => {
    const since = Number(c.req.query("since")) || 0;
    const result = await c.env.KV.get<{ at: number; ok: boolean; name?: string; error?: string; domain?: string; warning?: string }>(`${RESULT_PREFIX}${c.req.param("id")}`, "json");
    if (!result || result.at < since) return c.json({ result: null }, 200);
    const { ok, name, error, domain, warning } = result;
    return c.json({ result: { ok, ...(name && { manifest_id: name }), error, domain, warning } }, 200);
  });
};
