import type { ManifestLatestVersion } from '@hiyocord/hiyocord-nexus-types'
import { ApplicationContext } from '../application-context'
import { ManifestStore } from '../infrastructure/manifest'
import { ApprovalStore } from '../infrastructure/approval'
import { syncDiscordCommands } from './discord-commands'

const hasPermissionsChanged = (oldManifest: ManifestLatestVersion, newManifest: ManifestLatestVersion): boolean => {
  const oldPerms = JSON.stringify(oldManifest.permissions)
  const newPerms = JSON.stringify(newManifest.permissions)
  const changed = oldPerms !== newPerms

  if (changed) {
    console.log(`Permissions changed for manifest ${newManifest.id}`)
    console.log('Old:', oldPerms)
    console.log('New:', newPerms)
  }

  return changed
}

/**
 * 転送先と署名検証に使う値の変更チェック
 * 登録APIには認証がないため、これらが変わった場合は別のサービスとみなして再承認を求める
 */
const hasIdentityChanged = (oldManifest: ManifestLatestVersion, newManifest: ManifestLatestVersion): boolean =>
  oldManifest.base_url !== newManifest.base_url
  || oldManifest.public_key !== newManifest.public_key
  || oldManifest.signature_algorithm !== newManifest.signature_algorithm

export const ManifestRegisterService = async (ctx: ApplicationContext, manifest: ManifestLatestVersion) => {
  const manifestStore = ManifestStore(ctx)
  const approvalStore = ApprovalStore(ctx)

  // 既存Manifestが存在するかチェック
  const existing = await manifestStore.findById(manifest.id)
  const currentApprovalStatus = existing ? await approvalStore.get(manifest.id) : null

  if (existing) {
    const requiresApproval = hasPermissionsChanged(existing, manifest) || hasIdentityChanged(existing, manifest)

    if (requiresApproval) {
      // permissions・公開鍵・転送先に変更がある場合: pendingにリセットし、Discordコマンドを削除
      // 新しい内容が承認済みとして扱われる瞬間を作らないため、保存より先にpendingにする
      await approvalStore.set(manifest.id, {
        status: 'pending',
        updated_at: Date.now()
      })
      await manifestStore.remove(manifest.id)
      await manifestStore.save(manifest)
      await syncDiscordCommands(ctx, existing)

      return async () => {
        // 承認後に実行
      }
    } else {
      // 変更がない場合: 承認状態を維持
      await manifestStore.remove(manifest.id)
      await manifestStore.save(manifest)

      // 承認状態が存在しない場合はapprovedとして保存（後方互換性）
      const statusToSave = currentApprovalStatus ?? {
        status: 'approved' as const,
        updated_at: Date.now()
      }

      await approvalStore.set(manifest.id, {
        ...statusToSave,
        updated_at: Date.now()
      })

      // 既に承認済みの場合はDiscordコマンドを再登録
      if (statusToSave.status === 'approved') {
        return () => syncDiscordCommands(ctx, existing, manifest)
      } else {
        return async () => {
          // rejected or pending: 何もしない
        }
      }
    }
  } else {
    // 新規登録の場合（保存より先にpendingにする）
    await approvalStore.set(manifest.id, {
      status: 'pending',
      updated_at: Date.now()
    })
    await manifestStore.save(manifest)

    return async () => {
      // 承認後に実行
    }
  }
}

export const ManifestDeleteService = async (ctx: ApplicationContext, manifestId: string) => {
  const manifestStore = ManifestStore(ctx)
  const approvalStore = ApprovalStore(ctx)

  const manifest = await manifestStore.findById(manifestId)
  if (!manifest) {
    return null
  }
  await manifestStore.remove(manifestId)

  // 承認状態も削除
  await approvalStore.remove(manifestId)

  // Discordコマンド再登録を非同期実行
  return () => syncDiscordCommands(ctx, manifest)
}

/**
 * updaterがデプロイしたサービスのマニフェストを、承認済みとして登録する
 * 利用者はサービスを追加するときに内容を確認しているので、更新で権限が変わった場合も承認を求めない
 */
export const ManifestTrustedRegisterService = async (ctx: ApplicationContext, manifest: ManifestLatestVersion) => {
  const manifestStore = ManifestStore(ctx)
  const approvalStore = ApprovalStore(ctx)

  const existing = await manifestStore.findById(manifest.id)
  const current = existing ? await approvalStore.get(manifest.id) : null
  // 利用者が却下したサービスは、更新されても却下のままにする。追加し直した場合は鍵が変わるので、承認済みになる
  const isRejected = existing !== null && current?.status === 'rejected' && !hasIdentityChanged(existing, manifest)

  await approvalStore.set(manifest.id, {
    status: isRejected ? 'rejected' : 'approved',
    updated_at: Date.now()
  })
  if (existing) {
    await manifestStore.remove(manifest.id)
  }
  await manifestStore.save(manifest)
  if (!isRejected) {
    await syncDiscordCommands(ctx, existing ?? manifest, manifest)
  }
}

/** updaterが追加に失敗したサービスの登録を取り消す。登録がなければ何もしない */
export const ManifestDiscardService = async (ctx: ApplicationContext, manifestId: string) =>
  (await ManifestDeleteService(ctx, manifestId))?.()
