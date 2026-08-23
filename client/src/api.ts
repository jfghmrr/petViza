// Единственное место в проекте, которое знает про HTTP и адрес сервера.
// Компоненты не вызывают fetch напрямую: иначе адрес, заголовок с токеном
// и разбор ошибок были бы скопированы в каждый экран.

const BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';
const TOKEN_KEY = 'token';

export type Role = 'EMPLOYEE' | 'MANAGER';
export type RequestStatus = 'DRAFT' | 'PENDING' | 'APPROVED' | 'REJECTED';
export type RequestType = 'PURCHASE' | 'TRIP' | 'VACATION';

export type CurrentUser = { id: string; role: Role; department: string; fullName?: string; email?: string };

export type RequestListItem = {
  id: string;
  title: string;
  type: RequestType;
  amount: string | null; // сервер отдаёт Decimal строкой - см. разбор Этапа 1
  status: RequestStatus;
  createdAt: string;
  author: { id: string; fullName: string; department: string };
};

export type Decision = {
  id: string;
  action: 'APPROVE' | 'REJECT';
  comment: string | null;
  createdAt: string;
  actor: { id: string; fullName: string };
};

export type RequestDetails = RequestListItem & { description: string; decisions: Decision[] };

export type Paged<T> = { items: T[]; total: number; page: number; limit: number; pages: number };

// Своя ошибка с кодом ответа: экранам важно отличать 403 от 409, а не просто "что-то упало"
export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export const tokenStorage = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

// Данные пользователя тоже кладём рядом с токеном - чтобы после перезагрузки
// сразу нарисовать шапку, не дожидаясь ответа сервера. Это только для показа:
// права всё равно проверяет бэкенд.
const USER_KEY = 'user';
export const userStorage = {
  get: (): CurrentUser | null => {
    try { return JSON.parse(localStorage.getItem(USER_KEY) ?? 'null'); } catch { return null; }
  },
  set: (u: CurrentUser) => localStorage.setItem(USER_KEY, JSON.stringify(u)),
  clear: () => localStorage.removeItem(USER_KEY),
};

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = tokenStorage.get();

  const res = await fetch(BASE + path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  // Токен протух или подделан. Обрабатываем в одном месте, а не на каждом экране:
  // событие поймает AuthProvider и разлогинит пользователя.
  if (res.status === 401) {
    tokenStorage.clear();
    window.dispatchEvent(new Event('auth:expired'));
    throw new ApiError(401, 'Сессия истекла, войдите заново');
  }

  if (!res.ok) {
    const body = await res.json().catch(() => null);
    // Nest при ошибке валидации кладёт в message массив строк
    const raw = body?.message;
    const message = Array.isArray(raw) ? raw.join('. ') : raw ?? `Ошибка ${res.status}`;
    throw new ApiError(res.status, message);
  }

  if (res.status === 204) return undefined as T; // удаление, тела нет
  return res.json() as Promise<T>;
}

export type ListParams = {
  status?: RequestStatus | '';
  type?: RequestType | '';
  search?: string;
  page?: number;
  limit?: number;
};

export const api = {
  login: (email: string, password: string) =>
    request<{ accessToken: string; user: CurrentUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  me: () => request<CurrentUser>('/auth/me'),

  list: (params: ListParams) => {
    const qs = new URLSearchParams();
    // пустые значения не отправляем: сервер ждёт либо корректный enum, либо ничего
    Object.entries(params).forEach(([k, v]) => {
      if (v !== '' && v !== undefined && v !== null) qs.set(k, String(v));
    });
    return request<Paged<RequestListItem>>(`/requests?${qs.toString()}`);
  },

  get: (id: string) => request<RequestDetails>(`/requests/${id}`),

  create: (data: { title: string; type: RequestType; amount?: number; description: string }) =>
    request<RequestListItem>('/requests', { method: 'POST', body: JSON.stringify(data) }),

  update: (id: string, data: Record<string, unknown>) =>
    request<RequestListItem>(`/requests/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),

  remove: (id: string) => request<void>(`/requests/${id}`, { method: 'DELETE' }),

  submit: (id: string) => request<RequestListItem>(`/requests/${id}/submit`, { method: 'POST' }),

  decide: (id: string, action: 'APPROVE' | 'REJECT', comment?: string) =>
    request<RequestListItem>(`/requests/${id}/decision`, {
      method: 'POST',
      body: JSON.stringify({ action, ...(comment ? { comment } : {}) }),
    }),
};

// Подписи для интерфейса лежат рядом с типами, которые они описывают:
// добавили новый статус - TypeScript сразу потребует дописать перевод.
export const STATUS_LABEL: Record<RequestStatus, string> = {
  DRAFT: 'Черновик',
  PENDING: 'На согласовании',
  APPROVED: 'Согласована',
  REJECTED: 'Отклонена',
};

export const TYPE_LABEL: Record<RequestType, string> = {
  PURCHASE: 'Закупка',
  TRIP: 'Командировка',
  VACATION: 'Отпуск',
};

// Сумма приходит строкой (Decimal). Копейки показываем всегда: "74 500,5 ₽"
// для денег выглядит как ошибка, правильно "74 500,50 ₽".
export const formatAmount = (amount: string | null) =>
  amount === null
    ? '—'
    : `${Number(amount).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₽`;

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
