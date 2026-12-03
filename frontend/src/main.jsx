import React, {useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import './index.css';
function App(){const [status,setStatus]=useState('Checking API…');useEffect(()=>{fetch('/api/health').then(r=>{if(!r.ok)throw Error('API unavailable');return r.json()}).then(d=>setStatus(d.status==='ok'?'API connected':'API unavailable')).catch(()=>setStatus('API unavailable'));},[]);return <main className="min-h-screen bg-slate-50 p-10 text-slate-900"><h1 className="text-4xl font-bold">EDULINK</h1><p className="mt-4">Development starter</p><p role="status" className="mt-2">{status}</p></main>}
createRoot(document.getElementById('root')).render(<App/>);
