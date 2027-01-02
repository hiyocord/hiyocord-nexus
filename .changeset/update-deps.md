---
"@hiyocord/hiyocord-nexus": patch
"@hiyocord/hiyocord-nexus-core": minor
---

依存関係を更新し、Hono 5に対応する。`hiyocord-nexus-core` の `nexusVerifyMiddleware` は、D1など、文字列以外のbindingを持つサービスでも型エラーにならないようにする。
