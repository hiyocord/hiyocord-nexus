import { useEffect, useRef, useState } from 'react';
import { useFetch } from '../hooks/use-fetch';
import { type AutoUpdateStatus, describeLog, describeStatus, type UpdateLog } from '../lib/auto-update';
import { Consent } from './AutoUpdate';
import { ServiceDomains } from './ServiceDomains';
import { ServiceSettings } from './ServiceSettings';
import './AutoUpdate.css';

interface Props {
  /** サービスのWorkerの名前 */
  name: string;
  /** 最初に結果を取得したときに、記録されているバージョンを伝える */
  onLoaded: (version: string) => void;
  /** この画面で更新が完了したときに、動作しているバージョンを伝える */
  onUpdated: (version: string) => void;
}

type Progress = 'idle' | 'updating' | 'timeout';

const POLL_MS = 5000;
const TIMEOUT_MS = 10 * 60 * 1000;
const FAILED = '更新を開始できませんでした。もう一度お試しください。';

/** サービスの最新の更新結果、設定、履歴を表示し、定期実行を待たずに更新する */
export function ServiceUpdates({ name, onLoaded, onUpdated }: Props) {
  const [status, setStatus] = useState<AutoUpdateStatus | null>(null);
  const [logs, setLogs] = useState<UpdateLog[]>();
  const [progress, setProgress] = useState<Progress>('idle');
  const [error, setError] = useState('');
  const isMounted = useRef(true);
  const client = useFetch();

  /** @returns 最新の結果。取得できなければundefined */
  const load = async () => {
    const { data } = await client
      .GET('/api/services/{name}/updates', { params: { path: { name } } })
      .catch(() => ({ data: undefined }));
    if (!data || !isMounted.current) return undefined;
    setStatus(data.status);
    setLogs(data.logs);
    return data.status;
  };

  useEffect(() => {
    isMounted.current = true;
    load().then((it) => it?.version && onLoaded(it.version));
    return () => {
      isMounted.current = false;
    };
  }, []);

  const update = async () => {
    setError('');
    setProgress('updating');
    const { data, error } = await client
      .POST('/api/services/{name}/update', { params: { path: { name } } })
      .catch(() => ({ data: undefined, error: undefined }));
    if (!data) {
      setProgress('idle');
      return setError(error?.error ?? FAILED);
    }
    await waitForUpdate(data.requested_at);
  };

  const waitForUpdate = async (requestedAt: number) => {
    setError('');
    setProgress('updating');
    for (const end = Date.now() + TIMEOUT_MS; Date.now() < end && isMounted.current; ) {
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      const latest = await load();
      if (latest && latest.at >= requestedAt) {
        if (latest.version) onUpdated(latest.version);
        return setProgress('idle');
      }
    }
    setProgress('timeout');
  };

  const { level, text } = status ? describeStatus(status, Date.now()) : { level: 'ok', text: '更新の結果はまだありません' };
  const pending = status?.pending;
  return (
    <>
      <div className="detail-section auto-update">
        <h3 className="section-title">更新</h3>
        {progress === 'updating' ? (
          <p role="status">新しいバージョンを確認し、更新しています。数分かかることがあります。この画面を閉じても、処理は継続されます。</p>
        ) : (
          <p>{level === 'warning' && '⚠️ '}{text}</p>
        )}
        {progress === 'timeout' && <p role="alert">10分以内に完了しませんでした。しばらくしてから、この画面を開き直して確認してください。</p>}
        {error && <p role="alert">{error}</p>}
        {progress !== 'updating' && pending && (
          pending.inputs?.length ? <p>下の「設定」で入力すると、更新を再開します。</p> : <Consent name={name} pending={pending} />
        )}
        <p>
          <button className="auto-update-button" disabled={progress === 'updating'} onClick={update}>
            {progress === 'updating' ? '更新しています…' : '今すぐ更新する'}
          </button>
        </p>

        <h4 className="subsection-title update-logs-title">更新ログ(直近の20件、90日間)</h4>
        {logs?.length ? (
          <ul className="update-logs">
            {logs.map((log) => (
              <li key={log.at}>
                <time dateTime={new Date(log.at).toISOString()}>{new Date(log.at).toLocaleString('ja-JP')}</time>
                {!log.ok && '⚠️ '}{describeLog(log)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty-text">{logs ? '更新ログはありません' : '読み込み中...'}</p>
        )}
      </div>
      <ServiceSettings
        name={name}
        pending={pending?.inputs?.length ? pending : undefined}
        isUpdating={progress === 'updating'}
        onUpdateStarted={waitForUpdate}
      />
      <ServiceDomains name={name} />
    </>
  );
}
