import type { DiscordCommand, ManifestLatestVersion } from '@hiyocord/hiyocord-nexus-types'
import { ApplicationContext } from '../application-context'
import { ApprovalStore } from '../infrastructure/approval'
import { ManifestStore } from '../infrastructure/manifest'

const getGuildIds = (manifests: ManifestLatestVersion[]) =>
  new Set(manifests.flatMap(it => it.application_commands.guild).flatMap(it => it.guild_id))

const registerCommandSet = async (url: string, commands: DiscordCommand[], token: string) => {
  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      'Authorization': `Bot ${token}`,
      'Content-Type': 'application/json',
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
 * Discordのコマンドを、承認済みのサービスのものだけにする
 * DiscordのPUTは全件の置き換えなので、変更のないサービスのコマンドも含めて登録する
 *
 * @param previous 変更前のマニフェスト。コマンドがなくなったサーバーからも削除するために使う
 * @param approved 変更後も承認済みであれば、そのマニフェスト。KVの反映の遅れに影響されないように、引数で受け取る
 */
export const syncDiscordCommands = async (
  ctx: ApplicationContext,
  previous: ManifestLatestVersion,
  approved?: ManifestLatestVersion
) => {
  const approvalStore = ApprovalStore(ctx)
  const others = (await ManifestStore(ctx).findAll()).filter(it => it.id !== previous.id)
  const statuses = await Promise.all(others.map(it => approvalStore.get(it.id)))
  // 承認状態が存在しない場合はapprovedとして扱う（後方互換性）
  const manifests = others.filter((_, i) => (statuses[i]?.status ?? 'approved') === 'approved')
  if (approved) {
    manifests.push(approved)
  }

  const baseUrl = `https://discord.com/api/v10/applications/${ctx.discord.getApplicationId()}`
  const token = ctx.discord.getToken()
  const globalCommands = manifests.flatMap(it => it.application_commands.global)
  const guildCommands = manifests.flatMap(it => it.application_commands.guild)

  await registerCommandSet(`${baseUrl}/commands`, globalCommands, token)
  await Promise.all(Array.from(getGuildIds([...manifests, previous])).map(id =>
    registerCommandSet(
      `${baseUrl}/guilds/${id}/commands`,
      guildCommands.filter(it => it.guild_id.includes(id)),
      token
    )
  ))
}
