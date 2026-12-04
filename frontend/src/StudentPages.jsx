import React, { useEffect, useRef, useState } from 'react';
import { ProfileFields } from './AuthForm';
import { statusOf } from './demo';

import { BadgeCheck, CircleDashed, Eye, History, Link2, CircleCheck, CircleMinus } from 'lucide-react';

export function Badge({ state }) {
  const Icon = { Verified: BadgeCheck, Claimed: CircleDashed, Observed: Eye, Expired: History, 'Evidence-linked': Link2, Connected: CircleCheck }[state] || CircleMinus;
  return <span className={'badge ' + state.toLowerCase()}><Icon size={14}/>{state}</span>;
}

export function Dialog({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => { ref.current.showModal(); }, []);
  return <dialog ref={ref} aria-labelledby="dialog-title" onClose={close}>
    <div className="row"><h2 id="dialog-title">{title}</h2><button aria-label="Close dialog" className="secondary" onClick={close}>×</button></div>
    {children}
  </dialog>;
}

export function Dashboard({ data }) {
  const { profile, skills, proofs } = data;
  const verified = skills.filter(s => statusOf(s) === 'Verified');
  const pending = proofs.filter(p => p.pending);
  const completion = Object.values(profile).filter(Boolean).length * 20;
  return <>
    <section className="welcome"><span className="eyebrow">Student dashboard</span><h1>Welcome, {profile.name.split(' ')[0]}.</h1>
      <p>{profile.branch} · Class of {profile.year}</p></section>
    <div className="stats">{[[completion + '%', 'Profile completion', '/profile'], [verified.length, 'Verified skills', '/skills'], [pending.length, 'Evidence awaiting review', '/skills']].map(([n, label, url]) =>
      <a className="card stat" href={url} key={label}><span>{label}</span><strong>{n}</strong></a>)}</div>
    <div className="columns"><section className="card"><h2>Verified skills</h2>
      {verified.length ? verified.map(s => <div className="item" key={s.skill_id}><strong>{s.display_name}</strong><Badge state="Verified"/></div>) : <p>No verified skills yet.</p>}
      <a href="/skills">View skills &amp; evidence →</a></section>
      <section className="card"><h2>Evidence awaiting review</h2>{pending.length ? pending.map(p =>
        <div className="item" key={p.id}><div><strong>{p.title}</strong><small>{p.kind}</small></div></div>) : <p>No evidence awaiting review.</p>}</section></div>
  </>;
}

export function Profile({ data, update }) {
  const { profile } = data;
  const [editing, setEditing] = useState(false);
  const [preview, setPreview] = useState(false);
  const [notice, setNotice] = useState('');
  function save(e) {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    update({ ...data, profile: { ...profile, name: values.name.trim(), branch: values.branch.trim(), year: Number(values.year), bio: values.bio.trim() } });
    setEditing(false);
    setNotice('Profile saved.');
  }
  return <><h1>Student profile</h1><section className="card">
    {editing ? <form onSubmit={save}><ProfileFields profile={profile} includeEmail={false}/>
      <label>Email<input value={profile.email} readOnly type="email"/></label>
      <div className="field"><label htmlFor="profile-bio">Short bio</label><textarea id="profile-bio" name="bio" defaultValue={profile.bio} maxLength={500} rows={4}/></div>
      <div className="actions"><button>Save profile</button><button type="button" className="secondary" onClick={() => setEditing(false)}>Cancel</button></div>
    </form> : <><div className="row"><div><h2>{profile.name}</h2><p>{profile.email}</p></div>
      <button className="secondary" onClick={() => {setEditing(true); setNotice('');}}>Edit profile</button></div>
      <dl><dt>Branch</dt><dd>{profile.branch}</dd><dt>Graduation year</dt><dd>{profile.year}</dd><dt>Short bio</dt><dd>{profile.bio || 'Add a short bio.'}</dd></dl>
      <div><button onClick={() => setPreview(true)}>Preview resume</button></div></>}
    {notice && <p role="status">{notice}</p>}</section>
    {preview && <Resume data={data} close={() => setPreview(false)}/>}</>;
}

export function Resume({ data: { profile, skills }, close }) {
  return <Dialog title="Resume preview" close={close}><article className="resume">
      <h2>{profile.name}</h2><p>{profile.email}</p><h3>Education</h3><p>{profile.branch} · Class of {profile.year}</p>
      {profile.bio && <><h3>About</h3><p>{profile.bio}</p></>}
      {skills.length > 0 && <><h3>Skills</h3>{skills.map(s => <p key={s.skill_id}>{s.display_name} · {statusOf(s)}</p>)}</>}
    </article><button onClick={()=>window.print()}>Print resume / save PDF</button></Dialog>;
}
