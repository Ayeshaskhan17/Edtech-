import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import AuthForm from './AuthForm';
import { BrandLink } from './Brand';
import { Dashboard, Profile } from './StudentPages';
import Skills from './Skills';
import Integrations from './Integrations';
import { writeStore } from './demo';
import {Workspace,loadWorkspace,workspaceValue} from './Workspace';
import {Readiness,Drives} from './Readiness';
import {Mock} from './Mock';
import {Reviews,Setup,Intelligence} from './Officer';
import {Reports} from './Reports';
import {Recruiter} from './Recruiter';
import StudentImport from './StudentImport';
import UniversityAdmin from './UniversityAdmin';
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
  ['/officer/demand','Industry Demand',Demand,ScanLine], ['/officer/forecast','Placement Forecast',Intelligence,Layers3],
  ['/officer/mock','Mock Drive Setup',Setup,ClipboardList], ['/officer/mailing','Companies & Mailing',Setup,Mail],
  ['/officer/drives','Drives',Setup,CalendarDays], ['/officer/rules','Eligibility Rules',Setup,Gavel],
  ['/officer/access','Recruiter Access',Access,BriefcaseBusiness], ['/officer/reviews','Governance',Reviews,ShieldCheck], ['/officer/reports','Reports',Reports,GraduationCap],
  ['/recruiter','Discover Candidates',Recruiter,UserRound],
  ['/privacy', 'Privacy & consent', Integrations, ShieldCheck],
];
function App() {
  const [menu, setMenu] = useState(false);
  const [notifications, setNotifications] = useState(false);
  React.useEffect(() => {
    function escape(e) { if (e.key === 'Escape') { setMenu(false); setNotifications(false); } }
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, []);
  const [store, setStore] = useState(loadWorkspace);
  const account = store.accounts.find(a => a.id === store.active);
  const standaloneImport = location.pathname === '/officer/students/import';
  const standaloneUniversity = location.pathname === '/university';
  const standaloneRoute = standaloneImport || standaloneUniversity;
  const aliases={'/officer/setup':'/officer/mock','/officer/intelligence':'/officer/demand','/admin':'/officer'};
  const page = pages.find(([path]) => path === (aliases[location.pathname]||location.pathname)) || pages[0];
  const register = !account && location.pathname === '/register';
  const route = standaloneRoute ? page[0] : account ? page[0] : register ? '/register' : '/login';
  React.useEffect(() => {
    if (location.pathname !== route) {
      const requested = pages.some(([path]) => path === location.pathname);
      const next = !account && requested ? '?next=' + encodeURIComponent(location.pathname + location.search) : '';
      history.replaceState(null, '', route + next);
    }
    document.title = (account || standaloneRoute ? page[1] : register ? 'Register' : 'Student sign in') + ' | EDULINK';
  }, [account, page, route, register]);
  const mode=page[0].startsWith('/officer')?'T&P Officer':page[0]==='/recruiter'?'Recruiter':'Student';
  const routes=pages.filter(([path])=>mode==='T&P Officer'?path.startsWith('/officer'):mode==='Recruiter'?path==='/recruiter':!path.startsWith('/officer')&&path!=='/recruiter');
  const save=next=>{writeStore(next);setStore(next)};
  const workspace=workspaceValue(store,save,mode);
  const admin=account && mode==='T&P Officer';
  const campuses=admin && workspace.scope==='University' && !['/officer/cohorts','/officer/reports'].includes(route)? colleges:[store.platform.college];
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
  function logout() {
    writeStore({ ...store, active: null });
    location.replace('/login');
  }
  const Page = page[2];
  const profile = account?.portfolio.profile;
  const pending = account?.portfolio.proofs.filter(p => p.pending) || [];
  return <Workspace.Provider value={workspace}><div className="shell">
    {menu && <button className="scrim" aria-label="Dismiss navigation" onClick={() => setMenu(false)}/>}
    <aside id="student-sidebar" className={'sidebar' + (menu ? ' opened' : '')}>
      <BrandLink href={!standaloneRoute && account ? '/skills' : standaloneUniversity ? '/university' : standaloneImport ? '/officer/students/import' : '/login'}/>
      {account && !standaloneRoute && <label className="portal-switch">Demo workspace<select aria-label="Demo workspace" value={mode} onChange={e=>location.assign({'Student':'/readiness','T&P Officer':'/officer','Recruiter':'/recruiter'}[e.target.value])}>{['Student','T&P Officer','Recruiter'].map(m=><option key={m}>{m}</option>)}</select></label>}
      {admin && !standaloneRoute && <div className="admin-scope"><label>Demo access scope<select value={workspace.scope} onChange={e=>workspace.setScope(e.target.value)}>{['Officer','College','Department','University'].map(v=><option key={v}>{v}</option>)}</select></label>
      {workspace.scope==='Department' && <label>Department<select value={workspace.department} onChange={e=>workspace.setDepartment(e.target.value)}>{[...new Set(['Computer Science','Electronics',...store.accounts.map(a=>a.portfolio.profile.branch)])].map(v=><option key={v}>{v}</option>)}</select></label>}</div>}
      <nav aria-label="Workspace navigation">{standaloneRoute ? <a href={route} aria-current="page"><Building2/>{page[1]}</a> : account ? routes.map(([path,label,,Icon]) =>
        <a key={path} href={path} aria-current={path === route ? 'page' : undefined}><Icon/>{label}</a>) :
        standaloneImport ? <a href="/officer/students/import" aria-current="page"><ClipboardList/>Bulk Import Students</a> :
        <><a href="/login" aria-current={!register ? 'page' : undefined}><UserRound/>Student sign in</a>
        <a href="/register" aria-current={register ? 'page' : undefined}><GraduationCap/>Registration</a>
        <a href="/university"><Building2/>University Admin</a></>}</nav>
      {account && !standaloneRoute && <button className="logout" onClick={logout}><LogOut/>Sign out</button>}
    </aside>
    <div className="workspace"><header className="topbar">
      <button className="menu-toggle" aria-label="Toggle navigation" aria-expanded={menu} aria-controls="student-sidebar" onClick={() => setMenu(!menu)}>{menu ? <X/> : <Menu/>}</button>
      <BrandLink mobile href={!standaloneRoute && account ? '/skills' : standaloneUniversity ? '/university' : standaloneImport ? '/officer/students/import' : '/login'}/>
      {!standaloneRoute && <label className="college" title={workspace.college}><Building2/><select aria-label="College" value={mode==='Student'?workspace.college:store.platform.college} onChange={e=>workspace.setCollege(e.target.value)} disabled={admin && workspace.scope==='University'}>{(mode==='Student'?[workspace.college]:colleges).map(c=><option key={c}>{c}</option>)}</select><ChevronDown size={14}/></label>}
      {admin && !standaloneRoute && <div className="admin-tools"><a href="/officer/reports#fairness">Fairness Review</a><a href="/officer/reviews#audit">Audit Log</a><a href="/officer/reports#exports">Export Report</a></div>}
      {account && !standaloneRoute && mode !== 'Student' && <strong>{mode} · Demo</strong>}
      {account && !standaloneRoute && mode === 'Student' && <div className="identity"><button className="bell" aria-label="Notifications" aria-expanded={notifications} onClick={() => setNotifications(!notifications)}><Bell size={19}/></button>
        {notifications && <section className="popover"><h2>Notifications</h2>{pending.length ? pending.map(p => <p key={p.id}>{p.title} · Pending review</p>) : <p>No pending reviews.</p>}</section>}
        <a className="person" href="/profile"><span className="avatar">{profile.name.split(/\s+/).slice(0,2).map(n => n[0]).join('')}</span><span><strong>{profile.name}</strong><small>B.Tech · {profile.branch}</small></span></a></div>}
    </header><main>{standaloneRoute ? <Page/> : account ? campuses.map(c=><Workspace.Provider key={c+workspace.scope+workspace.department} value={workspaceValue(store,save,mode,c)}>{campuses.length>1 && <h2 className="campus-heading">{c}</h2>}<Page data={account.portfolio} update={update}/></Workspace.Provider>) : <AuthForm register={register}/>}</main></div></div></Workspace.Provider>;
}
createRoot(document.getElementById('root')).render(<App/>);
