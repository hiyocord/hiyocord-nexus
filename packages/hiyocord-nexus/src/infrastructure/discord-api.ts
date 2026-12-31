import { ApplicationContext } from "../application-context";


export const DiscordApiRepository = (ctx: ApplicationContext) => {
  const client = async (request: Request) => {
    const headers = new Headers(request.headers);
    headers.set("Host", "discord.com");
    headers.set("Authorization", "Bot " + ctx.discord.getToken());
    const { pathname, search } = new URL(request.url);
    // Requestのプロパティはスプレッドで複製されないため、メソッドと本文を明示的に渡す
    const hasBody = request.method !== "GET" && request.method !== "HEAD";
    const req = new Request("https://discord.com" + pathname.substring("/proxy/discord".length) + search, {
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

