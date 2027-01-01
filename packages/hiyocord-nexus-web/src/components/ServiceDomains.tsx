import { type FormEvent, useEffect, useState } from 'react';
import { useFetch } from '../hooks/use-fetch';
import { DomainInput } from './DomainInput';
import './ServiceSettings.css';

interface Props {
  /** サービスのWorkerの名前 */
  name: string;
}

const FAILED = '通信に失敗しました。もう一度お試しください。';
const NO_RESPONSE = { data: undefined, error: undefined };

/** サービスに割り当てた独自ドメインを表示し、追加または解除する */
export function ServiceDomains({ name }: Props) {
  const [domains, setDomains] = useState<string[]>();
  const [hostname, setHostname] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const client = useFetch();
  const path = { name };

  const load = async () => {
    const { data, error } = await client.GET('/api/services/{name}/domains', { params: { path } }).catch(() => NO_RESPONSE);
    if (data) setDomains(data.domains);
    else setError(error?.error ?? '独自ドメインを取得できませんでした。');
  };

  useEffect(() => {
    load();
  }, []);

  const change = async (request: () => Promise<{ data?: unknown; error?: { error: string } }>, done: string) => {
    setIsBusy(true);
    setMessage('');
    setError('');
    const { data, error } = await request().catch(() => NO_RESPONSE);
    if (data) {
      setMessage(done);
      await load();
    } else {
      setError(error?.error ?? FAILED);
    }
    setIsBusy(false);
    return Boolean(data);
  };

  const add = async (event: FormEvent) => {
    event.preventDefault();
    const isAdded = await change(
      () => client.POST('/api/services/{name}/domains', { params: { path }, body: { hostname } }),
      '独自ドメインを割り当てました。証明書が発行されるまで、数分間つながらないことがあります。'
    );
    if (isAdded) setHostname('');
  };

  const remove = async (target: string) => {
    if (!window.confirm(`${target} の割り当てを解除しますか? このURLではサービスを使えなくなります。`)) return;
    await change(
      () => client.DELETE('/api/services/{name}/domains/{hostname}', { params: { path: { ...path, hostname: target } } }),
      '独自ドメインの割り当てを解除しました。'
    );
  };

  return (
    <div className="detail-section service-settings">
      <h3 className="section-title">独自ドメイン</h3>
      {error && <p role="alert">⚠️ {error}</p>}
      {message && <p role="status">{message}</p>}
      {!domains && !error && <p>読み込み中...</p>}
      {domains && (
        <>
          {domains.length === 0 && <p className="empty-text">割り当てた独自ドメインはありません</p>}
          <ul className="service-domains">
            {domains.map((it) => (
              <li key={it}>
                <a href={`https://${it}`} target="_blank" rel="noreferrer">{it}</a>
                <button type="button" disabled={isBusy} aria-label={`${it}を解除する`} onClick={() => remove(it)}>解除する</button>
              </li>
            ))}
          </ul>
          <form onSubmit={add} autoComplete="off">
            <DomainInput value={hostname} onChange={setHostname} />
            <button disabled={isBusy || !hostname.trim()}>{isBusy ? '変更しています…' : '割り当てる'}</button>
          </form>
        </>
      )}
    </div>
  );
}
