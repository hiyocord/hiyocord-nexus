import type { ServicePreview } from '@hiyocord/hiyocord-nexus-types';

/** 権限か必須の入力が増えるため、利用者の同意か入力を待っている更新 */
export interface PendingUpdate {
  version: string;
  permissions: ServicePreview['permissions'];
  /** 入力が必要な値 */
  inputs?: { name: string; label: string }[];
}

export interface AutoUpdateStatus {
  name: string;
  /** 最後に実行が完了した日時(ミリ秒) */
  at: number;
  ok: boolean;
  version?: string;
  reason?: string;
  error?: string;
  pending?: PendingUpdate;
}

/** サービスの更新の履歴 */
export interface UpdateLog {
  at: number;
  ok: boolean;
  from?: string;
  to?: string;
  error?: string;
}

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
// 定期実行は1日1回。1回の遅れや失敗では警告しない
const STOPPED_AFTER = 3 * DAY;

export function describeStatus({ at, ok, version, reason, error, pending }: AutoUpdateStatus, now: number) {
  const elapsed = Math.max(0, now - at);
  const ago = elapsed < HOUR ? '1時間以内' : elapsed < DAY ? `${Math.floor(elapsed / HOUR)}時間前` : `${Math.floor(elapsed / DAY)}日前`;
  if (elapsed >= STOPPED_AFTER) {
    return { level: 'warning', text: `自動更新が停止しています(最後の確認: ${ago})。installerの「自動更新を復旧する」を実行してください。` };
  }
  if (!ok) {
    return { level: 'warning', text: `前回の更新に失敗しました(${ago})。次回の定期実行時に再試行します。${error ?? ''}` };
  }
  if (pending) {
    const inputs = pending.inputs?.map((it) => it.label) ?? [];
    const needs = [pending.permissions.length > 0 && '権限の追加への同意', inputs.length > 0 && `入力(${inputs.join('、')})`];
    return { level: 'warning', text: `${pending.version}への更新には、${needs.filter(Boolean).join('と')}が必要です。それまでは、現在のバージョン(${version})で動作します。` };
  }
  return { level: 'ok', text: `正常(${[version, reason, `確認: ${ago}`].filter(Boolean).join('、')})` };
}

/** 利用者の確認や操作が必要な結果があるか */
export const needsAttention = (statuses: AutoUpdateStatus[], now: number) =>
  statuses.some((it) => describeStatus(it, now).level === 'warning');

/** 更新前後のバージョンは、更新を開始する前に失敗した場合は記録されない */
export function describeLog({ ok, from, to, error }: UpdateLog) {
  const versions = [from, to].filter(Boolean).join(' → ');
  const result = ok ? '更新しました' : `更新に失敗しました。${error ?? ''}`;
  return versions ? `${versions}: ${result}` : result;
}
