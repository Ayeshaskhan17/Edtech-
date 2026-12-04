import React, { useState } from 'react'
import { Heading, Field, useWorkspace } from './Workspace'
import { names, roles, shared, verified, target } from './placement'

export function Recruiter() {
  const { t, students, mutate, college } = useWorkspace()
  const [skill, setSkill] = useState('sql'),
    [role, setRole] = useState('All'),
    [batch, setBatch] = useState('All'),
    [selected, select] = useState(''),
    [msg, message] = useState('')
  const visible = students.filter(shared)
  const matches = visible.filter(
    (s) =>
      (skill === 'All' || verified(s, skill)) &&
      (role === 'All' || target(s) === role) &&
      (batch === 'All' || String(s.portfolio.profile.year) === batch) &&
      t.requirements.every((k) => verified(s, k)),
  )
  const candidate = matches.find((s) => s.id === selected) || matches[0]
  if (!t.grants?.[t.driveId])
    return (
      <>
        <Heading title="Recruiter access">{college} · Simulated company workspace</Heading>
        <section className="card">
          <h2>Officer approval required</h2>
          <p>Request access to opt-in student profiles and verified evidence for this college.</p>
          <button
            disabled={t.queue.some((q) => q.kind === 'Recruiter access' && !q.decision)}
            onClick={() =>
              mutate((t) =>
                t.queue.push({
                  id: crypto.randomUUID(),
                  kind: 'Recruiter access',driveId:t.driveId,companyId:'cobalt',
                  title: 'Cobalt Systems · recruiter access',
                  detail:
                    'Request read-only discovery and permission to propose shortlists for ' +
                    college,
                }),
              )
            }
          >
            Request recruiter access
          </button>
          {t.queue
            .filter((q) => q.kind === 'Recruiter access')
            .map((q) => (
              <small key={q.id}>
                {q.decision || 'Pending officer review'} {q.reason}
              </small>
            ))}
        </section>
      </>
    )
  function propose(kind, title, detail) {
    mutate((t) =>
      t.queue.push({
        id: crypto.randomUUID(),
        kind,driveId:t.driveId,companyId:'cobalt',
        title,
        detail,
        student: candidate.id,
        proposedAt: new Date().toISOString(),
      }),
    )
    message('Proposal sent to the officer review queue.')
  }
  return (
    <>
      <Heading title="Discover Candidates">
        {college} · Consenting candidates with current verified evidence.
      </Heading>
      <section className="card">
        <div className="filters">
          <Field
            label="Verified skill"
            options={['All', ...Object.keys(names)]}
            value={skill}
            onChange={setSkill}
          />
          <Field
            label="Candidate role"
            options={['All', ...Object.keys(roles)]}
            value={role}
            onChange={setRole}
          />
          <Field
            label="Graduating batch"
            options={['All', ...new Set(visible.map((s) => String(s.portfolio.profile.year)))]}
            value={batch}
            onChange={setBatch}
          />
        </div>
        <details>
          <summary>
            Role requirements ·{' '}
            {t.requirements.map((k) => names[k]).join(', ') || 'Any verified skill'}
          </summary>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const f = new FormData(e.currentTarget)
              mutate((t) => {
                t.requirements = f.getAll('requirement')
                t.requisition = f.get('requisition')
              })
              message('Role requirements saved.')
            }}
          >
            <label>
              Opening title
              <input
                name="requisition"
                defaultValue={t.requisition || 'Backend Developer'}
                required
              />
            </label>
            {Object.entries(names).map(([k, v]) => (
              <label className="check" key={k}>
                <input
                  type="checkbox"
                  name="requirement"
                  value={k}
                  defaultChecked={t.requirements.includes(k)}
                />
                {v}
              </label>
            ))}
            <button>Save role requirements</button>
          </form>
        </details>
      </section>
      <div className="columns">
        <section className="card">
          <h2>Candidate matches ({matches.length})</h2>
          {matches.map((s) => (
            <button
              key={s.id}
              className={'proposal ' + (candidate.id === s.id ? 'chosen' : '')}
              onClick={() => {
                select(s.id)
                message('')
              }}
            >
              <strong>{s.portfolio.profile.name}</strong>
              <small>
                {target(s)} · {s.portfolio.profile.year}
              </small>
            </button>
          ))}
          {!matches.length && (
            <p>No consenting students meet all current filters and role requirements.</p>
          )}
        </section>
        <section className="card">
          {candidate ? (
            <>
              <h2>{candidate.portfolio.profile.name}</h2>
              <p>
                {target(candidate)} · {candidate.portfolio.profile.branch}
              </p>
              <h3>Why this profile matches</h3>
              {candidate.portfolio.skills
                .filter((k) => verified(candidate, k.skill_id))
                .map((k) => (
                  <div key={k.skill_id}>
                    <strong>{k.display_name} · Verified</strong>
                    {candidate.portfolio.proofs
                      .filter(
                        (p) =>
                          p.skill === k.skill_id && !p.pending && !p.detail?.startsWith('Rejected'),
                      )
                      .map((p) => (
                        <small key={p.id}>
                          {p.url ? (
                            <a href={p.url} target="_blank" rel="noreferrer">
                              {p.title}
                            </a>
                          ) : (
                            p.title
                          )}
                        </small>
                      ))}
                  </div>
                ))}
              <button
                disabled={
                  candidate.shortlisted ||
                  t.queue.some(
                    (q) => q.student === candidate.id && q.kind === 'Shortlist' && !q.decision,
                  )
                }
                onClick={() =>
                  propose(
                    'Shortlist',
                    'Shortlist · ' + candidate.portfolio.profile.name,
                    'Matched role requirements: ' + t.requirements.map((k) => names[k]).join(', '),
                  )
                }
              >
                {candidate.shortlisted ? 'Shortlist approved' : 'Propose shortlist'}
              </button>
              {candidate.shortlisted && (
                <form
                  key={candidate.id}
                  onSubmit={(e) => {
                    e.preventDefault()
                    const f = new FormData(e.currentTarget)
                    propose(
                      'Pipeline',
                      String(f.get('stage')) + ' · ' + candidate.portfolio.profile.name,
                      String(f.get('stage')) + ' | ' + String(f.get('feedback')),
                    )
                  }}
                >
                  <label>
                    Stage
                    <select name="stage">
                      <option>Interview</option>
                      <option>Offer</option>
                    </select>
                  </label>
                  <label>
                    Interview feedback
                    <textarea name="feedback" required />
                  </label>
                  <button>Submit stage for review</button>
                </form>
              )}
              {candidate.pipeline && (
                <p>
                  {candidate.pipeline} · {candidate.feedback}
                </p>
              )}
              {t.queue
                .filter(
                  (q) => q.student === candidate.id && ['Shortlist', 'Pipeline'].includes(q.kind),
                )
                .map((q) => (
                  <small key={q.id}>
                    {q.title} · {q.decision || 'Pending review'}
                  </small>
                ))}
            </>
          ) : (
            <p>Select a matching candidate to inspect proof.</p>
          )}
          <p role="status">{msg}</p>
        </section>
      </div>
    </>
  )
}
