# @hiyocord/hiyocord-nexus-types

## 0.12.0

### Minor Changes

- [#245](https://github.com/hiyocord/hiyocord-nexus/pull/245) [`ed4c16b`](https://github.com/hiyocord/hiyocord-nexus/commit/ed4c16b9b8d53876ccfdbe838bc2e3175a163c74) Thanks [@kurages](https://github.com/kurages)! - サービスを追加するときと、追加した後に、独自ドメインを割り当てられるようにする

## 0.11.0

### Minor Changes

- [#243](https://github.com/hiyocord/hiyocord-nexus/pull/243) [`eaa1507`](https://github.com/hiyocord/hiyocord-nexus/commit/eaa1507c3f277ea6bd15aa43a6a38ef6cd37fd14) Thanks [@kurages](https://github.com/kurages)! - サービスの画面で、追加した後も入力値を設定できるようにする。更新で必須の入力が増えた場合は、入力してから更新を再開できる

## 0.10.0

### Minor Changes

- [#241](https://github.com/hiyocord/hiyocord-nexus/pull/241) [`5c60d4c`](https://github.com/hiyocord/hiyocord-nexus/commit/5c60d4c4c2d08d67f089afba59fdd3c53b6f8747) Thanks [@kurages](https://github.com/kurages)! - サービスの画面に、定期実行を待たずに更新するボタンと更新ログを追加し、`Version` にサービスのバージョンを表示する。自動更新の状態は、ホームからアップデーター画面に移動する

## 0.9.0

### Minor Changes

- [#238](https://github.com/hiyocord/hiyocord-nexus/pull/238) [`4ea2fc4`](https://github.com/hiyocord/hiyocord-nexus/commit/4ea2fc416a86de5d433b5e6b8988de5c1c829090) Thanks [@kurages](https://github.com/kurages)! - **破壊的変更**: 認証なしでサービスを登録できるAPI(`POST /api/manifests`)と、CLIの `manifest` コマンドを削除する。サービスは、管理画面の「サービスを追加」からだけ追加できる。承認と却下は、有効と無効の切り替えに置き換える

## 0.8.0

### Minor Changes

- [#236](https://github.com/hiyocord/hiyocord-nexus/pull/236) [`13605c0`](https://github.com/hiyocord/hiyocord-nexus/commit/13605c0dbe369a9292537f08478729da3d9952dc) Thanks [@kurages](https://github.com/kurages)! - サービスの権限が増える更新に、管理画面で同意できるようにする

## 0.7.0

### Minor Changes

- [#232](https://github.com/hiyocord/hiyocord-nexus/pull/232) [`f90c784`](https://github.com/hiyocord/hiyocord-nexus/commit/f90c78431eeb06953a146684d1913287ce1da718) Thanks [@kurages](https://github.com/kurages)! - 管理画面から追加したサービスを、承認なしで利用できるようにする。updaterが接続したサービスの登録は、updater以外から変更できないようにする

## 0.6.0

### Minor Changes

- [#227](https://github.com/hiyocord/hiyocord-nexus/pull/227) [`daf9759`](https://github.com/hiyocord/hiyocord-nexus/commit/daf97590f71e609fc0146e19cbf604dcd8d6c837) Thanks [@kurages](https://github.com/kurages)! - updaterが追加に失敗したサービスの、承認待ちのマニフェストを取り消せるようにする

- [#226](https://github.com/hiyocord/hiyocord-nexus/pull/226) [`64dc89e`](https://github.com/hiyocord/hiyocord-nexus/commit/64dc89eb856e8c814989dd6f6464d41b02cb521c) Thanks [@kurages](https://github.com/kurages)! - 成果物の署名を廃止し、サービスの取得元をIDとリポジトリで指定する

## 0.5.5

### Patch Changes

- [#222](https://github.com/hiyocord/hiyocord-nexus/pull/222) [`bf934fe`](https://github.com/hiyocord/hiyocord-nexus/commit/bf934fe9f2215e1d50c9945b780669c06b430fe5) Thanks [@kurages](https://github.com/kurages)! - 管理画面からサービスを追加できるようにする

## 0.5.4

### Patch Changes

- [#216](https://github.com/hiyocord/hiyocord-nexus/pull/216) [`c34d6aa`](https://github.com/hiyocord/hiyocord-nexus/commit/c34d6aaad0211de8764d4f31c73b1a5bd813dfa1) Thanks [@kurages](https://github.com/kurages)! - 管理画面に自動更新の状態を表示し、止まっているときは警告する

## 0.5.3

### Patch Changes

- [`8208cd7`](https://github.com/hiyocord/hiyocord-nexus/commit/8208cd7399cef6f159b6c29cea638c973c20140a) Thanks [@kurages](https://github.com/kurages)! - スラコマのオプション実装

## 0.5.2

### Patch Changes

- [`aa03fd4`](https://github.com/hiyocord/hiyocord-nexus/commit/aa03fd40acd3ceecd1c83fe9b1b8c11c06b4f4ab) Thanks [@kurages](https://github.com/kurages)! - discord api proxy 用の middleware を実装

## 0.5.1

### Patch Changes

- [`34db9ab`](https://github.com/hiyocord/hiyocord-nexus/commit/34db9ab412f4e849290b1299168fa283f9e723d9) Thanks [@kurages](https://github.com/kurages)! - Refactor code structure for improved readability and maintainability

## 0.5.0

### Minor Changes

- [`bef3493`](https://github.com/hiyocord/hiyocord-nexus/commit/bef3493e200f3ba9e474513ff4b6c34c40e55768) Thanks [@kurages](https://github.com/kurages)! - discord-auth と manifests のエンドポイント変更 etc

## 0.4.0

### Minor Changes

- [#37](https://github.com/hiyocord/hiyocord-nexus/pull/37) [`5b27ff5`](https://github.com/hiyocord/hiyocord-nexus/commit/5b27ff53f563509e8a785fefc48611db006c3e80) Thanks [@kurages](https://github.com/kurages)! - # Replace HMAC with Ed25519 Public Key Authentication

  ## Breaking Changes

  This is a **minor breaking change** that replaces the symmetric HMAC-based authentication with asymmetric Ed25519 public key cryptography for Nexus-ServiceWorker communication.

  ### What Changed

  - **Authentication Method**: HMAC-SHA256 (shared secret) → Ed25519 (public/private key pairs)
  - **Manifest Schema**: Added required `signature_algorithm` and `public_key` fields
  - **Environment Variables**:
    - New: `NEXUS_PRIVATE_KEY`, `NEXUS_PUBLIC_KEY`, `NEXUS_SIGNATURE_ALGORITHM`
    - Deprecated: `HIYOCORD_SECRET` (still in types for compatibility)
  - **Service Worker Verification**: Updated `nexusVerifyMiddleware` to use public key verification

  ### Security Improvements

  1. **Isolated Security**: Compromise of one service worker no longer affects others
  2. **No Impersonation**: Service workers cannot impersonate each other or Nexus
  3. **Independent Key Rotation**: Each service can rotate keys without coordinating with others
  4. **Algorithm Flexibility**: Abstracted signature algorithm allows future algorithm changes

  ### Migration Guide

  #### 1. Generate Key Pairs

  ```bash
  # Generate Nexus key pair
  npx tsx scripts/generate-keypair.ts

  # Generate key pair for each service worker
  npx tsx scripts/generate-keypair.ts
  ```

  #### 2. Configure Nexus

  ```bash
  wrangler secret put NEXUS_PRIVATE_KEY    # Paste private key
  wrangler secret put NEXUS_PUBLIC_KEY     # Paste public key
  wrangler secret put NEXUS_SIGNATURE_ALGORITHM  # Enter: ed25519
  ```

  #### 3. Configure Service Workers

  Update your service worker secrets:

  ```bash
  wrangler secret put NEXUS_PUBLIC_KEY              # Paste Nexus's public key
  wrangler secret put SERVICE_WORKER_PRIVATE_KEY    # Paste worker's private key
  ```

  Update your manifest to include public key:

  ```json
  {
    "version": "1.0.0",
    "id": "your-service-id",
    "signature_algorithm": "ed25519",
    "public_key": "YOUR_BASE64_PUBLIC_KEY",
    ...
  }
  ```

  #### 4. Update Service Worker Code

  The `nexusVerifyMiddleware` now requires `NEXUS_PUBLIC_KEY` environment variable:

  ```typescript
  import { nexusVerifyMiddleware } from "@hiyocord/hiyocord-nexus-core";

  // Environment bindings
  type Bindings = {
    NEXUS_PUBLIC_KEY: string; // Required for verification
    SERVICE_WORKER_PRIVATE_KEY: string; // Required for signing API calls
  };

  app.post("/interactions", nexusVerifyMiddleware, handler);
  ```

  ### New Features

  - **GET /.well-known/nexus-public-key**: Endpoint to retrieve Nexus's public key
  - **Key Generation Utility**: `scripts/generate-keypair.ts` for creating Ed25519 key pairs
  - **Signature Algorithm Abstraction**: Easy to add support for other algorithms (ECDSA-P256, RSA-PSS)

  ### Technical Details

  **Authentication Flow:**

  1. **Nexus → Service Worker** (Interaction transfer)

     - Nexus signs with `NEXUS_PRIVATE_KEY`
     - Service Worker verifies with `NEXUS_PUBLIC_KEY`

  2. **Service Worker → Nexus** (Discord API Proxy)
     - Service Worker signs with `SERVICE_WORKER_PRIVATE_KEY`
     - Nexus retrieves worker's public key from manifest and verifies

  **Headers:**

  - `X-Hiyocord-Signature`: Base64-encoded Ed25519 signature
  - `X-Hiyocord-Algorithm`: Signature algorithm (e.g., "ed25519")
  - `X-Hiyocord-Timestamp`: Unix timestamp in milliseconds (60-second replay window)

  ### Files Changed

  **Core:**

  - `packages/hiyocord-nexus-core/src/authentication/signature-algorithm.ts` (new)
  - `packages/hiyocord-nexus-core/src/authentication/public-key-sign.ts` (new)
  - `packages/hiyocord-nexus-core/src/authentication/service-worker-sign.ts` (new)
  - `packages/hiyocord-nexus-core/src/middlewares/nexus-verify.ts` (updated)

  **Types:**

  - `openapi.yaml` (updated - manifest schema)
  - `packages/hiyocord-nexus-types/src/types.ts` (regenerated)

  **Nexus:**

  - `packages/hiyocord-nexus/src/entry/service-workers/nexus-public-key.ts` (new)
  - `packages/hiyocord-nexus/src/entry/service-workers/discord-api-proxy.ts` (updated)
  - `packages/hiyocord-nexus/src/infrastructure/service-workers/interaction-transfer.ts` (updated)
  - `packages/hiyocord-nexus/src/application-context.ts` (updated)
  - `packages/hiyocord-nexus/src/types.ts` (updated)

  **Utilities:**

  - `scripts/generate-keypair.ts` (new)

## 0.3.0

### Minor Changes

- [#35](https://github.com/hiyocord/hiyocord-nexus/pull/35) [`3b35fea`](https://github.com/hiyocord/hiyocord-nexus/commit/3b35fea5ea460ee9ffa91df2ecd2231f7668e6ed) Thanks [@kurages](https://github.com/kurages)! - いろいろ

## 0.2.0

### Minor Changes

- [#34](https://github.com/hiyocord/hiyocord-nexus/pull/34) [`10c8918`](https://github.com/hiyocord/hiyocord-nexus/commit/10c89182cbad2cc8f474396c432ff4cae7ff3e88) Thanks [@kurages](https://github.com/kurages)! - manifest builder を追加

## 0.1.0

### Minor Changes

- [#30](https://github.com/hiyocord/hiyocord-nexus/pull/30) [`dfb6395`](https://github.com/hiyocord/hiyocord-nexus/commit/dfb63955dc0e07b5db1b8852311869d79c66b9a6) Thanks [@kurages](https://github.com/kurages)! - discord rest api proxy

## 0.0.2

### Patch Changes

- [`d61d14c`](https://github.com/hiyocord/hiyocord-nexus/commit/d61d14c8918cbe4ffb41615beee7d5f020e2326b) Thanks [@kurages](https://github.com/kurages)! - tsconfig 共通化

## 0.0.1

### Patch Changes

- [#22](https://github.com/hiyocord/hiyocord-nexus/pull/22) [`df7f3d4`](https://github.com/hiyocord/hiyocord-nexus/commit/df7f3d49056c06a0afe413899248decea74ea1a0) Thanks [@kurages](https://github.com/kurages)! - init releases
