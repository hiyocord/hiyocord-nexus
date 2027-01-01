import { ApplicationContext } from "../application-context";


export const DiscordApiRepository = (ctx: ApplicationContext) => {
  // pathは検証済みのDiscord APIパス(例: "/users/@me?limit=1")。呼び出し元が許可判定に使ったものを渡す
  const client = async (request: Request, path: string) => {
    const headers = new Headers(request.headers);
    headers.set("Host", "discord.com");
    headers.set("Authorization", "Bot " + ctx.discord.getToken());
    // Requestのプロパティはスプレッドで複製されないため、メソッドと本文を明示的に渡す
    const hasBody = request.method !== "GET" && request.method !== "HEAD";
    // 宛先は常にdiscord.com/api/v10配下に固定する(ホストやバージョンがずれないようにする)
    const req = new Request(`https://discord.com/api/v10${path}`, {
      method: request.method,
      headers,
      body: hasBody ? await request.arrayBuffer() : null
    })
    return await fetch(req)
  }

  return {
    client
  }
}

