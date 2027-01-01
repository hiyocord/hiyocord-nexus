import { paths as nexus_paths } from "@hiyocord/hiyocord-nexus-types";
import { AlgorithmName, signRequest } from "../authentication";
import { createMiddleware } from "hono/factory";
import createClient, { ClientOptions, Middleware } from "openapi-fetch";
import { paths as discord_paths } from "@hiyocord/discord-rest-api";

export type Env = {
  Bindings: {
    NEXUS_URL: string
    HIYOCORD_PRIVATE_KEY: string
    HIYOCORD_KEY_ALGORITHM: AlgorithmName
    HIYOCORD_MANIFEST_ID: string
  },
  Variables: {
    nexus: ReturnType<typeof createNexusFetch>
    proxy: {
      discord: ReturnType<typeof createDiscordApiProxy>
    }
  }
}

const signMiddleware = (privateKey: string, algorithm: AlgorithmName): Middleware => ({
  onRequest: async ({request}) => {
    const body = await request.clone().arrayBuffer();
    const headers = await signRequest(
      algorithm,
      privateKey,
      request,
      Object.fromEntries(request.headers),
      body
    )

    // GETとHEADはbodyを指定するとエラーになる
    return new Request(request, {
      headers,
      ...(request.body && { body })
    })
  }
})

/**
 * @param options nexusはX-Hiyocord-Manifest-Idで呼び出し元を識別するため、headersに指定する
 */
export const createDiscordApiProxy = (url: string, privateKey: string, algorithm: AlgorithmName, options?: ClientOptions) => {
  const client = createClient<discord_paths>({
    baseUrl: url,
    ...options,
  });
  client.use(signMiddleware(privateKey, algorithm));
  return client;
}

export const createNexusFetch = (url: string, privateKey: string, algorithm: AlgorithmName) => {
  const client = createClient<nexus_paths>({
    baseUrl: url
  })
  client.use(signMiddleware(privateKey, algorithm));
  return client
}

export const useNexusFetch = createMiddleware<Env>((c, next) => {
  const nexusFetch = createNexusFetch(c.env.NEXUS_URL, c.env.HIYOCORD_PRIVATE_KEY, c.env.HIYOCORD_KEY_ALGORITHM);
  c.set("nexus", nexusFetch);
  c.set("proxy", {
    discord: createDiscordApiProxy(
      `${c.env.NEXUS_URL}/proxy/discord/api/v10`,
      c.env.HIYOCORD_PRIVATE_KEY,
      c.env.HIYOCORD_KEY_ALGORITHM,
      { headers: { "X-Hiyocord-Manifest-Id": c.env.HIYOCORD_MANIFEST_ID } }
    )
  });
  return next()
})
