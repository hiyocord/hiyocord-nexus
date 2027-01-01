import type { DiscordCommand, ManifestLatestVersion } from '@hiyocord/hiyocord-nexus-types'
import { ApplicationContext } from '../application-context'
import { ManifestStore } from '../infrastructure/manifest'
import { ApprovalStore } from '../infrastructure/approval'

const getCommandObject = (manifests: ManifestLatestVersion[]) => {
  const guildCmdManifest = manifests.map(it => it.application_commands.guild)
      .filter(it => it.length !== 0)
      .flat()

  const guildId = Array.from(new Set(guildCmdManifest.map(it => it.guild_id).flat()))
  const guildCmd = guildId.reduce((pre, it) => {
    const commands = guildCmdManifest.filter(cmd => cmd.guild_id.includes(it))
    commands.map(cmd => {
      const { guild_id, ...request} = cmd
      return request
    })
    return {...pre, [it]: commands}
  }, {} as {[k: string]: DiscordCommand[]})

  const globalCmd = manifests.map(it => it.application_commands.global)
      .filter(it => it.length !== 0)
      .flat()

  return {
    global: globalCmd,
    guild: guildCmd
  }
}

const registerCommandSet = async (
  url: string,
  commands: DiscordCommand[],
  token: string
) => {
  const res = await fetch(url, {
    method: "PUT",
    headers: {
      "Authorization": `Bot ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(commands),
  })

  if (res.ok) {
    console.log(`✅ Registered ${commands.length} command(s) to ${url}`)
  } else {
    const text = await res.text()
    console.error(`❌ Failed to register commands ${JSON.stringify(commands)} (${url}): ${res.status} ${text}`)
  }
}

/**
 * 承認待ちに戻したサービスのコマンドだけをDiscordから外す
 * (PUTは全件置き換えなので、承認済みのほかのサービスのコマンドを登録し直す)
 */
const unregisterDiscordCommands = async (
  ctx: ApplicationContext,
  existing: ManifestLatestVersion
) => {
  const approvalStore = ApprovalStore(ctx)
  const others = (await ManifestStore(ctx).findAll()).filter(it => it.id !== existing.id)
  const statuses = await Promise.all(others.map(it => approvalStore.get(it.id)))
  // 承認状態が存在しない場合はapprovedとして扱う（後方互換性）
  const approved = others.filter((_, i) => (statuses[i]?.status ?? 'approved') === 'approved')

  const { global, guild } = getCommandObject(approved)
  const guildIds = new Set([
    ...Object.keys(guild),
    ...Object.keys(getCommandObject([existing]).guild)
  ])

  const baseUrl = `https://discord.com/api/v10/applications/${ctx.discord.getApplicationId()}`
  await registerCommandSet(`${baseUrl}/commands`, global, ctx.discord.getToken())
  await Promise.all(Array.from(guildIds).map(id =>
    registerCommandSet(`${baseUrl}/guilds/${id}/commands`, guild[id] ?? [], ctx.discord.getToken())
  ))
}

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
      await unregisterDiscordCommands(ctx, existing)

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
        return async () => {
          const baseUrl = `https://discord.com/api/v10/applications/${ctx.discord.getApplicationId()}`
          const manifests = await manifestStore.findAll()
          const { global, guild } = getCommandObject(manifests)

          await registerCommandSet(`${baseUrl}/commands`, global, ctx.discord.getToken())
          const req = Object.keys(guild).map(k =>
            registerCommandSet(`${baseUrl}/guilds/${k}/commands`, guild[k]!, ctx.discord.getToken())
          )
          await Promise.all(req)
        }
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

  const deleted = await manifestStore.remove(manifestId)
  if (!deleted) {
    return null
  }

  // 承認状態も削除
  await approvalStore.remove(manifestId)

  // Discordコマンド再登録を非同期実行
  return async () => {
    const baseUrl = `https://discord.com/api/v10/applications/${ctx.discord.getApplicationId()}`
    const manifests = await manifestStore.findAll()
    const { global, guild } = getCommandObject(manifests)

    // グローバルコマンド登録
    await registerCommandSet(`${baseUrl}/commands`, global, ctx.discord.getToken())

    // ギルドコマンド登録
    const req = Object.keys(guild).map(k =>
      registerCommandSet(`${baseUrl}/guilds/${k}/commands`, guild[k]!, ctx.discord.getToken())
    )
    await Promise.all(req)
  }
}

/**
 * updaterが追加に失敗したサービスの、承認待ちのマニフェストを取り消す
 * 承認待ちならDiscordのコマンドは登録されていないので、KVから消すだけでよい
 * @returns updaterの許可がなければfalse。取り消すものがなければ、何もせずにtrue
 */
export const ManifestDiscardService = async (ctx: ApplicationContext, manifestId: string) => {
  const kv = ctx.getManifestKv()
  const permission = `updater:discard:${manifestId}`
  if (!await kv.get(permission)) {
    return false
  }

  const approvalStore = ApprovalStore(ctx)
  if ((await approvalStore.get(manifestId))?.status === 'pending') {
    await ManifestStore(ctx).remove(manifestId)
    await approvalStore.remove(manifestId)
  }
  await kv.delete(permission)
  return true
}
