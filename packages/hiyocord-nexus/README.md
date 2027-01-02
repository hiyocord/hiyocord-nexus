# hiyocord Nexus

[管理画面](../hiyocord-nexus-web)も、静的アセットとしてこのWorkerから配信する。先に管理画面のビルドが必要なので、ルートで `npm run build` を実行する。

管理画面にログインするには、Discord Developer PortalのOAuth2のRedirectsに `https://<配信するドメイン>/callback` を登録する。

## デプロイ

通常は、[installer](https://setup.hiyocord.org)でデプロイし、以降の更新はupdaterに任せる。CIからは直接デプロイしない。

開発用に手動でデプロイする場合は、ルートで `npm run build` の後に `npm run deploy` を実行する。`workers.dev` で配信し、KVがなければ作成する。**installerでデプロイしたnexusに対しては実行しない。** updaterやサービスとの接続が失われる。

KVのIDと独自ドメインを指定する場合は、ビルド後の `.cloudflare/output/v1/workers/default/worker.config.json` の `env.KV.id` と `domains` に書き込む。

## 成果物の配布

changesetsが作成する `Version Packages` のPRをマージすると、[CI](../../.github/workflows/ci.yaml)が `hiyocord-nexus@<バージョン>` のGitHub Releaseを作成する。

| ファイル | 内容 |
|---|---|
| `bundle.tar.gz` | `worker/`(Workerのコード)と `assets/`(管理画面) |
| `release.json` | バージョン、Workerの設定、`bundle.tar.gz` のSHA-256 |

利用者のupdaterは、このReleaseのタグを参照して、新しいバージョンの有無を判定する。

updaterは、新しいバージョンに切り替える前に `/.well-known/nexus-health` にアクセスし、必要な設定が揃っていることと、応答したバージョンを確認する。

## サービスの追加

管理画面の「サービスを追加」で、GitHubリポジトリのURLを入力する。利用者が表示された内容を確認して追加を実行すると、nexusはKVに依頼を書き込み、updaterに通知する。**nexusはCloudflareを操作する権限を持たない。** この機能は、updaterが接続されたnexusでのみ利用できる。

この方法で追加したサービスは、承認なしで利用できる。権限が増える更新は、管理画面のホームで同意するまで保留され、それまでは現在のバージョンで動作する。サービスを止めるには、管理画面で無効にする。

サービスに独自ドメインを割り当てる場合は、追加するときに入力するか、追加した後にサービスの画面で設定する。割り当てはupdaterが行う。

サービスを登録できるのは、利用者のCloudflareアカウントで動作するupdaterだけで、外部から登録するAPIはない。外部でホストするサービスは、利用者のアカウントで動作するアダプターを用意し、そこから呼び出す。

サービスの開発者は、次の2つを用意する。

- リポジトリの直下の `hiyocord-service.json`

  ```json
  { "schema_version": 1, "id": "weather", "channel": "weather-stable" }
  ```

- `channel` に指定したReleaseの `release.json`。形式はnexusのものと同じで、次の項目を追加する
  - `manifest`: nexusに登録するマニフェスト。`id`、`base_url`、`public_key`、`signature_algorithm` はデプロイ時に設定される
  - `inputs`: 利用者に入力を求める値。`name`(Secretの名前)、`label`、`help`、`secret`、`required`
