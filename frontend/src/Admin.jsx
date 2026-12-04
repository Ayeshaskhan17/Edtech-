import React,{useState} from 'react'
import {Activity, BadgeCheck, Clock3, TrendingUp} from 'lucide-react'
import {DataTable,Field,Heading,useWorkspace} from './Workspace'
import {conditions,eligible,names,pendingProofs,roles,future,verified} from './placement'
import {logEvent,postings} from './adminModel'
import {Heatmap,metrics} from './Reports'

function queueLink(id){return '/officer/reviews?item='+encodeURIComponent(id)}
export function Calendar(){
 const {t,college}=useWorkspace()
 const rows=[...t.calendar.map(e=>[e.title,e.slot,'Confirmed',<details><summary>View drive</summary><small>{e.driveId} · Event {e.id}</small></details>]),...t.queue.filter(q=>q.kind==='Schedule'&&!q.decision).map(q=>[q.title,q.slot,t.calendar.some(e=>e.slot===q.slot)?'Slot clash':'Proposed',<a href={queueLink(q.id)}>Review slot →</a>])]
 return <section className="card"><div className="row"><h2>Drive calendar</h2><small>{college}</small></div><DataTable columns={['Activity','Local date & time','Status','Next action']} rows={rows.sort((a,b)=>String(a[1]).localeCompare(String(b[1])))}/></section>
}
export function Overview(){
 const {students,t,college}=useWorkspace()
 const queue=[...t.queue.filter(q=>!q.decision),...pendingProofs(students,t)]
 const values=new Map(metrics(students))
 return <><Heading title="Placement Operations">{college} · Placement cycle overview</Heading>
 <div className="admin-kpis">{[['Placement rate',TrendingUp],['Verified coverage',BadgeCheck],['Skill-gap closure rate',Activity],['Time to shortlist',Clock3]].map(([label,Icon])=><a href="/officer/cohorts" className="card stat" key={label}><small><Icon size={17}/>{label==='Verified coverage'?'Verified skill coverage':label}</small><strong>{values.get(label)}</strong></a>)}</div>
 <div className="admin-middle"><Heatmap students={students}/><section className="card"><div className="row"><h2>Officer review queue</h2><small>{queue.length} pending</small></div>{queue.slice(0,4).map(q=><a className="queue-row" key={q.id} href={queueLink(q.id)}><span>{q.title}</span><small>{q.kind}</small></a>)}{!queue.length&&<p>No proposals awaiting review.</p>}<a href="/officer/reviews">Open governance →</a></section></div>
 <Calendar/></>
}
export function Demand(){
 const {students,t,mutate,scope,department}=useWorkspace()
 const [skill,setSkill]=useState('docker')
 const analyzed=t.analyzed
 return <><Heading title="Industry Demand">Simulated job analysis · Five sample postings from the company directory.</Heading>
 <section className="card"><details><summary>Job-description sources</summary>{postings.map(j=><p key={j.role}>{j.company} · {j.role} · {j.skills.map(k=>names[k]).join(', ')}</p>)}</details>
 <button onClick={()=>mutate(t=>{t.analyzed=new Date().toISOString();logEvent(t,'Demo agent','Analyzed five sample job descriptions')})}>Analyze job descriptions</button>
 {analyzed&&<><small>Analyzed {new Date(analyzed).toLocaleString()}</small><DataTable columns={['Skill','Demand in sample jobs','Verified cohort coverage','Demand minus coverage']} rows={Object.entries(names).map(([k,name])=>{const jobs=postings.filter(j=>j.skills.includes(k)).length,n=students.filter(s=>verified(s,k)).length;const demand=jobs*20,coverage=students.length?Math.round(100*n/students.length):null;return [name,demand+'% ('+jobs+'/5)',coverage===null?'—':coverage+'% ('+n+'/'+students.length+')',coverage===null?'—':(demand-coverage)+' pp']})}/></>}</section>
 <section className="card"><h2>Training interventions</h2><form onSubmit={e=>{e.preventDefault();const plan=new FormData(e.currentTarget).get('plan').trim();if(!plan)return;mutate(t=>{(t.interventions??=[]).push({skill,plan,date:new Date().toISOString(),branch:scope==='Department'?department:'All'});logEvent(t,'T&P Officer','Recorded training intervention for '+names[skill])});e.currentTarget.reset()}}>
 <Field label="Training skill" value={skill} options={Object.keys(names)} onChange={setSkill}/><label>Training intervention<input name="plan" required/></label><button>Record intervention</button></form>
 {(t.interventions||[]).filter(i=>scope!=='Department'||i.branch==='All'||i.branch===department).map((i,n)=><p key={n}>{names[i.skill]} · {i.plan} · {i.branch}</p>)}</section></>
}
export function MentorAssignments(){
 const {students,mutate}=useWorkspace()
 return <section className="card"><h2>Approved support plans</h2>{!students.some(s=>s.support)&&<p>No officer-approved support flags.</p>}{students.filter(s=>s.support).map(s=><form key={s.id} onSubmit={e=>{e.preventDefault();const mentor=new FormData(e.currentTarget).get('mentor').trim();if(mentor)mutate((t,all)=>{all.find(x=>x.id===s.id).mentor=mentor;logEvent(t,'T&P Officer','Assigned mentor to '+s.portfolio.profile.name)})}}><strong>{s.portfolio.profile.name} · At risk (officer approved)</strong><label>Mentor<input name="mentor" defaultValue={s.mentor} required/></label><button>Assign mentor</button>{s.mentor&&<small>Assigned: {s.mentor}</small>}</form>)}</section>
}
export function RuleDecisions(){
 const {students,t,mutate}=useWorkspace()
 return <section className="card"><h2>Eligibility decisions</h2><DataTable columns={['Student','Original rule result','Inputs and requirements','Final status','Review']} rows={students.map(s=>{const checks=conditions(s,t.rule);const q=t.queue.findLast(q=>q.kind==='Eligibility appeal'&&q.student===s.id&&q.version===t.rule.version)
 return [s.portfolio.profile.name,'v'+t.rule.version+' · '+(checks.every(c=>c.pass)?'Pass':'Fail'),checks.map(c=>c.label+': '+c.input+' / '+c.required+' ('+(c.pass?'Pass':'Fail')+')').join(' · '),eligible(s,t)?'Eligible':'Not eligible',q?<a href={queueLink(q.id)}>{q.decision||'Review appeal'}</a>:<button className="secondary" onClick={()=>mutate(t=>t.queue.push({id:crypto.randomUUID(),kind:'Eligibility appeal',student:s.id,version:t.rule.version,title:'Eligibility review · '+s.portfolio.profile.name,detail:'Rule v'+t.rule.version+' · '+checks.map(c=>c.label+' '+c.input+' / '+c.required+' '+(c.pass?'Pass':'Fail')).join(', ')}))}>Request review</button>]})}/>
 <h3>Published rule history</h3>{(t.versions||[]).map(v=><details key={v.rule.version}><summary>Version {v.rule.version} · {new Date(v.date).toLocaleString()}</summary><DataTable columns={['Student','Result at publication','Input snapshot']} rows={v.decisions.filter(d=>students.some(s=>s.id===d.student)).map(d=>[students.find(s=>s.id===d.student)?.portfolio.profile.name,d.inputs.every(c=>c.pass)?'Pass':'Fail',d.inputs.map(c=>c.label+' '+c.input+' / '+c.required).join(', ')])}/></details>)}</section>
}
export function MockConfig(){
 const {t,students,mutate}=useWorkspace(),[id,setId]=useState('')
 const s=students.find(s=>s.id===id)||students[0]
 return <><section className="card"><h2>Practice drive configuration</h2><p>30 aptitude questions · Two coding questions worth 10 marks each · Role-based interview</p>
 <form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);mutate(t=>{t.mockDrive={title:f.get('title'),role:f.get('role'),date:f.get('date')};logEvent(t,'T&P Officer','Configured mock drive '+t.mockDrive.title)})}}>
 <label>Drive name<input name="title" defaultValue={t.mockDrive?.title||'Placement practice'} required/></label><label>Practice role<select name="role" defaultValue={t.mockDrive?.role}>{Object.keys(roles).map(r=><option key={r}>{r}</option>)}</select></label><label>Practice date<input name="date" type="date" defaultValue={t.mockDrive?.date||future(7)} required/></label><button>Save mock drive</button></form>{t.mockDrive&&<p role="status">{t.mockDrive.title} · {t.mockDrive.role} · {t.mockDrive.date}</p>}</section>
 <section className="card"><h2>Individual mock report</h2><label>Student report<select aria-label="Student report" value={s?.id||''} onChange={e=>setId(e.target.value)}>{students.map(s=><option key={s.id} value={s.id}>{s.portfolio.profile.name}</option>)}</select></label><DataTable columns={['Attempt','Role','Aptitude /30','Coding /20','Interview /10','Weak topics']} rows={(s?.results||[]).map((r,i)=>[i+1,r.role,...r.scores,r.weak.join(', ')||'—'])}/></section></>
}
export function Access(){
 const {t,college,mutate,setCollege}=useWorkspace(),q=t.queue.findLast(q=>q.kind==='Recruiter access'&&q.driveId===t.driveId)
 return <><Heading title="Recruiter Access">Simulated access grant for the Cobalt Systems campus drive.</Heading><section className="card"><h2>Cobalt Systems · {college}</h2><p>Drive {t.driveId} · {t.grants?.[t.driveId]?'Approved':q?.decision||'Awaiting approval'}</p>
 {q&&!q.decision?<a href={queueLink(q.id)}>Review access request →</a>:!t.grants?.[t.driveId]&&<button onClick={()=>mutate(t=>t.queue.push({id:crypto.randomUUID(),companyId:'cobalt',driveId:t.driveId,kind:'Recruiter access',title:'Cobalt Systems · recruiter access',detail:'Simulated read-only candidate discovery for '+t.driveId}))}>Create demo access request</button>}
 <a href="/recruiter" onClick={()=>setCollege(college)}>Open recruiter candidate search →</a></section></>
}
