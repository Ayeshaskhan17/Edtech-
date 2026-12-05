import { addDays, generatePlacementPlan, readPreparation, type PlacementPlan, type PlanGoal } from './eqraPlanner'
import { employers, names, roles, type Student, type Target, type Tenant } from './placement'

type Detail = 'role' | 'deadline' | 'hours'
type Intent = 'plan' | 'practice'
export interface ChatMessage {
  speaker: 'assistant' | 'student'
  text: string
  plan?: boolean
}
export interface EqraChat {
  goal: Partial<PlanGoal>
  messages: ChatMessage[]
  intent?: Intent
  asking?: Detail
}

export const greeting: ChatMessage = {
  speaker: 'assistant', text: 'Hi! I’m EQRA. What role are you preparing for?',
}
const roleNames = Object.keys(roles) as Target[]
const questions: Record<Detail, string> = {
  role: 'What role are you preparing for? I can use Backend Developer, Data Analyst, or Platform Engineer.',
  deadline: 'When is your drive or how much time do you have? Try “four weeks”, “next Friday”, or a date like YYYY-MM-DD.',
  hours: 'How many hours can you study per week? Try “five hours a week”.',
}
const examples = 'Try “Backend Developer in four weeks, five hours a week”, “Use my next drive”, or “What should I practice first?”'
const digits: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19,
}
const tens: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50 }
const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const months = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']

function normalizeNumbers(text: string) {
  const words = Object.keys(digits).join('|')
  const prefixes = Object.keys(tens).join('|')
  return text.replace(new RegExp('\\b(' + prefixes + ')(?:[- ](' + words + '))?\\b|\\b(' + words + ')\\b', 'g'),
    (_, prefix, unit, single) => String(prefix ? tens[prefix] + (digits[unit] || 0) : digits[single]))
}

function parseDeadline(text: string, today: string) {
  const iso = text.match(/\b\d{4}-\d{2}-\d{2}\b/)
  if (iso) {
    const date = new Date(iso[0])
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === iso[0] ? iso[0] : ''
  }
  const monthDay = text.match(new RegExp('\\b(' + months.join('|') + ') (\\d{1,2})(?:st|nd|rd|th)?(?:,? (\\d{4}))?\\b'))
  if (monthDay) {
    const month = months.indexOf(monthDay[1]) + 1
    let year = Number(monthDay[3] || today.slice(0, 4))
    const dateForYear = () => [year, String(month).padStart(2, '0'), monthDay[2].padStart(2, '0')].join('-')
    if (!monthDay[3] && dateForYear() <= today) year++
    const date = new Date(dateForYear())
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === dateForYear() ? dateForYear() : ''
  }
  const relative = text.match(/\b(\d{1,4})\s*(days?|weeks?)\b/)
  if (relative) return addDays(today, Number(relative[1]) * (relative[2].startsWith('week') ? 7 : 1))
  if (/\bnext week\b/.test(text)) return addDays(today, 7)
  if (/\btomorrow\b/.test(text)) return addDays(today, 1)
  const weekday = weekdays.findIndex(name => new RegExp('\\b(?:next|this|on) ' + name + '\\b|^' + name + '$').test(text))
  if (weekday >= 0) {
    const current = new Date(today).getUTCDay()
    return addDays(today, (weekday - current + 7) % 7 || 7)
  }
}

