import { defineConfig } from "vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  // 管理画面のビルド結果を静的アセットとして同梱する
  publicDir: "../hiyocord-nexus-web/dist",
  plugins: [
    tsconfigPaths(),
    cloudflare()
  ]
});
