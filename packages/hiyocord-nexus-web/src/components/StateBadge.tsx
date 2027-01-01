/** サービスが有効か無効か */
export function StateBadge({ enabled }: { enabled: boolean }) {
  return <span className={`badge badge-${enabled ? 'enabled' : 'disabled'}`}>{enabled ? '有効' : '無効'}</span>;
}
