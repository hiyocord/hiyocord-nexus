---
"@hiyocord/hiyocord-nexus-core": minor
"@hiyocord/hiyocord-nexus": minor
---

**破壊的変更**: nexusとサービスの間の通信で、署名の対象にHTTPメソッド、URL、サービスのIDを加える。nexusと、`useNexusFetch` や `nexusVerifyMiddleware` を使うサービスの両方を更新する必要がある。`signRequest` と `verifyRequest` は、第3引数に送信先を受け取る。使われていなかった `signServiceWorkerRequest` と `signDiscordApiProxyRequest` を削除する
