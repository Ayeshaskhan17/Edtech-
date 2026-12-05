import React, { useState } from 'react'
import { Heading, useWorkspace, DataTable } from './Workspace'
import { roles, target, today } from './placement'

function questionSet(student, role, attempt, bank) {
  const seed = Array.from(student.id + role).reduce(
    (h, c) => (h * 31 + c.charCodeAt(0)) >>> 0,
    attempt + 1,
  )
  const aptitude = Array.from({ length: 30 }, (_, i) => {
    const a = 3 + (seed % 43) + i,
      b = 2 + ((seed + i) % 8)
    const variants = [
      ['Ratios', 'A batch has ' + a + ' teams of ' + b + ' students. How many students?', a * b],
      ['Percentages', 'Find 20% of ' + a * 5 + '.', a],
      ['Sequences', 'Next term: ' + a + ', ' + (a + b) + ', ' + (a + 2 * b) + ', …', a + 3 * b],
      ['Averages', 'Average of ' + a + ' and ' + (a + 2 * b) + '?', a + b],
      ['Rates', 'At ' + b + ' items per minute, how many items in ' + a + ' minutes?', a * b],
    ]
    const [topic, prompt, answer] = variants[(i + seed) % 5]
    return { topic, prompt, answer: String(answer) }
  })
  const custom = bank.filter((x) => !x.archived && x.approved && x.role === role)
  custom
    .filter((x) => x.round === 'Aptitude')
    .slice(-5)
    .forEach((q, i) => {
      aptitude[i] = { ...q, topic: 'Question bank' }
    })
  const coding = [
    {
      prompt: 'Write a function that counts distinct items. Give its output for [2,2,5,7].',
      answer: '3',
    },
    {
      prompt:
        'Write a function returning the second largest distinct number. Give its output for [8,3,5,8].',
      answer: '5',
    },
  ]
  custom
    .filter((x) => x.round === 'Machine test')
    .slice(-2)
    .forEach((q, i) => (coding[i] = q))
  const interview = {
    'Backend Developer': 'Explain how a database index changes a query plan.',
    'Data Analyst': 'How would you validate a trend in a small dataset?',
    'Platform Engineer': 'How would you roll back a failed deployment?',
  }
  const draft = custom.filter((x) => x.round === 'Interview').at(-1)
  return { aptitude, coding, interview: draft?.prompt || interview[role] }
}
export function Mock() {
  const { student: s, t, mutate } = useWorkspace()
  const requestedRole = new URLSearchParams(location.search).get('role')
  const role = requestedRole && Object.hasOwn(roles, requestedRole) ? requestedRole : t.mockDrive?.role || target(s)
  const run = s.mock
  const history = s.results || []
  const [notice, setNotice] = useState('')
  function start() {
    mutate((t, all, s) => {
      s.mock = {
        role,
        stage: 0,
        index: 0,
        questions: questionSet(s, role, history.length, t.bank),
        answers: [],
        code: [],
        interview: '',
      }
    })
    setNotice('')
  }
  function save(event) {
    event.preventDefault()
    const f = new FormData(event.currentTarget)
    mutate((t, all, s) => {
      const r = s.mock
      if (r.stage === 0) {
        r.answers[r.index] = String(f.get('answer') || '').trim()
        if (++r.index === 30) {
          r.stage = 1
          r.index = 0
        }
      } else if (r.stage === 1) {
        r.code.push({
          solution: String(f.get('code')).trim(),
          output: String(f.get('output')).trim(),
        })
        if (++r.index === 2) {
          r.stage = 2
          r.index = 0
        }
      } else {
        const missed = r.questions.aptitude.filter(
          (q, i) => q.answer.toLowerCase() !== r.answers[i].toLowerCase(),
        )
        const coding = r.questions.coding.reduce(
          (n, q, i) =>
            n + (r.code[i].solution.length >= 20 ? 5 : 0) + (q.answer === r.code[i].output ? 5 : 0),
          0,
        )
        const explanation = String(f.get('response')).trim(),
          example = String(f.get('example')).trim()
        const interview = (explanation.length >= 35 ? 5 : 0) + (example.length >= 20 ? 5 : 0)
        const weak = [...new Set(missed.map((q) => q.topic))]
        if (coding < 20) weak.push('Coding practice')
        if (interview < 10) weak.push('Interview explanations')
        s.results = [
          ...(s.results || []),
          { role: r.role, date: today(), scores: [30 - missed.length, coding, interview], weak },
        ]
        delete s.mock
      }
    })
  }
  return (
    <>
      <Heading title="Mock drive">Three-round practice · simulated grading</Heading>
      {!run ? (
        <section className="card">
          <h2>{!requestedRole && t.mockDrive ? t.mockDrive.title : role}</h2>{!requestedRole && t.mockDrive && <p>{role} · {t.mockDrive.date}</p>}
          <p>
            30 aptitude questions, two coding problems and one role interview. Answers are saved
            after each step.
          </p>
          <div>
            <button onClick={start}>
              {history.length ? 'Retake mock drive' : 'Start mock drive'}
            </button>
          </div>
        </section>
      ) : (
        <section className="card">
          <h2>
            {['Aptitude', 'Machine test', 'Role interview'][run.stage]} · {run.role}
          </h2>
          <form key={run.stage + '-' + run.index} onSubmit={save}>
            {run.stage === 0 ? (
              <>
                <small>
                  Question {run.index + 1} of 30 · {run.questions.aptitude[run.index].topic}
                </small>
                <h3>{run.questions.aptitude[run.index].prompt}</h3>
                <label>
                  Your answer
                  <input name="answer" maxLength={100} required />
                </label>
              </>
            ) : run.stage === 1 ? (
              <>
                <small>Problem {run.index + 1} of 2 · 10 marks</small>
                <h3>{run.questions.coding[run.index].prompt}</h3>
                <label>
                  Solution
                  <textarea name="code" required />
                </label>
                <label>
                  Sample output
                  <input name="output" required />
                </label>
                <small>
                  Demo rubric: five marks for a solution of at least 20 characters and five for the
                  expected output. Code stays as text.
                </small>
              </>
            ) : (
              <>
                <h3>{run.questions.interview}</h3>
                <label>
                  Explanation
                  <textarea name="response" required />
                </label>
                <label>
                  Concrete example
                  <textarea name="example" required />
                </label>
                <small>
                  Demo rubric: five marks each for an explanation of 35 characters and an example of
                  20 characters.
                </small>
              </>
            )}
            <button>{run.stage === 2 ? 'Finish mock drive' : 'Save and continue'}</button>
            {run.stage === 0 && (
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  mutate((t, a, s) => {
                    while (s.mock.answers.length < 30) s.mock.answers.push('')
                    s.mock.stage = 1
                    s.mock.index = 0
                  })
                  setNotice('Remaining questions recorded as unanswered.')
                }}
              >
                Finish aptitude with unanswered questions
              </button>
            )}
          </form>
        </section>
      )}
      {notice && <p role="status">{notice}</p>}
      {history.length > 0 && (
        <section className="card">
          <h2>Personal report</h2>
          <DataTable
            columns={['Attempt', 'Aptitude /30', 'Machine /20', 'Interview /10', 'Weak topics']}
            rows={history.map((r, i) => [i + 1, ...r.scores, r.weak.join(', ') || 'Full marks'])}
          />
          <a href="/readiness">See marks lost and learning path →</a>
        </section>
      )}
    </>
  )
}
