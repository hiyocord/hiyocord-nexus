import type { KVNamespace } from '@cloudflare/workers-types';
import { Context } from "hono"
import { HonoEnv } from "./types"

export type ServiceBinding = { fetch: (request: Request) => Promise<Response> };

export type ApplicationContext = {
  getManifestKv: () => KVNamespace;
  getNexusPrivateKey: () => string;
  getNexusPublicKey: () => string;
  getNexusSignatureAlgorithm: () => string;
  /** updaterが追加したサービスの場合は、service bindingを返す */
  getServiceBinding?: (manifestId: string) => ServiceBinding | undefined;
  discord: {
    getApplicationId: () => string;
    getToken: () => string;
    getClientSecret: () => string;
    getPublicKey: () => string;
  }
}

export const createApplicationContext = (ctx: Context<HonoEnv>): ApplicationContext => {
  return {
    getManifestKv: () => ctx.env.KV,
    getNexusPrivateKey: () => ctx.env.NEXUS_PRIVATE_KEY,
    getNexusPublicKey: () => ctx.env.NEXUS_PUBLIC_KEY,
    getNexusSignatureAlgorithm: () => ctx.env.NEXUS_SIGNATURE_ALGORITHM || 'ed25519',
    // updaterは、Workerの名前(マニフェストのID)を基にbindingの名前を決める
    getServiceBinding: (id) =>
      (ctx.env as unknown as Record<string, ServiceBinding | undefined>)[`SERVICE_${id.toUpperCase().replaceAll('-', '_')}`],
    discord: {
      getApplicationId: () => ctx.env.DISCORD_APPLICATION_ID,
      getToken: () => ctx.env.DISCORD_BOT_TOKEN,
      getClientSecret: () => ctx.env.DISCORD_CLIENT_SECRET,
      getPublicKey: () => ctx.env.DISCORD_PUBLIC_KEY,
    },
  }
}
