import type { ReactElement } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { getToken } from '../api/client';

export function ProtectedRoute({ children }: { children: ReactElement }) {
  const location = useLocation();
  const token = getToken();
  if (!token) {
    const next = `${location.pathname}${location.search}`;
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />;
  }
  return children;
}
