import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { ServicePreview } from '@hiyocord/hiyocord-nexus-types';
import { useFetch } from '../hooks/use-fetch';
import './AddService.css';

type State =
  | { step: 'input' }
  | { step: 'confirm'; preview: ServicePreview }
  | { step: 'installing'; preview: ServicePreview }
  | { step: 'done'; preview: ServicePreview; manifestId: string };

const POLL_MS = 5000;
const TIMEOUT_MS = 10 * 60 * 1000;
const FAILED = '通信に失敗しました。もう一度お試しください。';

export function AddService() {
  const [state, setState] = useState<State>({ step: 'input' });
  const [repository, setRepository] = useState('');
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const client = useFetch();

  const run = (action: () => Promise<void>) => async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    await action().catch((e) => {
      console.error(e);
      setError(FAILED);
    });
    setBusy(false);
  };

  const check = run(async () => {
    const { data, error } = await client.GET('/api/services/preview', { params: { query: { repository } } });
    if (!data) return setError(error?.error ?? FAILED);
    setValues({});
    setState({ step: 'confirm', preview: data });
  });

  const install = (preview: ServicePreview) =>
    run(async () => {
      const { data, error } = await client.POST('/api/services', {
        body: { repository: preview.repository, public_key: preview.public_key, values },
      });
      if (!data) return setError(error?.error ?? FAILED);
      setValues({});
      setState({ step: 'installing', preview });

      const query = { since: data.requested_at };
      for (const end = Date.now() + TIMEOUT_MS; Date.now() < end; ) {
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
        // 一時的に失敗しても、追加は進んでいるので待ち続ける
        const { data: status } = await client
          .GET('/api/services/installs/{id}', { params: { path: { id: data.id }, query } })
          .catch(() => ({ data: undefined }));
        if (!status?.result) continue;
        const { ok, manifest_id, error } = status.result;
        if (ok && manifest_id) return setState({ step: 'done', preview, manifestId: manifest_id });
        setState({ step: 'confirm', preview });
        return setError(`追加できませんでした: ${error ?? '理由は不明です'}`);
      }
      setState({ step: 'confirm', preview });
      setError('10分たっても終わりませんでした。サービス一覧に出ているか確認してください。');
    });

  return (
    <div className="add-service">
      <h2>サービスを追加</h2>
      {error && <p className="add-service-error" role="alert">{error}</p>}

      {state.step === 'input' && (
        <form onSubmit={check}>
          <label htmlFor="repository">GitHubのリポジトリ</label>
          <input
            id="repository"
            type="url"
            required
            placeholder="https://github.com/owner/repository"
            value={repository}
            onChange={(e) => setRepository(e.target.value)}
          />
          <small>hiyocord向けに配布されているサービスのURLを入力してください。</small>
          <button disabled={busy}>{busy ? '確認しています…' : '内容を確認する'}</button>
        </form>
      )}

      {state.step === 'confirm' && (
        <form onSubmit={install(state.preview)} autoComplete="off">
          <Summary preview={state.preview} />
          <p className="add-service-warning">
            ⚠️ サービスは開発者のコードで動き、更新も自動で入ります。hiyocordは内容を審査していません。開発者を信頼できる場合だけ追加してください。
          </p>
          {state.preview.inputs.map(({ name, label, help, secret, required }) => (
            <div key={name}>
              <label htmlFor={name}>{label}{!required && '(任意)'}</label>
              <input
                id={name}
                type={secret ? 'password' : 'text'}
                required={required}
                value={values[name] ?? ''}
                onChange={(e) => setValues({ ...values, [name]: e.target.value })}
              />
              {help && <small>{help}</small>}
            </div>
          ))}
          <div className="add-service-actions">
            <button disabled={busy}>追加する</button>
            <button type="button" className="add-service-secondary" disabled={busy} onClick={() => { setError(''); setState({ step: 'input' }); }}>
              戻る
            </button>
          </div>
        </form>
      )}

      {state.step === 'installing' && (
        <p role="status">「{state.preview.name}」を追加しています。数分かかることがあります。この画面を閉じても、追加は続きます。</p>
      )}

      {state.step === 'done' && (
        <>
          <p role="status">「{state.preview.name}」を追加しました。内容を確かめて承認すると、使えるようになります。</p>
          <Link className="add-service-link" to={`/manifests/${state.manifestId}`}>承認する</Link>
        </>
      )}
    </div>
  );
}

function Summary({ preview: { name, description, repository, version, permissions } }: { preview: ServicePreview }) {
  return (
    <dl>
      <dt>名前</dt>
      <dd>{name}({version})</dd>
      {description && (
        <>
          <dt>説明</dt>
          <dd>{description}</dd>
        </>
      )}
      <dt>開発者のリポジトリ</dt>
      <dd><a href={repository} target="_blank" rel="noreferrer">{repository}</a></dd>
      <dt>要求する権限</dt>
      <dd>
        {permissions.length === 0 && 'なし'}
        <ul>
          {permissions.map((it, i) =>
            it.type === 'DISCORD_BOT' ? (
              <li key={i}><strong>Botができるすべての操作</strong></li>
            ) : (
              Object.entries(it.scopes).map(([path, methods]) => <li key={`${i}${path}`}><code>{methods.join(', ')} {path}</code></li>)
            )
          )}
        </ul>
      </dd>
    </dl>
  );
}
