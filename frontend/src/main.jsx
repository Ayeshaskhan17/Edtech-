import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import AuthForm from './AuthForm';
import PortalEntry from './PortalEntry';
import { BrandLink } from './Brand';
import { Dashboard, Profile } from './StudentPages';
import Skills from './Skills';
import Integrations from './Integrations';
import { writeStore } from './demo';
import { accountRole, authPath, roleInfo, roles } from './demoAuth';
import {Workspace,loadWorkspace,workspaceValue} from './Workspace';
import {Readiness,Drives} from './Readiness';
import {Mock} from './Mock';
import {Reviews,Setup,Intelligence} from './Officer';
import {Reports} from './Reports';
import {Recruiter} from './Recruiter';
import StudentImport from './StudentImport';
import UniversityAdmin from './UniversityAdmin';
import StudentAI from './StudentAI';
import IndustryAI from './IndustryAI';
import {colleges} from './placement';
import {Overview,Demand,Access} from './Admin';
import {CalendarDays, ChartColumn, Mail, ScanLine, Gavel, BriefcaseBusiness, ClipboardList} from 'lucide-react';
import './index.css';

import { GraduationCap, LayoutDashboard, UserRound, Layers3, Plug, ShieldCheck, LogOut, Building2, Menu, Bell, ChevronDown, X } from 'lucide-react';
const pages = [
  ['/dashboard', 'Dashboard', Dashboard, LayoutDashboard], ['/skills', 'My Skill Profile', Skills, Layers3],
  ['/profile', 'Student profile', Profile, UserRound], ['/integrations', 'Integrations', Integrations, Plug],
  ['/readiness','Placement Readiness',Readiness,Layers3], ['/mock','Mock drive',Mock,GraduationCap], ['/drives','My drives',Drives,Building2],
  ['/officer','Overview',Overview,LayoutDashboard], ['/officer/cohorts','Cohorts',Reports,ChartColumn],
  ['/officer/students/import','Bulk Import Students',StudentImport,ClipboardList],
  ['/university','University Admin',UniversityAdmin,Building2],
  ['/ai','AI Career Studio',StudentAI,Layers3],
  ['/officer/ai-industry','AI Industry Analyzer',IndustryAI,ScanLine],
  ['/officer/demand','Industry Demand',Demand,ScanLine], ['/officer/forecast','Placement Forecast',Intelligence,Layers3],
  ['/officer/mock','Mock Drive Setup',Setup,ClipboardList], ['/officer/mailing','Companies & Mailing',Setup,Mail],
  ['/officer/drives','Drives',Setup,CalendarDays], ['/officer/rules','Eligibility Rules',Setup,Gavel],
  ['/officer/access','Recruiter Access',Access,BriefcaseBusiness], ['/officer/reviews','Governance',Reviews,ShieldCheck], ['/officer/reports','Reports',Reports,GraduationCap],
  ['/recruiter','Discover Candidates',Recruiter,UserRound],
  ['/privacy', 'Privacy & consent', Integrations, ShieldCheck],
];
const aliases = {'/officer/setup':'/officer/mock', '/officer/intelligence':'/officer/demand', '/admin':'/officer'};
const pageRole = path => path.startsWith('/officer') ? 'officer' : path==='/recruiter' ? 'recruiter' : 'student';
const findPage = path => pages.find(([url]) => url===(aliases[path] || path));

