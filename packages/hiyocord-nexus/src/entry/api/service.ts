import { Hono, type Context } from "hono";
import { z } from "zod";
import { sValidator } from "@hono/standard-validator";
import { HonoEnv } from "../../types";
import { requireAuth } from "../../middlewares/auth";
import { findService, permissionSchema, ServiceSourceError } from "../../usecase/service-source";

const REQUEST_PREFIX = "updater:request:";
const RESULT_PREFIX = "updater:install:";

const requestSchema = z.object({
  repository: z.string(),
  values: z.record(z.string(), z.string().max(4096)),
});

const consentSchema = z.object({ permissions: z.array(permissionSchema) });

const fail = (c: Context, e: unknown) => {
  if (e instanceof ServiceSourceError) return c.json({ error: e.message }, 400);
  throw e;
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
    const { repository, values } = c.req.valid("json");
    try {
      const { source, preview } = await findService(repository);
      const missing = preview.inputs.filter((it) => it.required && !values[it.name]).map((it) => it.label);
      if (missing.length) throw new ServiceSourceError(`入力が足りません: ${missing.join("、")}`);

      const requested_at = Date.now();
      // KVにキャッシュされた古い内容が読まれないように、依頼ごとに異なるキーを使う。シークレットが残り続けないように、1日で失効させる
      const key = `${REQUEST_PREFIX}${source.id}:${crypto.randomUUID()}`;
      const inputs = Object.fromEntries(preview.inputs.flatMap(({ name }) => (values[name] ? [[name, values[name]]] : [])));
      await c.env.KV.put(key, JSON.stringify({ source, values: inputs }), { expirationTtl: 24 * 60 * 60 });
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

  /** 追加の結果。完了していなければnullを返す */
  app.get("/api/services/installs/:id", requireAuth, async (c) => {
    const since = Number(c.req.query("since")) || 0;
    const result = await c.env.KV.get<{ at: number; ok: boolean; name?: string; error?: string }>(`${RESULT_PREFIX}${c.req.param("id")}`, "json");
    if (!result || result.at < since) return c.json({ result: null }, 200);
    const { ok, name, error } = result;
    return c.json({ result: { ok, ...(name && { manifest_id: name }), ...(error && { error }) } }, 200);
  });
};
