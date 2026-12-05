import { statusOf } from './demo'
import { employers, names, roles, type Result, type Student, type Target, type Tenant } from './placement'

const day = 86_400_000
const rounds = ['Aptitude', 'Machine test', 'Interview']
const roundMax = [30, 20, 10]
export const localDate = (date = new Date()) => {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 10)
}
export function addDays(date: string, days: number) {
  return new Date(Date.parse(date) + days * day).toISOString().slice(0, 10)
}

export interface PlanGoal {
  role: Target
  company: string
  deadline: string
  hours: number
}
interface Priority { id: string; title: string; why: string }
interface Task {
  id: string
  title: string
  minutes: number
  goal: string
  link: string
  action: string
  done: boolean
}
interface Week { number: number; end: string; tasks: Task[] }
export interface Preparation {
  skills: { id: string; status: string; pending: number; progress?: string }[]
  mock?: Result
  drives: Tenant['calendar']
}
export interface PlacementPlan {
  goal: PlanGoal
  planEnd: string
  preparation: Preparation
  priorities: Priority[]
  weeks: Week[]
  completed: Task[]
  changes: string[]
}

export function readPreparation(student: Student, calendar: Tenant['calendar'], goal: PlanGoal, start: string): Preparation {
  return {
    skills: roles[goal.role].map(id => {
      const skill = student.portfolio.skills.find(item => item.skill_id === id)
      return {
        id, status: skill ? statusOf(skill) : 'Missing',
        pending: student.portfolio.proofs.filter(proof => proof.skill === id && proof.pending).length,
        progress: student.tasks?.[id],
      }
    }),
    mock: student.results?.findLast(result => result.role === goal.role),
    drives: calendar.filter(drive => drive.slot.slice(0, 10) >= start &&
      (!goal.company || drive.companyId === goal.company.split(' ')[0].toLowerCase()))
      .sort((a, b) => a.slot.localeCompare(b.slot)),
  }
}

export function validateGoal(goal: PlanGoal, start: string) {
  const weeks = Math.ceil((Date.parse(goal.deadline) - Date.parse(start)) / (7 * day))
  if (!(goal.role in roles) || (goal.company && !employers.some(company => company.name === goal.company && company.roles.includes(goal.role)))) {
    throw Error('Choose an available target role and company.')
  }
  if (!Number.isFinite(weeks) || weeks < 1 || weeks > 52) throw Error('Choose a future deadline within 52 weeks.')
  if (!Number.isFinite(goal.hours) || goal.hours < 1 || goal.hours > 40) throw Error('Enter between 1 and 40 hours per week.')
  return weeks
}

function changesSince(previous: PlacementPlan, goal: PlanGoal, preparation: Preparation, completed: Task[]) {
  const changes: string[] = []
  if (previous.goal.deadline !== goal.deadline) changes.push('Deadline changed from ' + previous.goal.deadline + ' to ' + goal.deadline + '.')
  if (previous.goal.hours !== goal.hours) changes.push('Weekly budget changed to ' + goal.hours + ' hours.')
  if (previous.goal.role !== goal.role || previous.goal.company !== goal.company) changes.push('Target changed to ' + [goal.role, goal.company].filter(Boolean).join(' at ') + '.')
  for (const skill of preparation.skills) {
    const old = previous.preparation.skills.find(item => item.id === skill.id)
    if (old && old.status !== skill.status) changes.push(names[skill.id] + ' changed from ' + old.status + ' to ' + skill.status + (skill.status === 'Verified' ? '. Evidence-building for this requirement was removed from remaining work.' : '.'))
    if (old && old.pending !== skill.pending && skill.pending) changes.push(names[skill.id] + ' has ' + skill.pending + ' evidence submission(s) awaiting review.')
  }
  const mock = preparation.mock
  const oldMock = previous.preparation.mock
  if (mock && (!oldMock || oldMock.role !== mock.role)) changes.push('A recorded ' + mock.role + ' mock now informs practice.')
  else if (mock && oldMock) {
    mock.scores.forEach((score, index) => {
      if (score !== oldMock.scores[index]) changes.push(rounds[index] + ' changed from ' + oldMock.scores[index] + ' to ' + score + ' out of ' + roundMax[index] + '.')
    })
    const resolved = oldMock.weak.filter(topic => !mock.weak.includes(topic))
    if (resolved.length) changes.push('The latest report no longer flags ' + resolved.join(', ') + '.')
    const newTopics = mock.weak.filter(topic => !oldMock.weak.includes(topic))
    if (newTopics.length) changes.push('The latest report flags ' + newTopics.join(', ') + ' for practice.')
  }
  if (previous.preparation.drives[0]?.slot !== preparation.drives[0]?.slot) changes.push('The next listed drive changed. Check My Drives for the current schedule.')
  if (!changes.length) changes.push('Remaining work was recalculated from the current preparation data and time left.')
  changes.push(completed.length + ' completed task(s) kept.')
  return changes
}

