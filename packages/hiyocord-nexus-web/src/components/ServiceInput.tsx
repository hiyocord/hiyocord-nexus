import type { ServicePreview } from '@hiyocord/hiyocord-nexus-types';

interface Props {
  input: ServicePreview['inputs'][number];
  value: string;
  onChange: (value: string) => void;
  /** 空のまま送信できるか。省略すると、任意の入力の場合だけ空にできる */
  canBeEmpty?: boolean;
  /** ラベルの後に表示する状態 */
  state?: string;
}

/** サービスが利用者に求める値の入力欄 */
export function ServiceInput({ input, value, onChange, canBeEmpty = !input.required, state }: Props) {
  const { name, label, help, secret, required } = input;
  return (
    <div>
      <label htmlFor={name}>
        {label}{!required && '(任意)'}{state && ` — ${state}`}
      </label>
      <input
        id={name}
        type={secret ? 'password' : 'text'}
        autoComplete={secret ? 'new-password' : 'off'}
        required={!canBeEmpty}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {help && <small>{help}</small>}
    </div>
  );
}
