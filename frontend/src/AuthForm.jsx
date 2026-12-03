import React, { useState } from 'react';
import { supabase } from './supabase';

export default function AuthForm({ register, notice }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const credentials = { email: form.get('email').trim(), password: form.get('password') };
    setBusy(true);
    setMessage('');
    try {
      const { data, error } = register
        ? await supabase.auth.signUp({
            ...credentials,
            options: { emailRedirectTo: window.location.origin + '/dashboard' },
          })
        : await supabase.auth.signInWithPassword(credentials);
      if (error) throw error;
      if (register && !data.session) {
        setMessage('Check your email for a confirmation link. If you already confirmed your account, sign in.');
      }
    } catch (error) {
      setMessage(error.message || 'Unable to connect. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="card">
    <h1>{register ? 'Create a student account' : 'Student sign in'}</h1>
    <form onSubmit={submit}>
      <label>Email<input name="email" type="email" autoComplete="email" required /></label>
      <label>Password<input name="password" type="password" required minLength={register ? 8 : undefined}
        autoComplete={register ? 'new-password' : 'current-password'} /></label>
      {register && <small>Use at least 8 characters.</small>}
      <button disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}</button>
    </form>
    <p role="status">{message || notice}</p>
    <a href={register ? '/login' : '/register'}>{register ? 'Back to sign in' : 'Create a student account'}</a>
  </section>;
}
