interface Props {
  value: string;
  onChange: (value: string) => void;
  /** 空のまま送信できるか */
  canBeEmpty?: boolean;
}

/** サービスに割り当てる独自ドメインの入力欄 */
export function DomainInput({ value, onChange, canBeEmpty = false }: Props) {
  return (
    <div>
      <label htmlFor="service-domain">独自ドメイン{canBeEmpty && '(任意)'}</label>
      <input
        id="service-domain"
        type="text"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        required={!canBeEmpty}
        placeholder="app.example.com"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <small>同じCloudflareアカウントで管理しているドメインが必要です。コマンドだけを使うサービスでは不要です。</small>
    </div>
  );
}