export function generatePlacementPlan(goal: PlanGoal, preparation: Preparation, start: string, previous?: PlacementPlan): PlacementPlan {
  validateGoal(goal, start)
  const driveDay = goal.company && preparation.drives[0]?.slot.slice(0, 10)
  const planEnd = driveDay && driveDay > start && driveDay < goal.deadline ? driveDay : goal.deadline
  const timeLeft = (Date.parse(planEnd) - Date.parse(start)) / day
  const count = Math.ceil(timeLeft / 7)
  const budget = Math.floor(goal.hours * 60)
  const weeks: Week[] = Array.from({ length: count }, (_, i) => ({
    number: i + 1, end: addDays(start, Math.min((i + 1) * 7, timeLeft)), tasks: [],
  }))
  const completed = previous ? [...previous.completed, ...previous.weeks.flatMap(week => week.tasks.filter(task => task.done))] : []
  const remaining = weeks.map(() => budget)
  const mock = preparation.mock
  const gaps = preparation.skills.filter(skill => skill.status !== 'Verified')
  const mockTopics = mock?.weak || []
  const topicMatches = (topic: string, id: string) => topic.toLowerCase().includes(names[id].toLowerCase())
  gaps.sort((a, b) => Number(mockTopics.some(topic => topicMatches(topic, b.id))) - Number(mockTopics.some(topic => topicMatches(topic, a.id))))
  const priorities: Priority[] = []
  for (const gap of gaps) {
    const topic = mockTopics.find(item => topicMatches(item, gap.id))
    priorities.push({
      id: gap.id, title: topic || names[gap.id],
      why: goal.role + ' requires verified ' + names[gap.id] + '. Your status is ' + gap.status +
        (gap.pending ? ' with evidence awaiting review.' : '.') +
        (topic ? ' Your latest mock also flags ' + topic + '.' : '') +
        (gap.progress ? ' Learning Path status is ' + gap.progress + '.' : ''),
    })
  }
  for (const topic of mockTopics.filter(topic => !gaps.some(gap => topicMatches(topic, gap.id)))) {
    priorities.push({ id: topic, title: topic, why: 'Your latest ' + goal.role + ' mock lists this as a weak topic.' })
  }
  if (!mock) priorities.push({ id: 'baseline', title: 'Establish a mock baseline', why: 'You have no recorded mock for ' + goal.role + '. EQRA is using role requirements and any available skill evidence for this starter plan.' })
  else if (!priorities.length) priorities.push({ id: 'rehearsal', title: 'Rehearse under time pressure', why: 'Your required skills are verified and your latest role mock lists no weak topics.' })
  const schedule = (week: number, task: Omit<Task, 'done'>) => {
    if (task.minutes > remaining[week] || completed.some(item => item.id === task.id)) return
    weeks[week].tasks.push({ ...task, done: false })
    remaining[week] -= task.minutes
  }
  const top = priorities[0].title
  const primarySkill = gaps[0]?.id || preparation.skills[0].id
  const short = timeLeft <= 7 && budget < 180
  const checkpointMinutes = Math.min(60, Math.max(30, budget - 30))
  const checkpoint = {
    id: goal.role + ':mock:' + (mock?.date || 'first'),
    title: mock ? 'Mock-drive retake checkpoint' : 'First mock-drive checkpoint', minutes: checkpointMinutes,
    goal: mock ? 'Record one new mock report and compare all three round scores to your last attempt.' : 'Complete one role mock and record its three round scores and weak topics.',
    link: '/mock?role=' + encodeURIComponent(goal.role), action: 'Open Mock Drive',
  }
  const finalWeek = count - 1
  schedule(finalWeek, checkpoint)
  for (const [i, priority] of priorities.entries()) {
    const week = Math.min(i, Math.max(0, finalWeek - 1))
    const minutes = Math.min(short ? 15 : 60, remaining[week] - (week === Math.min(1, finalWeek) ? 15 : 0))
    if (minutes < 15) continue
    const exerciseCount = minutes < 30 ? 2 : 6
    schedule(week, {
      id: goal.role + ':practice:' + priority.id, title: 'Practice ' + (priority.id === 'baseline' ? names[primarySkill] + ' fundamentals' : priority.title),
      minutes, goal: 'Complete ' + exerciseCount + ' practice exercises and log one mistake and its correction.',
      link: '/readiness#learning-path', action: 'Open Learning Path',
    })
  }
  const projectWeek = Math.min(1, finalWeek)
  const projectMinutes = Math.min(90, remaining[projectWeek])
  const previouslyMissingSkill = previous?.goal.role === goal.role &&
    previous.preparation.skills.some(skill => skill.status !== 'Verified')
  if (projectMinutes >= 15 && (gaps.length || !previouslyMissingSkill)) {
    schedule(projectWeek, {
      id: goal.role + ':evidence:' + primarySkill, title: names[primarySkill] + ' evidence mini-project',
      minutes: projectMinutes,
      goal: primarySkill === 'sql'
        ? 'Use two small tables, write an INNER JOIN and a LEFT JOIN, and save the queries and expected result rows.'
        : 'Build one small ' + names[primarySkill] + ' example, document how to reproduce it, and record one passing check.',
      link: '/skills?add=evidence&skill=' + primarySkill, action: 'Add Evidence',
    })
  }
  for (let i = 0; i < count; i++) {
    if (weeks[i].tasks.length || remaining[i] < 15) continue
    schedule(i, {
      id: goal.role + ':review:' + top + ':' + weeks[i].end, title: 'Review and rehearse ' + top.toLowerCase(), minutes: Math.min(45, remaining[i]),
      goal: 'Redo two exercises without notes and write a short checklist for your next mock.',
      link: '/readiness#learning-path', action: 'Open Learning Path',
    })
  }
  // Keep the checkpoint after preparation tasks when the budget puts them in the same week.
  const finalTasks = weeks[finalWeek].tasks
  if (finalTasks.length > 1 && finalTasks[0].id === checkpoint.id) finalTasks.push(finalTasks.shift()!)
  return { goal, planEnd, preparation, priorities, weeks, completed, changes: previous ? changesSince(previous, goal, preparation, completed) : [] }
}
