import type { ServicePreview } from '@hiyocord/hiyocord-nexus-types';
import { z } from 'zod';

/** サービスのリポジトリに含める、取得元の定義ファイル */
const DESCRIPTOR = 'hiyocord-service.json';

const descriptorSchema = z.object({
  schema_version: z.literal(1),
  id: z.string().regex(/^[a-z0-9]([a-z0-9-]{0,28}[a-z0-9])?$/),
  // 配布中のバージョンを示すReleaseのタグ
  channel: z.string().regex(/^[\w.@-]+$/),
});

export const permissionSchema = z.union([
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
        label: z.string().optional(),
        help: z.string().default(''),
        secret: z.boolean().default(false),
        required: z.boolean().default(true),
        // サービスが作る値。利用者は、editableの場合だけ設定できる
        setup: z.boolean().default(false),
        editable: z.boolean().optional(),
      })
    )
    .default([]),
  manifest: z.object({
    name: z.string(),
    description: z.string().default(''),
    permissions: z.array(permissionSchema),
  }),
});

/** updaterに渡す取得元。repositoryは「所有者/名前」 */
export type ServiceSource = { id: string; repository: string };

/** 利用者に表示するエラー */
export class ServiceSourceError extends Error {}

const getJson = async (url: string): Promise<unknown> => {
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new ServiceSourceError(`${url} を取得できません (${res.status})`);
  return res.json().catch(() => {
    throw new ServiceSourceError(`${url} がJSONではありません`);
  });
};

/**
 * GitHubのリポジトリから、サービスの取得元と内容を取得する。
 */
export const findService = async (repository: string): Promise<{ source: ServiceSource; preview: ServicePreview }> => {
  const match = /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/.exec(repository.trim());
  if (!match) throw new ServiceSourceError('GitHubのリポジトリのURLを入力してください');
  const path = `${match[1]}/${match[2]}`;

  const descriptor = descriptorSchema.safeParse(await getJson(`https://raw.githubusercontent.com/${path}/HEAD/${DESCRIPTOR}`));
  if (!descriptor.success) throw new ServiceSourceError(`${DESCRIPTOR} の内容が正しくありません`);
  const { id, channel } = descriptor.data;

  const release = releaseSchema.safeParse(await getJson(`https://github.com/${path}/releases/download/${channel}/release.json`));
  if (!release.success || release.data.id !== id) throw new ServiceSourceError('配布されている release.json の内容が正しくありません');
  const { version, manifest } = release.data;
  const inputs = release.data.inputs
    .filter(({ setup, editable = !setup }) => editable)
    .map(({ name, label = name, help, secret, required, setup }) => ({ name, label, help, secret, required: required && !setup }));

  return {
    source: { id, repository: path },
    preview: { id, repository: `https://github.com/${path}`, version, inputs, ...manifest },
  };
};
