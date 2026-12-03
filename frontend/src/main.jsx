import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';

const tabs = ['All records', 'Valid', 'Duplicate', 'Invalid'];
const pretty = n => new Intl.NumberFormat('en-IN').format(n || 0);

function App() {
  const [status, setStatus] = useState('Checking connection…');
  const [file, setFile] = useState(null);
  const [progress, setProgress] = useState(0);
  const [preview, setPreview] = useState(null);
  const [history, setHistory] = useState([]);
  const [tab, setTab] = useState('All records');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => { fetch('/api/health').then(r => { if (!r.ok) throw Error(); return r.json(); }).then(d => setStatus(d.status === 'ok' ? 'Workspace ready' : 'API unavailable')).catch(() => setStatus('API unavailable')); }, []);
  const loadHistory = async () => {
    try { const r = await fetch('/api/college/students/import/history'); const d = await r.json(); if (!r.ok) throw Error(d.detail || 'Could not load import history.'); setHistory(d.imports || []); }
    catch (e) { setMessage(e.message); }
  };
  useEffect(() => { loadHistory(); }, []);
  const choose = candidate => { setMessage(''); setPreview(null); setProgress(0); if (!candidate) return; if (!/\.(xlsx|csv)$/i.test(candidate.name)) return setMessage('Choose an Excel (.xlsx) or CSV (.csv) file.'); if (candidate.size > 10 * 1024 * 1024) return setMessage('The selected file is larger than 10 MB.'); setFile(candidate); };
  const upload = () => new Promise((resolve, reject) => {
    const request = new XMLHttpRequest(); request.open('POST', '/api/college/students/import/preview'); request.withCredentials = true;
    request.upload.onprogress = event => { if (event.lengthComputable) setProgress(Math.round(event.loaded / event.total * 100)); };
    request.onload = () => { let data = {}; try { data = JSON.parse(request.responseText); } catch {} if (request.status >= 200 && request.status < 300) resolve(data); else reject(Error(data.detail || 'Could not preview this file.')); };
    request.onerror = () => reject(Error('Network error while uploading the file.'));
    const body = new FormData(); body.append('file', file); request.send(body);
  });
  const previewFile = async () => { if (!file) return; setBusy(true); setMessage(''); try { setPreview(await upload()); setTab('All records'); } catch (e) { setMessage(e.message); } finally { setBusy(false); } };
  const confirm = async () => { if (!preview) return; setBusy(true); setMessage(''); try { const r = await fetch('/api/college/students/import/confirm', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ import_id: preview.import_id }) }); const d = await r.json(); if (!r.ok) throw Error(d.detail || 'Import could not be completed.'); setMessage(`${pretty(d.successful_records)} students imported. Student accounts remain separate.`); setPreview(null); setFile(null); await loadHistory(); } catch (e) { setMessage(e.message); } finally { setBusy(false); } };
  const cancelPreview = async () => { if (!preview) return; setBusy(true); setMessage(''); try { const r = await fetch('/api/college/students/import/cancel', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ import_id: preview.import_id }) }); const d = await r.json(); if (!r.ok) throw Error(d.detail || 'Import could not be cancelled.'); setPreview(null); setFile(null); await loadHistory(); } catch (e) { setMessage(e.message); } finally { setBusy(false); } };
  const openHistory = async id => { try { const r = await fetch(`/api/college/students/import/history/${encodeURIComponent(id)}`, { credentials: 'include' }); const d = await r.json(); if (!r.ok) throw Error(d.detail || 'Could not open import details.'); setPreview({ ...d, valid_records: d.successful_records, records: d.records || [] }); setTab('All records'); document.getElementById('top')?.scrollIntoView({ behavior: 'smooth' }); } catch (e) { setMessage(e.message); } };
  const historyMode = preview && preview.status !== 'PENDING';
  const recordTabs = historyMode ? ['All records', 'Imported', 'Duplicate', 'Invalid'] : tabs;
  const shown = preview?.records.filter(r => tab === 'All records' || r.status === tab) || [];
  const counts = preview ? { 'All records': preview.total_records, Valid: preview.valid_records, Imported: preview.valid_records, Duplicate: preview.duplicate_records, Invalid: preview.invalid_records } : {};
  const download = format => { window.location.href = `/api/college/students/import/template?format=${format}`; };

  return <div className="app-shell">
    <aside className="sidebar"><a className="brand" href="#top"><span className="brand-mark">P</span><span>place<span className="brand-light">IQ</span><small>COLLEGE PORTAL</small></span></a>
      <div className="nav-label">WORKSPACE</div><a className="nav-item" href="#overview"><span>◫</span> Overview</a><a className="nav-item active" href="#students"><span>♧</span> Student Management</a><a className="nav-sub active-sub" href="#students">Bulk Import Students</a><a className="nav-item" href="#departments"><span>▦</span> Departments</a><a className="nav-item" href="#reports"><span>▤</span> Reports</a>
      <div className="sidebar-bottom"><div className="college-badge">NC</div><div><b>Northview College</b><small>College Admin</small></div><span className="chevron">⌄</span></div>
    </aside>
    <main id="top" className="main-area"><header className="topbar"><div className="crumb">Student Management <span>/</span> <b>Bulk Import</b></div><div className="top-right"><span className="live-dot"/> {status}<div className="avatar">AS</div></div></header>
      <div className="content" id="students"><div className="page-heading"><div><div className="eyebrow">STUDENT MANAGEMENT</div><h1>Bulk import students</h1><p>Bring your student roster into PlaceIQ in a few simple steps.</p></div><button className="history-button" onClick={() => document.getElementById('history')?.scrollIntoView({ behavior: 'smooth' })}>◷ <span>Import history</span></button></div>
        {message && <div className="notice" role="status"><span>ⓘ</span>{message}<button onClick={() => setMessage('')} aria-label="Dismiss">×</button></div>}
        {!preview ? <><section className="card upload-card"><div className="section-title"><span className="step">1</span><div><h2>Upload your student file</h2><p>Start with a template or upload your own spreadsheet.</p></div></div>
          <div className="template-row"><div className="template-copy"><span className="template-icon">▤</span><div><b>Need a template?</b><small>Use our formatted template to get started.</small></div></div><div className="template-actions"><button onClick={() => download('xlsx')} className="button secondary">↓ <span>Excel template</span></button><button onClick={() => download('csv')} className="button secondary">↓ <span>CSV template</span></button></div></div>
          <div className={`drop-zone ${dragging ? 'dragging' : ''}`} onDragOver={e => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={e => { e.preventDefault(); setDragging(false); choose(e.dataTransfer.files?.[0]); }}>
            <input ref={inputRef} type="file" accept=".xlsx,.csv" hidden onChange={e => choose(e.target.files?.[0])}/><div className="upload-icon">↑</div><h3>Drag and drop your file here</h3><p>or <button className="browse-link" onClick={() => inputRef.current?.click()}>browse files</button> from your computer</p><small>Supported formats: .xlsx, .csv <i>•</i> Maximum file size: 10 MB <i>•</i> Up to 5,000 rows</small>
          </div>
          {file && <div className="file-selected"><span className="file-icon">▤</span><div className="file-meta"><b>{file.name}</b><small>{(file.size / 1024).toFixed(0)} KB · Ready to upload</small></div><button aria-label="Remove file" onClick={() => { setFile(null); setProgress(0); }}>×</button>{busy && <div className="progress"><span style={{ width: `${progress}%` }}/></div>}</div>}
          <div className="upload-footer"><span><span className="shield">♧</span> Your student data is securely processed.</span><button className="button primary" disabled={!file || busy} onClick={previewFile}>{busy ? `Uploading ${progress}%` : 'Preview import'} <span>→</span></button></div>
        </section><section className="card fields-card"><div className="fields-heading"><div><h2>Required file columns</h2><p>Make sure your spreadsheet has these column headers.</p></div><span className="pill">6 columns</span></div><div className="columns-grid">{[['Full Name','Required'],['Email','Required'],['PRN','Required'],['Department','Required'],['Academic Year','Required'],['Division','Optional']].map(([name,tag])=><div className="column-item" key={name}><span className="check">✓</span><b>{name}</b><small className={tag === 'Optional' ? 'optional' : ''}>{tag}</small></div>)}</div></section></> : <section className="card preview-card"><div className="section-title"><span className="step">{historyMode ? '✓' : '2'}</span><div><h2>{historyMode ? 'Import details' : 'Review your import'}</h2><p>{preview.file_name} · {historyMode ? preview.status.replaceAll('_',' ').toLowerCase() : 'Review each row before confirming.'}</p></div></div><div className="summary-grid">{[['Total records',preview.total_records,'neutral'],[historyMode?'Successful records':'Valid records',preview.valid_records,'green'],['Duplicates',preview.duplicate_records,'amber'],['Invalid records',preview.invalid_records,'red']].map(([label,value,color])=><div className="summary-box" key={label}><small>{label}</small><strong className={color}>{pretty(value)}</strong></div>)}</div>
            <div className="tabs">{recordTabs.map(t=><button key={t} className={tab===t?'selected':''} onClick={()=>setTab(t)}>{t}<span>{pretty(counts[t])}</span></button>)}</div>
            <div className="table-wrap"><table><thead><tr><th>ROW</th><th>STUDENT</th><th>PRN</th><th>DEPARTMENT</th><th>ACADEMIC YEAR</th><th>STATUS / REASON</th></tr></thead><tbody>{shown.slice(0,200).map(r=><tr key={r.row_number}><td>{r.row_number}</td><td><b>{r.full_name || '—'}</b><small>{r.email || 'No email'}</small></td><td>{r.prn || '—'}</td><td>{r.department || '—'}</td><td>{r.academic_year || '—'}</td><td><span className={`status-tag ${r.status.toLowerCase()}`}>{r.status}</span>{r.errors?.length ? <small className="row-error">{r.errors.join(' ')}</small> : <small className="row-valid">Ready to import</small>}</td></tr>)}</tbody></table>{shown.length > 200 && <div className="table-more">Showing 200 of {pretty(shown.length)} rows. Download the source file to inspect the rest.</div>}{!shown.length && <div className="table-more">No {tab.toLowerCase()} rows.</div>}</div>
            <div className="preview-footer">{historyMode ? <button className="button secondary" onClick={() => setPreview(null)}>Close details</button> : <><button className="button secondary" disabled={busy} onClick={cancelPreview}>Cancel import</button><button className="button primary" disabled={busy || !preview.valid_records} onClick={confirm}>{busy ? 'Importing…' : `Confirm import (${pretty(preview.valid_records)} students)`} <span>→</span></button></>}</div>
          </section>}
        <section className="card history-card" id="history"><div className="fields-heading"><div><h2>Recent imports</h2><p>Your college’s student import activity.</p></div><button className="text-button" onClick={loadHistory}>↻ Refresh</button></div>{history.length ? <div className="table-wrap"><table><thead><tr><th>DATE</th><th>FILE</th><th>TOTAL</th><th>SUCCESSFUL</th><th>REJECTED</th><th>STATUS</th></tr></thead><tbody>{history.map(h=><tr key={h.import_id} className="history-row" onClick={() => openHistory(h.import_id)} title="Open import details"><td>{new Date(h.date).toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'})}</td><td><b>{h.file_name}</b></td><td>{pretty(h.total_records)}</td><td className="green-text">{pretty(h.successful_records)}</td><td>{pretty(h.duplicate_records+h.invalid_records)}</td><td><span className={`status-tag ${h.status==='COMPLETED'?'valid':'duplicate'}`}>{h.status.replaceAll('_',' ')}</span></td></tr>)}</tbody></table></div> : <div className="empty-history">◷ <span>No imports yet. Your completed uploads will appear here.</span></div>}</section>
        <footer className="page-foot"><span>© 2026 PlaceIQ</span><span>Student accounts are provisioned separately after import.</span></footer>
      </div>
    </main>
  </div>;
}

createRoot(document.getElementById('root')).render(<App/>);
