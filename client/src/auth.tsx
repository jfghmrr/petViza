import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { api, ApiError, tokenStorage, userStorage, type CurrentUser } from './api';

type AuthValue = {
  user: CurrentUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
};

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CurrentUser | null>(null);
  // loading=true на старте: пока не спросили сервер "кто я", мы не знаем,
  // залогинен человек или нет. Без этого флага при перезагрузке страницы
  // на долю секунды выбрасывало бы на логин уже вошедшего пользователя.
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = tokenStorage.get();
    const cached = userStorage.get();
    if (!token) {
      setLoading(false);
      return;
    }
    // Показываем интерфейс сразу по сохранённым данным, а токен параллельно
    // проверяем у сервера: он мог протухнуть, пока вкладка была закрыта.
    if (cached) setUser(cached);

    api.me()
      .then((fresh) => {
        const merged = { ...cached, ...fresh };
        setUser(merged);
        userStorage.set(merged);
      })
      .catch((err) => {
        // Различаем две разные беды:
        // 401 - сессия действительно недействительна, api.ts уже прислал auth:expired;
        // сетевая ошибка - сервер просто лежит, и разлогинивать человека за это нельзя.
        if (err instanceof ApiError && err.status === 401) userStorage.clear();
      })
      .finally(() => setLoading(false));
  }, []);

  // это событие шлёт api.ts, когда сервер ответил 401 на любой запрос
  useEffect(() => {
    const onExpired = () => { userStorage.clear(); setUser(null); };
    window.addEventListener('auth:expired', onExpired);
    return () => window.removeEventListener('auth:expired', onExpired);
  }, []);

  const login = async (email: string, password: string) => {
    const { accessToken, user } = await api.login(email, password);
    tokenStorage.set(accessToken);
    userStorage.set(user);
    setUser(user);
  };

  const logout = () => {
    tokenStorage.clear();
    userStorage.clear();
    setUser(null);
  };

  return <AuthContext.Provider value={{ user, loading, login, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth вызван вне AuthProvider');
  return ctx;
}

// Обёртка над защищёнными страницами. Это удобство для пользователя,
// а НЕ защита данных: настоящая проверка прав живёт на бэкенде.
export function PrivateRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <div className="center muted">Проверяем сессию…</div>;
  // запоминаем, куда человек шёл, чтобы после логина вернуть его туда же
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <>{children}</>;
}
