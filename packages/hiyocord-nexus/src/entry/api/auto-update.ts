import { Hono } from "hono";
import { HonoEnv } from "../../types";
import { requireAuth } from "../../middlewares/auth";

const PREFIX = "updater:status:";

/**
 * GET /api/auto-update
 * 利用者のCloudflareアカウントで動作するupdaterが、KVに記録した最新の更新結果を返す。updaterがなければ空の配列を返す
 */
export default (app: Hono<HonoEnv>) => {
  app.get("/api/auto-update", requireAuth, async (c) => {
    const { keys } = await c.env.KV.list({ prefix: PREFIX });
    const statuses = await Promise.all(
      keys.map(async ({ name }) => {
        const status = await c.env.KV.get<Record<string, unknown>>(name, "json");
        return status && { ...status, name: name.slice(PREFIX.length) };
      })
    );
    return c.json(statuses.filter((it) => it !== null), 200);
  });
};
