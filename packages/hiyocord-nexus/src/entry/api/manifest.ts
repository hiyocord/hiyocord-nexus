import { Hono } from "hono"
import { HonoEnv } from "../../types"
import type { ManifestAnyVersion } from '@hiyocord/hiyocord-nexus-types'
import { createApplicationContext } from "../../application-context"
import { ManifestConflictError, ManifestDeleteService, ManifestEnableService, ManifestRegisterService } from "../../usecase/manifest"
import { ManifestStore } from "../../infrastructure/manifest"
import { ServiceStateStore } from "../../infrastructure/service-state"
import { UpdaterRequestStore } from "../../infrastructure/updater-request"
import { requireAuth } from "../../middlewares/auth"
import { z } from 'zod'
import { sValidator } from "@hono/standard-validator"

const manifestSchema = z.object({
  id: z.string(),
  name: z.string(),
  version: z.string(),
  service_version: z.string().exactOptional(),
  description: z.string().exactOptional(),
  base_url: z.string(),
  application_commands: z.object({
    global: z.any(),
    guild: z.any(),
  }),
  message_component_ids: z.array(z.string()),
  modal_submit_ids: z.array(z.string()),
  permissions: z.any(),
  signature_algorithm: z.enum(["ed25519", "ecdsa-p256", "rsa-pss-2048"]),
  public_key: z.string(),
}) satisfies z.ZodType<ManifestAnyVersion>

const enabledSchema = z.object({ enabled: z.boolean() })

export default (app: Hono<HonoEnv>) => {
  // Web API: マニフェスト一覧取得
  app.get("/api/manifests", requireAuth, async (c) => {
    const ctx = createApplicationContext(c)
    const stateStore = ServiceStateStore(ctx)
    const manifests = await ManifestStore(ctx).findAll()
    return c.json(await Promise.all(
      manifests.map(async (it) => ({ ...it, enabled: await stateStore.isEnabled(it.id) }))
    ), 200)
  })

  // Web API: マニフェスト詳細取得
  app.get("/api/manifests/:id", requireAuth, async (c) => {
    const id = c.req.param("id")
    const ctx = createApplicationContext(c)
    const manifest = await ManifestStore(ctx).findById(id)
    if (!manifest) {
      return c.json({ error: "Manifest not found" }, 404)
    }
    return c.json({ ...manifest, enabled: await ServiceStateStore(ctx).isEnabled(id) }, 200)
  })

  // Web API: マニフェスト削除
  app.delete("/api/manifests/:id", requireAuth, async (c) => {
    const isDeleted = await ManifestDeleteService(createApplicationContext(c), c.req.param("id"))
    return isDeleted ? c.json({}, 200) : c.json({ error: "Manifest not found" }, 404)
  })

  // Web API: サービスの有効と無効の切り替え
  app.put("/api/manifests/:id/enabled", requireAuth, sValidator("json", enabledSchema), async (c) => {
    const { enabled } = c.req.valid("json")
    const isFound = await ManifestEnableService(createApplicationContext(c), c.req.param("id"), enabled)
    return isFound ? c.json({}, 200) : c.json({ error: "Manifest not found" }, 404)
  })

  // updater API: updaterがデプロイしたサービスの登録。サービスを登録する方法は、これだけにする
  // 本文は受け取らず、updaterがKVに書き込んだマニフェストだけを登録する
  app.post("/api/manifests/:id/register", async (c) => {
    const id = c.req.param("id")
    const ctx = createApplicationContext(c)
    const requests = UpdaterRequestStore(ctx)
    const key = `manifest:${id}:${c.req.query("sha256")}`

    const content = await requests.get(key)
    if (!content) {
      return c.json({ error: "Not allowed" }, 403)
    }
    const manifest = manifestSchema.safeParse(JSON.parse(content))
    if (!manifest.success || manifest.data.id !== id) {
      return c.json({ error: "Invalid manifest" }, 400)
    }

    try {
      await ManifestRegisterService(ctx, manifest.data)
    } catch (e) {
      if (e instanceof ManifestConflictError) {
        // 別サービスのコマンド名やcustom_idを横取りする登録は拒否する。依頼は消費して再試行ループを避ける
        await requests.remove(key)
        return c.json({ error: "Identifier conflict", conflicts: e.conflicts }, 409)
      }
      throw e
    }
    await requests.remove(key)
    return c.json({}, 200)
  })

  // updater API: 追加に失敗したサービスの登録の取り消し。登録がなければ何もしない
  app.post("/api/manifests/:id/discard", async (c) => {
    const id = c.req.param("id")
    const ctx = createApplicationContext(c)
    const requests = UpdaterRequestStore(ctx)
    const key = `discard:${id}`

    if (!await requests.get(key)) {
      return c.json({ error: "Not allowed" }, 403)
    }
    await ManifestDeleteService(ctx, id)
    await requests.remove(key)
    return c.json({}, 200)
  })
}
