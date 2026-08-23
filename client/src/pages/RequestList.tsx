import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  api, ApiError, formatAmount, formatDate, STATUS_LABEL, TYPE_LABEL,
  type Paged, type RequestListItem, type RequestStatus, type RequestType,
} from '../api';

const LIMIT = 4; // намеренно маленький: на 5 сидовых заявках пагинация видна в работе

export default function RequestList() {
  // Фильтры храним в адресной строке, а не в useState. Тогда ссылку на
  // "отклонённые командировки, страница 2" можно скинуть коллеге,
  // и после перезагрузки страницы фильтры не сбросятся.
  const [params, setParams] = useSearchParams();
  const status = (params.get('status') ?? '') as RequestStatus | '';
  const type = (params.get('type') ?? '') as RequestType | '';
  const search = params.get('search') ?? '';
  const page = Number(params.get('page') ?? 1);

  // Три состояния экрана держим явно и раздельно.
  const [data, setData] = useState<Paged<RequestListItem> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // счётчик для кнопки "Повторить". Просто заново записать те же фильтры мало:
  // их значения не изменились бы, и useEffect не запустился бы повторно.
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    // если пользователь быстро печатает в поиске, ответы могут прийти не по
    // порядку и затереть свежий результат старым. cancelled это отсекает.
    let cancelled = false;

    setLoading(true);
    setError(null);

    // задержка перед запросом: не дёргаем сервер на каждую букву в поиске
    const timer = setTimeout(() => {
      api.list({ status, type, search, page, limit: LIMIT })
        .then((res) => { if (!cancelled) setData(res); })
        .catch((err) => {
          if (cancelled) return;
          setError(err instanceof ApiError ? err.message : 'Сервер недоступен');
          setData(null);
        })
        .finally(() => { if (!cancelled) setLoading(false); });
    }, 300);

    return () => { cancelled = true; clearTimeout(timer); };
  }, [status, type, search, page, reloadKey]);

  // при смене любого фильтра возвращаемся на первую страницу:
  // иначе можно остаться на странице 3, которой в новой выборке нет
  const setFilter = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    value ? next.set(key, value) : next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next);
  };

  return (
    <section>
      <div className="row spread">
        <h2>Заявки</h2>
        <Link className="button" to="/requests/new">Создать заявку</Link>
      </div>

      <div className="filters">
        <input
          placeholder="Поиск по названию"
          value={search}
          onChange={(e) => setFilter('search', e.target.value)}
        />
        <select value={status} onChange={(e) => setFilter('status', e.target.value)}>
          <option value="">Все статусы</option>
          {Object.entries(STATUS_LABEL).map(([v, label]) => (
            <option key={v} value={v}>{label}</option>
          ))}
        </select>
        <select value={type} onChange={(e) => setFilter('type', e.target.value)}>
          <option value="">Все типы</option>
          {Object.entries(TYPE_LABEL).map(([v, label]) => (
            <option key={v} value={v}>{label}</option>
          ))}
        </select>
      </div>

      {/* СОСТОЯНИЕ 1: загрузка */}
      {loading && <div className="state muted">Загружаем заявки…</div>}

      {/* СОСТОЯНИЕ 2: ошибка - с текстом причины и возможностью повторить */}
      {!loading && error && (
        <div className="state alert error">
          <div>Не удалось загрузить список: {error}</div>
          <button onClick={() => setReloadKey((n) => n + 1)}>Повторить</button>
        </div>
      )}

      {/* СОСТОЯНИЕ 3: пусто. Текст разный: "ничего нет" и "ничего не найдено" -
          это разные ситуации, и подсказка нужна разная */}
      {!loading && !error && data?.items.length === 0 && (
        <div className="state muted">
          {status || type || search
            ? 'По выбранным условиям ничего не найдено. Попробуйте изменить фильтры.'
            : 'Заявок пока нет. Создайте первую.'}
        </div>
      )}

      {/* СОСТОЯНИЕ 4: собственно данные */}
      {!loading && !error && data && data.items.length > 0 && (
        <>
          <table>
            <thead>
              <tr>
                <th>Название</th><th>Тип</th><th>Сумма</th><th>Автор</th><th>Создана</th><th>Статус</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((r) => (
                <tr key={r.id}>
                  <td><Link to={`/requests/${r.id}`}>{r.title}</Link></td>
                  <td>{TYPE_LABEL[r.type]}</td>
                  <td className="num">{formatAmount(r.amount)}</td>
                  <td>{r.author.fullName}</td>
                  <td>{formatDate(r.createdAt)}</td>
                  <td><span className={`badge ${r.status.toLowerCase()}`}>{STATUS_LABEL[r.status]}</span></td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="row spread pager">
            <span className="muted">Всего: {data.total}</span>
            <div className="row">
              <button disabled={page <= 1} onClick={() => setFilter('page', String(page - 1))}>Назад</button>
              <span className="muted">{data.page} из {data.pages}</span>
              <button disabled={page >= data.pages} onClick={() => setFilter('page', String(page + 1))}>Вперёд</button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
