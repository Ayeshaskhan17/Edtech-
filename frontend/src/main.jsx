import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import AuthForm from './AuthForm';
import { Dashboard, Profile } from './StudentPages';
import Skills from './Skills';
import Integrations from './Integrations';
import { readStore, writeStore } from './demo';
import './index.css';

const pages = [
  ['/dashboard', 'Dashboard', Dashboard], ['/profile', 'Profile', Profile],
  ['/skills', 'Skills & Evidence', Skills], ['/integrations', 'Integrations', Integrations],
];
function App() {
  const [store, setStore] = useState(readStore);
  const account = store.accounts.find(a => a.id === store.active);
  const page = pages.find(([path]) => path === location.pathname) || pages[0];
  const register = !account && location.pathname === '/register';
  const route = account ? page[0] : register ? '/register' : '/login';
  React.useEffect(() => {
    if (location.pathname !== route) history.replaceState(null, '', route);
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
  return <><header><div className="bar"><a className="brand" href={account ? '/dashboard' : '/login'}>
    <span aria-hidden="true" className="mark">E</span> EDULINK</a>
    {account && <nav aria-label="Student navigation">{pages.map(([path, label]) =>
      <a key={path} href={path} aria-current={path === route ? 'page' : undefined}>{label}</a>)}</nav>}
    {account ? <button className="secondary" onClick={logout}>Sign out</button> : <span className="demo-label">Student demo</span>}
  </div></header><main>{account ? <Page data={account.portfolio} update={update}/> : <AuthForm register={register}/>}</main></>;
}
createRoot(document.getElementById('root')).render(<App/>);
