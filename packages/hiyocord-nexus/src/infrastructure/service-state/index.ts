import { ApplicationContext } from '../../application-context'

// 承認の仕組みがあったときのキーと値を、そのまま使う
const ENABLED = 'approved'
const DISABLED = 'rejected'

/** サービスが有効か無効か。無効なサービスには操作を送らず、API proxyも使わせない */
export const ServiceStateStore = (ctx: ApplicationContext) => {
  const kv = ctx.getManifestKv()
  const toKey = (manifestId: string) => `approval:${manifestId}`

  return {
    isEnabled: async (manifestId: string) => {
      const state = await kv.get<{ status: string }>(toKey(manifestId), 'json')
      // 記録がないのは、承認の仕組みができる前に登録されたサービス
      return (state?.status ?? ENABLED) === ENABLED
    },
    setEnabled: (manifestId: string, isEnabled: boolean) =>
      kv.put(toKey(manifestId), JSON.stringify({ status: isEnabled ? ENABLED : DISABLED, updated_at: Date.now() })),
    remove: (manifestId: string) => kv.delete(toKey(manifestId)),
  }
}
