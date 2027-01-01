import type { ManifestLatestVersion } from '@hiyocord/hiyocord-nexus-types'
import { ApplicationContext } from '../application-context'
import { ManifestStore } from '../infrastructure/manifest'
import { ServiceStateStore } from '../infrastructure/service-state'
import { syncDiscordCommands } from './discord-commands'

/**
 * updaterがデプロイしたサービスのマニフェストを登録する
 * 追加するときと、更新で権限が増えるときに、利用者が同意しているので、改めて承認を求めない
 */
export const ManifestRegisterService = async (ctx: ApplicationContext, manifest: ManifestLatestVersion) => {
  const manifestStore = ManifestStore(ctx)
  const stateStore = ServiceStateStore(ctx)

  const existing = await manifestStore.findById(manifest.id)
  // 利用者が無効にしたサービスは、更新されても無効のままにする。追加し直した場合は鍵が変わるので、有効にする
  const isReinstalled = existing?.public_key !== manifest.public_key
  const isEnabled = isReinstalled || await stateStore.isEnabled(manifest.id)

  await stateStore.setEnabled(manifest.id, isEnabled)
  if (existing) {
    await manifestStore.remove(manifest.id)
  }
  await manifestStore.save(manifest)
  if (isEnabled) {
    await syncDiscordCommands(ctx, existing ?? manifest, manifest)
  }
}

/** @returns 登録がなければfalse */
export const ManifestDeleteService = async (ctx: ApplicationContext, manifestId: string) => {
  const manifestStore = ManifestStore(ctx)
  const manifest = await manifestStore.findById(manifestId)
  if (!manifest) {
    return false
  }
  await manifestStore.remove(manifestId)
  await ServiceStateStore(ctx).remove(manifestId)
  await syncDiscordCommands(ctx, manifest)
  return true
}

/**
 * サービスの有効と無効を切り替える
 * @returns 登録がなければfalse
 */
export const ManifestEnableService = async (ctx: ApplicationContext, manifestId: string, isEnabled: boolean) => {
  const manifest = await ManifestStore(ctx).findById(manifestId)
  if (!manifest) {
    return false
  }
  await ServiceStateStore(ctx).setEnabled(manifestId, isEnabled)
  await syncDiscordCommands(ctx, manifest, isEnabled ? manifest : undefined)
  return true
}
