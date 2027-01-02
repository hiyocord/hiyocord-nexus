# @hiyocord/hiyocord-nexus-cli

hiyocordのサービスを開発するためのコマンドです。

| コマンド | 内容 |
|---|---|
| `hiyocord pack <packageDir> <outDir>` | ビルド済みのサービスを、配布用の成果物(`bundle.tar.gz` と `release.json`)にまとめる |
| `hiyocord smoke <releaseDir> [--scenario <file>]` | 成果物をローカルで起動し、updaterの動作確認とnexusからの操作に応答するか確認する |
| `hiyocord gen-key [--format text\|json]` | Ed25519の鍵を作る |

`pack` は、`hiyocord-service.json` があるディレクトリで実行します。名前、権限、コマンド、`inputs` などの形式も確認し、nexusやupdaterが受け付けない値があれば中止します。

## 対応しているツール
`cf` と `wrangler` のどちらのプロジェクトでも使えます。

- `pack` は、ビルドの出力の形式を自動で判別する
- `smoke` は、インストールされているものを自動で判別し、ソースコードではなく成果物を起動する
  - `@cloudflare/vite-plugin` 2以降: Viteのpreviewを使う(`cf dev` は、ソースコードを開発用に変換するため使わない)。D1のマイグレーションには `cf` も必要
  - それ以外: `wrangler dev` を使う

## サービス固有の確認
`smoke` の共通の確認に続けて、`--scenario` で指定したファイルの処理を実行できます。exportはすべて省略できます。

```ts
import type { Nexus, Scenario } from "@hiyocord/hiyocord-nexus-cli/scenario";

// 利用者に入力してもらう値。省略した値は "dummy" になる
export const inputs: Scenario["inputs"] = { API_KEY: "test" };

// nexusの代わりに、サービスからのリクエストを受け付けるサーバーを起動する
export async function startNexus(): Promise<Nexus> {
  return { url: "http://127.0.0.1:12345", close: () => {} };
}

// interactは署名した操作を送り、requestはサービスのパスを直接呼び出す
export const run: Scenario["run"] = async ({ interact, request, nexus }) => {};
```

TypeScriptのファイルは、Node.jsがそのまま実行します。`enum` など、型を取り除くだけでは動かない構文は使えません。
