# @hiyocord/hiyocord-nexus

## 0.4.1

### Patch Changes

- [#224](https://github.com/hiyocord/hiyocord-nexus/pull/224) [`0e24447`](https://github.com/hiyocord/hiyocord-nexus/commit/0e24447b03d2383fc183b1f53b84a11df2f27fb6) Thanks [@kurages](https://github.com/kurages)! - Discordの疎通確認(PING)に応答せず、Interactions Endpoint URLを保存できない問題を修正

## 0.4.0

### Minor Changes

- [#222](https://github.com/hiyocord/hiyocord-nexus/pull/222) [`bf934fe`](https://github.com/hiyocord/hiyocord-nexus/commit/bf934fe9f2215e1d50c9945b780669c06b430fe5) Thanks [@kurages](https://github.com/kurages)! - 管理画面からサービスを追加できるようにする

- [#223](https://github.com/hiyocord/hiyocord-nexus/pull/223) [`87dbc45`](https://github.com/hiyocord/hiyocord-nexus/commit/87dbc454448f4530bb3c68bb1025c65ceaca89b1) Thanks [@kurages](https://github.com/kurages)! - updaterが追加したサービスに、service bindingで操作を送る

### Patch Changes

- Updated dependencies [[`bf934fe`](https://github.com/hiyocord/hiyocord-nexus/commit/bf934fe9f2215e1d50c9945b780669c06b430fe5), [`10bff74`](https://github.com/hiyocord/hiyocord-nexus/commit/10bff740af6b4d83e313333c7bce90234299660d), [`a6ac620`](https://github.com/hiyocord/hiyocord-nexus/commit/a6ac6208987ff638b7d01dcfb1aa4db0a1f6e50f)]:
  - @hiyocord/hiyocord-nexus-types@0.5.5
  - @hiyocord/hiyocord-nexus-core@0.8.7

## 0.3.0

### Minor Changes

- [#216](https://github.com/hiyocord/hiyocord-nexus/pull/216) [`c34d6aa`](https://github.com/hiyocord/hiyocord-nexus/commit/c34d6aaad0211de8764d4f31c73b1a5bd813dfa1) Thanks [@kurages](https://github.com/kurages)! - 管理画面に自動更新の状態を表示し、止まっているときは警告する

### Patch Changes

- Updated dependencies [[`c34d6aa`](https://github.com/hiyocord/hiyocord-nexus/commit/c34d6aaad0211de8764d4f31c73b1a5bd813dfa1), [`fe03f41`](https://github.com/hiyocord/hiyocord-nexus/commit/fe03f41289043af188d02365a02ee62201263b91)]:
  - @hiyocord/hiyocord-nexus-types@0.5.4
  - @hiyocord/hiyocord-nexus-core@0.8.6

## 0.2.0

### Minor Changes

- [#215](https://github.com/hiyocord/hiyocord-nexus/pull/215) [`4566177`](https://github.com/hiyocord/hiyocord-nexus/commit/4566177e6f06fc295b2b9e0df4bcce299c13daa4) Thanks [@kurages](https://github.com/kurages)! - 自分の版と設定の有無を返す `/.well-known/nexus-health` を追加し、自動更新で配布中の版を `hiyocord-nexus-stable` のReleaseで示す

- [#213](https://github.com/hiyocord/hiyocord-nexus/pull/213) [`effead1`](https://github.com/hiyocord/hiyocord-nexus/commit/effead1f8573bf08d8bd13bb4083d31e3179731c) Thanks [@kurages](https://github.com/kurages)! - ビルド済みの成果物に署名して配布する

### Patch Changes

- Updated dependencies [[`c220847`](https://github.com/hiyocord/hiyocord-nexus/commit/c22084759b82ae51b5a99bf025a4e77264da48d0)]:
  - @hiyocord/hiyocord-nexus-core@0.8.5
