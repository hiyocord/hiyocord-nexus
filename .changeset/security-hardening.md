---
"@hiyocord/hiyocord-nexus": patch
"hiyocord-nexus-web": patch
---

セキュリティ修正をまとめて行った。

- マニフェストのコマンド名・custom_idの所有権を保護し、別サービスの横取りを拒否する。
- Discord APIプロキシの転送先を`discord.com/api/v10`配下に固定する。
- OAuthログインのredirect_uriをサーバー側で組み立て、stateを追加し、Cookieはhttps時のみSecureにする。
- 許可ユーザーから外れた利用者の既存JWTを即時失効させる。
- クリックジャッキング対策のセキュリティヘッダーを付与する。
