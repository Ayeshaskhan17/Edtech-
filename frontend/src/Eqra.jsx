import React, { useEffect, useRef, useState } from 'react'
import { CalendarDays, CheckCircle2, Send } from 'lucide-react'
import { useWorkspace } from './Workspace'
import { names } from './placement'
import { localDate } from './eqraPlanner'
import { greeting, respondToEqra } from './eqraChat'
import logo from './assets/eqra.png'

const starterSuggestions = ['Build my placement plan', 'Use my next drive', 'What should I practice first?']

function formatTime(minutes) {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return hours ? hours + ' hr' + (rest ? ' ' + rest + ' min' : '') : rest + ' min'
}

function PlanCard({ plan, markTask }) {
  const { skills, mock, drives } = plan.preparation
  const numberDone = plan.completed.length + plan.weeks.flatMap(week => week.tasks).filter(task => task.done).length
  return <div className="eqra-plan">
      {plan.changes.length > 0 && <section className="card eqra-changes" role="status">
        <h2>What changed</h2><ul>{plan.changes.map(change => <li key={change}>{change}</li>)}</ul>
      </section>}
      <section className="card">
        <div className="row"><h2>Top priorities</h2><small>{plan.goal.role} · By {plan.planEnd}</small></div>
        <ol className="eqra-priorities">{plan.priorities.map(priority => <li key={priority.id}>
          <h3>{priority.title}</h3><p><strong>Why EQRA recommends this</strong> · {priority.why}</p>
        </li>)}</ol>
        {plan.planEnd < plan.goal.deadline && <p className="muted">The plan ends at the earlier event for your target company, {plan.preparation.drives[0].title}.</p>}
      </section>
      <section className="card">
        <div className="row"><h2>Week-by-week plan</h2><small>{plan.goal.hours} hours available per week · {numberDone} completed</small></div>
        <div className="eqra-weeks">{plan.weeks.map((week, index) => <section className="eqra-week" key={week.number}>
          <div className="row"><h3>Week {week.number}</h3><small>Through {week.end} · {formatTime(week.tasks.reduce((sum, task) => sum + task.minutes, 0))} planned</small></div>
          {week.tasks.length ? <ul className="eqra-tasks">{week.tasks.map(task => <li key={task.id}>
            <label className="check"><input type="checkbox" checked={task.done} onChange={event => markTask(index, task.id, event.target.checked)}/><span>{task.title}</span></label>
            <small>{formatTime(task.minutes)} · {task.done ? 'Completed' : 'To do'}</small>
            <p>{task.goal}</p><a href={task.link}>{task.action} →</a>
          </li>)}</ul> : <p className="muted">No remaining tasks scheduled for this week.</p>}
        </section>)}</div>
      </section>
      {plan.completed.length > 0 && <section className="card">
        <h2>Completed work retained</h2><ul className="eqra-source">{plan.completed.map(task =>
          <li key={task.id}><CheckCircle2 size={17}/><strong>{task.title}</strong><small>{formatTime(task.minutes)} · Completed</small></li>)}</ul>
      </section>}
    <details className="card eqra-sources">
      <summary>Preparation data used in this plan</summary>
      <ul className="eqra-source">{skills.map(skill => <li key={skill.id}>
        <strong>{names[skill.id]}</strong><span>{skill.status}{skill.pending ? ' · Evidence awaiting review' : ''}{skill.progress ? ' · ' + skill.progress : ''}</span>
      </li>)}</ul>
      {mock ? <p>Latest {plan.goal.role} mock · {mock.scores[0]}/30 aptitude, {mock.scores[1]}/20 machine test, {mock.scores[2]}/10 interview.</p> :
        <p>No recorded mock scores for this target.</p>}
      <div className="eqra-drive"><CalendarDays size={17}/><span>{drives[0] ? drives[0].title + ' · ' + drives[0].slot.replace('T', ' ') : 'No upcoming drive listed for this target'}</span>
        <a href="/drives">My Drives</a></div>
    </details>
  </div>
}

export default function Eqra() {
  const { student, t, mutate } = useWorkspace()
  const plan = student.eqraPlan
  const chat = student.eqraChat || { goal: plan?.goal || {}, messages: plan ? [greeting, {
    speaker: 'assistant', text: 'Here’s your saved placement plan. Tell me what you’d like to revise.', plan: true,
  }] : [greeting] }
  const [input, setInput] = useState('')
  const [viewportHeight, setViewportHeight] = useState(null)
  const transcript = useRef(null)
  const composer = useRef(null)
  const scrollNext = useRef(Boolean(student.eqraChat))
  const latestPlan = chat.messages.findLastIndex(message => message.plan)
  const suggestions = [
    ...(student.role && !chat.goal.role ? ['Use my ' + student.role + ' target'] : []),
    ...starterSuggestions.map(text => plan && text === 'Build my placement plan' ? 'Update my plan' : text),
  ]

  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const resize = () => setViewportHeight(viewport.height)
    resize()
    viewport.addEventListener('resize', resize)
    return () => viewport.removeEventListener('resize', resize)
  }, [])

  useEffect(() => {
    if (!scrollNext.current) return
    const log = transcript.current
    const latest = log.lastElementChild
    log.scrollTop += latest.getBoundingClientRect().top - log.getBoundingClientRect().top
    scrollNext.current = false
  }, [chat.messages.length])

  function send(text) {
    const message = text.trim()
    if (!message) return
    const response = respondToEqra(message, chat, student, t.calendar, localDate())
    scrollNext.current = true
    mutate((tenant, students, current) => {
      current.eqraChat = response.chat
      if (response.plan) current.eqraPlan = response.plan
    })
    setInput('')
    composer.current.focus({ preventScroll: true })
  }

  function markTask(weekIndex, taskId, done) {
    mutate((tenant, students, current) => {
      current.eqraPlan.weeks[weekIndex].tasks.find(task => task.id === taskId).done = done
    })
  }

  return <section className="card eqra-chat" aria-label="EQRA chat" style={viewportHeight ? { '--eqra-viewport': viewportHeight + 'px' } : undefined}>
    <header className="eqra-chat-header">
      <img src={logo} alt=""/>
      <div><h1>EQRA · Placement Assistant</h1><small>Demo assistant</small></div>
    </header>
    <div className="eqra-transcript" ref={transcript} role="log" aria-label="Conversation" tabIndex={0}>
      {chat.messages.map((message, index) => <article className={'eqra-message ' + (message.speaker === 'student' ? 'eqra-student' : 'eqra-assistant')} key={index}>
        <p className="eqra-bubble"><strong className="sr-only">{message.speaker === 'student' ? 'You: ' : 'EQRA: '}</strong>{message.text}</p>
        {message.plan && index === latestPlan && plan && <PlanCard plan={plan} markTask={markTask}/>}
      </article>)}
    </div>
    <div className="eqra-composer">
      <div className="eqra-suggestions" aria-label="Suggested messages">{suggestions.map(text =>
        <button className="secondary" key={text} type="button" onClick={() => send(text)}>{text}</button>)}</div>
      <form onSubmit={event => { event.preventDefault(); send(input) }}>
        <textarea ref={composer} rows={2} maxLength={1000} aria-label="Message EQRA" value={input}
          placeholder="Ask EQRA about your placement plan…" onChange={event => setInput(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              send(input)
            }
          }}/>
        <button disabled={!input.trim()}><Send size={16}/>Send</button>
      </form>
    </div>
  </section>
}
