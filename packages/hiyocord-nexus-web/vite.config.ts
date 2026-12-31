import { defineConfig } from "vite";
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [
    react()
  ],
  server: {
    port: 5174,
    // 開発時は `npm start -w packages/hiyocord-nexus` で起動したnexusへ転送する
    proxy: {
      "/api": "http://localhost:5173"
    }
  }
});

