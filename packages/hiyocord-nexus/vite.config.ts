import { defineConfig } from "vite";
import { cloudflare } from "@cloudflare/vite-plugin";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  // 管理画面のビルド結果を静的アセットとして同梱する
  publicDir: "../hiyocord-nexus-web/dist",
  plugins: [
    cloudflare()
  ]
});
