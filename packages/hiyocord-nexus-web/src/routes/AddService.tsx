import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { ServicePreview } from '@hiyocord/hiyocord-nexus-types';
import { DomainInput } from '../components/DomainInput';
import { PermissionList } from '../components/PermissionList';
import { ServiceInput } from '../components/ServiceInput';
import { useFetch } from '../hooks/use-fetch';
import './AddService.css';

type State =
  | { step: 'input' }
  | { step: 'confirm'; preview: ServicePreview }
  | { step: 'installing'; preview: ServicePreview }
  | { step: 'done'; preview: ServicePreview; manifestId: string; warning?: string };

const POLL_MS = 5000;
const TIMEOUT_MS = 10 * 60 * 1000;
const FAILED = '通信に失敗しました。もう一度お試しください。';

export function AddService() {
  const [state, setState] = useState<State>({ step: 'input' });
  const [repository, setRepository] = useState('');
  const [values, setValues] = useState<Record<string, string>>({});
  const [domain, setDomain] = useState('');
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
    setDomain('');
    setState({ step: 'confirm', preview: data });
  });

  const install = (preview: ServicePreview) =>
    run(async () => {
      const hostname = domain.trim();
      const { data, error } = await client.POST('/api/services', {
        body: { repository: preview.repository, values, ...(hostname && { domain: hostname }) },
      });
      if (!data) return setError(error?.error ?? FAILED);
      setValues({});
      setState({ step: 'installing', preview });

      const query = { since: data.requested_at };
      for (const end = Date.now() + TIMEOUT_MS; Date.now() < end; ) {
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
        // 結果の取得に一時的に失敗しても、追加の処理は続いているため待機を続ける
        const { data: status } = await client
          .GET('/api/services/installs/{id}', { params: { path: { id: data.id }, query } })
          .catch(() => ({ data: undefined }));
        if (!status?.result) continue;
        const { ok, manifest_id, error, warning = '' } = status.result;
        if (ok && manifest_id) {
          // 古いupdaterは、独自ドメインの指定を無視する
          const isIgnored = hostname && !status.result.domain && !warning;
          return setState({
            step: 'done',
            preview,
            manifestId: manifest_id,
            warning: isIgnored ? 'updaterが古いため、独自ドメインを割り当てられませんでした' : warning,
          });
        }
        setState({ step: 'confirm', preview });
        return setError(`追加できませんでした: ${error ?? '理由は不明です'}`);
      }
      setState({ step: 'confirm', preview });
      setError('10分以内に完了しませんでした。サービス一覧に表示されているか確認してください。');
    });

  return (
    <div className="add-service">
      <h2>サービスを追加</h2>
      {error && <p className="add-service-error" role="alert">{error}</p>}

      {state.step === 'input' && (
        <form onSubmit={check}>
          <label htmlFor="repository">GitHubリポジトリのURL</label>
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
            ⚠️ サービスでは開発者が作成したコードが実行され、更新も自動で適用されます。ただし、権限が増える更新は、管理画面で同意するまで適用されません。hiyocordは内容を審査していません。開発者を信頼できる場合にのみ追加してください。
          </p>
          {state.preview.inputs.map((input) => (
            <ServiceInput
              key={input.name}
              input={input}
              value={values[input.name] ?? ''}
              onChange={(value) => setValues({ ...values, [input.name]: value })}
            />
          ))}
          <DomainInput value={domain} onChange={setDomain} canBeEmpty />
          <div className="add-service-actions">
            <button disabled={busy}>追加する</button>
            <button type="button" className="add-service-secondary" disabled={busy} onClick={() => { setError(''); setState({ step: 'input' }); }}>
              戻る
            </button>
          </div>
        </form>
      )}

      {state.step === 'installing' && (
        <p role="status">「{state.preview.name}」を追加しています。数分かかることがあります。この画面を閉じても、処理は継続されます。</p>
      )}

      {state.step === 'done' && (
        <>
          <p role="status">「{state.preview.name}」を追加しました。</p>
          {state.warning && (
            <p className="add-service-warning" role="alert">⚠️ {state.warning}。サービスの画面で、もう一度設定できます。</p>
          )}
          <Link className="add-service-link" to={`/manifests/${state.manifestId}`}>サービスの詳細を見る</Link>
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
        <PermissionList permissions={permissions} />
      </dd>
    </dl>
  );
}
