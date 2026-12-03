import React, { useEffect, useState } from 'react';
import { supabase } from './supabase';

const fields = 'name,branch,graduation_year,bio';

function ProfileForm({ profile, onSaved, userId, onExpired }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function save(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const changes = {
      name: form.get('name').trim(), branch: form.get('branch').trim(),
      graduation_year: Number(form.get('year')), bio: form.get('bio').trim(),
    };
    if (!changes.name || !changes.branch) {
      setMessage('Enter a name and branch.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const { data, error, status } = await supabase.from('student_profiles')
        .update(changes).eq('user_id', userId).select(fields).single();
      if (status === 401) return onExpired();
      if (error) throw error;
      onSaved(data);
      setMessage('Profile saved.');
    } catch {
      setMessage('Could not save your profile. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }
  return <section className="card"><h1>Edit profile</h1>
    <form onSubmit={save} onChange={() => setMessage('')}>
      <label>Name<input name="name" required maxLength={100} defaultValue={profile.name} autoComplete="name" /></label>
      <label>Branch<input name="branch" required maxLength={100} defaultValue={profile.branch} /></label>
      <label>Graduation year<input name="year" type="number" required min="1900" max="2100" defaultValue={profile.graduation_year} /></label>
      <label>Short bio (optional)<textarea name="bio" maxLength={500} rows={4} defaultValue={profile.bio} /></label>
      <button disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button>
    </form><p role="status">{message}</p>
  </section>;
}

export default function StudentPages({ user, edit, onExpired }) {
  const [profile, setProfile] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setFailed(false);
      try {
        const { data, error, status } = await supabase.from('student_profiles')
          .select(fields).eq('user_id', user.id).abortSignal(controller.signal).single();
        if (controller.signal.aborted) return;
        if (status === 401) return onExpired();
        if (error) throw error;
        setProfile(data);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    load();
    return () => controller.abort();
  }, [user.id, attempt, onExpired]);

  if (failed) return <section className="card"><p role="alert">Could not load your profile.</p>
    <button onClick={() => setAttempt(attempt + 1)}>Try again</button></section>;
  if (!profile) return <p role="status">Loading your profile…</p>;
  if (edit) return <ProfileForm profile={profile} userId={user.id} onSaved={setProfile} onExpired={onExpired} />;
  const complete = profile.name && profile.branch && profile.graduation_year;
  return <section className="card"><h1>{profile.name ? 'Welcome, ' + profile.name : 'Welcome to your dashboard'}</h1>
    <h2>Student profile</h2>
    <p>{complete ? 'Complete' : 'Incomplete — add your name, branch, and graduation year.'}</p>
    {complete && <p>{profile.branch} · Class of {profile.graduation_year}</p>}
    <a href="/profile">Edit profile</a>
  </section>;
}
