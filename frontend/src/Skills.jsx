import React, { useState } from 'react';
import { Plus, FileText, GitCommitHorizontal, FlaskConical, UserRoundCheck, Link2, RotateCw, ListFilter } from 'lucide-react';
import { Badge, Dialog, Resume } from './StudentPages';
import { Accounts } from './Integrations';
import { dateLabel, statusOf } from './demo';
import { names } from './placement';

const statuses = ['Verified','Evidence-linked','Claimed','Expired','Observed'];
function summary(skill, proofs) {
  if (skill.confidence === 96 && proofs.some(p => p.id === 'mentor')) return 'Repository tests and mentor review';
  const proof = proofs.at(-1);
  return proof ? proof.title + (proof.pending ? ' · Pending review' : '') : 'No proof yet';
}
function EvidencePanel({ skill, proofs }) {
  return <section className="panel detail"><div className="panel-heading"><h2>{skill ? skill.display_name + ' evidence' : 'Skill evidence'}</h2>{skill && <Badge state={statusOf(skill)}/>}</div>
    <div className="detail-body">{proofs.length ? <ol className="timeline">{proofs.map(p => {
      const Icon = {Repository: GitCommitHorizontal, Tests: FlaskConical, Review: UserRoundCheck}[p.kind] || Link2;
      return <li key={p.id}><span className="event-icon"><Icon size={15}/></span><div><strong>{p.url ? <a href={p.url} target="_blank" rel="noreferrer">{p.title}</a> : p.title}</strong>
        {p.detail && <p>{p.detail}</p>}<small>{[p.date && dateLabel(p.date,true), p.pending && 'Pending review'].filter(Boolean).join(' · ')}</small></div></li>;
    })}</ol> : <p className="muted">{skill ? 'No proof yet. Add evidence for this skill.' : 'Select a skill to see its evidence.'}</p>}
    {skill?.confidence != null && <div className="confidence"><div className="row"><strong>Verification confidence</strong><b>{skill.confidence}%</b></div>
      <progress aria-label="Verification confidence" value={skill.confidence} max="100"/><small>Sample confidence reflects passing repository tests and a mentor sign-off.</small></div>}
      {skill?.expires_at && <small>Re-verification date · {dateLabel(skill.expires_at)}</small>}</div></section>;
}

