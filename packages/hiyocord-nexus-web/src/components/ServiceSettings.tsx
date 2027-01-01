import { type FormEvent, useEffect, useRef, useState } from 'react';
import { useFetch } from '../hooks/use-fetch';
import type { PendingUpdate } from '../lib/auto-update';
import { type ServiceSetting, toValues } from '../lib/service-settings';
import { PermissionList } from './PermissionList';
import { ServiceInput } from './ServiceInput';
import './ServiceSettings.css';

interface Props {
  /** サービスのWorkerの名前 */
  name: string;
  /** 入力を待っている更新。設定を保存した後に再開する */
  pending?: PendingUpdate;
  /** 更新中は、設定を変更できない */
  isUpdating: boolean;
  /** 設定を保存し、更新が始まったときに、依頼した日時を伝える */
  onUpdateStarted: (requestedAt: number) => void;
}

const POLL_MS = 5000;
const TIMEOUT_MS = 10 * 60 * 1000;
const FAILED = '通信に失敗しました。もう一度お試しください。';

/** サービスを追加した後に、利用者が入力する値を変更する。設定済みの値は取得できないので、設定済みかどうかだけを表示する */
export function ServiceSettings({ name, pending, isUpdating, onUpdateStarted }: Props) {
  const [inputs, setInputs] = useState<ServiceSetting[]>();
  const [values, setValues] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const isMounted = useRef(true);
  const client = useFetch();
  const params = { path: { name } };

  const load = async () => {
    const { data, error } = await client
      .GET('/api/services/{name}/settings', { params })
      .catch(() => ({ data: undefined, error: undefined }));
    if (!isMounted.current) return;
    if (data) setInputs(data.inputs);
    else setError(error?.error ?? '設定を取得できませんでした。');
  };

  useEffect(() => {
    isMounted.current = true;
    load();
    return () => {
      isMounted.current = false;
    };
  }, []);

  const waitForResult = async (since: number) => {
    for (const end = Date.now() + TIMEOUT_MS; Date.now() < end && isMounted.current; ) {
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      // 結果の取得に一時的に失敗しても、処理は続いているため待機を続ける
      const { data } = await client
        .GET('/api/services/{name}/settings/result', { params: { ...params, query: { since } } })
        .catch(() => ({ data: undefined }));
      if (data?.result) return data.result;
    }
    return { ok: false, error: '10分以内に完了しませんでした。しばらくしてから、この画面を開き直して確認してください。' };
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setIsSaving(true);
    setMessage('');
    setError('');
    const { data, error } = await client
      .POST('/api/services/{name}/settings', {
        params,
        body: { values: toValues(values), ...(pending && { permissions: pending.permissions }) },
      })
      .catch(() => ({ data: undefined, error: undefined }));
    const result = data ? await waitForResult(data.requested_at) : { ok: false, error: error?.error ?? FAILED };
    if (!isMounted.current) return;
    setIsSaving(false);
    if (!result.ok) return setError(result.error ?? '設定を変更できませんでした。');
    setValues({});
    setMessage('設定を保存しました。');
    await load();
    if (data && pending) onUpdateStarted(data.requested_at);
  };

  if (inputs?.length === 0) return null;
  const needed = new Set(pending?.inputs?.map((it) => it.name));
  const isBusy = isSaving || isUpdating;
  return (
    <div className="detail-section service-settings" id="settings">
      <h3 className="section-title">設定</h3>
      {error && <p role="alert">⚠️ {error}</p>}
      {message && <p role="status">{message}</p>}
      {!inputs && !error && <p>読み込み中...</p>}
      {inputs && (
        <form onSubmit={save} autoComplete="off">
          <p>設定済みの値は表示できません。変更しない項目は、空のままにしてください。</p>
          {inputs.map((input) => (
            <ServiceInput
              key={input.name}
              input={input}
              state={input.configured ? '設定済み' : '未設定'}
              canBeEmpty={input.configured || !needed.has(input.name)}
              value={values[input.name] ?? ''}
              onChange={(value) => setValues({ ...values, [input.name]: value })}
            />
          ))}
          {pending && pending.permissions.length > 0 && (
            <>
              <p>{pending.version}への更新で追加される権限</p>
              <PermissionList permissions={pending.permissions} />
            </>
          )}
          {isSaving && <p role="status">動作を確認してから切り替えています。数分かかることがあります。この画面を閉じても、処理は継続されます。</p>}
          <button disabled={isBusy || Object.keys(toValues(values)).length === 0}>
            {isSaving ? '保存しています…' : pending ? `${pending.permissions.length ? '同意して' : ''}保存し、${pending.version}に更新する` : '保存する'}
          </button>
        </form>
      )}
    </div>
  );
}