function App() {
  const [menu, setMenu] = useState(false);
  const [notifications, setNotifications] = useState(false);
  React.useEffect(() => {
    function escape(e) { if (e.key === 'Escape') { setMenu(false); setNotifications(false); } }
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, []);
  const [store, setStore] = useState(loadWorkspace);
  const currentRole = accountRole(store);
  const pathname = location.pathname;
  const requested = findPage(pathname);
  const standaloneImport = pathname === '/officer/students/import';
  const standaloneUniversity = pathname === '/university';
  const standaloneAI = pathname === '/ai' || pathname === '/officer/ai-industry';
  const standaloneRoute = standaloneImport || standaloneUniversity || standaloneAI;
  const [, first, second, extra] = pathname.split('/');
  const legacyRole = (first === 'login' || first === 'register') && roles.includes(second) ? second : null;
  const isAuth = !extra && roles.includes(first) && (second === 'login' || second === 'register');
  const fallback = currentRole ? roleInfo[currentRole].destination : '/';
  const page = standaloneRoute ? requested : requested && currentRole === pageRole(requested[0]) ? requested : findPage(fallback);
  let route = standaloneRoute ? pathname : '/';
  if (!standaloneRoute) {
    if (legacyRole) route = authPath(legacyRole, first);
    else if (pathname === '/register') route = authPath('student', 'register');
    else if (isAuth) route = authPath(first, second);
    else if (requested) route = currentRole ? page[0] : authPath(pageRole(requested[0]), 'login');
  }
  function nextPath(session) {
    const role = accountRole(session);
    const next = new URLSearchParams(location.search).get('next');
    const nextPage = next && findPage(next.split(/[?#]/)[0]);
    return nextPage && pageRole(nextPage[0]) === role ? next : roleInfo[role].destination;
  }
  React.useEffect(() => {
    if (pathname !== route) {
      const suffix = legacyRole || (currentRole && requested?.[0] === route) || isAuth
        ? location.search + location.hash
        : !currentRole && requested ? '?next=' + encodeURIComponent(pathname + location.search + location.hash) : '';
      location.replace(route + suffix);
      return;
    }
    const title = isAuth ? roleInfo[first].label + (second === 'login' ? ' Sign In' : ' Registration')
      : pathname === '/' ? 'Portals' : page?.[1];
    document.title = title + ' | EDULINK';
  }, [pathname, currentRole, route, isAuth, first, second, legacyRole]);
  const mode = currentRole ? roleInfo[currentRole].label : 'Student';
  const routes = currentRole && !standaloneRoute ? pages.filter(([path])=>pageRole(path)===currentRole) : [];
  const account = currentRole==='student' ? store.accounts.find(a=>a.id===store.active) : undefined;
  const save=next=>{writeStore(next);setStore(next)};
  const workspace=workspaceValue(store,save,mode);
  const admin=currentRole==='officer';
  const campuses=admin && workspace.scope==='University' && !['/officer/cohorts','/officer/reports'].includes(route)? colleges:[workspace.college === 'Both colleges' ? store.platform.college : workspace.college];
  React.useEffect(()=>{if(location.hash){document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView()}},[route]);
  function update(portfolio) {
    const changes=[];
    for(const [provider,key] of [['GitHub','connected'],['LeetCode','leetcodeDate']]){
      if(!!portfolio[key]!==!!account.portfolio[key])changes.push(new Date().toISOString()+' · '+provider+' '+(portfolio[key]?'connected':'revoked'));
    }
    const next = { ...store, accounts: store.accounts.map(a => a.id === account.id ? { ...a, portfolio, consent:[...(a.consent||[]),...changes] } : a) };
    writeStore(next);
    setStore(next);
  }
  function signOut(college = store.platform.college) {
    writeStore({ ...store, active: null, platform: { ...store.platform, college } });
    location.replace('/');
  }
  if (pathname !== route) return null;
  if (pathname === '/') return <main className="public-main"><PortalEntry currentRole={currentRole} signOut={() => signOut()}/></main>;
  if (isAuth) return <main className="public-main">{currentRole ? <section className="card auth-layout">
    <h1>{roleInfo[first].label} {second === 'login' ? 'Sign In' : 'Registration'}</h1>
    <p>You are signed in as {roleInfo[currentRole].label}. Sign out to use another account.</p>
    <div className="actions"><a href={fallback}>Continue to dashboard</a><button onClick={() => signOut()}>Sign out</button></div>
    <a href="/">Back to EDULINK</a>
  </section> : <AuthForm register={second==='register'} role={first} getStore={loadWorkspace} nextPath={nextPath}/>}</main>;
  const Page = page[2];
  const profile = account?.portfolio.profile;
  const pending = account?.portfolio.proofs.filter(p => p.pending) || [];
  return <Workspace.Provider value={workspace}><div className="shell">
    {menu && <button className="scrim" aria-label="Dismiss navigation" onClick={() => setMenu(false)}/>}
    <aside id="student-sidebar" className={'sidebar' + (menu ? ' opened' : '')}>
      <BrandLink href={standaloneRoute ? route : fallback}/>
      {admin && !standaloneRoute && <div className="admin-scope"><label>Demo access scope<select aria-label="Demo access scope" value={workspace.scope} onChange={e=>workspace.setScope(e.target.value)}>{['Officer','College','Department','University'].map(v=><option key={v}>{v}</option>)}</select></label>
      {workspace.scope==='Department' && <label>Department<select aria-label="Department" value={workspace.department} onChange={e=>workspace.setDepartment(e.target.value)}>{[...new Set(['Computer Science','Electronics',...store.accounts.map(a=>a.portfolio.profile.branch)])].map(v=><option key={v}>{v}</option>)}</select></label>}</div>}
      <nav aria-label="Workspace navigation">{standaloneRoute ? <a href={route} aria-current="page"><Building2/>{page[1]}</a> : !currentRole ? <a href="/">Back to portals</a> : routes.map(([path,label,,Icon]) =>
        <a key={path} href={path} aria-current={path === route ? 'page' : undefined}><Icon/>{label}</a>)}</nav>
      {!standaloneRoute && currentRole && <button className="logout" onClick={() => signOut()}><LogOut/>Sign out</button>}
    </aside>
    <div className="workspace"><header className="topbar">
      <button className="menu-toggle" aria-label="Toggle navigation" aria-expanded={menu} aria-controls="student-sidebar" onClick={() => setMenu(!menu)}>{menu ? <X/> : <Menu/>}</button>
      <BrandLink mobile href={standaloneRoute ? route : fallback}/>
      {!standaloneRoute && <label className="college" title={workspace.college}><Building2/><select aria-label="College" value={mode==='Student'?workspace.college:store.platform.college} onChange={e=>workspace.setCollege(e.target.value)} disabled={admin && workspace.scope==='University'}>{(mode==='Student'?[workspace.college]:colleges).map(c=><option key={c}>{c}</option>)}</select><ChevronDown size={14}/></label>}
      {admin && !standaloneRoute && <div className="admin-tools"><a href="/officer/reports#fairness">Fairness Review</a><a href="/officer/reviews#audit">Audit Log</a><a href="/officer/reports#exports">Export Report</a></div>}
      {currentRole && !standaloneRoute && mode !== 'Student' && <strong>{mode} · Demo</strong>}
      {account && !standaloneRoute && mode === 'Student' && <div className="identity"><button className="bell" aria-label="Notifications" aria-expanded={notifications} onClick={() => setNotifications(!notifications)}><Bell size={19}/></button>
        {notifications && <section className="popover"><h2>Notifications</h2>{pending.length ? pending.map(p => <p key={p.id}>{p.title} · Pending review</p>) : <p>No pending reviews.</p>}</section>}
        <a className="person" href="/profile"><span className="avatar">{profile.name.split(/\s+/).slice(0,2).map(n => n[0]).join('')}</span><span><strong>{profile.name}</strong><small>B.Tech · {profile.branch}</small></span></a></div>}
    </header><main>{standaloneRoute ? <Page/> : campuses.map(c=><Workspace.Provider key={c+workspace.scope+workspace.department} value={workspaceValue(store,save,mode,c)}>{campuses.length>1 && <h2 className="campus-heading">{c}</h2>}<Page data={account?.portfolio} update={update} signOut={signOut}/></Workspace.Provider>)}</main></div></div></Workspace.Provider>;
}
createRoot(document.getElementById('root')).render(<App/>);
