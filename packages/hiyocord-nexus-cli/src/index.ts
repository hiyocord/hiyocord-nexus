#!/usr/bin/env node
import { UsageError } from "./command.js";
import genKey from "./gen-key.js";
import pack from "./pack.js";
import smoke from "./smoke.js";

const commands = [pack, smoke, genKey];
const [name, ...args] = process.argv.slice(2);
const command = commands.find((it) => it.name === name);
const usage = `Usage:\n${(command ? [command] : commands).map((it) => `  ${it.usage}`).join("\n")}`;

if (command) {
  try {
    await command.run(args);
  } catch (e) {
    console.error(e instanceof UsageError ? `${e.message}\n\n${usage}` : e);
    process.exitCode = 1;
  }
} else if (name === "--help" || name === "-h") {
  console.log(usage);
} else {
  console.error(usage);
  process.exitCode = 1;
}
