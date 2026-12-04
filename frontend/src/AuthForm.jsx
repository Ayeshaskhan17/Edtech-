import React, { useState } from 'react';
import { Brand } from './Brand';
import { readStore, writeStore, verifier, sample, emptyPortfolio } from './demo';

export function ProfileFields({ profile = {}, includeEmail = true }) {
  return <>
    <label>Name<input name="name" required pattern=".*\S.*" maxLength={100} defaultValue={profile.name} autoComplete="name" /></label>
    {includeEmail && <label>Email<input name="email" type="email" required defaultValue={profile.email} autoComplete="email" /></label>}
    <div className="pair"><label>Branch<input name="branch" required pattern=".*\S.*" maxLength={100} defaultValue={profile.branch} /></label>
    <label>Graduation year<input name="year" type="number" min="1900" max="2100" required defaultValue={profile.year} /></label></div>
  </>;
}

export default function AuthForm({ register }) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  function enter(store, id) {
    writeStore({ ...store, active: id });
    const next = new URLSearchParams(location.search).get('next');
    const allowed = ['/skills','/profile','/dashboard','/integrations','/privacy','/readiness','/mock','/drives','/officer','/officer/reviews','/officer/cohorts','/officer/demand','/officer/forecast','/officer/mock','/officer/mailing','/officer/drives','/officer/rules','/officer/access','/officer/setup','/officer/intelligence','/officer/reports','/recruiter'];
    location.replace(next && allowed.includes(next.split('?')[0]) ? next : id === 'sample' ? '/skills' : '/dashboard');
  }
  function demo() {
    const store = readStore();
    if (!store.accounts.some(a => a.id === 'sample')) store.accounts.push({
      id: 'sample', portfolio: sample,
      results: [{ role:'Backend Developer', date:new Date(Date.now()-7*86400000).toISOString(), scores:[21,12,6], weak:['SQL joins','Interview explanations'] }],
    });
    enter(store, 'sample');
  }
  async function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const email = values.email.trim().toLowerCase();
    const store = readStore();
    const account = store.accounts.find(a => a.portfolio.profile.email.toLowerCase() === email);
    setBusy(true);
    setMessage('');
    try {
      if (register) {
        if (account || email === sample.profile.email) throw Error('This email already has a local demo account.');
        const id = crypto.randomUUID();
        const profile = { email, name: values.name.trim(), branch: values.branch.trim(), year: Number(values.year), bio: '' };
        store.accounts.push({ id, portfolio: emptyPortfolio(profile), verifier: await verifier(values.password, id) });
        enter(store, id);
      } else {
        if (!account?.verifier || account.verifier !== await verifier(values.password, account.id)) {
          throw Error('Email or password does not match an account registered in this tab.');
        }
        enter(store, account.id);
      }
    } catch (error) {
      setMessage(error.message);
    } finally { setBusy(false); }
  }
  return <div className="auth-layout">

    <section className="card auth"><Brand full/><h1>{register ? 'Create an account' : 'Student sign in'}</h1>
      <p className="muted">Local demo · Use a sample email and password in this tab.</p>
      <form onSubmit={submit}>
        {register ? <ProfileFields/> : <label>Email<input name="email" type="email" autoComplete="email" required /></label>}
        <label>Password<input name="password" type="password" required minLength={register ? 8 : 1} autoComplete={register ? 'new-password' : 'current-password'} /></label>
        {register && <small>Use at least 8 characters.</small>}
        <button disabled={busy}>{register ? 'Create account' : 'Sign in'}</button>
      </form>
      {message && <p role="alert">{message}</p>}
      <button className="secondary" disabled={busy} onClick={demo}>Demo sign-in →</button>
      <a href={register ? '/login' : '/register'}>{register ? 'Back to sign in' : 'Register a student account'}</a>
    </section></div>;
}
