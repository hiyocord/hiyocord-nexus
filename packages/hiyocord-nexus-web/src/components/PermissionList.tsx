import type { ServicePreview } from '@hiyocord/hiyocord-nexus-types';

export function PermissionList({ permissions }: Pick<ServicePreview, 'permissions'>) {
  if (permissions.length === 0) return <>なし</>;
  return (
    <ul>
      {permissions.map((it, i) =>
        it.type === 'DISCORD_BOT' ? (
          <li key={i}><strong>Botが実行できるすべての操作</strong></li>
        ) : (
          Object.entries(it.scopes).map(([path, methods]) => <li key={`${i}${path}`}><code>{methods.join(', ')} {path}</code></li>)
        )
      )}
    </ul>
  );
}
