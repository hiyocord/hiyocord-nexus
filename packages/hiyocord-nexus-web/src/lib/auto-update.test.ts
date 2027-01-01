import { describe, it, expect } from 'vitest';
import { describeLog, describeStatus, needsAttention } from './auto-update';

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

  it('asks for the inputs an update needs', () => {
    const pending = { version: '0.3.0', permissions: [], inputs: [{ name: 'API_KEY', label: 'APIキー' }] };
    const { level, text } = describeStatus({ ...status, pending }, HOUR);
    expect(level).toBe('warning');
    expect(text).toContain('入力(APIキー)が必要です');
    expect(text).not.toContain('同意');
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

describe('needsAttention', () => {
  const status = { name: 'nexus', at: 0, ok: true, version: '0.2.0' };

  it('is true only when a worker has a problem or waits for consent', () => {
    expect(needsAttention([], 0)).toBe(false);
    expect(needsAttention([status], 0)).toBe(false);
    expect(needsAttention([status, { ...status, ok: false }], 0)).toBe(true);
    expect(needsAttention([{ ...status, pending: { version: '0.3.0', permissions: [] } }], 0)).toBe(true);
  });
});

describe('describeLog', () => {
  it('shows the versions and the result', () => {
    expect(describeLog({ at: 0, ok: true, from: '0.1.0', to: '0.2.0' })).toBe('0.1.0 → 0.2.0: 更新しました');
    expect(describeLog({ at: 0, ok: false, from: '0.1.0', to: '0.2.0', error: '503' })).toBe('0.1.0 → 0.2.0: 更新に失敗しました。503');
  });

  it('omits unknown versions', () => {
    expect(describeLog({ at: 0, ok: false, error: '取得できません' })).toBe('更新に失敗しました。取得できません');
    expect(describeLog({ at: 0, ok: true, to: '0.2.0' })).toBe('0.2.0: 更新しました');
  });
});
