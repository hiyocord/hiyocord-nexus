import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useFetch } from '../hooks/use-fetch';
import { type AutoUpdateStatus, describeStatus, type PendingUpdate } from '../lib/auto-update';
import { PermissionList } from './PermissionList';
import './AutoUpdate.css';

/** nexus、updater、サービスの、最新の更新結果 */
export function AutoUpdate() {
  const [statuses, setStatuses] = useState<AutoUpdateStatus[]>();
  const [isFailed, setIsFailed] = useState(false);
  const client = useFetch();

  useEffect(() => {
    client
      .GET('/api/auto-update')
      .then(({ data }) => (data ? setStatuses(data) : setIsFailed(true)))
      .catch((e) => {
        console.error(e);
        setIsFailed(true);
      });
  }, []);

  if (isFailed) return <p role="alert">自動更新の状態を取得できませんでした。</p>;
  if (!statuses) return <p>読み込み中...</p>;
  if (!statuses.length) return <p>更新の結果はまだありません。updaterをデプロイすると、最初の定期実行の後に表示されます。</p>;
  return (
    <section className="auto-update">
      <dl>
        {statuses.map((status) => {
          const { level, text } = describeStatus(status, Date.now());
          return (
            <div key={status.name} className={`auto-update-item auto-update-${level}`}>
              <dt>{status.name}</dt>
              <dd>{level === 'warning' && '⚠️ '}{text}</dd>
              {status.pending && (
                <dd>
                  {status.pending.inputs?.length ? (
                    <Link to={`/manifests/${status.name}`}>サービスの画面で入力する</Link>
                  ) : (
                    <Consent name={status.name} pending={status.pending} />
                  )}
                </dd>
              )}
            </div>
          );
        })}
      </dl>
    </section>
  );
}

type Progress = 'waiting' | 'sending' | 'started' | 'failed';

/** 増える権限を表示し、同意したら更新を開始する */
export function Consent({ name, pending: { version, permissions } }: { name: string; pending: PendingUpdate }) {
  const [progress, setProgress] = useState<Progress>('waiting');
  const client = useFetch();

  const consent = async () => {
    setProgress('sending');
    const isStarted = await client
      .POST('/api/services/{name}/consent', { params: { path: { name } }, body: { permissions } })
      .then(({ error }) => !error, () => false);
    setProgress(isStarted ? 'started' : 'failed');
  };

  if (progress === 'started') {
    return <p role="status">{version}への更新を開始しました。数分後に、この画面を開き直して結果を確認してください。</p>;
  }
  return (
    <>
      <p>追加される権限</p>
      <PermissionList permissions={permissions} />
      {progress === 'failed' && <p role="alert">更新を開始できませんでした。もう一度お試しください。</p>}
      <button className="auto-update-button" disabled={progress === 'sending'} onClick={consent}>
        同意して{version}に更新する
      </button>
    </>
  );
}
