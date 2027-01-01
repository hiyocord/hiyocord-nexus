import { useEffect, useState } from 'react';
import { useFetch } from '../hooks/use-fetch';
import { type AutoUpdateStatus, describeStatus } from '../lib/auto-update';
import './AutoUpdate.css';

/** managerで配置していないnexusにはupdaterがないので、何も表示しない */
export function AutoUpdate() {
  const [statuses, setStatuses] = useState<AutoUpdateStatus[]>([]);
  const client = useFetch();

  useEffect(() => {
    client
      .GET('/api/auto-update')
      .then(({ data }) => setStatuses(data ?? []))
      .catch(console.error);
  }, []);

  if (!statuses.length) return null;
  return (
    <section className="auto-update">
      <h3>自動更新</h3>
      <dl>
        {statuses.map((status) => {
          const { level, text } = describeStatus(status, Date.now());
          return (
            <div key={status.name} className={`auto-update-item auto-update-${level}`}>
              <dt>{status.name}</dt>
              <dd>{level === 'warning' && '⚠️ '}{text}</dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}
