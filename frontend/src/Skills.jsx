import React, { useState } from 'react';
import { Badge, Dialog } from './StudentPages';
import { statusOf } from './demo';

export default function Skills({ data, update }) {
  const [form, setForm] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  function open(type) { setError(''); setNotice(''); setForm(type); }
  function submit(e) {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    const title = values.title.trim();
    if (!title) return setError('Enter a name.');
    if (form === 'claim') {
      if (data.skills.some(s => s.display_name.toLowerCase() === title.toLowerCase())) return setError('This skill is already in your portfolio.');
      update({ ...data, skills: [...data.skills, { skill_id: crypto.randomUUID(), display_name: title, verification_status: 'Claimed', expires_at: null }] });
      setNotice('Skill claimed.');
    } else {
      const url = values.url.trim();
      if (url && !/^https?:\/\//i.test(url)) return setError('Use a link beginning with https:// or http://.');
      const proof = { id: crypto.randomUUID(), title, kind: values.kind, url, skill: values.skill, pending: true };
      const skills = data.skills.map(s => {
        if (s.skill_id === values.skill && ['Observed', 'Claimed'].includes(statusOf(s))) return { ...s, verification_status: 'Evidence-linked' };
        return s;
      });
      update({ ...data, proofs: [...data.proofs, proof], skills });
      setNotice('Evidence submitted for review.');
    }
    setForm('');
  }
  return <><div className="row"><h1>Skills &amp; evidence</h1><div className="actions">
    <button className="secondary" onClick={() => open('claim')}>Claim a skill</button>
    <button disabled={!data.skills.length} onClick={() => open('evidence')}>Submit evidence</button></div></div>
    <section className="card"><h2>Skill portfolio</h2>{!data.skills.length && <p>Claim your first skill to add evidence.</p>}
      {data.skills.map(s => <article key={s.skill_id} className="skill"><div className="row"><h3>{s.display_name}</h3><Badge state={statusOf(s)}/></div>
        {data.proofs.filter(p => p.skill === s.skill_id).map(p => <p key={p.id}>{p.kind} · {p.url ? <a href={p.url} target="_blank" rel="noreferrer">{p.title}</a> : p.title}{p.pending && ' · Awaiting review'}</p>)}
        {s.expires_at && <small>{statusOf(s) === 'Expired' ? 'Expired' : 'Expires'} {new Date(s.expires_at).toLocaleDateString(undefined, { dateStyle: 'medium', timeZone: 'UTC' })}</small>}
      </article>)}</section>
    {form && <Dialog title={form === 'claim' ? 'Claim a skill' : 'Submit evidence'} close={() => setForm('')}>
      <form onSubmit={submit}>{form === 'claim' ? <label>Skill name<input name="title" required maxLength={80}/></label> : <>
        <div className="field"><label htmlFor="proof-skill">Skill</label><select id="proof-skill" name="skill">{data.skills.map(s => <option key={s.skill_id} value={s.skill_id}>{s.display_name}</option>)}</select></div>
        <div className="field"><label htmlFor="proof-kind">Evidence type</label><select id="proof-kind" name="kind"><option>Project link</option><option>Lab work</option><option>Certificate</option></select></div>
        <label>Proof title<input name="title" required maxLength={120}/></label>
        <label>Proof link<input type="url" name="url" required placeholder="https://example.com/project"/></label>
        <small>Student submissions are queued for review.</small></>}
        {error && <p role="alert">{error}</p>}<button>{form === 'claim' ? 'Add skill' : 'Submit for review'}</button>
      </form></Dialog>}
    {notice && <p role="status">{notice}</p>}</>;
}
