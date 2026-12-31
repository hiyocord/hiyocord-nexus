# hiyocord Nexus

[管理画面](../hiyocord-nexus-web)も、静的アセットとしてこのWorkerから配信する。先に管理画面のビルドが必要なので、ルートで `npm run build` を実行する。

## デプロイ時の環境変数

| 変数 | 説明 |
|---|---|
| `HIYOCORD_NEXUS_KV_ID` | KVのID |
| `NEXUS_DOMAIN` | 配信する独自ドメイン。未設定の場合は `workers.dev` で配信する |

管理画面にログインするには、Discord Developer PortalのOAuth2のRedirectsに `https://<配信するドメイン>/callback` を登録する。
