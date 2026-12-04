import React, { useState } from 'react'
import { DataTable, Heading, useWorkspace, Field } from './Workspace'
import {
  names,
  verified,
  changeDecision,
  pendingProofs,
  employers,
  roles,
  future,
  today,
} from './placement'
import { Heatmap, metrics } from './Reports'

export function Operations() {
  const { students, t, college } = useWorkspace(),
    pending = [...pendingProofs(students, t), ...t.queue.filter((q) => !q.decision)]
  return (
    <>
      <Heading title="Placement Operations">{college} · Officer workspace</Heading>
      <div className="stats">
        {metrics(students)
          .slice(0, 3)
          .map(([name, n]) => (
            <div className="card stat" key={name}>
              <small>{name}</small>
              <strong>{n}</strong>
            </div>
          ))}
      </div>
      <Heatmap students={students} />
      <div className="columns">
        <section className="card">
          <h2>Review queue ({pending.length})</h2>
          {pending.slice(0, 4).map((q) => (
            <div className="item" key={q.id}>
              <strong>{q.title}</strong>
              <small>{q.kind}</small>
            </div>
          ))}
          <a href="/officer/reviews">Open review queue →</a>
        </section>
        <section className="card">
          <h2>Drive calendar</h2>
          {t.calendar.map((e) => (
            <p key={e.slot}>
              {e.slot.replace('T', ' ')} · {e.title}
            </p>
          ))}
          <a href="/officer/setup">Manage drives and invitations →</a>
        </section>
      </div>
    </>
  )
}
export function Reviews() {
  const { t, students, mutate } = useWorkspace()
  const [key, select] = useState(''),
    [msg, message] = useState('')
  const pending = [...pendingProofs(students, t), ...t.queue.filter((q) => !q.decision)]
  const q = pending.find((q) => q.id === key) || pending[0]
  const owner = students.find((s) => s.id === q?.student)
  const proof = owner?.portfolio.proofs.find((p) => p.id === q?.proof)
  function decide(e) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    try {
      mutate((t, a) => changeDecision(t, a, q, f.get('decision'), f.get('reason'), f.get('slot')))
      message('Decision recorded for ' + q.title)
      select('')
    } catch (error) {
      message(error.message)
    }
  }
  return (
    <>
      <Heading title="Officer review queue">
        Inspect the original proposal and record a reason for each decision.
      </Heading>
      <div className="columns">
        <section className="card">
          <h2>Pending ({pending.length})</h2>
          {pending.map((x) => (
            <button
              key={x.id}
              className={'proposal ' + (q?.id === x.id ? 'chosen' : '')}
              onClick={() => {
                select(x.id)
                message('')
              }}
            >
              <strong>{x.title}</strong>
              <small>{x.kind}</small>
            </button>
          ))}
          {!pending.length && <p>No pending proposals.</p>}
        </section>
        <section className="card">
          {q ? (
            <>
              <h2>{q.title}</h2>
              <strong>{q.kind}</strong>
              <p>{q.detail}</p>
              {owner && <p>Student: {owner.portfolio.profile.name}</p>}
              {proof && (
                <p>
                  {proof.kind} ·{' '}
                  {proof.url ? (
                    <a href={proof.url} target="_blank" rel="noreferrer">
                      {proof.title}
                    </a>
                  ) : (
                    proof.title
                  )}
                </p>
              )}
              {q.kind === 'Fairness alert' && (
                <a href="/officer/reports">Inspect group counts and impact ratios</a>
              )}
              <form key={q.id} onSubmit={decide}>
                {q.kind === 'Schedule' && (
                  <>
                    <p>
                      Occupied slots: {t.calendar.map((e) => e.slot.replace('T', ' ')).join(', ')}
                    </p>
                    <label>
                      Proposed slot
                      <input type="datetime-local" name="slot" defaultValue={q.slot} />
                    </label>
                  </>
                )}
                <label>
                  Decision
                  <select name="decision">
                    <option>Approved</option>
                    <option>Rejected</option>
                    <option>Override</option>
                  </select>
                </label>
                <label>
                  Review reason
                  <textarea name="reason" required />
                </label>
                <button>Record decision</button>
              </form>
            </>
          ) : (
            <p>Select a proposal to review.</p>
          )}
          <p role="status">{msg}</p>
        </section>
      </div>
      <section className="card">
        <h2>Decision history</h2>
        <DataTable
          columns={['Original proposal', 'Decision', 'Reason', 'Audit event']}
          rows={t.queue
            .filter((q) => q.decision)
            .map((q) => [
              <details>
                <summary>{q.title}</summary>
                <p>{q.detail}</p>
                <small>{q.id}</small>
                {q.slot && (
                  <p>
                    Requested {q.slot} · Confirmed {q.confirmedSlot || '—'}
                  </p>
                )}
              </details>,
              q.decision,
              q.reason,
              <a href={'#audit-' + encodeURIComponent(q.id)}>View event</a>,
            ])}
        />
      </section>
      <section className="card">
        <h2>Decision audit</h2>
        {t.audit.length ? (
          t.audit.map((a) => (
            <div className="item" id={'audit-' + encodeURIComponent(a.proposal)} key={a.id}>
              <div>
                <strong>{a.text}</strong>
                <small>
                  {a.date} · Proposal {a.proposal} · Event {a.id}
                </small>
              </div>
            </div>
          ))
        ) : (
          <p>No officer decisions yet.</p>
        )}
      </section>
    </>
  )
}
export function Intelligence() {
  const { t, students, mutate } = useWorkspace()
  const [source, setSource] = useState('Cobalt Systems'),
    [note, setNote] = useState('')
  const jobs = {
    'Cobalt Systems': 'Backend Developer · Python services, SQL query design and Git workflows.',
    'Lumen Analytics': 'Data Analyst · SQL analytics, Python and algorithms.',
  }
  const verifiedCount = students.reduce((n, s) => n + Number(verified(s, 'sql')), 0)
  const mock = students.map((s) => s.results?.at(-1)).filter(Boolean)
  const avg = mock.length
    ? mock.reduce((n, r) => n + r.scores.reduce((a, b) => a + b), 0) / mock.length / 60
    : 0
  const progress =
    students.filter((s) => Object.values(s.tasks || {}).includes('Submitted')).length /
    Math.max(1, students.length)
  const forecast = Math.round(
    100 * ((0.45 * verifiedCount) / Math.max(1, students.length) + 0.4 * avg + 0.15 * progress),
  )
  return (
    <>
      <Heading title="Placement intelligence">
        Simulated analysis of synthetic job descriptions and batch outcomes.
      </Heading>
      <div className="columns">
        <section className="card">
          <h2>Industry skill-gap profiler</h2>
          <Field
            label="Job description source"
            value={source}
            options={Object.keys(jobs)}
            onChange={setSource}
          />
          <p>{jobs[source]}</p>
          <button
            onClick={() =>
              mutate((t) => {
                t.demand = source
                t.analyzed = today()
              })
            }
          >
            Analyze sample description
          </button>
          {t.demand && (
            <>
              <h3>{t.demand} · demand vs verified coverage</h3>
              <small>{t.analyzed}</small>
              <DataTable
                columns={['In-demand skill', 'Verified', 'Gap', 'Intervention']}
                rows={Object.keys(names)
                  .filter((k) => jobs[t.demand].toLowerCase().includes(k))
                  .map((k) => {
                    const n = students.filter((s) => verified(s, k)).length
                    return [
                      names[k],
                      n,
                      students.length - n,
                      n < students.length
                        ? 'Run a ' + names[k] + ' assessment lab'
                        : 'Maintain evidence',
                    ]
                  })}
              />
            </>
          )}
        </section>
        <section className="card">
          <h2>Sample batch forecast</h2>
          <strong className="big-number">{forecast}%</strong>
          <p>
            Illustrative range {Math.max(0, forecast - 15)}–{Math.min(100, forecast + 15)}%. This
            uncalibrated estimate uses 45% verified SQL coverage, 40% mean mock score and 15%
            learning submissions.
          </p>
          <p>
            {verifiedCount}/{students.length} verified SQL · {mock.length} mock reports ·{' '}
            {Math.round(progress * 100)}% with project submissions.
          </p>
          <h3>Six-month early support review</h3>
          {students
            .filter((s) => !verified(s, 'sql'))
            .map((s) => (
              <div className="item" key={s.id}>
                <span>
                  {s.portfolio.profile.name}
                  <small>SQL requirement outstanding</small>
                </span>
                <button
                  disabled={
                    t.queue.some(
                      (q) => q.kind === 'Support flag' && q.student === s.id && !q.decision,
                    ) || s.support
                  }
                  className="secondary"
                  onClick={() => {
                    mutate((t) =>
                      t.queue.push({
                        id: crypto.randomUUID(),
                        kind: 'Support flag',
                        student: s.id,
                        title: 'Support review · ' + s.portfolio.profile.name,
                        detail:
                          'Six-month outlook: missing verified SQL; review mock scores before assigning support.',
                      }),
                    )
                    setNote('Support proposal queued.')
                  }}
                >
                  Propose support
                </button>
              </div>
            ))}
          <p role="status">{note}</p>
        </section>
      </div>
    </>
  )
}
export function Setup() {
  const { t, mutate, students } = useWorkspace()
  const [note, setNote] = useState(''),
    [recipients, setRecipients] = useState([]),
    [round, setRound] = useState('Aptitude'),
    [slot, setSlot] = useState('')
  function form(e) {
    e.preventDefault()
    return Object.fromEntries(new FormData(e.currentTarget))
  }
  return (
    <>
      <Heading title="Drive setup & outreach">
        Configure local policies, mock questions, invitations and proposed slots.
      </Heading>
      <div className="columns">
        <section className="card">
          <h2>Eligibility rule v{t.rule.version}</h2>
          <form
            key={t.rule.version}
            onSubmit={(e) => {
              const f = form(e)
              mutate((t) => {
                t.rule = {
                  version: t.rule.version + 1,
                  marks: +f.marks,
                  backlogs: +f.backlogs,
                  skill: f.skill,
                  policy: !!f.policy,
                }
              })
              setNote('New rule version applied.')
            }}
          >
            <label>
              Minimum marks (%)
              <input
                type="number"
                name="marks"
                required
                min="0"
                max="100"
                defaultValue={t.rule.marks}
              />
            </label>
            <label>
              Maximum backlogs
              <input
                type="number"
                name="backlogs"
                min="0"
                max="20"
                required
                defaultValue={t.rule.backlogs}
              />
            </label>
            <label>
              Required verified skill
              <select name="skill" defaultValue={t.rule.skill}>
                {Object.entries(names).map(([k, v]) => (
                  <option value={k} key={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label className="check">
              <input name="policy" type="checkbox" defaultChecked={t.rule.policy} />
              Require placement policy acceptance
            </label>
            <button>Publish demo rule</button>
          </form>
        </section>
        <section className="card">
          <h2>Company visit calendar</h2>
          <DataTable
            columns={['Activity', 'Slot']}
            rows={t.calendar.map((e) => [e.title, e.slot])}
          />
          <p>Sample email · “Please reserve {future(18)} at 10:00 for our interview panel.”</p>
          <button className="secondary" onClick={() => setSlot(future(18) + 'T10:00')}>
            Extract proposed slot
          </button>
          {slot && (
            <form
              onSubmit={(e) => {
                const f = form(e)
                mutate((t) =>
                  t.queue.push({
                    id: crypto.randomUUID(),
                    kind: 'Schedule',
                    slot,
                    title: f.event,
                    detail: 'Proposed from sample company email; requires officer confirmation.',
                  }),
                )
                setSlot('')
                setNote('Calendar proposal queued.')
              }}
            >
              <label>
                Activity
                <select name="event">
                  {['Company visit', 'Shortlist', 'Assessment', 'Interview', 'Offer'].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <label>
                Requested slot
                <input
                  type="datetime-local"
                  required
                  value={slot}
                  onChange={(e) => setSlot(e.target.value)}
                />
              </label>
              {t.calendar.some((e) => e.slot === slot) && (
                <p>Conflict with an existing calendar entry.</p>
              )}
              <button>Queue scheduling proposal</button>
            </form>
          )}
        </section>
        <section className="card">
          <h2>Mock question bank</h2>
          <form
            onSubmit={(e) => {
              const f = form(e)
              mutate((t) =>
                t.bank.push({
                  id: crypto.randomUUID(),
                  round,
                  role: f.role,
                  prompt: f.prompt,
                  answer: f.answer || '',
                  approved: round !== 'Interview',
                }),
              )
              e.target.reset()
              setNote('Question saved.')
            }}
          >
            <Field
              label="Round"
              options={['Aptitude', 'Machine test', 'Interview']}
              value={round}
              onChange={setRound}
            />
            <label>
              Role
              <select name="role">
                {Object.keys(roles).map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </label>
            <label>
              Question
              <textarea
                name="prompt"
                required
                key={round}
                defaultValue={
                  round === 'Interview'
                    ? 'Explain one technical trade-off in a recent role-related project.'
                    : ''
                }
              />
            </label>
            {round !== 'Interview' && (
              <label>
                Expected answer or sample output
                <input name="answer" required />
              </label>
            )}
            <button>{round === 'Interview' ? 'Save simulated AI draft' : 'Add question'}</button>
          </form>
          {t.bank.map((q) => (
            <div className="item" key={q.id}>
              <span>
                {q.prompt}
                <small>
                  {q.role} · {q.round} · {q.approved ? 'Available' : 'Awaiting review'}
                </small>
              </span>
              {!q.approved && (
                <button
                  onClick={() =>
                    mutate((t) => {
                      t.bank.find((x) => x.id === q.id).approved = true
                    })
                  }
                >
                  Approve draft
                </button>
              )}
              <button
                className="text-btn"
                onClick={() =>
                  mutate((t) => {
                    t.bank = t.bank.filter((x) => x.id !== q.id)
                  })
                }
              >
                Remove
              </button>
            </div>
          ))}
          <a href="/officer/reports">Inspect student mock reports →</a>
        </section>
        <section className="card">
          <h2>Company invitations</h2>
          {employers.map((c) => (
            <label className="check" key={c.name}>
              <input
                type="checkbox"
                checked={recipients.includes(c.email)}
                onChange={(e) =>
                  setRecipients(
                    e.target.checked
                      ? [...recipients, c.email]
                      : recipients.filter((x) => x !== c.email),
                  )
                }
              />
              {c.name} · {c.email}
            </label>
          ))}
          <label>
            Invitation template
            <textarea
              value={t.template}
              onChange={(e) =>
                mutate((t) => {
                  t.template = e.target.value
                })
              }
            />
          </label>
          <p>Recipient preview: {recipients.join(', ') || 'Select companies'}</p>
          <button
            disabled={!recipients.length || !t.template.trim()}
            onClick={() => {
              mutate((t) =>
                recipients.forEach((to) => t.mail.push({ to, body: t.template, replied: false })),
              )
              setRecipients([])
              setNote('Invitations simulated locally.')
            }}
          >
            Simulate sending
          </button>
          {t.mail.map((m, i) => (
            <div className="item" key={i}>
              <span>
                {m.to}
                <small>{m.replied ? 'Replied' : 'Sent · demo'}</small>
              </span>
              {!m.replied && (
                <button
                  className="secondary"
                  onClick={() =>
                    mutate((t) => {
                      t.mail[i].replied = true
                    })
                  }
                >
                  Simulate reply
                </button>
              )}
            </div>
          ))}
        </section>
      </div>
      <p role="status">{note}</p>
    </>
  )
}
