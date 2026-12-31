import type { WranglerConfigurerOptions } from '@hiyocord/wrangler-configurer'

// 未設定の場合はworkers.devで配信する
const domain = process.env["NEXUS_DOMAIN"]

export default {
  params: {
    name: "hiyocord-nexus",
    main: "./src/index.ts",
    compatibility_date: "2025-10-08",
    compatibility_flags: [
      "nodejs_compat"
    ],
    preview_urls: true,
    workers_dev: !domain,
    observability: {
      enabled: true
    },
    upload_source_maps: true,
    kv_namespaces: [{
      binding: "KV",
      id: process.env["HIYOCORD_NEXUS_KV_ID"]
    }],
    assets: {
      directory: "../hiyocord-nexus-web/dist",
      not_found_handling: "single-page-application",
      // 画面遷移のリクエストもWorkerで処理するパス
      run_worker_first: ["/api/*", "/interactions", "/proxy/*", "/.well-known/*"]
    },
    routes: domain ? [{ pattern: domain, custom_domain: true }] : []
  }
} satisfies WranglerConfigurerOptions
