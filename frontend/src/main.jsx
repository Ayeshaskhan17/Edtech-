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
import {Operations,Reviews,Setup,Intelligence} from './Officer';
import {Reports} from './Reports';
import {Recruiter} from './Recruiter';
import {colleges} from './placement';
import './index.css';

import { GraduationCap, LayoutDashboard, UserRound, Layers3, Plug, ShieldCheck, LogOut, Building2, Menu, Bell, ChevronDown, X } from 'lucide-react';
const pages = [
  ['/dashboard', 'Dashboard', Dashboard, LayoutDashboard], ['/skills', 'My Skill Profile', Skills, Layers3],
  ['/profile', 'Student profile', Profile, UserRound], ['/integrations', 'Integrations', Integrations, Plug],
  ['/readiness','Placement Readiness',Readiness,Layers3], ['/mock','Mock drive',Mock,GraduationCap], ['/drives','My drives',Drives,Building2],
  ['/officer','Placement Operations',Operations,LayoutDashboard], ['/officer/reviews','Review queue',Reviews,ShieldCheck], ['/officer/setup','Drive setup',Setup,Building2],
  ['/officer/intelligence','Placement intelligence',Intelligence,Layers3], ['/officer/reports','Cohort reports',Reports,GraduationCap],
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
  const page = pages.find(([path]) => path === location.pathname) || pages[0];
  const register = !account && location.pathname === '/register';
  const route = account ? page[0] : register ? '/register' : '/login';
  React.useEffect(() => {
    if (location.pathname !== route) {
      const requested = pages.some(([path]) => path === location.pathname);
      const next = !account && requested ? '?next=' + encodeURIComponent(location.pathname + location.search) : '';
      history.replaceState(null, '', route + next);
    }
    document.title = (account ? page[1] : register ? 'Register' : 'Student sign in') + ' | EDULINK';
  }, [account, page, route, register]);
  const mode=page[0].startsWith('/officer')?'T&P Officer':page[0]==='/recruiter'?'Recruiter':'Student';
  const routes=pages.filter(([path])=>mode==='T&P Officer'?path.startsWith('/officer'):mode==='Recruiter'?path==='/recruiter':!path.startsWith('/officer')&&path!=='/recruiter');
  const workspace=workspaceValue(store,next=>{writeStore(next);setStore(next)},mode);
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
      <BrandLink href={account ? '/skills' : '/login'}/>
      {account && <label className="portal-switch">Demo workspace<select aria-label="Demo workspace" value={mode} onChange={e=>location.assign({'Student':'/readiness','T&P Officer':'/officer','Recruiter':'/recruiter'}[e.target.value])}>{['Student','T&P Officer','Recruiter'].map(m=><option key={m}>{m}</option>)}</select></label>}
      <nav aria-label="Workspace navigation">{account ? routes.map(([path,label,,Icon]) =>
        <a key={path} href={path} aria-current={path === route ? 'page' : undefined}><Icon/>{label}</a>) :
        <><a href="/login" aria-current={!register ? 'page' : undefined}><UserRound/>Student sign in</a>
        <a href="/register" aria-current={register ? 'page' : undefined}><GraduationCap/>Registration</a></>}</nav>
      {account && <button className="logout" onClick={logout}><LogOut/>Sign out</button>}
    </aside>
    <div className="workspace"><header className="topbar">
      <button className="menu-toggle" aria-label="Toggle navigation" aria-expanded={menu} aria-controls="student-sidebar" onClick={() => setMenu(!menu)}>{menu ? <X/> : <Menu/>}</button>
      <BrandLink mobile href={account ? '/skills' : '/login'}/>
      <label className="college" title={workspace.college}><Building2/><select aria-label="College" value={workspace.college} onChange={e=>workspace.setCollege(e.target.value)}>{(mode==='Student'?[workspace.college]:colleges).map(c=><option key={c}>{c}</option>)}</select><ChevronDown size={14}/></label>
      {account && mode !== 'Student' && <strong>{mode} · Demo</strong>}
      {account && mode === 'Student' && <div className="identity"><button className="bell" aria-label="Notifications" aria-expanded={notifications} onClick={() => setNotifications(!notifications)}><Bell size={19}/></button>
        {notifications && <section className="popover"><h2>Notifications</h2>{pending.length ? pending.map(p => <p key={p.id}>{p.title} · Pending review</p>) : <p>No pending reviews.</p>}</section>}
        <a className="person" href="/profile"><span className="avatar">{profile.name.split(/\s+/).slice(0,2).map(n => n[0]).join('')}</span><span><strong>{profile.name}</strong><small>B.Tech · {profile.branch}</small></span></a></div>}
    </header><main>{account ? <Page key={workspace.college} data={account.portfolio} update={update}/> : <AuthForm register={register}/>}</main></div></div></Workspace.Provider>;
}
createRoot(document.getElementById('root')).render(<App/>);
