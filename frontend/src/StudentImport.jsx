import React, { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from './supabase'

const tabs = ['All', 'Valid', 'Duplicate', 'Invalid']
const formatCount = value => new Intl.NumberFormat('en-IN').format(value || 0)

async function responseData(response) {
  const data = response.headers.get('content-type')?.includes('application/json')
    ? await response.json()
    : null
  if (!response.ok) throw new Error(data?.detail || 'The import request could not be completed.')
  return data
}

export default function StudentImport() {
  const [session, setSession] = useState(null)
  const [authReady, setAuthReady] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [history, setHistory] = useState([])
  const [tab, setTab] = useState('All')
  const [progress, setProgress] = useState(0)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef(null)

  useEffect(() => {
    if (!supabase) { setAuthReady(true); return undefined }
    let alive = true
    supabase.auth.getSession().then(({ data }) => {
      if (alive) { setSession(data.session); setAuthReady(true) }
    }).catch(() => { if (alive) setAuthReady(true) })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      if (!nextSession) { setHistory([]); setPreview(null) }
    })
    return () => { alive = false; subscription.unsubscribe() }
  }, [])

  const api = async (path, options = {}) => {
    if (!session?.access_token) throw new Error('Sign in with your College Admin account to continue.')
    const headers = new Headers(options.headers || {})
    headers.set('Authorization', `Bearer ${session.access_token}`)
    return responseData(await fetch(path, { ...options, headers, credentials: 'same-origin' }))
  }

  const refreshHistory = async () => {
    try { const data = await api('/api/college/students/import/history'); setHistory(data.imports || []); setMessage('') }
    catch (error) { setMessage(error.message) }
  }
  useEffect(() => { if (session?.access_token) refreshHistory() }, [session?.access_token])

  const chooseFile = candidate => {
    setMessage(''); setPreview(null); setProgress(0)
    if (!candidate) return
    if (!/\.(xlsx|csv)$/i.test(candidate.name)) return setMessage('Choose an Excel (.xlsx) or CSV (.csv) file.')
    if (candidate.size > 10 * 1024 * 1024) return setMessage('The selected file is larger than 10 MB.')
    setFile(candidate)
  }
  const uploadFile = () => new Promise((resolve, reject) => {
    const request = new XMLHttpRequest()
    request.open('POST', '/api/college/students/import/preview')
    request.setRequestHeader('Authorization', `Bearer ${session.access_token}`)
    request.upload.onprogress = event => { if (event.lengthComputable) setProgress(Math.round(event.loaded / event.total * 100)) }
    request.onload = () => {
      let data = {}
      try { data = JSON.parse(request.responseText) } catch {}
      if (request.status >= 200 && request.status < 300) resolve(data)
      else reject(new Error(data.detail || 'Could not preview this file.'))
    }
    request.onerror = () => reject(new Error('Network error while uploading the file.'))
    const body = new FormData()
    body.append('file', file)
    request.send(body)
  })

  const previewFile = async () => {
    if (!file) return
    setBusy(true); setMessage('')
    try { setPreview(await uploadFile()); setTab('All') }
    catch (error) { setMessage(error.message) }
    finally { setBusy(false) }
  }
  const cancelImport = async () => {
    setBusy(true); setMessage('')
    try { await api('/api/college/students/import/cancel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ import_id: preview.import_id }) }); setPreview(null); setFile(null); await refreshHistory() }
    catch (error) { setMessage(error.message) }
    finally { setBusy(false) }
  }
  const confirmImport = async () => {
    setBusy(true); setMessage('')
    try {
      const result = await api('/api/college/students/import/confirm', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ import_id: preview.import_id }) })
      setMessage(`${formatCount(result.successful_records)} students imported. Student authentication accounts were not created.`)
      setPreview(null); setFile(null); await refreshHistory()
    } catch (error) { setMessage(error.message) }
    finally { setBusy(false) }
  }
  const downloadTemplate = async format => {
    try {
      const response = await fetch(`/api/college/students/import/template?format=${format}`, { headers: { Authorization: `Bearer ${session.access_token}` } })
      if (!response.ok) { const data = await response.json(); throw new Error(data.detail || 'Could not download the template.') }
      const blob = await response.blob(), url = URL.createObjectURL(blob), anchor = document.createElement('a')
      anchor.href = url; anchor.download = `placeiq-student-template.${format}`; anchor.click(); URL.revokeObjectURL(url)
    } catch (error) { setMessage(error.message) }
  }
  const openImport = async id => {
    try {
      const details = await api(`/api/college/students/import/history/${encodeURIComponent(id)}`)
      setPreview({ ...details, valid_records: details.successful_records || 0 }); setTab('All')
    } catch (error) { setMessage(error.message) }
  }
  const historyMode = !!preview && preview.status !== 'PENDING'
  const visibleTabs = historyMode ? ['All', 'Imported', 'Duplicate', 'Invalid'] : tabs
  const visibleRows = useMemo(() => preview?.records?.filter(row => tab === 'All' || row.status === tab) || [], [preview, tab])
  const counts = preview ? { All: preview.total_records, Valid: preview.valid_records, Imported: preview.valid_records, Duplicate: preview.duplicate_records, Invalid: preview.invalid_records } : {}

  return <>
    <header className="page-heading"><div><h1>Bulk Import Students</h1><p>Upload, review, and import a student roster for your approved college.</p></div></header>
    {message && <p className="import-notice" role="status">{message}<button className="text-btn" aria-label="Dismiss" onClick={() => setMessage('')}>×</button></p>}
    {!supabase && <section className="card"><h2>Admin authentication is not configured</h2><p>Set the Vite Supabase project URL and publishable key before using student imports.</p></section>}
    {supabase && !session && <section className="card import-login"><h2>College Admin sign in</h2><p>Use an account with an approved College Admin membership. Demo sign-in does not grant import access.</p><form onSubmit={async event => { event.preventDefault(); setBusy(true); setMessage(''); const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password }); if (error) setMessage(error.message); setBusy(false) }}>
      <label>Email<input type="email" autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} required/></label>
      <label>Password<input type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} required/></label>
      <button disabled={busy || !authReady}>{busy ? 'Signing in…' : 'Sign in'}</button>
    </form></section>}
    {session && !preview && <>
      <section className="card import-card"><div className="row"><div><h2>Upload a roster</h2><p>Download a template or upload your own student spreadsheet.</p></div><button className="secondary" onClick={() => supabase.auth.signOut()}>Sign out</button></div>
        <div className="import-template"><strong>Download template</strong><button className="secondary" onClick={() => downloadTemplate('xlsx')}>Excel template</button><button className="secondary" onClick={() => downloadTemplate('csv')}>CSV template</button></div>
        <div className={`import-drop${dragging ? ' dragging' : ''}`} onDragOver={event => { event.preventDefault(); setDragging(true) }} onDragLeave={() => setDragging(false)} onDrop={event => { event.preventDefault(); setDragging(false); chooseFile(event.dataTransfer.files?.[0]) }}>
          <input ref={inputRef} type="file" accept=".xlsx,.csv" hidden onChange={event => chooseFile(event.target.files?.[0])}/>
          <strong>Drag and drop an Excel or CSV file</strong><span>or <button className="text-btn" onClick={() => inputRef.current?.click()}>browse files</button></span>
          <small>Maximum 10 MB and 5,000 rows · Required columns: Full Name, Email, PRN, Department, Academic Year · Division is optional</small>
        </div>
        {file && <div className="import-file"><span>{file.name} · {(file.size / 1024).toFixed(0)} KB</span><button className="text-btn" onClick={() => setFile(null)}>Remove</button>{busy && <progress max="100" value={progress}/> }</div>}
        <div className="actions"><span className="muted">Only approved departments in your college are accepted.</span><button disabled={!file || busy} onClick={previewFile}>{busy ? `Uploading ${progress}%` : 'Preview import'}</button></div>
      </section>
      <section className="card"><div className="row"><div><h2>Recent imports</h2><p>Import history is scoped to your approved college.</p></div><button className="secondary" onClick={refreshHistory}>Refresh</button></div>
        {history.length ? <div className="table-scroll"><table><thead><tr><th>Date</th><th>File</th><th>Total</th><th>Successful</th><th>Rejected</th><th>Status</th></tr></thead><tbody>{history.map(item => <tr key={item.import_id} onClick={() => openImport(item.import_id)}><td>{new Date(item.date).toLocaleDateString()}</td><td>{item.file_name}</td><td>{formatCount(item.total_records)}</td><td>{formatCount(item.successful_records)}</td><td>{formatCount(item.duplicate_records + item.invalid_records)}</td><td>{item.status.replaceAll('_', ' ')}</td></tr>)}</tbody></table></div> : <p className="muted">No imports yet.</p>}
      </section>
    </>}
    {session && preview && <section className="card import-card"><div className="row"><div><h2>{historyMode ? 'Import details' : 'Review import'}</h2><p>{preview.file_name} · {historyMode ? preview.status.replaceAll('_', ' ').toLowerCase() : 'Check row issues before confirming.'}</p></div>{historyMode && <button className="secondary" onClick={() => setPreview(null)}>Close</button>}</div>
      <div className="import-stats">{[['Total', preview.total_records], [historyMode ? 'Successful' : 'Valid', preview.valid_records], ['Duplicate', preview.duplicate_records], ['Invalid', preview.invalid_records]].map(([label, value]) => <div className="card" key={label}><small>{label}</small><strong>{formatCount(value)}</strong></div>)}</div>
      <div className="import-tabs">{visibleTabs.map(name => <button key={name} className={tab === name ? 'selected' : 'secondary'} onClick={() => setTab(name)}>{name} ({formatCount(counts[name])})</button>)}</div>
      <div className="table-scroll"><table><thead><tr><th>Row</th><th>Student</th><th>PRN</th><th>Department</th><th>Year</th><th>Status / reason</th></tr></thead><tbody>{visibleRows.slice(0, 200).map(row => <tr key={row.row_number}><td>{row.row_number}</td><td>{row.full_name || '—'}<small>{row.email || 'No email'}</small></td><td>{row.prn || '—'}</td><td>{row.department || '—'}</td><td>{row.academic_year || '—'}</td><td><strong className={`import-status ${row.status.toLowerCase()}`}>{row.status}</strong><small>{row.errors?.join(' ') || 'Ready to import'}</small></td></tr>)}</tbody></table></div>
      {visibleRows.length > 200 && <p className="muted">Showing 200 of {formatCount(visibleRows.length)} rows.</p>}
      {!historyMode && <div className="actions"><button className="secondary" disabled={busy} onClick={cancelImport}>Cancel import</button><button disabled={busy || !preview.valid_records} onClick={confirmImport}>{busy ? 'Importing…' : `Confirm import (${formatCount(preview.valid_records)})`}</button></div>}
    </section>}
  </>
}
