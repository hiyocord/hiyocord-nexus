export type Request = (path: string, init?: RequestInit) => Promise<Response>;
/** nexusの代わりのサーバー */
export type Nexus = { url: string; close: () => void };

/** サービスごとの確認。すべて省略できる */
export interface Scenario<T extends Nexus = Nexus> {
  /** 利用者に入力してもらう値。省略した値は "dummy" になる */
  inputs?: Record<string, string>;
  /** nexusの代わりに、サービスからのリクエストを受け付けるサーバーを起動する */
  startNexus?: () => Promise<T>;
  /** 共通の確認が終わった後に呼び出される */
  run?: (context: {
    /** nexusと同じように、署名した操作を送る */
    interact: (interaction: object, sign?: boolean) => Promise<Response>;
    request: Request;
    nexus: T | undefined;
  }) => Promise<void>;
}
