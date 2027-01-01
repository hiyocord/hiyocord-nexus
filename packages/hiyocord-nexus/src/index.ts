import { Hono } from "hono";
import { HonoEnv } from "./types";
import entry from "./entry";

const app = new Hono<HonoEnv>()

// Worker応答にセキュリティヘッダーを付与する。静的アセットは hiyocord-nexus-web/public/_headers で対応する
app.use("*", async (c, next) => {
  await next()
  c.header("X-Frame-Options", "DENY")
  c.header("Content-Security-Policy", "frame-ancestors 'none'")
  c.header("X-Content-Type-Options", "nosniff")
  c.header("Referrer-Policy", "same-origin")
})

entry(app);

app.onError((e, ctx) => {
  console.error(String.raw`
    ${e.name}: ${e.message}
    ${e.stack}
    `
  )
  return ctx.json({}, 500)
})

export default app;
