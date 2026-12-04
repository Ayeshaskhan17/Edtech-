import React, { createContext, useContext } from 'react'
import { colleges, fixtures, home, initTenant, roles, target, verified } from './placement'
import { readStore, writeStore } from './demo'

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
  if (store.active) writeStore(store)
  return store
}
export function workspaceValue(store, save, mode) {
  const student = store.accounts.find((a) => a.id === store.active)
  const college = mode === 'Student' && student ? home(student) : store.platform.college
  const students = store.accounts.filter((s) => home(s) === college)
  return {
    student,
    students,
    all: store.accounts,
    platform: store.platform,
    college,
    t: store.platform.tenants[college],
    mutate(fn) {
      const next = structuredClone(store)
      fn(
        next.platform.tenants[college],
        next.accounts.filter((s) => home(s) === college),
        next.accounts.find((a) => a.id === next.active),
      )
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
