import React, { useState } from 'react';
import { repositories } from './demo';

export default function Integrations({ data, update }) {
  const [consent, setConsent] = useState(false);
  const [preview, setPreview] = useState(false);
  function disconnect() {
    setPreview(false);
    setConsent(false);
    update({ ...data, connected: false });
  }
  return <><h1>Integrations</h1><section className="card"><div className="row"><h2>GitHub connection</h2><span className="badge observed">Demo</span></div>
    <p>This read-only demo previews repository names, languages, and project descriptions as potential evidence. It uses sample repositories and makes no requests to GitHub.</p>
    {data.connected ? <><p role="status">Connected to sample repositories</p><div className="actions">
      <button aria-expanded={preview} onClick={() => setPreview(!preview)}>{preview ? 'Hide preview' : 'Preview imported evidence'}</button>
      <button className="secondary" onClick={disconnect}>Disconnect</button></div>
      {preview && <section><h3>Imported evidence preview</h3>{repositories.map(repo => <article className="skill" key={repo.name}>
        <strong>{repo.name}</strong><small>{repo.language}</small><p>{repo.detail}</p></article>)}</section>}</> :
      <><label className="check"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)}/>I consent to previewing read-only repository evidence in this demo.</label>
      <div><button disabled={!consent} onClick={() => update({ ...data, connected: true })}>Connect demo GitHub</button></div></>}
  </section></>;
}
