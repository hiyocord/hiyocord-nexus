import { ApplicationContext } from '../application-context'
import { ManifestStore } from '../infrastructure/manifest'
import { ApprovalStore } from '../infrastructure/approval'
import { syncDiscordCommands } from './discord-commands'

export const ManifestApprovalService = async (ctx: ApplicationContext, manifestId: string) => {
  const manifestStore = ManifestStore(ctx)
  const approvalStore = ApprovalStore(ctx)

  // manifestの存在確認
  const manifest = await manifestStore.findById(manifestId)
  if (!manifest) {
    return null
  }

  // 承認状態をapprovedに更新
  await approvalStore.set(manifestId, {
    status: 'approved',
    updated_at: Date.now()
  })

  await syncDiscordCommands(ctx, manifest, manifest)

  return true
}

export const ManifestRejectionService = async (ctx: ApplicationContext, manifestId: string) => {
  const manifestStore = ManifestStore(ctx)
  const approvalStore = ApprovalStore(ctx)

  // manifestの存在確認
  const manifest = await manifestStore.findById(manifestId)
  if (!manifest) {
    return null
  }

  // 承認状態をrejectedに更新
  await approvalStore.set(manifestId, {
    status: 'rejected',
    updated_at: Date.now()
  })

  await syncDiscordCommands(ctx, manifest)

  return true
}
