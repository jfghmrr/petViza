import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  api, ApiError, formatAmount, formatDate, STATUS_LABEL, TYPE_LABEL, type RequestDetails,
} from '../api';
import { useAuth } from '../auth';

export default function RequestCard() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [request, setRequest] = useState<RequestDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [comment, setComment] = useState('');

  const load = useCallback(() => {
    if (!id) return;
    setLoading(true);
    setError(null);
    api.get(id)
      .then(setRequest)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Сервер недоступен'))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(load, [load]);

  // Обёртка вокруг любого действия: показать ошибку сервера и перечитать заявку.
  // Перечитываем, а не правим состояние руками: сервер - источник правды,
  // и после его отказа интерфейс должен показывать реальное положение дел.
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setActionError(null);
    try {
      await fn();
      load();
    } catch (e) {
      setActionError(e instanceof ApiError ? e.message : 'Сервер недоступен');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <div className="state muted">Загружаем заявку…</div>;

  if (error) {
    return (
      <div className="state alert error">
        <div>{error}</div>
        <button className="secondary" onClick={() => navigate('/requests')}>К списку</button>
      </div>
    );
  }

  if (!request || !user) return null;

  // ВИДИМОСТЬ КНОПОК - это удобство интерфейса, а НЕ защита.
  // Те же условия проверяет бэкенд в requests.service.ts, и там они настоящие.
  const isAuthor = request.author.id === user.id;
  const canEdit = isAuthor && request.status === 'DRAFT';          // правило 1
  const canSubmit = isAuthor && request.status === 'DRAFT';        // правило 2
  const canDecide = user.role === 'MANAGER' && request.status === 'PENDING' && !isAuthor; // правила 3 и 4

  return (
    <section>
      <div className="row spread">
        <h2>{request.title}</h2>
        <Link to="/requests" className="button secondary">К списку</Link>
      </div>

      <div className="card details">
        <dl>
          <dt>Статус</dt>
          <dd><span className={`badge ${request.status.toLowerCase()}`}>{STATUS_LABEL[request.status]}</span></dd>
          <dt>Тип</dt><dd>{TYPE_LABEL[request.type]}</dd>
          <dt>Сумма</dt><dd>{formatAmount(request.amount)}</dd>
          <dt>Автор</dt><dd>{request.author.fullName} · {request.author.department}</dd>
          <dt>Создана</dt><dd>{formatDate(request.createdAt)}</dd>
        </dl>

        <p className="description">{request.description}</p>

        {actionError && <div className="alert error">{actionError}</div>}

        <div className="row actions">
          {canEdit && <Link className="button secondary" to={`/requests/${request.id}/edit`}>Редактировать</Link>}
          {canSubmit && (
            <button disabled={busy} onClick={() => run(() => api.submit(request.id))}>
              Отправить на согласование
            </button>
          )}
          {canDecide && (
            <>
              <button disabled={busy} onClick={() => run(() => api.decide(request.id, 'APPROVE'))}>
                Согласовать
              </button>
              <button className="danger" disabled={busy} onClick={() => setRejectOpen(true)}>
                Отклонить
              </button>
            </>
          )}
          {isAuthor && request.status === 'DRAFT' && (
            <button
              className="danger"
              disabled={busy}
              onClick={() => run(async () => {
                await api.remove(request.id);
                navigate('/requests', { replace: true });
              })}
            >
              Удалить
            </button>
          )}
        </div>
      </div>

      <h3>История решений</h3>
      {request.decisions.length === 0 ? (
        <div className="state muted">Решений пока нет.</div>
      ) : (
        <ul className="timeline">
          {request.decisions.map((d) => (
            <li key={d.id}>
              <span className={`badge ${d.action === 'APPROVE' ? 'approved' : 'rejected'}`}>
                {d.action === 'APPROVE' ? 'Согласовано' : 'Отклонено'}
              </span>
              <b>{d.actor.fullName}</b>
              <span className="muted">{formatDate(d.createdAt)}</span>
              {d.comment && <div className="comment">{d.comment}</div>}
            </li>
          ))}
        </ul>
      )}

      {/* Отклонение только через окно с комментарием: правило 6 требует причину.
          Кнопка заблокирована, пока комментарий пуст - но и сервер вернёт 400, если он пуст. */}
      {rejectOpen && (
        <div className="backdrop" onClick={() => setRejectOpen(false)}>
          <div className="card modal" onClick={(e) => e.stopPropagation()}>
            <h3>Отклонить заявку</h3>
            <label>
              Причина отклонения
              <textarea
                autoFocus
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Объясните автору, почему заявка отклонена"
              />
            </label>
            <div className="row">
              <button
                className="danger"
                disabled={busy || !comment.trim()}
                onClick={() =>
                  run(async () => {
                    await api.decide(request.id, 'REJECT', comment.trim());
                    setRejectOpen(false);
                    setComment('');
                  })
                }
              >
                Отклонить
              </button>
              <button className="secondary" onClick={() => setRejectOpen(false)}>Отмена</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
