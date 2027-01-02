import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "hiyocord-nexus",
    entrypoint,
    compatibilityDate: "2025-10-08",
    compatibilityFlags: ["nodejs_compat"],
    previewUrls: true,
    observability: { enabled: true },
    assets: {
      notFoundHandling: "single-page-application",
      // 画面遷移のリクエストもWorkerで処理するパス
      runWorkerFirst: ["/api/*", "/interactions", "/proxy/*", "/.well-known/*"],
    },
    env: {
      // 環境ごとに異なるKVのIDとドメインは、ここには書かずデプロイ時に指定する
      KV: bindings.kv(),
      CF_VERSION_METADATA: bindings.versionMetadata(),
    },
  },
});
