import { LinearRouter } from 'hono/router/linear-router';
import { ManifestLatestVersion } from "@hiyocord/hiyocord-nexus-types";
import { ApplicationContext } from "../application-context";
import { DiscordApiRepository } from '../infrastructure/discord-api';
import { ManifestStore } from '../infrastructure';

const PROXY_PREFIX = "/proxy/discord/api/v10"

const isAllowed = (manifest: ManifestLatestVersion, method: string, endpoint: string) => {
  const permissions = manifest.permissions ?? []
  if(permissions.some(it => it.type === "DISCORD_BOT")) {
    return true;
  }
  // エンコードされた区切り文字は、許可したパスと実際に呼ばれるパスがずれるおそれがあるため拒否する
  if(/%2f|%5c/i.test(endpoint)) {
    return false;
  }

  const router = new LinearRouter<true>()
  for(const it of permissions) {
    if(it.type === "DISCORD_API_SCOPE") {
      for(const [path, methods] of Object.entries(it.scopes)) {
        methods.forEach(method => router.add(method, path, true))
      }
    }
  }
  // matchは一致しない場合も空の結果(truthy)を返すため、件数で判定する
  return router.match(method, endpoint)[0].length > 0;
}

/**
 * @returns Discord APIのレスポンス。許可されていないAPIの場合はnull
 */
export const DiscordApiProxyService = async (ctx: ApplicationContext, request: Request, manifestId: string) => {
  const manifest = await ManifestStore(ctx).findById(manifestId)
  const url = new URL(request.url)
  // ルーティングのゆらぎに備え、プレフィックスを満たさないパスは拒否する
  if (!url.pathname.startsWith(`${PROXY_PREFIX}/`)) {
    console.error(`Discord API not permitted: ${manifestId} ${request.method} ${url.pathname}`)
    return null;
  }
  const endpoint = url.pathname.substring(PROXY_PREFIX.length)

  if(!manifest || !isAllowed(manifest, request.method, endpoint)) {
    console.error(`Discord API not permitted: ${manifestId} ${request.method} ${endpoint}`)
    return null;
  }
  // 許可判定に使ったendpointをそのまま転送先に使う(再計算でパスや宛先がずれるのを防ぐ)
  return await DiscordApiRepository(ctx).client(request, `${endpoint}${url.search}`)
}
