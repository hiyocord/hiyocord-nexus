import { z } from "zod";

z.config(z.locales.ja());

/**
 * 利用者がサービスを追加、更新するときに、nexusとupdaterが拒否する値を、配布する前に見つける。
 * 条件を変えるときは、nexusのservice-source.tsと、updaterのrelease.tsにも合わせる
 */
const descriptorSchema = z.object({
  schema_version: z.literal(1),
  id: z.string().regex(/^[a-z0-9]([a-z0-9-]{0,28}[a-z0-9])?$/),
  channel: z.string().regex(/^[\w.@-]+$/),
});

const inputSchema = z
  .object({
    name: z.string().regex(/^[A-Z][A-Z0-9_]*$/),
    label: z.string().optional(),
    help: z.string().optional(),
    secret: z.boolean().optional(),
    required: z.boolean().optional(),
    setup: z.boolean().optional(),
    editable: z.boolean().optional(),
  })
  .refine((it) => it.setup || it.editable !== false, "setupもeditableもfalseの値は、設定する方法がありません");

const permissionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("DISCORD_BOT") }),
  z.object({
    type: z.literal("DISCORD_API_SCOPE"),
    // パスとメソッドは、書き間違えても拒否されず、APIを呼び出せないだけになる
    scopes: z.record(z.string().startsWith("/"), z.array(z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"])).min(1)),
  }),
]);

// 省略できる項目も、書き間違いに気づけるように必須にする
const serviceSchema = z.object({
  name: z.string().min(1),
  description: z.string(),
  iconUrl: z.url().optional(),
  permissions: z.array(permissionSchema),
  messageComponentIds: z.array(z.string()),
  modalSubmitIds: z.array(z.string()),
});

// https://docs.discord.com/developers/interactions/application-commands
const commandSchema = z.object({
  name: z
    .string()
    .regex(/^[-_'\p{L}\p{N}\p{sc=Deva}\p{sc=Thai}]{1,32}$/u)
    .refine((it) => it === it.toLowerCase(), "小文字にしてください"),
  description: z.string().min(1).max(100),
  guild_id: z.array(z.string().regex(/^\d+$/)).optional(),
});

const check = (name: string, schema: z.ZodType, value: unknown) =>
  (schema.safeParse(value).error?.issues ?? []).map(({ path, message }) => `${[name, ...path].join(".")}: ${message}`);

export const validateDescriptor = (value: unknown) => check("hiyocord-service.json", descriptorSchema, value);
export const validateInputs = (value: unknown) => check("inputs", z.array(inputSchema), value);
export const validateService = (value: unknown) => check("service", serviceSchema, value);
export const validateCommands = (value: unknown) =>
  check("application_commands", z.object({ global: z.array(commandSchema), guild: z.array(commandSchema) }), value);

/** bindingと入力する値は、どちらもWorkerの環境変数になる */
export const findDuplicates = (names: string[]) =>
  [...new Set(names.filter((name, i) => names.indexOf(name) !== i))].map((name) => `${name}が重複しています`);
