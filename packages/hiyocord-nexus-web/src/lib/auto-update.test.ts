import { describe, it, expect } from 'vitest';
import { describeStatus } from './auto-update';

describe('describeStatus', () => {
  const HOUR = 60 * 60 * 1000;
  const status = { name: 'nexus', at: 0, ok: true, version: '0.2.0', reason: '最新です' };

  it('shows the version and the last check', () => {
    expect(describeStatus(status, 5 * HOUR)).toEqual({ level: 'ok', text: '正常(0.2.0、最新です、確認: 5時間前)' });
  });

  it('shows the reason of the last failure', () => {
    const { level, text } = describeStatus({ ...status, ok: false, error: '署名が正しくありません' }, 30 * HOUR);
    expect(level).toBe('warning');
    expect(text).toContain('失敗しました(1日前)');
    expect(text).toContain('署名が正しくありません');
  });

  it('asks for consent while an update is pending', () => {
    const pending = { version: '0.3.0', permissions: [{ type: 'DISCORD_BOT' as const }] };
    const { level, text } = describeStatus({ ...status, pending }, HOUR);
    expect(level).toBe('warning');
    expect(text).toContain('0.3.0への更新には');
    expect(text).toContain('現在のバージョン(0.2.0)');
  });

  it('warns when the updater has stopped, whatever the last result was', () => {
    for (const ok of [true, false]) {
      expect(describeStatus({ ...status, ok }, 72 * HOUR).text).toContain('停止しています(最後の確認: 3日前)');
    }
    expect(describeStatus(status, 71 * HOUR).level).toBe('ok');
  });
});
