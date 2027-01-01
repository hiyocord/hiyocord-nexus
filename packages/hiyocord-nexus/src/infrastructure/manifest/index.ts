import type { APIInteraction, ManifestAnyVersion, ManifestLatestVersion } from '@hiyocord/hiyocord-nexus-types'
import {
  APIApplicationCommandInteraction,
  APIApplicationCommandAutocompleteInteraction,
  InteractionType
} from 'discord-api-types/v10'
import { migrateManifest } from './migrate'
import { ApplicationContext } from '../../application-context'

type ApplicationCmdInteraction = APIApplicationCommandInteraction | APIApplicationCommandAutocompleteInteraction

export const ManifestStore = (ctx: ApplicationContext) => {
  const kv = ctx.getManifestKv()

  const findById = async (id: string): Promise<ManifestLatestVersion | null> => {
    const manifestJson = await kv.get(`manifest:${id}`, "json")
    if (!manifestJson) {
      return null
    }
    return migrateManifest([manifestJson as ManifestAnyVersion])[0] ?? null
  }

  const findByInteraction = async (interaction: APIInteraction): Promise<ManifestLatestVersion | null> => {
    let manifestId: string | null = null

    switch (interaction.type) {
      case InteractionType.ApplicationCommand:
      case InteractionType.ApplicationCommandAutocomplete: {
        const cmdName = (interaction as ApplicationCmdInteraction).data.name

        // ギルドコマンドを優先検索
        if (interaction.guild) {
          manifestId = await kv.get(`cmd:guild:${interaction.guild.id}:${cmdName}`, "text")
        }

        // グローバルコマンドにフォールバック
        if (!manifestId) {
          manifestId = await kv.get(`cmd:global:${cmdName}`, "text")
        }
        break
      }

      case InteractionType.MessageComponent: {
        manifestId = await kv.get(`component:${interaction.data.custom_id}`, "text")
        break
      }

      case InteractionType.ModalSubmit: {
        manifestId = await kv.get(`modal:${interaction.data.custom_id}`, "text")
        break
      }

      default:
        throw new Error("unknown interaction type")
    }

    if (!manifestId) {
      return null
    }

    return await findById(manifestId)
  }

  const findAll = async (): Promise<ManifestLatestVersion[]> => {
    const manifestIds = await kv.get("manifests", "json") as string[] | null
    if (!manifestIds) {
      return []
    }

    const manifests: ManifestLatestVersion[] = []
    for (const id of manifestIds) {
      const manifest = await findById(id)
      if (manifest) {
        manifests.push(manifest)
      }
    }
    return manifests
  }

  // Manifestが占有するインタラクションのインデックスキーを列挙する
  const indexKeys = (manifest: ManifestLatestVersion): string[] => {
    const keys: string[] = []
    for (const cmd of manifest.application_commands.global) {
      keys.push(`cmd:global:${cmd.name}`)
    }
    for (const cmd of manifest.application_commands.guild) {
      for (const guildId of cmd.guild_id) {
        keys.push(`cmd:guild:${guildId}:${cmd.name}`)
      }
    }
    for (const customId of manifest.message_component_ids ?? []) {
      keys.push(`component:${customId}`)
    }
    for (const customId of manifest.modal_submit_ids ?? []) {
      keys.push(`modal:${customId}`)
    }
    return keys
  }

  /**
   * 他サービスが既に占有しているインデックスキーを返す。
   * コマンド名やcustom_idの横取り(別サービスのインタラクションを自分に向ける)を防ぐために使う。
   * @returns 衝突したキー。自分自身(同一id)が占有するキーは衝突に含めない
   */
  const findConflicts = async (manifest: ManifestLatestVersion): Promise<string[]> => {
    const migrated = migrateManifest([manifest])[0]
    if (!migrated) {
      return []
    }
    const conflicts: string[] = []
    for (const key of indexKeys(migrated)) {
      const owner = await kv.get(key, "text")
      if (owner && owner !== migrated.id) {
        conflicts.push(key)
      }
    }
    return conflicts
  }

  const save = async (manifest: ManifestLatestVersion) => {
    const migrated = migrateManifest([manifest])[0]
    if (!migrated) {
      throw new Error('Manifest migration failed')
    }

    // 操作順序: Manifest本体→インデックス
    // 1. Manifest本体を保存
    await kv.put(`manifest:${migrated.id}`, JSON.stringify(migrated))

    // 2. インデックスを更新。別サービスが占有するキーは上書きしない(横取り防止)
    for (const key of indexKeys(migrated)) {
      const owner = await kv.get(key, "text")
      if (owner && owner !== migrated.id) {
        continue
      }
      await kv.put(key, migrated.id)
    }

    // 3. Manifestリストを更新
    const manifestIds = await kv.get("manifests", "json") as string[] | null ?? []
    if (!manifestIds.includes(migrated.id)) {
      manifestIds.push(migrated.id)
      await kv.put("manifests", JSON.stringify(manifestIds))
    }
  }

  const remove = async (id: string) => {
    // 1. 既存Manifestを取得
    const manifest = await findById(id)
    if (!manifest) {
      return false
    }

    // 操作順序: インデックス削除→Manifest削除
    // 2. インデックスを削除。自分が占有するキーだけ削除する(他サービスのキーを巻き込まない)
    for (const key of indexKeys(manifest)) {
      const owner = await kv.get(key, "text")
      if (owner && owner !== id) {
        continue
      }
      await kv.delete(key)
    }

    // 3. Manifest本体を削除
    await kv.delete(`manifest:${id}`)

    // 4. Manifestリストから削除
    const manifestIds = await kv.get("manifests", "json") as string[] | null ?? []
    const filteredIds = manifestIds.filter(manifestId => manifestId !== id)
    await kv.put("manifests", JSON.stringify(filteredIds))

    return true
  }

  return {
    findById,
    findByInteraction,
    findAll,
    findConflicts,
    save,
    remove
  }
}
