# @hiyocord/hiyocord-nexus-cli

hiyocordのサービスを開発するためのコマンドです。

| コマンド | 内容 |
|---|---|
| `hiyocord pack <packageDir> <outDir>` | ビルド済みのサービスを、配布用の成果物(`bundle.tar.gz` と `release.json`)にまとめる |
| `hiyocord smoke <releaseDir> [--scenario <file>]` | 成果物をローカルで起動し、updaterの動作確認とnexusからの操作に応答するか確認する |
| `hiyocord gen-key [--format text\|json]` | Ed25519の鍵を作る |

`pack` は、`hiyocord-service.json` があるディレクトリで実行します。`smoke` には `wrangler` が必要です。

## サービス固有の確認
`smoke` の共通の確認に続けて、`--scenario` で指定したファイルの処理を実行できます。exportはすべて省略できます。

```js
// 利用者に入力してもらう値。省略した値は "dummy" になる
export const inputs = { API_KEY: "test" };

// nexusの代わりに、サービスからのリクエストを受け付けるサーバーを起動する
export async function startNexus() {
  return { url: "http://127.0.0.1:12345", close: () => {} };
}

// interactは署名した操作を送り、requestはサービスのパスを直接呼び出す
export async function run({ interact, request, nexus }) {}
```
