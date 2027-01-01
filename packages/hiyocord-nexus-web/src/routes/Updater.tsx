import { AutoUpdate } from '../components/AutoUpdate';
import './Manifests.css';

export function Updater() {
  return (
    <div>
      <div className="page-header">
        <h2>アップデーター</h2>
        <p className="page-description">nexusとサービスの自動更新の状態。1日1回、新しいバージョンを確認して更新します</p>
      </div>
      <AutoUpdate />
    </div>
  );
}
