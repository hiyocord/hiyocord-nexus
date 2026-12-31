---
"@hiyocord/hiyocord-nexus-core": patch
---

`createDiscordApiProxy` と `createNexusFetch` が送信前にエラーになる問題と、`useNexusFetch` が使うプロキシのURLを修正。`useNexusFetch` には環境変数 `HIYOCORD_MANIFEST_ID` が必要
