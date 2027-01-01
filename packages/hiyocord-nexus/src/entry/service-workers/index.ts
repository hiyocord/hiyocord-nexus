import { Hono } from "hono";
import { HonoEnv } from "../../types";
import discordApiProxy from "./discord-api-proxy";
import nexusHealth from "./nexus-health";
import nexusPublicKey from "./nexus-public-key";


export default (app: Hono<HonoEnv>) => {
  nexusHealth(app);
  nexusPublicKey(app);
  discordApiProxy(app);
}

