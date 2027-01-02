# @hiyocord/hiyocord-nexus-cli

## 0.5.0

### Minor Changes

- [#258](https://github.com/hiyocord/hiyocord-nexus/pull/258) [`db150ae`](https://github.com/hiyocord/hiyocord-nexus/commit/db150ae7fb2a6d4031757c1ca41153b98001d231) Thanks [@kurages](https://github.com/kurages)! - **破壊的変更**: `createManifest` と `hiyocord pack` を、`@hiyocord/discord-interaction-client` 0.6の登録形式に対応させる。0.5以前を使うサービスは、0.6.2以降に更新する必要がある。

### Patch Changes

- Updated dependencies [[`db150ae`](https://github.com/hiyocord/hiyocord-nexus/commit/db150ae7fb2a6d4031757c1ca41153b98001d231)]:
  - @hiyocord/hiyocord-nexus-core@0.11.0

## 0.4.2

### Patch Changes

- Updated dependencies [[`09c5a45`](https://github.com/hiyocord/hiyocord-nexus/commit/09c5a45ab9ef103ef67080520874b8f474926838)]:
  - @hiyocord/hiyocord-nexus-core@0.10.0

## 0.4.1

### Patch Changes

- [#254](https://github.com/hiyocord/hiyocord-nexus/pull/254) [`93c2d2a`](https://github.com/hiyocord/hiyocord-nexus/commit/93c2d2a6c9f62056a6c6c615d732fae4a6a67b63) Thanks [@kurages](https://github.com/kurages)! - `hiyocord smoke` の `--scenario` に渡すファイルで使う型を、`@hiyocord/hiyocord-nexus-cli/scenario` から読み込めるようにする。

## 0.4.0

### Minor Changes

- [#252](https://github.com/hiyocord/hiyocord-nexus/pull/252) [`563f521`](https://github.com/hiyocord/hiyocord-nexus/commit/563f5211e28f951793f1fb1d11ac00c3a05deddc) Thanks [@kurages](https://github.com/kurages)! - **破壊的変更**: コマンドを `hiyocord` のサブコマンドにまとめる。`gen-key` は `hiyocord gen-key` で実行する。
  
  サービスの配布物を作る `hiyocord pack` と、配布前の動作確認を行う `hiyocord smoke` を追加する。サービスごとに `pack.mjs` と `smoke.mjs` を置く必要がなくなる。どちらも、`cf` と `wrangler` のプロジェクトに対応する。`pack` は、名前、権限、コマンド、`inputs` などの形式も確認する。

## 0.3.0

### Minor Changes

- [#238](https://github.com/hiyocord/hiyocord-nexus/pull/238) [`4ea2fc4`](https://github.com/hiyocord/hiyocord-nexus/commit/4ea2fc416a86de5d433b5e6b8988de5c1c829090) Thanks [@kurages](https://github.com/kurages)! - **破壊的変更**: 認証なしでサービスを登録できるAPI(`POST /api/manifests`)と、CLIの `manifest` コマンドを削除する。サービスは、管理画面の「サービスを追加」からだけ追加できる。承認と却下は、有効と無効の切り替えに置き換える

## 0.2.6

### Patch Changes

- Updated dependencies [[`13605c0`](https://github.com/hiyocord/hiyocord-nexus/commit/13605c0dbe369a9292537f08478729da3d9952dc)]:
  - @hiyocord/hiyocord-nexus-types@0.8.0
  - @hiyocord/hiyocord-nexus-core@0.9.1

## 0.2.5

### Patch Changes

- Updated dependencies [[`f90c784`](https://github.com/hiyocord/hiyocord-nexus/commit/f90c78431eeb06953a146684d1913287ce1da718), [`5da53ef`](https://github.com/hiyocord/hiyocord-nexus/commit/5da53ef14b79c097484fd8c9750765d0643e25b4)]:
  - @hiyocord/hiyocord-nexus-types@0.7.0
  - @hiyocord/hiyocord-nexus-core@0.9.0

## 0.2.4

### Patch Changes

- Updated dependencies [[`daf9759`](https://github.com/hiyocord/hiyocord-nexus/commit/daf97590f71e609fc0146e19cbf604dcd8d6c837), [`64dc89e`](https://github.com/hiyocord/hiyocord-nexus/commit/64dc89eb856e8c814989dd6f6464d41b02cb521c)]:
  - @hiyocord/hiyocord-nexus-types@0.6.0
  - @hiyocord/hiyocord-nexus-core@0.8.8

## 0.2.3

### Patch Changes

- [`34db9ab`](https://github.com/hiyocord/hiyocord-nexus/commit/34db9ab412f4e849290b1299168fa283f9e723d9) Thanks [@kurages](https://github.com/kurages)! - Refactor code structure for improved readability and maintainability

- Updated dependencies [[`34db9ab`](https://github.com/hiyocord/hiyocord-nexus/commit/34db9ab412f4e849290b1299168fa283f9e723d9)]:
  - @hiyocord/hiyocord-nexus-core@0.8.2
  - @hiyocord/hiyocord-nexus-types@0.5.1

## 0.2.2

### Patch Changes

- Updated dependencies [[`3a52218`](https://github.com/hiyocord/hiyocord-nexus/commit/3a522184195388983a2bc39d891cbcd62f4ee5ef)]:
  - @hiyocord/hiyocord-nexus-core@0.8.0

## 0.2.1

### Patch Changes

- [`847ba53`](https://github.com/hiyocord/hiyocord-nexus/commit/847ba53bb5bb81fb0f39d1873b681a624e40c162) Thanks [@kurages](https://github.com/kurages)! - fix check entry point path

## 0.2.0

### Minor Changes

- [#109](https://github.com/hiyocord/hiyocord-nexus/pull/109) [`01f3b98`](https://github.com/hiyocord/hiyocord-nexus/commit/01f3b9857ae378bb24a2c87c10eeedff8f845c62) Thanks [@kurages](https://github.com/kurages)! - cli 実装

### Patch Changes

- Updated dependencies [[`01f3b98`](https://github.com/hiyocord/hiyocord-nexus/commit/01f3b9857ae378bb24a2c87c10eeedff8f845c62)]:
  - @hiyocord/hiyocord-nexus-core@0.7.2

## 0.1.0

### Minor Changes

- [`5186ff4`](https://github.com/hiyocord/hiyocord-nexus/commit/5186ff440573bb2030f99e10e5210c269008c01f) Thanks [@kurages](https://github.com/kurages)! - init release
