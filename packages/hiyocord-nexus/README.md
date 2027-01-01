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

## サービスの追加

管理画面の「サービスを追加」では、GitHubのリポジトリのURLを入力する。nexusは内容を見せて、利用者が決めたらKVに依頼を置き、updaterに知らせる。**nexusはCloudflareを操作する権限を持たない。** managerで配置したnexusでだけ使える。

サービスの開発者は、次の2つを用意する。

- リポジトリの直下に `hiyocord-service.json` を置く

  ```json
  { "schema_version": 1, "id": "weather", "channel": "weather-stable", "public_key": "<署名を確かめる公開鍵>" }
  ```

- `channel` のReleaseに、nexusと同じ形式の `release.json` と署名を置く。次の項目を加える
  - `manifest`: nexusに登録するマニフェスト。`id`、`base_url`、`public_key`、`signature_algorithm` は配置するときに決まる
  - `inputs`: 利用者に入力してもらう値。`name`(Secretの名前)、`label`、`help`、`secret`、`required`
