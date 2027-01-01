# hiyocord Nexus

[管理画面](../hiyocord-nexus-web)も、静的アセットとしてこのWorkerから配信する。先に管理画面のビルドが必要なので、ルートで `npm run build` を実行する。

管理画面にログインするには、Discord Developer PortalのOAuth2のRedirectsに `https://<配信するドメイン>/callback` を登録する。

## デプロイ

ルートで `npm run build` の後に `npm run deploy` を実行する。`workers.dev` で配信し、KVがなければ作成する。

KVのIDと独自ドメインを指定する場合は、ビルド後の `dist/hiyocord_nexus/wrangler.json` に書き込む([CI](../../.github/workflows/ci.yaml)の `set environment` を参照)。

## 成果物の配布

[release](../../.github/workflows/release.yaml)ワークフローを手動で実行すると、`package.json` の版で `hiyocord-nexus@<版>` のGitHub Releaseを作る。

| ファイル | 内容 |
|---|---|
| `bundle.tar.gz` | `worker/`(Workerのコード)と `assets/`(管理画面) |
| `release.json` | 版、Workerの設定、`bundle.tar.gz` のSHA-256 |
| `release.json.sig` | `release.json` のEd25519署名(base64) |

同時に `hiyocord-nexus-stable` のReleaseへ `release.json` と署名を置く。利用者のupdaterはこれを見て、新しい版があるか判断する。

updaterは、新しい版に切り替える前に `/.well-known/nexus-health` を呼び、必要な設定が揃っていることと、応答した版を確かめる。

署名鍵は、`release` environmentのシークレット `RELEASE_SIGNING_KEY` に登録する。形式は `npx gen-key --format=json` が出力する `private_key` と同じ。
