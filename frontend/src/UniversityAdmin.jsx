import React, { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'

const count = value => new Intl.NumberFormat('en-IN').format(value || 0)

export default function UniversityAdmin() {
  const [session, setSession] = useState(null)
  const [authReady, setAuthReady] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [memberships, setMemberships] = useState([])
  const [universityId, setUniversityId] = useState('')
  const [dashboard, setDashboard] = useState(null)
  const [colleges, setColleges] = useState([])
  const [selectedCollege, setSelectedCollege] = useState(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!supabase) { setAuthReady(true); return undefined }
    let alive = true
    supabase.auth.getSession().then(({ data }) => {
      if (alive) { setSession(data.session); setAuthReady(true) }
    }).catch(() => { if (alive) setAuthReady(true) })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      if (!next) { setMemberships([]); setDashboard(null); setColleges([]); setUniversityId('') }
    })
    return () => { alive = false; subscription.unsubscribe() }
  }, [])

  const api = useCallback(async (path, options = {}, scope = universityId) => {
    const headers = new Headers(options.headers || {})
    headers.set('Authorization', `Bearer ${session.access_token}`)
    if (scope) headers.set('X-University-ID', scope)
    const response = await fetch(path, { ...options, headers, credentials: 'same-origin' })
    const data = response.headers.get('content-type')?.includes('application/json') ? await response.json() : null
    if (!response.ok) throw new Error(data?.detail || 'The request could not be completed.')
    return data
  }, [session, universityId])

  const loadColleges = useCallback(async () => {
    const [summary, rows] = await Promise.all([
      api('/api/university/dashboard'), api('/api/university/colleges'),
    ])
    setDashboard(summary); setColleges(rows.colleges || [])
  }, [api])

  useEffect(() => {
    if (!session?.access_token) return
    let alive = true
    api('/api/university/memberships', {}, '').then(data => {
      if (!alive) return
      const choices = data.universities || []
      setMemberships(choices)
      if (choices.length === 1) setUniversityId(choices[0].university_id)
      else if (choices.length === 0) setMessage('No approved University Admin membership was found.')
    }).catch(error => { if (alive) setMessage(error.message) })
    return () => { alive = false }
  }, [session?.access_token, api])

  useEffect(() => {
    if (!universityId) { setDashboard(null); setColleges([]); return }
    let alive = true
    loadColleges().catch(error => { if (alive) setMessage(error.message) })
    return () => { alive = false }
  }, [universityId, loadColleges])

  const submitRegistration = async event => {
    event.preventDefault(); setBusy(true); setMessage('')
    const form = new FormData(event.currentTarget)
    try {
      const result = await api('/api/university/colleges', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(form.entries())),
      })
      setMessage(`${result.name} was submitted for registration approval.`)
      event.currentTarget.reset()
      await loadColleges()
    } catch (error) { setMessage(error.message) }
    finally { setBusy(false) }
  }

  const saveSettings = async event => {
    event.preventDefault(); setBusy(true); setMessage('')
    const form = new FormData(event.currentTarget)
    try {
      const saved = await api('/api/university/settings', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(form.entries())),
      })
      setDashboard(current => ({ ...current, university: saved }))
      setMessage('University settings updated.')
    } catch (error) { setMessage(error.message) }
    finally { setBusy(false) }
  }

  const openCollege = async id => {
    setBusy(true); setMessage('')
    try { setSelectedCollege(await api(`/api/university/colleges/${encodeURIComponent(id)}`)) }
    catch (error) { setMessage(error.message) }
    finally { setBusy(false) }
  }

  const signIn = async event => {
    event.preventDefault(); setBusy(true); setMessage('')
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error) setMessage(error.message)
    setBusy(false)
  }

  if (!supabase) return <>
    <header className="page-heading"><div><h1>University Admin</h1><p>University management requires Supabase Auth configuration.</p></div></header>
    <section className="card university-auth"><p>Set the Supabase project URL and publishable key to sign in with an approved University Admin account.</p></section>
  </>

  if (!session) return <>
    <header className="page-heading"><div><h1>University Admin</h1><p>Manage colleges associated with your approved university membership.</p></div></header>
    {message && <p className="import-notice" role="status">{message}</p>}
    <section className="card university-auth"><h2>Sign in</h2><p>Use your University Admin Supabase Auth account. Demo sign-in does not grant administrative access.</p>
      <form onSubmit={signIn}><label>Email<input type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} required /></label>
        <label>Password<input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required /></label>
        <button disabled={busy || !authReady}>{busy ? 'Signing in…' : 'Sign in'}</button></form>
    </section>
  </>

  return <>
    <header className="page-heading"><div><h1>{dashboard?.university?.name || 'University Dashboard'}</h1><p>University totals include only colleges associated with your approved membership.</p></div>
      <button className="secondary" onClick={() => supabase.auth.signOut()}>Sign out</button></header>
    {message && <p className="import-notice" role="status">{message}<button className="text-btn" onClick={() => setMessage('')} aria-label="Dismiss">×</button></p>}
    {memberships.length > 1 && <section className="card university-picker"><label>University<select value={universityId} onChange={e => { setUniversityId(e.target.value); setSelectedCollege(null) }}><option value="">Choose a university</option>{memberships.map(m => <option key={m.university_id} value={m.university_id}>{m.name}</option>)}</select></label></section>}
    {universityId && dashboard && <>
      <section className="admin-kpis university-kpis">
        {[
          ['Total Colleges', dashboard.total_colleges], ['Total Students', dashboard.total_students],
          ['Total Departments', dashboard.total_departments], ['T&P Officers', dashboard.total_t_and_p_officers],
        ].map(([label, value]) => <article className="card" key={label}><small>{label}</small><strong>{count(value)}</strong></article>)}
      </section>
      <div className="university-grid">
        <section className="card"><h2>Placement performance</h2><p className="metric-unavailable">Overall placement rate: Unavailable</p>
          <p className="muted">Placement outcomes are not stored in the current database schema, so placement rates and progress are not reported.</p>
          <h3>College comparison</h3><div className="table-scroll"><table><thead><tr><th>College</th><th>Status</th><th>Students</th><th>Departments</th><th>Placement</th></tr></thead>
            <tbody>{dashboard.college_comparison.map(c => <tr key={c.college_id}><td>{c.college}</td><td>{c.status}</td><td>{count(c.student_count)}</td><td>{count(c.department_count)}</td><td>Unavailable</td></tr>)}</tbody></table></div>
        </section>
        <section className="card"><h2>Department statistics</h2><div className="table-scroll"><table><thead><tr><th>Department</th><th>Students</th><th>Placement</th></tr></thead><tbody>
          {dashboard.department_statistics.map(d => <tr key={d.department_id}><td>{d.department}</td><td>{count(d.student_count)}</td><td>Unavailable</td></tr>)}</tbody></table></div>
          {!dashboard.department_statistics.length && <p className="muted">No departments are available for approved colleges yet.</p>}
          <p className="metric-unavailable">Skill coverage: Unavailable · Placement progress: Unavailable</p>
        </section>
      </div>
      <section className="card university-colleges"><div className="row"><div><h2>College management</h2><p>Only colleges associated with your university are listed. Pending registrations await Platform Super Admin review.</p></div><button className="secondary" onClick={() => loadColleges().catch(error => setMessage(error.message))}>Refresh</button></div>
        <div className="table-scroll"><table><thead><tr><th>College</th><th>Code</th><th>Status</th><th>Students</th><th>Departments</th><th>Details</th></tr></thead><tbody>
          {colleges.map(c => <tr key={c.college_id}><td>{c.name}</td><td>{c.code || '—'}</td><td>{c.status}</td><td>{count(c.student_count)}</td><td>{count(c.department_count)}</td><td><button className="text-btn" disabled={busy} onClick={() => openCollege(c.college_id)}>View details</button></td></tr>)}</tbody></table></div>
        {!colleges.length && <p className="muted">No associated colleges yet.</p>}
      </section>
      <section className="card university-settings"><h2>University settings</h2><p>Changes apply only to the university authorized by your membership.</p>
        <form onSubmit={saveSettings}><label>University name<input name="name" maxLength="200" defaultValue={dashboard.university?.name || ''} required /></label>
          <label>Contact email<input name="email" type="email" maxLength="254" defaultValue={dashboard.university?.email || ''} /></label>
          <label>Address<input name="address" maxLength="500" defaultValue={dashboard.university?.address || ''} /></label>
          <button disabled={busy}>{busy ? 'Saving…' : 'Save settings'}</button></form>
      </section>
      {selectedCollege && <section className="card"><div className="row"><div><h2>{selectedCollege.name}</h2><p>{selectedCollege.status} · {selectedCollege.code || 'No code'}</p></div><button className="text-btn" onClick={() => setSelectedCollege(null)}>Close details</button></div>
        <p>{count(selectedCollege.student_count)} students · {selectedCollege.departments.length} departments · Placement and skill coverage: Unavailable</p>
        <div className="table-scroll"><table><thead><tr><th>Department</th><th>Students</th></tr></thead><tbody>{selectedCollege.departments.map(d => <tr key={d.department_id}><td>{d.name}</td><td>{count(d.student_count)}</td></tr>)}</tbody></table></div>
      </section>}
      <section className="card university-register"><h2>Register a college</h2><p>Registration requests are linked to this university and remain pending until approved by a Platform Super Admin.</p>
        <form onSubmit={submitRegistration}><label>College name<input name="name" maxLength="200" required /></label><label>College code<input name="code" maxLength="50" /></label>
          <label>Contact email<input name="email" type="email" maxLength="254" /></label><label>Address<input name="address" maxLength="500" /></label>
          <button disabled={busy}>{busy ? 'Submitting…' : 'Request registration'}</button></form>
      </section>
    </>}
  </>
}
