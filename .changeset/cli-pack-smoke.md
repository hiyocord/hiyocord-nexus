---
"@hiyocord/hiyocord-nexus-cli": minor
---

**破壊的変更**: コマンドを `hiyocord` のサブコマンドにまとめる。`gen-key` は `hiyocord gen-key` で実行する。

サービスの配布物を作る `hiyocord pack` と、配布前の動作確認を行う `hiyocord smoke` を追加する。サービスごとに `pack.mjs` と `smoke.mjs` を置く必要がなくなる。どちらも、`cf` と `wrangler` のプロジェクトに対応する。`pack` は、名前、権限、コマンド、`inputs` などの形式も確認する。
