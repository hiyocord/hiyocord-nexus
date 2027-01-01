import { Hono } from "hono"
import { sign } from "hono/jwt"
import { setCookie, getCookie, deleteCookie } from "hono/cookie"
import { HonoEnv } from "../../types"
import { requireAuth } from "../../middlewares/auth"
import { getClient } from "@hiyocord/discord-rest-api"

export default (app: Hono<HonoEnv>) => {
  // Web API: Discord OAuth2認証画面にリダイレクト
  app.get("/api/auth/discord/authorize", async (c) => {
    // redirect_uriは信頼できる自サイトのoriginから組み立てる。
    // クライアント指定のoriginをそのまま使うと、任意のredirect_uriを注入できてしまうため使わない
    const url = new URL(c.req.url)
    const redirectUri = `${url.origin}/callback`
    // localhostのhttp開発環境ではSecureを外す(https本番ではSecureにする)
    const secure = url.protocol === "https:"

    // CSRF対策のstate。Discordからのコールバックで照合する
    const state = crypto.randomUUID()
    setCookie(c, "oauth_state", state, {
      httpOnly: true,
      secure,
      sameSite: "Lax",
      path: "/",
      maxAge: 600,
    })

    const discordAuthUrl = new URL("https://discord.com/api/oauth2/authorize")
    discordAuthUrl.searchParams.set("client_id", c.env.DISCORD_APPLICATION_ID)
    discordAuthUrl.searchParams.set("redirect_uri", redirectUri)
    discordAuthUrl.searchParams.set("response_type", "code")
    discordAuthUrl.searchParams.set("scope", "identify")
    discordAuthUrl.searchParams.set("state", state)

    return c.redirect(discordAuthUrl.toString(), 302)
  })

  // Web API: Discord OAuth2トークン交換
  app.post("/api/auth/discord", async (c) => {
    try {
      const { code, state } = await c.req.json<{ code: string; state?: string }>()

      if (!code) {
        return c.json({ error: "code is required" }, 400)
      }

      // stateの照合(CSRF対策)。cookieは一度で使い切る
      const expectedState = getCookie(c, "oauth_state")
      deleteCookie(c, "oauth_state", { path: "/" })
      if (!state || !expectedState || state !== expectedState) {
        return c.json({ error: "Invalid state" }, 400)
      }

      // redirect_uriは自サイトのoriginから組み立てる(クライアント指定値は信頼しない)
      const url = new URL(c.req.url)
      const redirectUri = `${url.origin}/callback`
      const secure = url.protocol === "https:"

      // Discord OAuth2トークン取得
      const tokenResponse = await fetch('https://discord.com/api/v10/oauth2/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          client_id: c.env.DISCORD_APPLICATION_ID,
          client_secret: c.env.DISCORD_CLIENT_SECRET,
          grant_type: 'authorization_code',
          code,
          redirect_uri: redirectUri,
        }),
      })

      if (!tokenResponse.ok) {
        console.error('Failed to get Discord token:', await tokenResponse.text())
        return c.json({ error: 'Failed to authenticate with Discord' }, 401)
      }

      const tokenData = await tokenResponse.json() as { access_token: string }

      // Discordユーザー情報取得
      const { response, data: user} = await getClient(tokenData.access_token, {tokenType: "Bearer"}).GET('/users/@me')

      if (!response.ok) {
        console.error('Failed to get Discord user:', user)
        return c.json({ error: 'Failed to get user information' }, 401)
      } else if(!c.env.LOGIN_ALLOW_USER.split(',').includes(user!.id)) {
        return c.json({ error: 'User not allowed to login' }, 403)
      }

      // JWT生成
      const token = await sign(
        {
          user_id: user!.id,
          exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7, // 7日間有効
        },
        c.env.JWT_SECRET
      )

      // HttpOnly Cookieとして設定
      setCookie(c, "nexus_token", token, {
        httpOnly: true,
        secure,
        sameSite: "Strict",
        path: "/",
        maxAge: 604800,
      })

      return c.json({
        user: {
          id: user!.id,
          username: user!.username,
          discriminator: user!.discriminator,
          avatar: user!.avatar,
        },
      }, 200)
    } catch (err) {
      console.error('Auth error:', err)
      return c.json({ error: 'Internal server error' }, 500)
    }
  })

  // Web API: 現在のユーザー情報取得
  app.get("/api/auth/me", requireAuth, async (c) => {
      return c.json({
        user: {
          // requireAuthが必ず設定する
          id: c.var.user!.user_id,
        },
      }, 200)
  })

  // Web API: ログアウト
  app.post("/api/auth/logout", async (c) => {
    // Cookieを削除
    const secure = new URL(c.req.url).protocol === "https:"
    deleteCookie(c, "nexus_token", { path: "/", secure, sameSite: "Strict" })
    return c.json({}, 200)
  })
}
