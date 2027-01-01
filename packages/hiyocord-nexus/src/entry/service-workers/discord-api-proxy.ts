import { Hono } from "hono";
import { HonoEnv } from "../../types";
import { DiscordApiProxyService } from "../../usecase/discord-api-proxy";
import { createApplicationContext } from "../../application-context";
import { ServiceStateStore } from "../../infrastructure/service-state";
import { verifyServiceWorker } from "../../middlewares/service-worker-verify";

export default (app: Hono<HonoEnv>) => {
  app.all("/proxy/discord/api/v10/*", verifyServiceWorker, async (c) => {
    const ctx = createApplicationContext(c)
    const manifestId = c.var.manifestId;

    if (!await ServiceStateStore(ctx).isEnabled(manifestId)) {
      return c.json({ error: "Service is disabled" }, 403);
    }

    const response = await DiscordApiProxyService(ctx, c.req.raw, manifestId);
    if (!response) {
      return c.json({ error: "Discord API is not permitted" }, 403);
    }
    // 204などもそのまま返す
    return new Response(response.body, {
      status: response.status,
      headers: { "Content-Type": response.headers.get("Content-Type") ?? "application/json" },
    });
  })
}

