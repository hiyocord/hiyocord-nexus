import type { ApplicationCommandMetadata, InteractionHandlerRegistry } from "@hiyocord/discord-interaction-client";
import type { NexusManifest, CreateManifestOptions } from "./types";
import type { ManifestLatestVersion } from "@hiyocord/hiyocord-nexus-types";
import { InteractionType } from "discord-api-types/v10";

/**
 * Create a Nexus manifest from an InteractionHandlerRegistry
 *
 * @param registry - The InteractionHandlerRegistry containing command handlers
 * @param options - Configuration options for the manifest
 * @returns A NexusManifest for registering with Hiyocord Nexus
 *
 * @example
 * ```typescript
 * const registry = new SimpleInteractionHandlerRegistry();
 * registry.register(createSlashCommand("hello", "挨拶する").handler(async (c) => createBuilder(c).reply().content("hello").build()));
 *
 * const manifest = createManifest(registry, {
 *   id: "my-discord-bot",
 *   name: "My Discord Bot",
 *   baseUrl: "https://my-bot.example.com",
 *   permissions: ["DISCORD_BOT"]
 * });
 * ```
 */
export function createManifest(
  registry: InteractionHandlerRegistry,
  options: CreateManifestOptions,
): NexusManifest {
  const commands = registry.get(InteractionType.ApplicationCommand).map(({ metadata }) => ({
    ...metadata,
    guildIds: (typeof metadata.guildIds === "function" ? metadata.guildIds() : metadata.guildIds) ?? [],
  }));

  // 項目を選んでコピーすると、choicesやサブコマンドの内容などが欠落するため、そのまま渡す。
  // 翻訳文の値がnullになり得るかという点だけ型が異なるが、Discordはどちらも受け付ける
  const getOptions = ({ options }: ApplicationCommandMetadata) =>
    (options ?? null) as NonNullable<ManifestLatestVersion["application_commands"]["global"][number]["options"]> | null;

  // サーバーの指定がなければ、全サーバー用のコマンドにする
  const globalCommands = commands.filter(it => it.guildIds.length === 0).map(it => {
    return {
      name: it.name,
      description: it.description,
      options: getOptions(it)
    } satisfies ManifestLatestVersion["application_commands"]["global"][number]
  });
  const guildCommands = commands.filter(it => it.guildIds.length > 0).map(
    it => {
      return {
        name: it.name,
        description: it.description,
        guild_id: it.guildIds,
        options: getOptions(it)
      } satisfies ManifestLatestVersion["application_commands"]["guild"][number];
    },
  );

  return {
    version: "1.0.0",
    id: options.id,
    name: options.name,
    base_url: options.baseUrl,
    icon_url: options.iconUrl??null,
    description: options.description,
    signature_algorithm: options.signatureAlgorithm,
    public_key: options.publicKey,
    application_commands: {
      global: globalCommands,
      guild: guildCommands,
    },
    message_component_ids: options.messageComponentIds ?? [],
    modal_submit_ids: options.modalSubmitIds ?? [],
    permissions: options.permissions ?? [],
  };
}
