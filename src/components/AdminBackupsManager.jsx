import { useEffect, useState } from 'react';
import { apiRequest } from '../api.js';

export default function AdminBackupsManager() {
  const [siteDir, setSiteDir] = useState('');
  const [dbDir, setDbDir] = useState('');
  const [siteFiles, setSiteFiles] = useState([]);
  const [dbFiles, setDbFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creatingScope, setCreatingScope] = useState(''); // '' | 'site' | 'db'
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadBackups = async () => {
    setLoading(true);
    setError('');
    try {
      const { response, data } = await apiRequest('/admin/backups');
      if (!response.ok) throw new Error(data.message || 'Не удалось загрузить список бэкапов.');
      setSiteDir(data.siteDirectory || 'backups/site');
      setDbDir(data.dbDirectory || 'backups/db');
      setSiteFiles(Array.isArray(data.siteFiles) ? data.siteFiles : []);
      setDbFiles(Array.isArray(data.dbFiles) ? data.dbFiles : []);
    } catch (cause) {
      setError(cause.message || 'API недоступен.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadBackups(); }, []);

  const createBackup = async (scope) => {
    setCreatingScope(scope);
    setError('');
    setNotice('');
    try {
      const { response, data } = await apiRequest('/admin/backups', {
        method: 'POST',
        body: JSON.stringify({ scope }),
      });
      if (!response.ok) throw new Error(data.message || 'Не удалось создать резервную копию.');
      setNotice(data.message || 'Архив резервной копии создан.');
      await loadBackups();
    } catch (cause) {
      setError(cause.message);
    } finally {
      setCreatingScope('');
    }
  };

  const downloadBackup = async (file) => {
    setError('');
    try {
      const scope = file.scope || 'legacy';
      const urlPath = `/admin/backups/${encodeURIComponent(scope)}/${encodeURIComponent(file.filename)}`;
      const res = await fetch(urlPath, {
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Не удалось скачать файл резервной копии.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (cause) {
      setError(cause.message);
    }
  };

  return (
    <section className="lf-stack" style={{ gap: '28px' }}>
      {error && <p className="lf-alert lf-alert--error" role="alert">{error}</p>}
      {notice && <p className="lf-alert lf-alert--success" role="status">{notice}</p>}

      {/* Block 1: Site Files Backup (backups/site/) */}
      <div className="lf-stack">
        <article className="lf-card lf-card--row">
          <div>
            <p className="lf-eyebrow">01 · ФАЙЛЫ САЙТА И МЕДИА</p>
            <h2 className="lf-card__title">Бэкап сайта (ZIP)</h2>
            <p className="lf-card__sub">
              Сжатый архив кода сайта и загруженных фотографий (<code>uploads/</code>).
              Папка хранения: <code>{siteDir || 'lightframe-react/backups/site'}</code>
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              className="lf-btn lf-btn--primary"
              type="button"
              disabled={Boolean(creatingScope)}
              onClick={() => createBackup('site')}
            >
              {creatingScope === 'site' ? 'Архивируем сайт…' : '+ Создать бэкап сайта (ZIP)'}
            </button>
            <button
              className="lf-btn lf-btn--outline lf-btn--sm"
              type="button"
              title="Лёгкий архив только с кодом сайта (без uploads, node_modules и mysql-local) — сохраняется в корень проекта"
              disabled={Boolean(creatingScope)}
              onClick={() => createBackup('compact')}
            >
              {creatingScope === 'compact' ? 'Собираем…' : 'Краткий ZIP-архив'}
            </button>
          </div>
        </article>

        <div className="lf-table-wrap">
          <table className="lf-table">
            <thead>
              <tr>
                <th>АРХИВ САЙТА</th>
                <th>ПАПКА</th>
                <th>РАЗМЕР</th>
                <th>ДАТА СОЗДАНИЯ</th>
                <th>ДЕЙСТВИЯ</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="5" className="lf-table__empty">Загрузка…</td></tr>
              ) : siteFiles.length === 0 ? (
                <tr><td colSpan="5" className="lf-table__empty">Бэкапов сайта пока нет. Нажмите «+ Создать бэкап сайта (ZIP)».</td></tr>
              ) : (
                siteFiles.map((file) => (
                  <tr key={`${file.folder}-${file.filename}`}>
                    <td data-label="Архив"><strong>{file.filename}</strong></td>
                    <td data-label="Папка" className="lf-muted"><code>{file.folder}/</code></td>
                    <td data-label="Размер" className="lf-muted">{formatBytes(file.size)}</td>
                    <td data-label="Дата">{new Date(file.created_at).toLocaleString('ru-RU')}</td>
                    <td data-label="Действия">
                      <button className="lf-inline-link" type="button" onClick={() => downloadBackup(file)}>
                        ↓ Скачать ZIP
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Block 2: Database Backup (backups/db/) */}
      <div className="lf-stack">
        <article className="lf-card lf-card--row">
          <div>
            <p className="lf-eyebrow">02 · ТАБЛИЦЫ И ДАННЫЕ MYSQL</p>
            <h2 className="lf-card__title">Бэкап базы данных (ZIP)</h2>
            <p className="lf-card__sub">
              Сжатый архив дампа всех таблиц БД (пользователи, портфолио, услуги, заявки, контент).
              Папка хранения: <code>{dbDir || 'lightframe-react/backups/db'}</code>
            </p>
          </div>
          <button
            className="lf-btn lf-btn--primary"
            type="button"
            disabled={Boolean(creatingScope)}
            onClick={() => createBackup('db')}
          >
            {creatingScope === 'db' ? 'Сохраняем БД…' : '+ Создать бэкап БД (ZIP)'}
          </button>
        </article>

        <div className="lf-table-wrap">
          <table className="lf-table">
            <thead>
              <tr>
                <th>АРХИВ БАЗЫ ДАННЫХ</th>
                <th>ПАПКА</th>
                <th>РАЗМЕР</th>
                <th>ДАТА СОЗДАНИЯ</th>
                <th>ДЕЙСТВИЯ</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="5" className="lf-table__empty">Загрузка…</td></tr>
              ) : dbFiles.length === 0 ? (
                <tr><td colSpan="5" className="lf-table__empty">Бэкапов базы данных пока нет. Нажмите «+ Создать бэкап БД (ZIP)».</td></tr>
              ) : (
                dbFiles.map((file) => (
                  <tr key={`${file.folder}-${file.filename}`}>
                    <td data-label="Архив"><strong>{file.filename}</strong></td>
                    <td data-label="Папка" className="lf-muted"><code>{file.folder}/</code></td>
                    <td data-label="Размер" className="lf-muted">{formatBytes(file.size)}</td>
                    <td data-label="Дата">{new Date(file.created_at).toLocaleString('ru-RU')}</td>
                    <td data-label="Действия">
                      <button className="lf-inline-link" type="button" onClick={() => downloadBackup(file)}>
                        ↓ Скачать ZIP
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

function formatBytes(bytes) {
  if (!bytes) return '0 Б';
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} МБ`;
}
