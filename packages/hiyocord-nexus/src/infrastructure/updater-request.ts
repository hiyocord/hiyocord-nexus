import { ApplicationContext } from '../application-context'

/**
 * updaterからのリクエストであることを、KVのキーで確認する
 * KVに書き込めるのはnexusとupdaterだけなので、updaterは呼び出す前に、リクエストの内容をKVに書き込む
 */
export const UpdaterRequestStore = (ctx: ApplicationContext) => {
  const kv = ctx.getManifestKv()

  return {
    /** @returns updaterが書き込んだ内容。なければnull */
    get: (key: string): Promise<string | null> => kv.get(`updater:${key}`),
    remove: (key: string): Promise<void> => kv.delete(`updater:${key}`),
  }
}
