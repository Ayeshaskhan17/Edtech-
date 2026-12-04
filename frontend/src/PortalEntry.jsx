import React from 'react'
import { BriefcaseBusiness, Building2, GraduationCap, ShieldCheck } from 'lucide-react'
import { Brand } from './Brand'
import { authPath, roleInfo, roles } from './demoAuth'

const icons = { student: GraduationCap, officer: ShieldCheck, recruiter: BriefcaseBusiness }

export default function PortalEntry({ currentRole, signOut }) {
  return <div className="portal-entry">
    <header className="portal-heading">
      <Brand full/>
      <h1>EDULINK portals</h1>
      <p className="muted">Choose your placement portal. This demo uses fictional accounts.</p>
    </header>
    {currentRole && <div className="card portal-session">
      <a href={roleInfo[currentRole].destination}>Continue to {roleInfo[currentRole].label} dashboard</a>
      <button className="secondary" onClick={signOut}>Sign out</button>
    </div>}
    <div className="portal-cards">
      {roles.map(role => {
        const Icon = icons[role]
        const { label } = roleInfo[role]
        return <section className="card portal-card" key={role}>
          <Icon aria-hidden="true" size={25}/>
          <h2>{label}</h2>
          <a className="portal-primary" href={authPath(role, 'login')}>{label} Sign In</a>
          <a className="portal-secondary" href={authPath(role, 'register')}>Register as {label}</a>
        </section>
      })}
      <section className="card portal-card">
        <Building2 aria-hidden="true" size={25}/>
        <h2>University Admin</h2>
        <p className="muted">Manage colleges using an approved University Admin account.</p>
        <a className="portal-primary" href="/university">University Admin Sign In</a>
      </section>
    </div>
  </div>
}
