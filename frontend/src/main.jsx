import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import AuthForm from './AuthForm';
import { BrandLink } from './Brand';
import { Dashboard, Profile } from './StudentPages';
import Skills from './Skills';
import Integrations from './Integrations';
import { readStore, writeStore } from './demo';
import './index.css';

import { GraduationCap, LayoutDashboard, UserRound, Layers3, Plug, ShieldCheck, LogOut, Building2, Menu, Bell, ChevronDown, X } from 'lucide-react';
const pages = [
  ['/dashboard', 'Dashboard', Dashboard, LayoutDashboard], ['/skills', 'My Skill Profile', Skills, Layers3],
  ['/profile', 'Student profile', Profile, UserRound], ['/integrations', 'Integrations', Integrations, Plug],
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
  const [store, setStore] = useState(readStore);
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
  function update(portfolio) {
    const next = { ...store, accounts: store.accounts.map(a => a.id === account.id ? { ...a, portfolio } : a) };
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
  return <div className="shell">
    {menu && <button className="scrim" aria-label="Dismiss navigation" onClick={() => setMenu(false)}/>}
    <aside id="student-sidebar" className={'sidebar' + (menu ? ' opened' : '')}>
      <BrandLink href={account ? '/skills' : '/login'}/>
      <nav aria-label="Student navigation">{account ? pages.map(([path,label,,Icon]) =>
        <a key={path} href={path} aria-current={path === route ? 'page' : undefined}><Icon/>{label}</a>) :
        <><a href="/login" aria-current={!register ? 'page' : undefined}><UserRound/>Student sign in</a>
        <a href="/register" aria-current={register ? 'page' : undefined}><GraduationCap/>Registration</a></>}</nav>
      {account && <button className="logout" onClick={logout}><LogOut/>Sign out</button>}
    </aside>
    <div className="workspace"><header className="topbar">
      <button className="menu-toggle" aria-label="Toggle navigation" aria-expanded={menu} aria-controls="student-sidebar" onClick={() => setMenu(!menu)}>{menu ? <X/> : <Menu/>}</button>
      <BrandLink mobile href={account ? '/skills' : '/login'}/>
      <label className="college" title="EDULINK Demo College"><Building2/><select aria-label="College"><option>EDULINK Demo College</option></select><ChevronDown size={14}/></label>
      {account && <div className="identity"><button className="bell" aria-label="Notifications" aria-expanded={notifications} onClick={() => setNotifications(!notifications)}><Bell size={19}/></button>
        {notifications && <section className="popover"><h2>Notifications</h2>{pending.length ? pending.map(p => <p key={p.id}>{p.title} · Pending review</p>) : <p>No pending reviews.</p>}</section>}
        <a className="person" href="/profile"><span className="avatar">{profile.name.split(/\s+/).slice(0,2).map(n => n[0]).join('')}</span><span><strong>{profile.name}</strong><small>B.Tech · {profile.branch}</small></span></a></div>}
    </header><main>{account ? <Page data={account.portfolio} update={update}/> : <AuthForm register={register}/>}</main></div></div>;
}
createRoot(document.getElementById('root')).render(<App/>);
