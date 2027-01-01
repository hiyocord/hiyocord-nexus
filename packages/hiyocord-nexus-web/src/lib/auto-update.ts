export interface AutoUpdateStatus {
  name: string;
  /** 最後に実行が完了した日時(ミリ秒) */
  at: number;
  ok: boolean;
  version?: string;
  reason?: string;
  error?: string;
}

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
// 定期実行は1日1回。1回の遅れや失敗では警告しない
const STOPPED_AFTER = 3 * DAY;

export function describeStatus({ at, ok, version, reason, error }: AutoUpdateStatus, now: number) {
  const elapsed = Math.max(0, now - at);
  const ago = elapsed < HOUR ? '1時間以内' : elapsed < DAY ? `${Math.floor(elapsed / HOUR)}時間前` : `${Math.floor(elapsed / DAY)}日前`;
  if (elapsed >= STOPPED_AFTER) {
    return { level: 'warning', text: `自動更新が停止しています(最後の確認: ${ago})。installerの「自動更新を復旧する」を実行してください。` };
  }
  if (!ok) {
    return { level: 'warning', text: `前回の更新に失敗しました(${ago})。次回の定期実行時に再試行します。${error ?? ''}` };
  }
  return { level: 'ok', text: `正常(${[version, reason, `確認: ${ago}`].filter(Boolean).join('、')})` };
}
