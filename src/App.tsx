import { useCallback, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { EmployeeDashboard } from './components/EmployeeDashboard';
import { LoginView } from './components/LoginView';
import { ToastBar, type ToastNotice } from './components/ToastBar';
import { apiLogout, setAuthToken } from './lib/api';
import type { PublicUser } from './types';

export default function App() {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [notice, setNotice] = useState<ToastNotice | null>(null);

  const notify = useCallback((tone: 'success' | 'error' | 'info', message: string) => {
    setNotice({ id: Date.now(), tone, message });
  }, []);

  const handleLoginSuccess = useCallback(
    (token: string, loggedInUser: PublicUser) => {
      setAuthToken(token);
      setUser(loggedInUser);
      notify(
        'success',
        `Signed in as ${loggedInUser.fullName} (${loggedInUser.role === 'ADMIN' ? 'Admin' : 'Employee'}).`
      );
    },
    [notify]
  );

  const handleLogout = useCallback(async () => {
    try {
      await apiLogout();
    } catch {
      // Clear local session regardless of network hiccup
    }
    setAuthToken(null);
    setUser(null);
    notify('info', 'You have been signed out.');
  }, [notify]);

  return (
    <>
      {!user ? (
        <LoginView onLoginSuccess={handleLoginSuccess} />
      ) : user.role === 'ADMIN' ? (
        <AdminDashboard user={user} onLogout={handleLogout} onNotify={notify} />
      ) : (
        <EmployeeDashboard user={user} onLogout={handleLogout} onNotify={notify} />
      )}
      <ToastBar notice={notice} onDismiss={() => setNotice(null)} />
    </>
  );
}
