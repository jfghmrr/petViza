import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, ApiError, TYPE_LABEL, type RequestType } from '../api';

type Errors = Partial<Record<'title' | 'description' | 'amount', string>>;

export default function RequestForm() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [title, setTitle] = useState('');
  const [type, setType] = useState<RequestType>('PURCHASE');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');

  const [loading, setLoading] = useState(isEdit);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // режим редактирования: подтягиваем текущие значения заявки
  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    api.get(id)
      .then((r) => {
        if (cancelled) return;
        setTitle(r.title);
        setType(r.type);
        setAmount(r.amount ?? '');
        setDescription(r.description);
        // правило 1 живёт на сервере, но бессмысленно показывать форму,
        // если сохранить её всё равно не дадут
        if (r.status !== 'DRAFT') setLoadError('Редактировать можно только черновик');
      })
      .catch((e) => !cancelled && setLoadError(e instanceof ApiError ? e.message : 'Сервер недоступен'))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [id]);

  // Проверка на стороне браузера - чтобы не гонять заведомо кривые данные на сервер
  // и показать ошибку сразу. Настоящая проверка всё равно в DTO на бэкенде.
  const validate = (): boolean => {
    const next: Errors = {};
    if (title.trim().length < 3) next.title = 'Название не короче 3 символов';
    if (!description.trim()) next.description = 'Опишите суть заявки';
    if (amount !== '' && (isNaN(Number(amount)) || Number(amount) < 0)) {
      next.amount = 'Сумма должна быть неотрицательным числом';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setServerError(null);
    if (!validate()) return;

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        type,
        description: description.trim(),
        ...(amount === '' ? {} : { amount: Number(amount) }),
      };
      const saved = isEdit ? await api.update(id!, payload) : await api.create(payload);
      navigate(`/requests/${saved.id}`, { replace: true });
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : 'Сервер недоступен');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="state muted">Загружаем заявку…</div>;
  if (loadError) {
    return (
      <div className="state alert error">
        <div>{loadError}</div>
        <button className="secondary" onClick={() => navigate('/requests')}>К списку</button>
      </div>
    );
  }

  return (
    <section>
      <h2>{isEdit ? 'Редактирование заявки' : 'Новая заявка'}</h2>

      <form className="card form" onSubmit={onSubmit} noValidate>
        <label>
          Название
          <input value={title} onChange={(e) => setTitle(e.target.value)} />
          {errors.title && <span className="field-error">{errors.title}</span>}
        </label>

        <label>
          Тип
          <select value={type} onChange={(e) => setType(e.target.value as RequestType)}>
            {Object.entries(TYPE_LABEL).map(([v, label]) => (
              <option key={v} value={v}>{label}</option>
            ))}
          </select>
        </label>

        <label>
          Сумма, ₽ <span className="muted">(необязательно)</span>
          <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" />
          {errors.amount && <span className="field-error">{errors.amount}</span>}
        </label>

        <label>
          Описание
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} />
          {errors.description && <span className="field-error">{errors.description}</span>}
        </label>

        {serverError && <div className="alert error">{serverError}</div>}

        <div className="row">
          <button type="submit" disabled={saving}>{saving ? 'Сохраняем…' : 'Сохранить'}</button>
          <button type="button" className="secondary" onClick={() => navigate(-1)}>Отмена</button>
        </div>

        {!isEdit && (
          <p className="hint">
            Новая заявка сохраняется черновиком. Отправить её на согласование можно из карточки.
          </p>
        )}
      </form>
    </section>
  );
}
