import { Hono } from "hono";
import { HonoEnv } from "../../types";

const REQUIRED = [
  "KV",
  "DISCORD_APPLICATION_ID",
  "DISCORD_BOT_TOKEN",
  "DISCORD_CLIENT_SECRET",
  "DISCORD_PUBLIC_KEY",
  "NEXUS_PRIVATE_KEY",
  "NEXUS_PUBLIC_KEY",
  "JWT_SECRET",
] as const;

/**
 * GET /.well-known/nexus-health
 * updaterが、更新したWorkerの動作確認に使う。どのバージョンが応答したかを判別できるように、自身のバージョンIDを返す
 */
export default (app: Hono<HonoEnv>) => {
  app.get("/.well-known/nexus-health", (c) => {
    // 認証なしでアクセスできるため、不足している設定の名前は返さない
    const ok = REQUIRED.every((name) => c.env[name]);
    const { id, tag } = c.env.CF_VERSION_METADATA ?? {};
    return c.json({ ok, version_id: id, version: tag }, ok ? 200 : 503, { "Cache-Control": "no-store" });
  });
};