function readHours(text: string, asking?: Detail) {
  if (/(?:a|per|each) day|daily/.test(text)) return
  const hours = text.match(/\b(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\b/)
  const bare = asking === 'hours' && text.match(/^\s*(\d+(?:\.\d+)?)\s*[.!]?\s*$/)
  return hours ? Number(hours[1]) : bare ? Number(bare[1]) : undefined
}

export function respondToEqra(
  message: string, chat: EqraChat, student: Student, calendar: Tenant['calendar'], today: string,
): { chat: EqraChat; plan?: PlacementPlan } {
  const goal = { ...chat.goal }
  const text = normalizeNumbers(message.toLowerCase().trim())
  const intent = /\b(?:what should i practice first|what (?:can|should) i practice|top priority)\b/.test(text) ? 'practice'
    : /\b(?:build|update|refresh|revise|make|generate)\b.*\bplan\b/.test(text) ? 'plan' : chat.intent
  function reply(text: string, options: { asking?: Detail; intent?: Intent; plan?: PlacementPlan } = {}) {
    return {
      chat: {
        goal, asking: options.asking, intent: options.intent,
        messages: [...chat.messages, { speaker: 'student' as const, text: message },
          { speaker: 'assistant' as const, text, ...(options.plan ? { plan: true } : {}) }],
      },
      plan: options.plan,
    }
  }
  if (/\b(?:explain|why)\b/.test(text)) {
    const priorities = student.eqraPlan?.priorities || []
    const matched = priorities.find(priority => text.includes(priority.title.toLowerCase()) ||
      (names[priority.id] && new RegExp('\\b' + names[priority.id].toLowerCase() + '\\b').test(text)))
    if (matched) return reply(matched.why, { asking: chat.asking, intent: chat.intent })
    if (priorities.length && /\b(?:first|plan|priority)\b/.test(text)) return reply(priorities[0].why, { asking: chat.asking, intent: chat.intent })
    if (/\bsql\b/.test(text) && student.eqraPlan) {
      const sql = student.eqraPlan.preparation.skills.find(skill => skill.id === 'sql')
      if (sql) return reply('Your last plan used your recorded SQL status of ' + sql.status +
        (student.eqraPlan.preparation.mock?.weak.some(topic => /\bsql\b/i.test(topic)) ? ', and the role mock flagged SQL practice.' : '.'),
      { asking: chat.asking, intent: chat.intent })
    }
    return reply('I can explain priorities in your placement plan. ' + examples, { asking: chat.asking, intent: chat.intent })
  }
  const role = roleNames.find(name => text.includes(name.toLowerCase()))
  const useSavedRole = /\buse my (?:placement readiness |saved )?(?:target |current )?role\b/.test(text)
  if (role || (useSavedRole && student.role)) goal.role = role || student.role
  const company = employers.find(item => text.includes(item.name.toLowerCase()))
  if (company) goal.company = company.name
  if (/\b(?:any company|no company)\b/.test(text)) goal.company = ''
  if (role && !company && goal.company && !employers.find(item => item.name === goal.company)?.roles.includes(role)) goal.company = ''
  let deadline = parseDeadline(text, today)
  const useDrive = /\buse (?:my |the )?next drive\b/.test(text)
  const hours = readHours(text, chat.asking)
  if (hours !== undefined) goal.hours = hours
  if (useDrive) {
    const next = calendar.filter(drive => drive.slot.slice(0, 10) > today &&
      (!goal.company || drive.companyId === goal.company.split(' ')[0].toLowerCase())).sort((a, b) => a.slot.localeCompare(b.slot))[0]
    if (!next) return reply('There’s no upcoming drive for this target. How many weeks do you have to prepare?', { asking: 'deadline', intent: 'plan' })
    deadline = next.slot.slice(0, 10)
  }
  if (deadline !== undefined) goal.deadline = deadline
  const companyRoles = employers.find(item => item.name === goal.company)?.roles
  if (goal.role && companyRoles && !companyRoles.includes(goal.role)) {
    delete goal.role
    return reply('Which role at ' + goal.company + ' are you targeting? The listed roles are ' + companyRoles.join(' or ') + '.', { asking: 'role', intent: 'plan' })
  }
  const recognized = !!(role || company || useSavedRole || useDrive || deadline !== undefined || hours !== undefined)
  if (!recognized && !(!chat.asking && intent && intent !== chat.intent)) {
    return reply(chat.asking ? questions[chat.asking] : 'I can help build and revise a placement plan. ' + examples,
      { asking: chat.asking, intent: chat.intent })
  }
  if (!goal.role && intent === 'practice' && student.role) goal.role = student.role
  if (!goal.role) return reply(questions.role, { asking: 'role', intent: intent || 'plan' })
  if (intent === 'practice') {
    const practiceGoal = { role: goal.role, company: goal.company || '', deadline: addDays(today, 7), hours: 3 }
    const preparation = readPreparation(student, calendar, practiceGoal, today)
    const priority = generatePlacementPlan(practiceGoal, preparation, today).priorities[0]
    return reply('Start with ' + priority.title + '. ' + priority.why)
  }
  if (!goal.deadline || goal.deadline <= today || goal.deadline > addDays(today, 364)) {
    return reply(goal.deadline === undefined ? questions.deadline : 'Choose a valid future date within 52 weeks. ' + questions.deadline, { asking: 'deadline', intent: 'plan' })
  }
  if (goal.hours === undefined || goal.hours < 1 || goal.hours > 40) {
    return reply(goal.hours === undefined ? questions.hours : 'Choose between 1 and 40 hours each week. ' + questions.hours, { asking: 'hours', intent: 'plan' })
  }
  const completeGoal: PlanGoal = { role: goal.role, company: goal.company || '', deadline: goal.deadline, hours: goal.hours }
  const preparation = readPreparation(student, calendar, completeGoal, today)
  const plan = generatePlacementPlan(completeGoal, preparation, today, student.eqraPlan)
  const noEvidence = !student.portfolio.proofs.some(proof => preparation.skills.some(skill => skill.id === proof.skill))
  const source = preparation.mock
    ? 'I used your skill profile, learning progress, upcoming drives, and latest ' + goal.role + ' mock.'
    : 'You haven’t recorded a ' + goal.role + ' mock yet. This starter plan uses the role requirements and your available profile and drive data.'
  return reply((student.eqraPlan ? 'I updated your plan. ' : 'Here’s your placement plan. ') + source +
    (noEvidence ? ' There’s no recorded evidence for this target yet, so I included an evidence-building task where time allows.' : ''), { plan })
}
