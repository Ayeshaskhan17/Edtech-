import React, { useState } from 'react'
import { DataTable, Field, Heading, useWorkspace } from './Workspace'
import { home, names, target, roles, verified, shared, future } from './placement'

const percent = (n, d) => (d ? Math.round((n / d) * 100) + '%' : '—')
export function metrics(rows) {
  const offers = rows.filter((s) => s.salary || s.pipeline === 'Offer').length,
    short = rows.filter((s) => s.shortlisted).length
  const requirements = rows.flatMap((s) => roles[target(s)].map((k) => verified(s, k)))
  const days = rows.filter((s) => s.days != null)
  return [
    ['Placement rate', percent(offers, rows.length)],
    ['Verified coverage', percent(requirements.filter(Boolean).length, requirements.length)],
    ['Offers', offers],
    ['Shortlist to offer', percent(offers, short)],
    [
      'Time to shortlist',
      days.length ? Math.round(days.reduce((n, s) => n + s.days, 0) / days.length) + ' days' : '—',
    ],
    [
      'Recruiter engagement',
      rows.filter((s) => s.shortlisted || s.pipeline).length + ' candidates',
    ],
    [
      'Skill-gap closure rate',
      percent(
        rows.reduce((n, s) => n + (s.baselineGaps || []).filter((k) => verified(s, k)).length, 0),
        rows.reduce((n, s) => n + (s.baselineGaps || []).length, 0),
      ),
    ],
  ]
}
export function Heatmap({ students }) {
  const branches = [...new Set(students.map((s) => s.portfolio.profile.branch))]
  return (
    <div className="card">
      <h2>Cohort verified coverage</h2>
      <DataTable
        columns={['Branch', ...Object.values(names)]}
        rows={branches.map((b) => {
          const group = students.filter((s) => s.portfolio.profile.branch === b)
          return [
            b,
            ...Object.keys(names).map((k) => {
              const n = group.filter((s) => verified(s, k)).length
              return (
                <span className={'heat ' + (n ? 'covered' : '')}>
                  {n}/{group.length}
                </span>
              )
            }),
          ]
        })}
      />
    </div>
  )
}
function fairness(rows, attribute) {
  const groups = new Map()
  for (const s of rows) {
    const key = attribute === 'branch' ? s.portfolio.profile.branch : s[attribute]
    if (!key) continue
    const g = groups.get(key) || [0, 0, 0]
    g[0]++
    g[1] += Number(!!s.shortlisted)
    g[2] += Number(!!s.salary || s.pipeline === 'Offer')
    groups.set(key, g)
  }
  const entries = [...groups.entries()],
    best = [1, 2].map((i) => Math.max(0, ...entries.map(([, a]) => a[i] / a[0])))
  return entries.map(([k, [n, short, offers]]) => {
    const ratios = [short, offers].map((v, i) => (best[i] ? v / n / best[i] : null))
    return [
      k,
      n,
      short,
      percent(short, n),
      offers,
      percent(offers, n),
      ...ratios.map((v) => (v === null ? '—' : v.toFixed(2))),
      ratios.some((v) => v !== null && v < 0.8) ? 'Review' : '—',
    ]
  })
}
async function exportReport(kind, title, sections) {
  const filename = 'EDULINK-demo-report'
  if (kind === 'Excel') {
    const { default: ExcelJS } = await import('exceljs')
    const book = new ExcelJS.Workbook()
    for (const [name, columns, rows] of sections) {
      const sheet = book.addWorksheet(name)
      sheet.addRow([title])
      sheet.addRow(columns)
      rows.forEach((r) => sheet.addRow(r))
      sheet.columns.forEach((c) => {
        c.width = 25
      })
    }
    const url = URL.createObjectURL(
      new Blob([await book.xlsx.writeBuffer()], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
    )
    const a = document.createElement('a')
    a.href = url
    a.download = filename + '.xlsx'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  } else {
    const { jsPDF } = await import('jspdf')
    const pdf = new jsPDF()
    let y = 15
    function line(text) {
      for (const s of pdf.splitTextToSize(text, 180)) {
        if (y > 280) {
          pdf.addPage()
          y = 15
        }
        pdf.text(s, 14, y)
        y += 6
      }
    }
    pdf.setFontSize(12)
    line(title)
    for (const [name, cols, rows] of sections) {
      y += 5
      line(name)
      pdf.setFontSize(9)
      line(cols.join(' | '))
      rows.forEach((r) => line(r.join(' | ')))
    }
    pdf.save(filename + '.pdf')
  }
}
export function Reports() {
  const { all, students, college, t, mutate } = useWorkspace()
  const [scope, setScope] = useState('College'),
    [branch, setBranch] = useState('All'),
    [batch, setBatch] = useState('All'),
    [attribute, setAttr] = useState('gender'),
    [message, setMessage] = useState('')
  const base = scope === 'University' ? all : students,
    options = [...new Set(base.map((s) => s.portfolio.profile.branch))]
  const rows = base.filter(
    (s) =>
      (branch === 'All' || s.portfolio.profile.branch === branch) &&
      (batch === 'All' || String(s.portfolio.profile.year) === batch),
  )
  const period = batch === 'All' ? 'All graduating batches' : 'Graduating batch ' + batch
  const title = [
    'EDULINK demo accreditation report',
    period,
    scope === 'University' ? 'Both colleges' : college,
    branch,
  ].join(' · ')
  const outcomes = rows.map((s) => [
    s.portfolio.profile.name,
    home(s),
    s.portfolio.profile.branch,
    s.portfolio.profile.year,
    s.salary || 0,
    s.salary || s.pipeline === 'Offer' ? 'Placed' : 'Open',
    s.studies ? 'Yes' : 'No',
  ])
  const review = fairness(rows, attribute),
    columns = [
      'Group',
      'Students',
      'Shortlisted',
      'Shortlist rate',
      'Selected',
      'Selection rate',
      'Shortlist ratio',
      'Selection ratio',
      'Flag',
    ]
  const scores = rows.map((s) => {
    const last = s.results?.at(-1),
      first = s.results?.[0]
    return [
      s.portfolio.profile.name,
      ...(last?.scores || ['—', '—', '—']),
      first ? first.scores.reduce((a, b) => a + b) : '—',
      last ? last.scores.reduce((a, b) => a + b) : '—',
      last?.weak.join(', ') || '—',
      s.support ? 'Officer-approved support' : '—',
    ]
  })
  const weakTopics = new Map()
  for (const student of rows) {
    for (const topic of student.results?.at(-1)?.weak || []) weakTopics.set(topic,(weakTopics.get(topic)||0)+1)
  }
  const sections = [
    ['Placement KPIs', ['Measure', 'Value'], metrics(rows)],
    [
      'Outcomes',
      ['Student', 'College', 'Branch', 'Batch', 'Salary INR/year', 'Placement', 'Higher studies'],
      outcomes,
    ],
    [
      'Mock results',
      [
        'Student',
        'Aptitude',
        'Machine',
        'Interview',
        'Before /60',
        'Latest /60',
        'Weak topics',
        'Support',
      ],
      scores,
    ],
    ['Practice priorities', ['Weak topic','Students in latest attempt'], [...weakTopics].sort((a,b)=>b[1]-a[1])],
    ['Fairness ' + attribute, columns, review],
  ]
  async function download(k) {
    try {
      setMessage('Preparing ' + k + '…')
      await exportReport(k, title, sections)
      setMessage(k + ' demo report generated.')
    } catch {
      setMessage('Export failed. Please retry.')
    }
  }
  return (
    <>
      <Heading title="Cohort & accreditation reports">
        NAAC / NIRF-oriented demo outcomes by college, department and graduating batch.
      </Heading>
      <section className="card">
        <div className="filters">
          <Field
            label="Reporting scope"
            options={['College', 'University', 'Department']}
            value={scope}
            onChange={(v) => {
              setScope(v)
              setBranch(v === 'Department' ? students[0]?.portfolio.profile.branch || 'All' : 'All')
            }}
          />
          <Field
            label="Branch"
            value={branch}
            options={scope === 'Department' ? options : ['All', ...options]}
            onChange={setBranch}
          />
          <Field
            label="Reporting period"
            value={batch}
            options={['All', ...new Set(base.map((s) => String(s.portfolio.profile.year)))]}
            onChange={setBatch}
          />
        </div>
        <p>
          {title} · {rows.length} students
        </p>
        <div className="actions">
          <button onClick={() => download('PDF')}>Export PDF</button>
          <button className="secondary" onClick={() => download('Excel')}>
            Export Excel
          </button>
        </div>
        <p role="status">{message}</p>
      </section>
      <Heatmap students={rows} />
      {sections.slice(0, -1).map(([n, c, r]) => (
        <section className="card" key={n}>
          <h2>{n}</h2>
          <DataTable columns={c} rows={r} />
        </section>
      ))}
      <section className="card">
        <h2>Fairness check</h2>
        <p>
          Each group's rate is divided by the highest observed group rate. Ratios below 0.80 trigger
          review. Groups with missing attributes are excluded; small samples warrant investigation.
        </p>
        <Field
          label="Compare groups by"
          value={attribute}
          options={['gender', 'category', 'branch', 'tier']}
          onChange={setAttr}
        />
        <DataTable columns={columns} rows={review} />
        {scope !== 'University' && review.some((r) => r.at(-1) === 'Review') && (
          <button
            disabled={t.queue.some(
              (q) =>
                !q.decision &&
                q.title === 'Disparity · ' + attribute + ' · ' + branch + ' · ' + batch,
            )}
            onClick={() => {
              mutate((t) =>
                t.queue.push({
                  id: crypto.randomUUID(),
                  kind: 'Fairness alert',
                  title: 'Disparity · ' + attribute + ' · ' + branch + ' · ' + batch,
                  detail:
                    title +
                    ' · ' +
                    review
                      .filter((r) => r.at(-1) === 'Review')
                      .map(
                        (r) =>
                          r[0] +
                          ': ' +
                          r[1] +
                          ' students, shortlist ratio ' +
                          r[6] +
                          ', selection ratio ' +
                          r[7],
                      )
                      .join('; '),
                }),
              )
              setMessage('Fairness alert sent to officer review.')
            }}
          >
            Refer disparity for review
          </button>
        )}
        <a href="/officer/reviews">Review fairness proposals →</a>
      </section>
    </>
  )
}
