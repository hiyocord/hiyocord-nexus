import { Hono, type Context } from "hono";
import { z } from "zod";
import { sValidator } from "@hono/standard-validator";
import { HonoEnv } from "../../types";
import { requireAuth } from "../../middlewares/auth";
import { findService, ServiceSourceError } from "../../usecase/service-source";

const REQUEST_PREFIX = "updater:request:";
const RESULT_PREFIX = "updater:install:";

const requestSchema = z.object({
  repository: z.string(),
  // 内容を確かめた後に、別の開発者の鍵へ差し替わっていないかを見る
  public_key: z.string(),
  values: z.record(z.string(), z.string().max(4096)),
});

const fail = (c: Context, e: unknown) => {
  if (e instanceof ServiceSourceError) return c.json({ error: e.message }, 400);
  throw e;
};

/**
 * サービスの追加。nexusはCloudflareを操作する権限を持たず、KVに依頼を置いてupdaterに任せる
 */
export default (app: Hono<HonoEnv>) => {
  app.get("/api/services/preview", requireAuth, async (c) => {
    if (!c.env.UPDATER) return c.json({ error: "managerで配置したnexusでだけ、サービスを追加できます" }, 409);
    try {
      return c.json((await findService(c.req.query("repository") ?? "")).preview, 200);
    } catch (e) {
      return fail(c, e);
    }
  });

  app.post("/api/services", requireAuth, sValidator("json", requestSchema), async (c) => {
    if (!c.env.UPDATER) return c.json({ error: "managerで配置したnexusでだけ、サービスを追加できます" }, 409);
    const { repository, public_key, values } = c.req.valid("json");
    try {
      const { source, preview } = await findService(repository);
      if (source.publicKey !== public_key) throw new ServiceSourceError("確認した後に公開鍵が変わりました。もう一度内容を確認してください");
      const missing = preview.inputs.filter((it) => it.required && !values[it.name]).map((it) => it.label);
      if (missing.length) throw new ServiceSourceError(`入力が足りません: ${missing.join("、")}`);

      const requested_at = Date.now();
      // 毎回違うキーにして、KVに残る古い内容を読まれないようにする。1日で消し、秘密の値が残り続けないようにする
      const key = `${REQUEST_PREFIX}${source.id}:${crypto.randomUUID()}`;
      const inputs = Object.fromEntries(preview.inputs.flatMap(({ name }) => (values[name] ? [[name, values[name]]] : [])));
      await c.env.KV.put(key, JSON.stringify({ source, values: inputs }), { expirationTtl: 24 * 60 * 60 });
      await c.env.UPDATER.notify(key);
      return c.json({ id: source.id, requested_at }, 202);
    } catch (e) {
      return fail(c, e);
    }
  });

  /** 追加の結果。まだ終わっていなければnullを返す */
  app.get("/api/services/installs/:id", requireAuth, async (c) => {
    const since = Number(c.req.query("since")) || 0;
    const result = await c.env.KV.get<{ at: number; ok: boolean; name?: string; error?: string }>(`${RESULT_PREFIX}${c.req.param("id")}`, "json");
    if (!result || result.at < since) return c.json({ result: null }, 200);
    const { ok, name, error } = result;
    return c.json({ result: { ok, ...(name && { manifest_id: name }), ...(error && { error }) } }, 200);
  });
};
