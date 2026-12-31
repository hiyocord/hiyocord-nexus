import { Hono } from "hono";
import { HonoEnv } from "../../types";
import { DiscordApiProxyService } from "../../usecase/discord-api-proxy";
import { createApplicationContext } from "../../application-context";
import { ApprovalStore } from "../../infrastructure/approval";
import { verifyServiceWorker } from "../../middlewares/service-worker-verify";

export default (app: Hono<HonoEnv>) => {
  app.all("/proxy/discord/api/v10/*", verifyServiceWorker, async (c) => {
    const ctx = createApplicationContext(c)
    const manifestId = c.var.manifestId;

    // 承認状態が存在しない場合はapprovedとして扱う（後方互換性）
    const approval = await ApprovalStore(ctx).get(manifestId);
    if ((approval?.status ?? "approved") !== "approved") {
      return c.json({ error: "Manifest is not approved" }, 403);
    }

    return c.json(await DiscordApiProxyService(ctx, c.req.raw, manifestId));
  })
}

