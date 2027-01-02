# @hiyocord/hiyocord-nexus

## 0.11.3

### Patch Changes

- Updated dependencies [[`db150ae`](https://github.com/hiyocord/hiyocord-nexus/commit/db150ae7fb2a6d4031757c1ca41153b98001d231)]:
  - @hiyocord/hiyocord-nexus-core@0.11.0

## 0.11.2

### Patch Changes

- [#256](https://github.com/hiyocord/hiyocord-nexus/pull/256) [`09c5a45`](https://github.com/hiyocord/hiyocord-nexus/commit/09c5a45ab9ef103ef67080520874b8f474926838) Thanks [@kurages](https://github.com/kurages)! - 依存関係を更新し、Hono 5に対応する。`hiyocord-nexus-core` の `nexusVerifyMiddleware` は、D1など、文字列以外のbindingを持つサービスでも型エラーにならないようにする。
- Updated dependencies [[`09c5a45`](https://github.com/hiyocord/hiyocord-nexus/commit/09c5a45ab9ef103ef67080520874b8f474926838)]:
  - @hiyocord/hiyocord-nexus-core@0.10.0

## 0.11.1

### Patch Changes

- [#249](https://github.com/hiyocord/hiyocord-nexus/pull/249) [`8d8dc68`](https://github.com/hiyocord/hiyocord-nexus/commit/8d8dc6882c5b0861300f351d5fb9415bb9d0e0c5) Thanks [@kurages](https://github.com/kurages)! - サービス追加の依頼に、画面に表示したバージョンを含めるようにした。updaterはこのバージョンを固定して導入するため、同意した権限と実際に導入される実体が一致する。更新時はupdater側で最新を解決するため、権限が増えなければ新しいバージョンが自動で反映される動作は変わらない。

- [#247](https://github.com/hiyocord/hiyocord-nexus/pull/247) [`ee30eff`](https://github.com/hiyocord/hiyocord-nexus/commit/ee30eff197561357af5f16f8d18d6fdd19cd4e3a) Thanks [@kurages](https://github.com/kurages)! - セキュリティ修正をまとめて行った。
  
  - マニフェストのコマンド名・custom_idの所有権を保護し、別サービスの横取りを拒否する。
  - Discord APIプロキシの転送先を`discord.com/api/v10`配下に固定する。
  - OAuthログインのredirect_uriをサーバー側で組み立て、stateを追加し、Cookieはhttps時のみSecureにする。
  - 許可ユーザーから外れた利用者の既存JWTを即時失効させる。
  - クリックジャッキング対策のセキュリティヘッダーを付与する。

## 0.11.0

### Minor Changes

- [#245](https://github.com/hiyocord/hiyocord-nexus/pull/245) [`ed4c16b`](https://github.com/hiyocord/hiyocord-nexus/commit/ed4c16b9b8d53876ccfdbe838bc2e3175a163c74) Thanks [@kurages](https://github.com/kurages)! - サービスを追加するときと、追加した後に、独自ドメインを割り当てられるようにする

### Patch Changes

- Updated dependencies [[`ed4c16b`](https://github.com/hiyocord/hiyocord-nexus/commit/ed4c16b9b8d53876ccfdbe838bc2e3175a163c74)]:
  - @hiyocord/hiyocord-nexus-types@0.12.0
  - @hiyocord/hiyocord-nexus-core@0.9.5

## 0.10.0

### Minor Changes

- [#243](https://github.com/hiyocord/hiyocord-nexus/pull/243) [`eaa1507`](https://github.com/hiyocord/hiyocord-nexus/commit/eaa1507c3f277ea6bd15aa43a6a38ef6cd37fd14) Thanks [@kurages](https://github.com/kurages)! - サービスの画面で、追加した後も入力値を設定できるようにする。更新で必須の入力が増えた場合は、入力してから更新を再開できる

### Patch Changes

- Updated dependencies [[`eaa1507`](https://github.com/hiyocord/hiyocord-nexus/commit/eaa1507c3f277ea6bd15aa43a6a38ef6cd37fd14)]:
  - @hiyocord/hiyocord-nexus-types@0.11.0
  - @hiyocord/hiyocord-nexus-core@0.9.4

## 0.9.0

### Minor Changes

- [#241](https://github.com/hiyocord/hiyocord-nexus/pull/241) [`5c60d4c`](https://github.com/hiyocord/hiyocord-nexus/commit/5c60d4c4c2d08d67f089afba59fdd3c53b6f8747) Thanks [@kurages](https://github.com/kurages)! - サービスの画面に、定期実行を待たずに更新するボタンと更新ログを追加し、`Version` にサービスのバージョンを表示する。自動更新の状態は、ホームからアップデーター画面に移動する

### Patch Changes

- Updated dependencies [[`5c60d4c`](https://github.com/hiyocord/hiyocord-nexus/commit/5c60d4c4c2d08d67f089afba59fdd3c53b6f8747)]:
  - @hiyocord/hiyocord-nexus-types@0.10.0
  - @hiyocord/hiyocord-nexus-core@0.9.3

## 0.8.0

### Minor Changes

- [#238](https://github.com/hiyocord/hiyocord-nexus/pull/238) [`4ea2fc4`](https://github.com/hiyocord/hiyocord-nexus/commit/4ea2fc416a86de5d433b5e6b8988de5c1c829090) Thanks [@kurages](https://github.com/kurages)! - **破壊的変更**: 認証なしでサービスを登録できるAPI(`POST /api/manifests`)と、CLIの `manifest` コマンドを削除する。サービスは、管理画面の「サービスを追加」からだけ追加できる。承認と却下は、有効と無効の切り替えに置き換える

### Patch Changes

- Updated dependencies [[`4ea2fc4`](https://github.com/hiyocord/hiyocord-nexus/commit/4ea2fc416a86de5d433b5e6b8988de5c1c829090)]:
  - @hiyocord/hiyocord-nexus-types@0.9.0
  - @hiyocord/hiyocord-nexus-core@0.9.2

## 0.7.0

### Minor Changes

- [#236](https://github.com/hiyocord/hiyocord-nexus/pull/236) [`13605c0`](https://github.com/hiyocord/hiyocord-nexus/commit/13605c0dbe369a9292537f08478729da3d9952dc) Thanks [@kurages](https://github.com/kurages)! - サービスの権限が増える更新に、管理画面で同意できるようにする

### Patch Changes

- Updated dependencies [[`13605c0`](https://github.com/hiyocord/hiyocord-nexus/commit/13605c0dbe369a9292537f08478729da3d9952dc)]:
  - @hiyocord/hiyocord-nexus-types@0.8.0
  - @hiyocord/hiyocord-nexus-core@0.9.1

## 0.6.0

### Minor Changes

- [#232](https://github.com/hiyocord/hiyocord-nexus/pull/232) [`f90c784`](https://github.com/hiyocord/hiyocord-nexus/commit/f90c78431eeb06953a146684d1913287ce1da718) Thanks [@kurages](https://github.com/kurages)! - 管理画面から追加したサービスを、承認なしで利用できるようにする。updaterが接続したサービスの登録は、updater以外から変更できないようにする

- [#234](https://github.com/hiyocord/hiyocord-nexus/pull/234) [`5da53ef`](https://github.com/hiyocord/hiyocord-nexus/commit/5da53ef14b79c097484fd8c9750765d0643e25b4) Thanks [@kurages](https://github.com/kurages)! - **破壊的変更**: nexusとサービスの間の通信で、署名の対象にHTTPメソッド、URL、サービスのIDを加える。nexusと、`useNexusFetch` や `nexusVerifyMiddleware` を使うサービスの両方を更新する必要がある。`signRequest` と `verifyRequest` は、第3引数に送信先を受け取る。使われていなかった `signServiceWorkerRequest` と `signDiscordApiProxyRequest` を削除する

### Patch Changes

- Updated dependencies [[`f90c784`](https://github.com/hiyocord/hiyocord-nexus/commit/f90c78431eeb06953a146684d1913287ce1da718), [`5da53ef`](https://github.com/hiyocord/hiyocord-nexus/commit/5da53ef14b79c097484fd8c9750765d0643e25b4)]:
  - @hiyocord/hiyocord-nexus-types@0.7.0
  - @hiyocord/hiyocord-nexus-core@0.9.0

## 0.5.0

### Minor Changes

- [#227](https://github.com/hiyocord/hiyocord-nexus/pull/227) [`daf9759`](https://github.com/hiyocord/hiyocord-nexus/commit/daf97590f71e609fc0146e19cbf604dcd8d6c837) Thanks [@kurages](https://github.com/kurages)! - updaterが追加に失敗したサービスの、承認待ちのマニフェストを取り消せるようにする

- [#226](https://github.com/hiyocord/hiyocord-nexus/pull/226) [`64dc89e`](https://github.com/hiyocord/hiyocord-nexus/commit/64dc89eb856e8c814989dd6f6464d41b02cb521c) Thanks [@kurages](https://github.com/kurages)! - 成果物の署名を廃止し、サービスの取得元をIDとリポジトリで指定する

### Patch Changes

- [#229](https://github.com/hiyocord/hiyocord-nexus/pull/229) [`e55dc9a`](https://github.com/hiyocord/hiyocord-nexus/commit/e55dc9a0547f2b63c4a6187c922c5b0b2fdd530f) Thanks [@kurages](https://github.com/kurages)! - 管理画面とエラーメッセージの文言を見直す

- [#228](https://github.com/hiyocord/hiyocord-nexus/pull/228) [`9a5523f`](https://github.com/hiyocord/hiyocord-nexus/commit/9a5523f59071f051e27719413c5fb9d6f6381aad) Thanks [@kurages](https://github.com/kurages)! - サービスの承認や却下によって、ほかのサービスのコマンドが登録、削除される不具合を修正する
- Updated dependencies [[`daf9759`](https://github.com/hiyocord/hiyocord-nexus/commit/daf97590f71e609fc0146e19cbf604dcd8d6c837), [`64dc89e`](https://github.com/hiyocord/hiyocord-nexus/commit/64dc89eb856e8c814989dd6f6464d41b02cb521c)]:
  - @hiyocord/hiyocord-nexus-types@0.6.0
  - @hiyocord/hiyocord-nexus-core@0.8.8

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
