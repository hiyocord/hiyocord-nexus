import type { ServicePreview } from '@hiyocord/hiyocord-nexus-types';
import { z } from 'zod';

/** サービスのリポジトリに置く、取得元の説明 */
const DESCRIPTOR = 'hiyocord-service.json';

const descriptorSchema = z.object({
  schema_version: z.literal(1),
  id: z.string().regex(/^[a-z0-9]([a-z0-9-]{0,28}[a-z0-9])?$/),
  // 配布中の版を示すReleaseのタグ
  channel: z.string().regex(/^[\w.@-]+$/),
  // 成果物の署名を確かめる公開鍵
  public_key: z.string().regex(/^[A-Za-z0-9+/]+=*$/),
});

const permissionSchema = z.union([
  z.object({ type: z.literal('DISCORD_BOT') }),
  z.object({ type: z.literal('DISCORD_API_SCOPE'), scopes: z.record(z.string(), z.array(z.string())) }),
]);

const releaseSchema = z.object({
  id: z.string(),
  version: z.string(),
  inputs: z
    .array(
      z.object({
        name: z.string().regex(/^[A-Z][A-Z0-9_]*$/),
        label: z.string(),
        help: z.string().default(''),
        secret: z.boolean().default(false),
        required: z.boolean().default(true),
      })
    )
    .default([]),
  manifest: z.object({
    name: z.string(),
    description: z.string().default(''),
    permissions: z.array(permissionSchema),
  }),
});

export type ServiceSource = { id: string; base: string; channel: string; publicKey: string };

/** 利用者に見せる失敗の理由 */
export class ServiceSourceError extends Error {}

const getJson = async (url: string): Promise<unknown> => {
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new ServiceSourceError(`${url} を取得できません (${res.status})`);
  return res.json().catch(() => {
    throw new ServiceSourceError(`${url} がJSONではありません`);
  });
};

/**
 * GitHubのリポジトリから、サービスの取得元と内容を調べる。
 * ここで見るのは利用者への説明のためで、署名は配置するupdaterが確かめる
 */
export const findService = async (repository: string): Promise<{ source: ServiceSource; preview: ServicePreview }> => {
  const match = /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/.exec(repository.trim());
  if (!match) throw new ServiceSourceError('GitHubのリポジトリのURLを入力してください');
  const path = `${match[1]}/${match[2]}`;

  const descriptor = descriptorSchema.safeParse(await getJson(`https://raw.githubusercontent.com/${path}/HEAD/${DESCRIPTOR}`));
  if (!descriptor.success) throw new ServiceSourceError(`${DESCRIPTOR} の内容が正しくありません`);
  const { id, channel, public_key: publicKey } = descriptor.data;

  const base = `https://github.com/${path}/releases/download`;
  const release = releaseSchema.safeParse(await getJson(`${base}/${channel}/release.json`));
  if (!release.success || release.data.id !== id) throw new ServiceSourceError('配布されている release.json の内容が正しくありません');
  const { version, inputs, manifest } = release.data;

  return {
    source: { id, base, channel, publicKey },
    preview: { id, repository: `https://github.com/${path}`, version, public_key: publicKey, inputs, ...manifest },
  };
};
