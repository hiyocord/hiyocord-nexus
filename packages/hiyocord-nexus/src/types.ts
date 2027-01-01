import type { ServicePreview } from '@hiyocord/hiyocord-nexus-types';
import type { KVNamespace, WorkerVersionMetadata } from '@cloudflare/workers-types';
import { Hono } from "hono";

export type HonoEnv = {
  Bindings: {
    KV: KVNamespace;
    /** updaterが接続されている場合にだけ存在する。KVに書き込んだ依頼の処理を開始させる */
    UPDATER?: {
      notify(key: string): Promise<unknown>;
      /** サービスの更新を開始させる。permissionsは、追加に同意した権限 */
      update(name: string, permissions: ServicePreview["permissions"]): Promise<unknown>;
      /** サービスが求める値と、設定済みかどうか。古いupdaterにはない */
      getSettings(name: string): Promise<{ inputs: (ServicePreview["inputs"][number] & { configured: boolean })[] }>;
      /** KVのkeyに書き込んだ値を設定する。permissionsを渡すと、設定した後に更新する */
      configure(name: string, key: string, permissions?: ServicePreview["permissions"]): Promise<unknown>;
      /** サービスに割り当てた独自ドメインの一覧。古いupdaterにはない */
      getDomains(name: string): Promise<string[]>;
      addDomain(name: string, hostname: string): Promise<{ error?: string }>;
      removeDomain(name: string, hostname: string): Promise<{ error?: string }>;
    };
    CF_VERSION_METADATA?: WorkerVersionMetadata;
    DISCORD_APPLICATION_ID: string;
    DISCORD_BOT_TOKEN: string;
    DISCORD_CLIENT_SECRET: string;
    DISCORD_PUBLIC_KEY: string;
    NEXUS_PRIVATE_KEY: string; // Ed25519 private key for signing requests to service workers
    NEXUS_PUBLIC_KEY: string; // Ed25519 public key (for distribution to service workers)
    NEXUS_SIGNATURE_ALGORITHM?: string; // Signature algorithm (default: ed25519)
    JWT_SECRET: string; // JWT signing secret for web authentication
    LOGIN_ALLOW_USER: string; // Allowed users for login (for basic auth)
  },
  Variables: {
    manifestId: string; // Service worker manifest ID (set by verifyServiceWorker middleware)
    user?: { user_id: string; exp: number }; // Authenticated user (set by requireAuth middleware)
  }
}

export type AppType = Hono<HonoEnv>;


