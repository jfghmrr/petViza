import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ApiError } from '../api';
import { useAuth } from '../auth';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/requests';

  const [email, setEmail] = useState('ivanov@corp.ru');
  const [password, setPassword] = useState('password123');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email, password);
      navigate(from, { replace: true });
    } catch (err) {
      // 401 от сервера - это не поломка, а обычный сценарий: показываем текст,
      // который прислал бэкенд, и не додумываем свой
      setError(err instanceof ApiError ? err.message : 'Сервер недоступен');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="center">
      <form className="card login" onSubmit={onSubmit}>
        <h1>Виза</h1>
        <p className="muted">Согласование внутренних заявок</p>

        <label>
          Email
          <input value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" />
        </label>

        <label>
          Пароль
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
          />
        </label>

        {error && <div className="alert error">{error}</div>}

        <button type="submit" disabled={submitting}>
          {submitting ? 'Проверяем…' : 'Войти'}
        </button>

        <div className="hint">
          Тестовые пользователи (пароль <code>password123</code>):<br />
          <code>ivanov@corp.ru</code>, <code>petrova@corp.ru</code> — сотрудники<br />
          <code>sidorov@corp.ru</code> — руководитель
        </div>
      </form>
    </div>
  );
}