export default function Skills({ data, update }) {
  const query = new URLSearchParams(location.search);
  const add = query.get('add');
  const requestedSkill = query.get('skill');
  const skillExists = data.skills.some(skill => skill.skill_id === requestedSkill);
  const [selected,setSelected] = useState(skillExists ? requestedSkill : data.skills[0]?.skill_id);
  const [filter,setFilter] = useState('All skills');
  const [form,setForm] = useState(add === 'certificate' ? (data.skills.length ? 'certificate' : 'claim') :
    add === 'evidence' ? (skillExists || (data.skills.length && !requestedSkill) ? 'evidence' : 'claim') : '');
  const [notice,setNotice] = useState('');
  const [error,setError] = useState('');
  const visible = data.skills.filter(s => filter === 'All skills' || statusOf(s) === filter);
  const skill = visible.find(s => s.skill_id === selected) || visible[0];
  function open(which) { setError(''); setNotice(''); setForm(which); }
  function submit(e) {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    const title = values.title.trim();
    if (!title) return setError('Enter a name.');
    if (form === 'claim') {
      if (data.skills.some(s => s.display_name.toLowerCase() === title.toLowerCase())) return setError('This skill is already in your portfolio.');
      const id = Object.keys(names).find(k=>names[k].toLowerCase()===title.toLowerCase()) || crypto.randomUUID();
      update({ ...data, skills:[...data.skills,{skill_id:id,display_name:title,verification_status:'Claimed',expires_at:null}] });
      setSelected(id); setNotice('Skill claimed.');
      if (add === 'evidence') {
        setFilter('All skills'); setForm('evidence'); return;
      }
    } else {
      const url = values.url.trim();
      if (!/^https?:\/\//i.test(url)) return setError('Use an http or https link.');
      const date = new Date().toISOString();
      const proof = { id:crypto.randomUUID(), skill:values.skill, title, kind:values.kind, url, date, pending:true };
      const skills = data.skills.map(s => s.skill_id === values.skill && ['Expired','Claimed','Observed'].includes(statusOf(s))
        ? { ...s, verification_status:'Evidence-linked', expires_at:null, confidence:undefined } : s);
      update({ ...data, skills, proofs:[...data.proofs,proof] });
      setSelected(values.skill); setNotice('Evidence submitted · Pending review.');
    }
    setFilter('All skills'); setForm('');
  }
  return <><div className="page-heading"><div><h1>My Skill Profile</h1><p>Manage your skills, track evidence, and review verification status.</p></div>
    <div className="actions"><button disabled={!data.skills.length} onClick={() => open('evidence')}><Plus/>Add evidence</button>
      <button className="secondary" onClick={() => open('resume')}><FileText/>Generate resume</button></div></div>
    <div className="skill-grid"><section className="panel"><div className="panel-heading"><h2>My Skills ({data.skills.length})</h2>
      <label className="filter"><ListFilter size={15}/><select aria-label="Filter skills" value={filter} onChange={e => setFilter(e.target.value)}>{['All skills',...statuses].map(s => <option key={s}>{s}</option>)}</select></label></div>
      <div className="table-scroll"><table><thead><tr>{['Skill','Status','Proof (evidence)','Review date'].map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>
      {visible.map(s => <tr key={s.skill_id} className={skill?.skill_id === s.skill_id ? 'selected' : ''} onClick={() => setSelected(s.skill_id)}>
        <td><button className="skill-name" aria-pressed={s.skill_id === skill?.skill_id} onClick={() => setSelected(s.skill_id)}>{s.display_name}</button></td>
        <td><Badge state={statusOf(s)}/></td><td>{summary(s,data.proofs.filter(p => p.skill === s.skill_id))}</td>
        <td>{dateLabel(s.review)}{statusOf(s) === 'Expired' && <button className="text-btn refresh" onClick={() => {setSelected(s.skill_id); open('refresh');}}><RotateCw/>Refresh</button>}</td>
      </tr>)}</tbody></table></div>
      {!visible.length && <p className="empty">{data.skills.length ? 'No skills match this filter.' : 'Claim a skill to start your portfolio.'}</p>}
      <div className="panel-foot"><button className="text-btn" onClick={() => open('claim')}><Plus/>Claim a skill</button></div></section>
      <EvidencePanel skill={skill} proofs={data.proofs.filter(p => p.skill === skill?.skill_id)}/></div>
    <Accounts data={data} update={update} onCertificate={() => open(data.skills.length ? 'certificate' : 'claim')}/>
    {notice && <p role="status">{notice}</p>}
    {form === 'resume' && <Resume data={data} close={() => setForm('')}/>}
    {form && form !== 'resume' && <Dialog title={{claim:'Claim a skill',refresh:'Refresh skill evidence',certificate:'Add a certificate',evidence:'Add evidence'}[form]} close={() => setForm('')}>
      <form onSubmit={submit}>{form === 'claim' ? <label>Skill name<input name="title" required maxLength={80} defaultValue={add === 'evidence' ? names[requestedSkill] : ''}/></label> : <>
        <div className="field"><label htmlFor="proof-skill">Skill</label><select id="proof-skill" name="skill" defaultValue={skill?.skill_id}>{data.skills.map(s => <option key={s.skill_id} value={s.skill_id}>{s.display_name}</option>)}</select></div>
        <div className="field"><label htmlFor="proof-kind">Evidence type</label><select id="proof-kind" name="kind" defaultValue={form === 'certificate' ? 'Certificate' : 'Project'}>{['Project','Lab result','Certificate','Competition','Assessment','Mentor sign-off'].map(k=><option key={k}>{k}</option>)}</select></div>
        <label>Proof title<input name="title" required maxLength={120}/></label><label>Proof link<input type="url" name="url" required placeholder="https://example.com/project"/></label></>}
        {error && <p role="alert">{error}</p>}<button>{form === 'claim' ? 'Add skill' : 'Submit for review'}</button>
      </form></Dialog>}</>;
}
