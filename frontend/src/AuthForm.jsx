import React, { useState } from 'react'
import { Brand } from './Brand'
import { writeStore } from './demo'
import { colleges } from './placement'
import { authPath, demoPassword, pendingMessage, registerAccount, roleInfo, signIn, WrongRoleError } from './demoAuth'

export function ProfileFields({ profile = {}, includeEmail = true }) {
  return <>
    <label>Name<input name="name" required pattern=".*\S.*" maxLength={100} defaultValue={profile.name} autoComplete="name" /></label>
    {includeEmail && <label>Email<input name="email" type="email" required defaultValue={profile.email} autoComplete="email" /></label>}
    <div className="pair"><label>Branch<input name="branch" required pattern=".*\S.*" maxLength={100} defaultValue={profile.branch} /></label>
    <label>Graduation year<input name="year" type="number" min="1900" max="2100" required defaultValue={profile.year} /></label></div>
  </>;
}

const emailLabels = { student:'College email', officer:'Official college email', recruiter:'Work email' }

export default function AuthForm({ register, role, getStore, nextPath }) {
  const [notice, setNotice] = useState(new URLSearchParams(location.search).has('registered') ? 'Student account created. Sign in with your college email.' : '')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const label = roleInfo[role]?.label
  async function submit(event) {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(event.currentTarget))
    setError(null)
    setNotice('')
    setBusy(true)
    try {
      if (register) {
        writeStore(await registerAccount(getStore(), role, values))
        if (role === 'student') location.replace(authPath(role, 'login') + '?registered=1')
        else setSubmitted(true)
      } else {
        const session = await signIn(getStore(), role, values.email.trim().toLowerCase(), values.password)
        writeStore(session)
        location.replace(nextPath(session))
      }
    } catch (err) { setError(err) }
    finally { setBusy(false) }
  }
  return <div className="auth-layout"><section className="card auth"><Brand full/>
    <h1>{register ? label + ' Registration' : label + ' Sign In'}</h1>
    <p className="muted">Demo authentication · Use fictional details. Accounts are saved in this browser tab.</p>
    {submitted ? <><h2 role="status">{pendingMessage[role]}</h2><p>Your demo access request was saved. A pending account cannot open the dashboard.</p></> :
    <form onSubmit={submit}>
      {register && <label>Full name<input name="name" required maxLength={100} autoComplete="name"/></label>}
      <label>{register ? emailLabels[role] : 'Email'}<input name="email" type="email" required autoComplete="email" maxLength={254}/></label>
      {register && role!=='recruiter' && <label>College<select name="college" aria-label="College" required defaultValue=""><option value="" disabled>Choose a college</option>{colleges.map(c=><option key={c}>{c}</option>)}</select></label>}
      {register && role==='student' && <div className="pair"><label>Branch<input name="branch" required maxLength={100}/></label>
        <label>Graduation year<input name="year" type="number" min="1900" max="2100" required/></label></div>}
      {register && role==='recruiter' && <label>Company name<input name="company" autoComplete="organization" maxLength={100} required/></label>}
      {register && role!=='student' && <label>Designation<input name="designation" autoComplete="organization-title" maxLength={100} required/></label>}
      <label>Password<input name="password" type="password" required minLength={register?8:undefined} maxLength={128} autoComplete={register?'new-password':'current-password'}/></label>
      {register && <><small>Use at least 8 characters.</small><label>Confirm password<input name="confirm" type="password" required autoComplete="new-password" maxLength={128}/></label></>}
      <button disabled={busy}>{busy?'Please wait…':register?(role==='student'?'Create student account':'Request '+label+' access'):'Sign in'}</button>
    </form>}
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert">{error.message} {error instanceof WrongRoleError && <a href={authPath(error.role, "login")}>Go to {roleInfo[error.role].label} Sign In</a>}</p>}
    {register ? <a href={authPath(role,'login')}>Back to {label} Sign In</a> : <>
      <a href={authPath(role,'register')}>Register as {label}</a>
      <details className="demo-credentials"><summary>{label} demo credentials</summary><p>Email <code>{roleInfo[role].email}</code></p><p>Password <code>{demoPassword}</code></p>
      <button className="secondary" disabled={busy} onClick={e=>{
        const form=e.currentTarget.closest('section').querySelector('form')
        form.elements.email.value=roleInfo[role].email
        form.elements.password.value=demoPassword
        form.requestSubmit()
      }}>Sign in with {label} demo account</button></details>
    </>}
    <a href="/">Back to EDULINK</a>
  </section></div>
}
