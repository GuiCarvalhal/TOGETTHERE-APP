import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/lib/AuthContext';
import { isSystemAdminUser } from '@/lib/systemAdmin';

// Route gate for the System Administrator area. Anyone else is sent home — the
// backend re-checks the same email before serving a single number.
export default function SystemAdminRoute({ children }) {
  const { user, isLoadingAuth } = useAuth();

  if (isLoadingAuth) return <div className="min-h-screen bg-background" />;
  if (!isSystemAdminUser(user)) return <Navigate to="/" replace />;
  return children;
}