import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, PrivateRoute, useAuth } from './auth';
import Login from './pages/Login';
import RequestCard from './pages/RequestCard';
import RequestForm from './pages/RequestForm';
import RequestList from './pages/RequestList';
import './styles.css';

function Header() {
  const { user, logout } = useAuth();
  if (!user) return null;
  return (
    <header>
      <Link to="/requests" className="brand">Виза <span className="brand-sub">согласование заявок</span></Link>
      <div className="row">
        <span className="muted">
          {user.fullName ?? user.email} · {user.role === 'MANAGER' ? 'Руководитель' : 'Сотрудник'} · {user.department}
        </span>
        <button className="link" onClick={logout}>Выйти</button>
      </div>
    </header>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <Header />
        <main>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/requests" element={<PrivateRoute><RequestList /></PrivateRoute>} />
            <Route path="/requests/new" element={<PrivateRoute><RequestForm /></PrivateRoute>} />
            <Route path="/requests/:id" element={<PrivateRoute><RequestCard /></PrivateRoute>} />
            <Route path="/requests/:id/edit" element={<PrivateRoute><RequestForm /></PrivateRoute>} />
            {/* адрес без пути ведёт на список, несуществующий - туда же */}
            <Route path="/" element={<Navigate to="/requests" replace />} />
            <Route path="*" element={<Navigate to="/requests" replace />} />
          </Routes>
        </main>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
