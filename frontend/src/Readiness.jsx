import React, { useState } from 'react'
import { useWorkspace, Heading, Field, DataTable } from './Workspace'
import {
  employers,
  roles,
  target,
  verified,
  names,
  eligible,
  conditions,
  today,
  shared,
} from './placement'

export function Readiness() {
  const { student: s, mutate, t } = useWorkspace()
  const company = employers.find((c) => c.name === s.company) || employers[0],
    role = target(s)
  const result = s.results?.at(-1),
    skills = roles[role],
    gaps = skills.filter((k) => !verified(s, k))
  const [proof, setProof] = useState(''),
    [message, setMessage] = useState('')
  const tasks = [
    ...gaps.map((k) => ({ id: k, label: names[k] + ' project', skill: k })),
    ...(result?.weak || []).map((w) => ({
      id: role + '-' + w,
      label: 'Practice ' + w,
      skill: w.startsWith('SQL') ? 'sql' : w.startsWith('Interview') ? 'communication' : w==='Coding practice' ? skills[0] : 'aptitude',
    })),
  ]
  function submit(e) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const task = tasks.find((x) => x.id === proof)
    const title = String(f.get('title')).trim(),
      url = String(f.get('url')).trim()
    if (!title || !/^https?:\/\//i.test(url))
      return setMessage('Enter a project title and an http or https link.')
    mutate((t, all, s) => {
      const p = s.portfolio
      let skill = p.skills.find((x) => x.skill_id === task.skill)
      if (!skill) {
        skill = {
          skill_id: task.skill,
          display_name: names[task.skill] || (task.skill==='communication'?'Communication':'Quantitative aptitude'),
          verification_status: 'Claimed',
          expires_at: null,
        }
        p.skills.push(skill)
      }
      if (!verified(s, task.skill)) {
        skill.verification_status = 'Evidence-linked'
        skill.expires_at = null
      }
      p.proofs.push({
        id: crypto.randomUUID(),
        title,
        url,
        skill: task.skill,
        kind: 'Project',
        pending: true,
        date: today(),
      })
      s.tasks = { ...s.tasks, [task.id]: 'Submitted' }
    })
    setProof('')
    setMessage('Project submitted for officer review.')
  }
  return (
    <>
      <Heading title="Placement Readiness">
        Track your round scores, verified requirements and next practice task.
      </Heading>
      <div><a className="portal-primary eqra-cta" href="/eqra">Build my placement plan</a></div>
      <section className="card">
        <div className="row">
          <h2>Round scores</h2>
          <a href="/mock">{result ? 'Retake mock drive' : 'Take a mock drive'} →</a>
        </div>
        <div className="stats">
          {['Aptitude', 'Machine test', 'Interview'].map((r, i) => (
            <div className="score" key={r}>
              <span>{r}</span>
              <strong>
                {result ? result.scores[i] : '—'} / {[30, 20, 10][i]}
              </strong>
              <small>
                {result
                  ? [30, 20, 10][i] - result.scores[i] + ' marks lost'
                  : 'Awaiting first attempt'}
              </small>
            </div>
          ))}
        </div>
        {result && (
          <p>Practice focus: {result.weak.join(', ') || 'Full marks on the latest attempt'}.</p>
        )}
      </section>
      <div className="columns">
        <section className="card">
          <h2>Company skill gaps</h2>
          <Field
            label="Target company"
            value={company.name}
            options={employers.map((c) => c.name)}
            onChange={(name) => {
              const c = employers.find((x) => x.name === name)
              mutate((t, a, s) => {
                s.company = name
                s.role = c.roles[0]
              })
              setProof('')
            }}
          />
          <Field
            label="Target role"
            value={role}
            options={company.roles}
            onChange={(v) => {
              mutate((t, a, s) => {
                s.role = v
              })
              setProof('')
            }}
          />
          <p>
            {company.name} lists {role}. Your current verified evidence covers{' '}
            {skills.length - gaps.length} of {skills.length} role requirements.
          </p>
          {skills.map((k) => (
            <div className="item" key={k}>
              <strong>{names[k]}</strong>
              <span>
                {verified(s, k) ? 'Matched · Verified' : 'Missing · Submit project proof'}
              </span>
            </div>
          ))}
        </section>
        <section className="card" id="learning-path">
          <h2>Personal learning path</h2>
          {!tasks.length && (
            <p>No outstanding role gaps. Retake a mock to refresh your practice plan.</p>
          )}
          {tasks.map((task) => (
            <div className="task-row" key={task.id}>
              <div>
                <strong>{task.label}</strong>
                <small>
                  {s.tasks?.[task.id] || 'To do'} ·{' '}
                  {gaps.includes(task.id) ? 'Verified skill gap' : 'Latest mock result'}
                </small>
              </div>
              <div className="actions">
                {!s.tasks?.[task.id] && (
                  <button
                    className="secondary"
                    onClick={() =>
                      mutate((t, a, s) => {
                        s.tasks = { ...s.tasks, [task.id]: 'In progress' }
                      })
                    }
                  >
                    Start task
                  </button>
                )}
                <button
                  onClick={() => {
                    setProof(task.id)
                    setMessage('')
                  }}
                >
                  Submit proof
                </button>
              </div>
            </div>
          ))}
          {proof && tasks.some((x) => x.id === proof) && (
            <form onSubmit={submit}>
              <h3>{tasks.find((x) => x.id === proof).label}</h3>
              <label>
                Project title
                <input name="title" required maxLength={120} />
              </label>
              <label>
                Project URL
                <input type="url" name="url" required />
              </label>
              <button>Send for verification</button>
            </form>
          )}
          {message && <p role="status">{message}</p>}
        </section>
      </div>
      <section className="card">
        <h2>Upcoming drive eligibility</h2>
        <p>
          Cobalt Systems · {eligible(s, t) ? 'Eligible' : 'Requirements outstanding'} · Rule v
          {t.rule.version}
        </p>
        <a href="/drives">Inspect eligibility and appeals →</a>
      </section>
    </>
  )
}
export function Drives() {
  const { student: s, t, mutate } = useWorkspace()
  const appeals = t.queue.filter((q) => q.student === s.id && q.kind === 'Eligibility appeal')
  return (
    <>
      <Heading title="My drives">College placement calendar and eligibility decisions.</Heading>
      <section className="card">
        <h2>Upcoming events</h2>
        <DataTable
          columns={['Event', 'Local slot']}
          rows={t.calendar.map((e) => [e.title, e.slot.replace('T', ' ')])}
        />
      </section>
      <section className="card">
        <h2>Cobalt Systems · {eligible(s, t) ? 'Eligible' : 'Not eligible'}</h2>
        <p>Rule version {t.rule.version}</p>
        <DataTable
          columns={['Condition', 'Your input', 'Requirement', 'Decision']}
          rows={conditions(s, t.rule).map((c) => [
            c.label,
            c.input,
            c.required,
            c.pass ? 'Pass' : 'Fail',
          ])}
        />
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const reason = new FormData(e.currentTarget).get('reason').trim()
            if (!reason) return
            mutate((t) =>
              t.queue.push({
                id: crypto.randomUUID(),
                kind: 'Eligibility appeal',
                student: s.id,
                version: t.rule.version,
                title: s.portfolio.profile.name + ' · eligibility appeal',
                detail:
                  reason +
                  ' · Rule v' +
                  t.rule.version +
                  ' · ' +
                  conditions(s, t.rule)
                    .map((c) => c.label + ' ' + c.input)
                    .join(', '),
              }),
            )
            e.target.reset()
          }}
        >
          <label>
            Appeal reason
            <input name="reason" required pattern=".*\S.*" />
          </label>
          <button disabled={appeals.some((q) => !q.decision && q.version === t.rule.version)}>
            Submit appeal
          </button>
        </form>
        {appeals.map((q) => (
          <p key={q.id}>
            Rule v{q.version} · {q.decision || 'Pending review'} · {q.reason || q.detail}
          </p>
        ))}
      </section>
    </>
  )
}
export function Sharing() {
  const { student: s, mutate } = useWorkspace()
  return (
    <section className="card">
      <h2>Recruiter discovery consent</h2>
      <p>
        Allow approved recruiters in your college to see your role, verified skills and supporting
        evidence. Withdrawing removes your profile from discovery.
      </p>
      <label className="check">
        <input
          type="checkbox"
          checked={shared(s)}
          onChange={(e) => {
            const value = e.target.checked
            mutate((t, a, s) => {
              s.sharing = value
              s.consent = [
                ...(s.consent || []),
                today() + ' · Recruiter discovery ' + (value ? 'allowed' : 'withdrawn'),
              ]
            })
          }}
        />
        Share my verified profile
      </label>
      <h3>Consent history</h3>
      {(s.consent || []).length ? (
        s.consent.map((v, i) => <small key={i}>{v}</small>)
      ) : (
        <small>No changes recorded in this demo session.</small>
      )}
      <p>
        Role matches count current verified skills. Learning tasks use your missing requirements and
        the topics you missed in the latest mock.
      </p>
    </section>
  )
}
