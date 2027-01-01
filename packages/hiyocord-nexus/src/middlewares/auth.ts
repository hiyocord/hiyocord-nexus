import { verify } from "hono/jwt"
import { getCookie } from "hono/cookie"
import { HonoEnv } from "../types"
import { createMiddleware } from "hono/factory"

export const requireAuth = createMiddleware<HonoEnv>(async (c, next) => {
  const token = getCookie(c, 'nexus_token')

  if (!token) {
    return c.json({ error: 'Unauthorized' }, 401)
  }

  try {
    const payload = await verify(token, c.env.JWT_SECRET, "HS256") as { user_id: string; exp: number }
    // 許可ユーザーから外れた利用者の既存トークンを即時失効させる(発行済みJWTの最長7日間の有効化を防ぐ)。
    // LOGIN_ALLOW_USERが設定されているときだけ照合する(ログイン発行時と同じ条件)
    const allowList = c.env.LOGIN_ALLOW_USER
    if (allowList && !allowList.split(',').includes(payload.user_id)) {
      return c.json({ error: 'Unauthorized' }, 401)
    }
    c.set('user', payload)
    return await next()
  } catch (err) {
    console.error('JWT verification error:', err)
    return c.json({ error: 'Invalid token' }, 401)
  }
})
