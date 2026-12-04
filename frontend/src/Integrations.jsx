import React, { useState } from 'react';
import { FileBadge, ShieldCheck, Link2, Unlink, Braces } from 'lucide-react';
import { dateLabel, repositories } from './demo';
import { Badge, Dialog } from './StudentPages';
import { Sharing } from './Readiness';

function ProviderIcon({ name }) {
  if (name === 'GitHub') return <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M12 .8a11.2 11.2 0 0 0-3.54 21.83c.56.1.76-.24.76-.54v-2.1c-3.1.67-3.76-1.31-3.76-1.31-.5-1.29-1.24-1.63-1.24-1.63-1.02-.69.08-.68.08-.68 1.12.08 1.71 1.15 1.71 1.15 1 1.71 2.62 1.22 3.25.93.1-.72.39-1.22.71-1.5-2.48-.28-5.09-1.24-5.09-5.52 0-1.22.44-2.22 1.15-3-.11-.29-.5-1.43.11-2.98 0 0 .94-.3 3.08 1.14a10.73 10.73 0 0 1 5.6 0c2.14-1.45 3.08-1.14 3.08-1.14.61 1.55.22 2.69.11 2.98.72.78 1.15 1.78 1.15 3.01 0 4.29-2.61 5.23-5.1 5.51.4.35.76 1.03.76 2.08v3.06c0 .3.2.65.77.54A11.2 11.2 0 0 0 12 .8Z"/></svg>;
  if (name === 'LeetCode') return <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" strokeWidth="2.6" strokeLinecap="round"><path stroke="#20243a" d="m16 2-9 9q-3 3 0 6l4 4q2 2 5-1"/><path stroke="#ed9c24" d="m16 7-2-1q-2-1-4 1l-4 4"/><path stroke="#62677a" d="M12 14h9"/></svg>;
  return <FileBadge/>;
}

export function Accounts({ data, update, onCertificate, showCertificate = true }) {
  const [dialog, setDialog] = useState(null);
  const [consent, setConsent] = useState(false);
  function importRepo(repo) {
    const skill = repo.language.toLowerCase();
    const skills = data.skills.some(s=>s.skill_id===skill) ? data.skills.map(s=>s.skill_id===skill && s.verification_status==='Claimed' ? {...s,verification_status:'Observed'} : s) :
      [...data.skills,{skill_id:skill,display_name:repo.language,verification_status:'Observed',expires_at:null}];
    update({...data,skills,proofs:[...data.proofs,{id:'repo-'+repo.name,skill,title:repo.name,kind:'Repository',detail:repo.detail,date:new Date().toISOString(),pending:true}]});
  }
  function change(name, connected) {
    const date = connected ? new Date().toISOString() : undefined;
    update(name === 'GitHub' ? { ...data, connected, githubDate: date } : { ...data, leetcodeDate: date });
    setDialog(null);
  }
  return <section className="panel"><div className="panel-heading"><h2>Connected accounts</h2></div>
    {['GitHub', 'LeetCode'].map(name => {
      const github = name === 'GitHub';
      const connected = github ? data.connected : !!data.leetcodeDate;
      const date = github ? data.githubDate : data.leetcodeDate;
      return <div className="account-row" key={name}><span className="provider"><ProviderIcon name={name}/></span>
        <div className="account-info"><strong>{name}</strong><small>Read-only access to {github ? 'repositories, commits and test results' : 'problem-solving activity'}.</small></div>
        <div className="account-state"><Badge state={connected ? 'Connected' : 'Disconnected'}/>{connected && date && <small>Since {dateLabel(date)}</small>}</div>
        <div className="actions">{connected && <button className="text-btn" onClick={() => setDialog({name, preview:true})}>Preview</button>}
          <button className="secondary" onClick={() => { if (connected) change(name,false); else {setConsent(false); setDialog({name});} }}>
            {connected ? <Unlink/> : <Link2/>}{connected ? 'Revoke' : 'Connect'}</button></div></div>;
    })}
    {showCertificate && <div className="account-row certificate"><span className="provider"><ProviderIcon/></span><div className="account-info"><strong>Add a certificate</strong><small>Submit a credential as evidence for a skill.</small></div>
      <button className="secondary" onClick={onCertificate}><FileBadge/>Add certificate</button></div>}
    {dialog && <Dialog title={dialog.name + (dialog.preview ? ' evidence preview' : ' consent')} close={() => setDialog(null)}>
      <p>Demo · Read-only access. All activity shown here is synthetic.</p>
      {dialog.preview ? dialog.name === 'GitHub' ? repositories.map(r => <div key={r.name}><strong>{r.name}</strong><small>{r.language} · {r.detail}</small><button disabled={data.proofs.some(p=>p.id==='repo-'+r.name)} onClick={()=>importRepo(r)}>{data.proofs.some(p=>p.id==='repo-'+r.name)?'Imported':'Import sample evidence'}</button></div>) :
        <p><Braces size={16}/> Algorithms · 12 problems solved</p> : <>
        <label className="check"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)}/>Allow read-only access to sample {dialog.name} activity.</label>
        <button disabled={!consent} onClick={() => change(dialog.name,true)}>Connect demo account</button></>}
    </Dialog>}</section>;
}

export default function Integrations(props) {
  const privacy = location.pathname === '/privacy';
  return <><div><h1>{privacy ? 'Privacy & consent' : 'Integrations'}</h1><p className="muted">{privacy ? 'Manage read-only permissions for your student portfolio.' : 'Manage the demo accounts used for skill evidence.'}</p></div>
    <Accounts {...props} showCertificate={!privacy} onCertificate={() => location.assign('/skills?add=certificate')}/>
    {privacy && <><Sharing/><div className="card"><h2><ShieldCheck/> Your demo data</h2><p>Profile edits and submissions are stored in this tab. Revoking access closes the account preview; evidence already in your portfolio stays available.</p></div></>}</>;
}
