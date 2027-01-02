import { parseArgs, type ParseArgsConfig } from "node:util";

type Options = NonNullable<ParseArgsConfig["options"]>;
type Parsed<T extends Options> = ReturnType<typeof parseArgs<{ options: T; allowPositionals: true }>>;

export interface Command {
  name: string;
  usage: string;
  run: (args: string[]) => Promise<void>;
}

/** 引数の誤り。スタックトレースを出さずに、使い方を表示する */
export class UsageError extends Error {}

/** @param positionals 必須の引数の名前 */
export function defineCommand<T extends Options>(
  name: string,
  { positionals: names = [], options, usage = "" }: { positionals?: string[]; options: T; usage?: string },
  execute: (args: Parsed<T>) => Promise<void>
): Command {
  return {
    name,
    usage: [`hiyocord ${name}`, ...names.map((it) => `<${it}>`), usage].filter(Boolean).join(" "),
    run: async (args) => {
      let parsed: Parsed<T>;
      try {
        parsed = parseArgs({ args, options, allowPositionals: true });
      } catch (e) {
        throw new UsageError((e as Error).message);
      }
      if (parsed.positionals.length !== names.length) throw new UsageError("引数の数が正しくありません");
      await execute(parsed);
    },
  };
}
