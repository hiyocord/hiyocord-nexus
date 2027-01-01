import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useFetch } from '../hooks/use-fetch';
import { needsAttention } from '../lib/auto-update';
import './AutoUpdate.css';

/** 同意が必要な更新や、更新の失敗がある場合にだけ、アップデーター画面に案内する */
export function AutoUpdateNotice() {
  const [isVisible, setIsVisible] = useState(false);
  const client = useFetch();

  useEffect(() => {
    client
      .GET('/api/auto-update')
      .then(({ data }) => setIsVisible(needsAttention(data ?? [], Date.now())))
      .catch(console.error);
  }, []);

  if (!isVisible) return null;
  return (
    <Link to="/updater" className="auto-update-notice">
      ⚠️ 自動更新に、確認が必要な項目があります。アップデーター画面で確認してください。
    </Link>
  );
}
