import React, { createContext, useContext } from 'react'
import { colleges, fixtures, home, initTenant, roles, target, verified } from './placement'
import { readStore, writeStore } from './demo'
import {prepareAdmin,logEvent,snapshot} from './adminModel'

export const Workspace = createContext(null)
export const useWorkspace = () => useContext(Workspace)
export function loadWorkspace() {
  const store = readStore()
  if (!store.platform) {
    store.accounts.push(...fixtures())
    store.platform = {
      college: colleges[0],
      tenants: Object.fromEntries(colleges.map((c) => [c, initTenant(c)])),
    }
  }
  for (const s of store.accounts) s.baselineGaps ??= roles[target(s)].filter((k) => !verified(s, k))
  for(const c of colleges) prepareAdmin(store.platform.tenants[c],c,store.accounts.filter(s=>home(s)===c))
  if (store.active) writeStore(store)
  return store
}
export function workspaceValue(store, save, mode, campus) {
  const student = store.accounts.find((a) => a.id === store.active)
  const college = campus || (mode === 'Student' && student ? home(student) : store.platform.college)
  const scope=mode==='T&P Officer' ? store.platform.scope || 'Officer' : 'College'
  const aggregate=scope==='University' && ['/officer/reports','/officer/cohorts'].includes(location.pathname)
  const campusStudents=store.accounts.filter(s=>home(s)===college)
  const department=store.platform.department||'Computer Science'
  const students=(aggregate?store.accounts:campusStudents).filter(s=>scope!=='Department'||s.portfolio.profile.branch===department)
  const tenant=store.platform.tenants[college]
  const visible=q=>!q.student||students.some(s=>s.id===q.student)
  const scopedTenant=scope==='Department'?{...tenant,queue:tenant.queue.filter(visible),audit:tenant.audit.filter(a=>!tenant.queue.some(q=>q.id===a.proposal&&!visible(q)))}:tenant
  return {
    student,
    students,
    all: students, scope, department,
    reviewHref(id) {
      const query=new URLSearchParams({item:id,campus:college})
      return '/officer/reviews?'+query
    },
    setScope(value){save({...store,platform:{...store.platform,scope:value}})},
    setDepartment(value){save({...store,platform:{...store.platform,department:value}})},
    platform: store.platform,
    college:aggregate?'Both colleges':college,
    t: scopedTenant,
    mutate(fn) {
      const next = structuredClone(store)
      const t=next.platform.tenants[college]
      fn(
        t,
        next.accounts.filter((s) => students.some(v=>v.id===s.id)),
        next.accounts.find((a) => a.id === next.active),
      )
      if(t.rule.version!==tenant.rule.version){
        t.versions.push(snapshot(t.rule,next.accounts.filter(s=>home(s)===college)))
        logEvent(t,'T&P Officer','Published eligibility rule v'+t.rule.version)
      }
      for(const q of t.queue.filter(q=>!tenant.queue.some(prev=>prev.id===q.id)&&!q.decision)){
        q.companyId??=q.kind==='Schedule'?'lumen':'cobalt'
        q.driveId??=q.kind==='Schedule'?t.driveId.replace('cobalt','lumen'):t.driveId
        logEvent(t,['Schedule','Support flag','Fairness alert'].includes(q.kind)?'Demo agent':mode,'Proposed '+q.title,q.id)
      }
      save(next)
    },
    setCollege(value) {
      save({ ...store, platform: { ...store.platform, college: value } })
    },
  }
}
export function Heading({ title, children }) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        {children && <p>{children}</p>}
      </div>
    </div>
  )
}
export function Field({ label, value, onChange, options }) {
  return (
    <label>
      {label}
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </label>
  )
}
export function DataTable({ columns, rows, empty = 'No records in this view.' }) {
  return rows.length ? (
    <div className="report-table">
      <table>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((v, j) => (
                <td key={j} data-label={columns[j]}>
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <p className="muted">{empty}</p>
  )
}
