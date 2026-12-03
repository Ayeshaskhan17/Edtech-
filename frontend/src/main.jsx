import React, { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import AuthForm from './AuthForm';
import StudentPages from './StudentPages';
import { supabase } from './supabase';
import './index.css';

// Auth may strip callback parameters while it initializes.
const callbackParams = new URLSearchParams(window.location.hash.slice(1));
const badLink = callbackParams.has('error') || new URLSearchParams(location.search).has('error');

function App() {
  const [session, setSession] = useState(undefined);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(badLink ? 'This confirmation link is invalid or expired. Try registering again.' : '');
  const [logoutError, setLogoutError] = useState('');
  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'SIGNED_OUT' || (!next && ['/dashboard', '/profile'].includes(location.pathname))) {
        setNotice(badLink ? 'Your confirmation link has expired. Try registering again.' : 'Please sign in to access your dashboard.');
      }
      setSession(next);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const expire = useCallback(() => {
    setSession(null);
    setNotice('Your session has expired. Please sign in again.');
    void supabase.auth.signOut({ scope: 'local' }).catch(() => {});
  }, []);

  const path = location.pathname;
  const register = !session && path === '/register';
  const edit = !!session && path === '/profile';
  const effectivePath = session ? (edit ? '/profile' : '/dashboard') : (register ? '/register' : '/login');
  useEffect(() => {
    if (session !== undefined && path !== effectivePath) history.replaceState(null, '', effectivePath);
  }, [session, path, effectivePath]);

  async function logout() {
    setBusy(true);
    setLogoutError('');
    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) throw error;
      setNotice('You have signed out.');
    } catch {
      setLogoutError('Could not sign out. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  return <><header><div className="bar">
    <a className="brand" href={session ? '/dashboard' : '/login'}>EDULINK</a>
    {session && <nav aria-label="Student navigation">
      <a href="/dashboard" aria-current={edit ? undefined : 'page'}>Dashboard</a>
      <a href="/profile" aria-current={edit ? 'page' : undefined}>Profile</a>
      <button className="link" disabled={busy} onClick={logout}>{busy ? 'Signing out…' : 'Sign out'}</button>
    </nav>}
  </div></header><main>
    {session && logoutError && <p role="alert">{logoutError}</p>}
    {!supabase ? <p role="alert">Set the Supabase URL and publishable key in the frontend environment, then restart Vite.</p>
      : session === undefined ? <p role="status">Checking your session…</p>
      : session ? <StudentPages key={session.user.id} user={session.user} edit={edit} onExpired={expire} />
      : <AuthForm key={effectivePath} register={register} notice={notice} />}
  </main></>;
}

createRoot(document.getElementById('root')).render(<App />);
