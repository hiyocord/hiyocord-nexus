import { describe, it, expect } from 'vitest';
import { ApplicationCommandOptionType, ChannelType, type APIApplicationCommandOption } from 'discord-api-types/v10';
import { createManifest } from './create-manifest';

const options: APIApplicationCommandOption[] = [
  {
    type: ApplicationCommandOptionType.Subcommand,
    name: 'add',
    description: 'd',
    options: [
      {
        type: ApplicationCommandOptionType.String,
        name: 'color',
        description: 'd',
        required: true,
        choices: [{ name: '赤', value: 'red' }],
      },
      { type: ApplicationCommandOptionType.Integer, name: 'count', description: 'd', min_value: 1, max_value: 5 },
      { type: ApplicationCommandOptionType.Channel, name: 'to', description: 'd', channel_types: [ChannelType.GuildText] },
      {
        type: ApplicationCommandOptionType.String,
        name: 'text',
        name_localizations: { ja: '文章' },
        description: 'd',
        autocomplete: true,
        min_length: 1,
        max_length: 10,
      },
    ],
  },
];

describe('createManifest', () => {
  const create = (...commands: object[]) =>
    createManifest({ get: () => commands.map((metadata) => ({ metadata })) } as never, {
      id: 'x', name: 'x', baseUrl: 'https://x.example', publicKey: 'x', signatureAlgorithm: 'ed25519',
    } as never).application_commands;

  it('keeps every field of the options', () => {
    const command = { name: 'c', description: 'd', options };
    const { global, guild } = create({ ...command, guildIds: [] }, { ...command, guildIds: ['1'] });
    expect(JSON.parse(JSON.stringify(global))).toEqual([command]);
    expect(JSON.parse(JSON.stringify(guild))).toEqual([{ ...command, guild_id: ['1'] }]);
  });

  it('treats a command without guildIds as global', () => {
    const { global, guild } = create({ name: 'a', description: 'd' }, { name: 'b', description: 'd', guildIds: [] });
    expect(global.map((it) => it.name)).toEqual(['a', 'b']);
    expect(guild).toEqual([]);
  });

  it('calls guildIds when it is a function', () => {
    expect(create({ name: 'c', description: 'd', guildIds: () => ['1'] }).guild[0]?.guild_id).toEqual(['1']);
  });

  it('uses null when a command has no options', () => {
    expect(create({ name: 'c', description: 'd', guildIds: [] }).global[0]?.options).toBeNull();
  });
});
