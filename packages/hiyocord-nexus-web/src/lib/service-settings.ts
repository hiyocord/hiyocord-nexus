import type { ServicePreview } from '@hiyocord/hiyocord-nexus-types';

export type ServiceSetting = ServicePreview['inputs'][number] & { configured: boolean };

/** 空の項目は変更しない */
export const toValues = (values: Record<string, string>) =>
  Object.fromEntries(Object.entries(values).filter(([, value]) => value !== ''));
