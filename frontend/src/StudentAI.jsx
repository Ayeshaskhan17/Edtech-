import React, { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { aiRequest } from './aiApi'

const tabs = ['Skill Profiler', 'Resume', 'Mock Interview', 'Learning Path', 'Company Matcher']
const lines = value => value.split('\n').map(s => s.trim()).filter(Boolean)

export default function StudentAI() {
  const [session, setSession] = useState(null), [ready, setReady] = useState(false)
  const [tab, setTab] = useState(tabs[0]), [skills, setSkills] = useState(''), [projects, setProjects] = useState('')
  const [certificates, setCertificates] = useState(''), [jobText, setJobText] = useState(''), [targetRole,setTargetRole]=useState('')
  const [role, setRole] = useState('Software Engineer'), [kind, setKind] = useState('technical'), [difficulty, setDifficulty] = useState('intermediate')
  const [answer, setAnswer] = useState(''), [interview, setInterview] = useState(null), [questionIndex, setQuestionIndex] = useState(0)
  const [result, setResult] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState('')

  useEffect(() => {
    if (!supabase) { setReady(true); return }
    supabase.auth.getSession().then(({data}) => { setSession(data.session); setReady(true) }).catch(() => setReady(true))
    const {data:{subscription}} = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => subscription.unsubscribe()
  }, [])
  useEffect(() => {
    const saved = sessionStorage.getItem('edulink-ai-interview')
    if (session?.access_token && saved) {
      aiRequest(`/api/ai/interview/${encodeURIComponent(saved)}`, {method:'GET'})
        .then(value=>{setInterview(value);setQuestionIndex(value.current_question)})
        .catch(()=>sessionStorage.removeItem('edulink-ai-interview'))
    }
  }, [session])
  const run = async (path, body, method) => {
    setBusy(true); setError('')
    try { const value = await aiRequest(path, {body, method}); setResult(value); return value }
    catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  const profile = {skills:lines(skills), projects:lines(projects), certificates:lines(certificates), evidence:[]}
  const startInterview = async () => { const value = await run('/api/ai/interview/start',{role,interview_type:kind,difficulty,skills:lines(skills),question_count:5}); if(value){setInterview(value);sessionStorage.setItem('edulink-ai-interview',value.session_id);setQuestionIndex(0);setAnswer('')} }
  const submitAnswer = async () => { const value=await run(`/api/ai/interview/${interview.session_id}/answer`,{answer}); if(value){setResult(value);setAnswer('');setQuestionIndex(i=>i+1)} }
  if (!ready) return <section className="card"><p>Checking sign-in…</p></section>
  if (!session) return <AuthGate sessionChanged={setSession}/>
  return <section className="ai-page">
    <header className="section-heading"><div><p className="eyebrow">STUDENT TOOLS</p><h1>AI Career Studio</h1><p>AI-generated guidance is a starting point. Review and edit it before you rely on it.</p></div></header>
    <nav className="ai-tabs" aria-label="AI tools">{tabs.map(item=><button key={item} className={tab===item?'active':''} onClick={()=>{setTab(item);setResult(null);setError('')}}>{item}</button>)}</nav>
    <section className="card ai-card">
      {tab!=='Mock Interview' && tab!=='Company Matcher' && <div className="ai-form-grid">
        <label>Skills (one per line)<textarea value={skills} onChange={e=>setSkills(e.target.value)} rows="4" /></label>
        <label>Projects (one per line)<textarea value={projects} onChange={e=>setProjects(e.target.value)} rows="4" /></label>
        <label>Certificates (one per line)<textarea value={certificates} onChange={e=>setCertificates(e.target.value)} rows="3" /></label>
      </div>}
      {tab==='Skill Profiler' && <button disabled={busy} onClick={()=>run('/api/ai/skills/analyze',profile)}>Analyse My Skills</button>}
      {tab==='Resume' && <button disabled={busy} onClick={()=>run('/api/ai/resume/generate',profile)}>Generate Resume</button>}
      {tab==='Mock Interview' && <div className="ai-form-grid"><label>Job role<input value={role} onChange={e=>setRole(e.target.value)}/></label><label>Interview type<select value={kind} onChange={e=>setKind(e.target.value)}><option value="technical">Technical</option><option value="hr">HR</option><option value="mixed">Mixed</option></select></label><label>Difficulty<select value={difficulty} onChange={e=>setDifficulty(e.target.value)}><option>beginner</option><option>intermediate</option><option>advanced</option></select></label><button disabled={busy} onClick={startInterview}>Start Interview</button>
        {interview && questionIndex < interview.questions.length && <div className="ai-question"><p>Question {questionIndex+1} of {interview.questions.length}</p><h2>{interview.questions[questionIndex]}</h2><textarea aria-label="Your answer" rows="6" value={answer} onChange={e=>setAnswer(e.target.value)}/><button disabled={busy||!answer.trim()} onClick={submitAnswer}>Submit Answer</button></div>}
        {result?.complete && <button disabled={busy} onClick={()=>run(`/api/ai/interview/${interview.session_id}/report`,undefined,'GET')}>View Interview Report</button>}
      </div>}
      {tab==='Learning Path' && <><label>Target job role<input value={targetRole} onChange={e=>setTargetRole(e.target.value)} placeholder="e.g. Data Analyst"/></label><button disabled={busy} onClick={()=>run('/api/ai/learning-path/generate',{...profile,target_role:targetRole})}>Generate Learning Path</button></>}
      {tab==='Company Matcher' && <><label>Student skills (one per line)<textarea value={skills} onChange={e=>setSkills(e.target.value)} rows="3"/></label><label>Actual company requirements as JSON array<textarea value={jobText} onChange={e=>setJobText(e.target.value||'[]')} rows="5" placeholder='[{"company":"Example Ltd","role":"Developer","requirements":["Python","SQL"]}]'/></label><button disabled={busy} onClick={()=>{try{run('/api/ai/company-match',{student_skills:lines(skills),jobs:JSON.parse(jobText||'[]')})}catch{setError('Enter a valid JSON array of real company requirements.')}}}>Find Matches</button></>}
      {busy && <p role="status">Working with AI…</p>}{error && <p className="error" role="alert">{error}</p>}
      {result && <ResultView tab={tab} result={result}/>}
    </section>
    <p className="ai-disclaimer">AI results can be incomplete. Skills are never verified automatically; hiring and eligibility decisions remain with authorized people and backend rules.</p>
  </section>
}

function AuthGate({sessionChanged}) {
  const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[error,setError]=useState('')
  const signIn=async e=>{e.preventDefault();setError('');const {data,error:err}=await supabase?.auth.signInWithPassword({email,password})||{};if(err)setError(err.message);else sessionChanged(data?.session)}
  if(!supabase)return <section className="card"><h1>AI Career Studio</h1><p>Configure the existing frontend Supabase URL and publishable key to sign in. Gemini credentials remain server-side.</p></section>
  return <section className="card ai-login"><h1>Sign in to AI Career Studio</h1><p>Use the student account linked to an imported Edulink student profile.</p><form onSubmit={signIn}><label>Email<input type="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Password<input type="password" required value={password} onChange={e=>setPassword(e.target.value)}/></label><button>Sign in</button></form>{error&&<p className="error">{error}</p>}</section>
}

function ResultView({tab,result}) {
  if(tab==='Resume')return <ResumePreview result={result}/>
  if(tab==='Mock Interview')return <div className="ai-result"><h3>{result.answers?'Interview report':'Answer feedback'}</h3>{result.answers?.map((item,i)=><section key={i}><h4>{i+1}. {item.question}</h4><p>Your answer: {item.answer}</p><p>{item.feedback} · Practice score: {item.score}/100</p></section>)}<p>{result.feedback?.feedback||result.notice}</p>{result.feedback&&<p>Practice score: {result.feedback.score}/100 · Topics: {result.feedback.weak_topics?.join(', ')||'None identified'}</p>}{result.complete&&<p>Interview complete. This practice score is not a placement predictor.</p>}</div>
  return <pre className="ai-result">{JSON.stringify(result,null,2)}</pre>
}

function ResumePreview({result}) {
  const [resume,setResume]=useState(result),[editing,setEditing]=useState(false),[draft,setDraft]=useState(JSON.stringify(result,null,2)),[error,setError]=useState('')
  React.useEffect(()=>{setResume(result);setDraft(JSON.stringify(result,null,2))},[result])
  const save=()=>{try{const parsed=JSON.parse(draft);setResume(parsed);setEditing(false);setError('')}catch{setError('Resume must remain valid JSON so its sections stay editable.')}}
  if(editing)return <section className="ai-result"><label>Edit resume content<textarea rows="20" value={draft} onChange={e=>setDraft(e.target.value)}/></label><button onClick={save}>Save edits</button>{error&&<p className="error">{error}</p>}</section>
  return <article className="ai-result resume-preview"><div className="actions"><button onClick={()=>setEditing(true)}>Edit Resume</button><button className="secondary" onClick={()=>window.print()}>Download / Print PDF</button></div><h2>{resume.summary}</h2>{['skills','education','projects','experience','certifications','achievements'].map(k=><section key={k}><h3>{k}</h3><ul>{(resume[k]||[]).map((v,i)=><li key={i}>{typeof v==='string'?v:Object.values(v).filter(Boolean).join(' · ')}</li>)}</ul></section>)}</article>
}
