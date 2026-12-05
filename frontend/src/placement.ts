import { sample, statusOf, type Portfolio } from './demo'
import type { PlacementPlan } from './eqraPlanner'
import type { EqraChat } from './eqraChat'

export const colleges = ['Northbridge Institute', 'Lakeview College']
export const roles = {
  'Backend Developer': ['python', 'sql'],
  'Data Analyst': ['sql', 'algorithms'],
  'Platform Engineer': ['git', 'docker'],
}
export type Target = keyof typeof roles
export const employers = [
  {
    name: 'Cobalt Systems',
    roles: ['Backend Developer', 'Platform Engineer'] as Target[],
    email: 'campus@cobalt.example',
  },
  {
    name: 'Lumen Analytics',
    roles: ['Data Analyst', 'Backend Developer'] as Target[],
    email: 'careers@lumen.example',
  },
]
export const names: Record<string, string> = {
  python: 'Python',
  sql: 'SQL',
  git: 'Git',
  docker: 'Docker',
  algorithms: 'Algorithms',
}
export interface Result {
  role: Target
  date: string
  scores: number[]
  weak: string[]
}
export interface MockQuestion {
  prompt: string
  answer: string
  topic?: string
}
export interface Attempt {
  role: Target
  stage: number
  index: number
  answers: string[]
  code: { solution: string; output: string }[]
  questions: { aptitude: MockQuestion[]; coding: MockQuestion[]; interview: string }
}
export interface Student {
  id: string
  portfolio: Portfolio
  college?: string
  marks?: number
  backlogs?: number
  policy?: boolean
  sharing?: boolean
  company?: string
  role?: Target
  results?: Result[]
  tasks?: Record<string, string>
  consent?: string[]
  gender?: string
  category?: string
  tier?: string
  salary?: number
  studies?: boolean
  shortlisted?: boolean
  pipeline?: string
  feedback?: string
  days?: number
  support?: boolean
  mentor?: string
  mock?: Attempt
  baselineGaps?: string[]
  eqraPlan?: PlacementPlan
  eqraChat?: EqraChat
}
export type Kind =
  | 'Verification'
  | 'Recruiter access'
  | 'Shortlist'
  | 'Pipeline'
  | 'Schedule'
  | 'Support flag'
  | 'Fairness alert'
  | 'Eligibility appeal'
export interface Proposal {
  id: string
  kind: Kind
  title: string
  detail: string
  student?: string
  proof?: string
  skill?: string
  slot?: string
  version?: number
  decision?: string
  reason?: string
  at?: string
  proposedAt?: string
  confirmedSlot?: string
  driveId?: string
  companyId?: string
}
export interface Rule {
  version: number
  marks: number
  backlogs: number
  skill: string
  policy: boolean
  skills?: string[]
}
export interface BankItem {
  id: string
  round: string
  role: Target
  prompt: string
  answer: string
  approved: boolean
  archived?: boolean
}
export interface Tenant {
  queue: Proposal[]
  rule: Rule
  access: boolean
  calendar: { title: string; slot: string; id?:string; driveId?:string; companyId?:string }[]
  bank: BankItem[]
  mail: { to: string; body: string; replied: boolean }[]
  template: string
  demand?: string
  analyzed?: string
  requisition?: string
  requirements: string[]
  audit: { id: string; proposal: string; text: string; date: string; actor?:string }[]
  driveId?:string
  grants?:Record<string,boolean>
  mockDrive?:{title:string;role:Target;date:string}
  interventions?:{skill:string;plan:string;date:string;branch:string}[]
  versions?:{rule:Rule;date:string;decisions:{student:string;inputs:ReturnType<typeof conditions>}[]}[]
}
export interface Platform {
  college: string
  tenants: Record<string, Tenant>
  scope?:'Officer'|'College'|'Department'|'University'
  department?:string
}
export const today = () => new Date().toISOString()
export function future(days: number) {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}
export const home = (s: Student) => s.college || colleges[0]
export const target = (s: Student): Target => s.role || 'Backend Developer'
export const shared = (s: Student) => s.sharing ?? s.id === 'sample'
export const verified = (s: Student, id: string) =>
  s.portfolio.skills.some((k) => k.skill_id === id && statusOf(k) === 'Verified')
export function conditions(s: Student, r: Rule) {
  return [
    {
      label: 'Academic marks',
      input: (s.marks ?? 78) + '%',
      required: '≥ ' + r.marks + '%',
      pass: (s.marks ?? 78) >= r.marks,
    },
    {
      label: 'Active backlogs',
      input: String(s.backlogs ?? 0),
      required: '≤ ' + r.backlogs,
      pass: (s.backlogs ?? 0) <= r.backlogs,
    },
    ...(r.skills || [r.skill]).map(skill=>({
      label: names[skill],
      input: s.portfolio.skills.find((k) => k.skill_id === skill)
        ? statusOf(s.portfolio.skills.find((k) => k.skill_id === skill)!)
        : 'Missing',
      required: 'Verified',
      pass: verified(s, skill),
    })),
    {
      label: 'Placement policy',
      input: s.policy === false ? 'Pending' : 'Accepted',
      required: r.policy ? 'Accepted' : 'Optional',
      pass: !r.policy || s.policy !== false,
    },
  ]
}
export function eligible(s: Student, t: Tenant) {
  const appeal = t.queue.findLast(
    (q) =>
      q.student === s.id &&
      q.kind === 'Eligibility appeal' &&
      q.version === t.rule.version &&
      q.decision,
  )
  return (
    (appeal && ['Approved', 'Override'].includes(appeal.decision!)) ||
    conditions(s, t.rule).every((x) => x.pass)
  )
}
export function initTenant(college: string): Tenant {
  const slot = future(18) + 'T10:00'
  return {
    access: false,
    rule: { version: 1, marks: 65, backlogs: 0, skill: 'sql', policy: true },
    requirements: ['sql'],
    template:
      'Join our campus placement drive for the graduating batch. Please reply with a preferred interview slot.',
    bank: [],
    mail: [],
    audit: [],
    calendar: [
      { title: 'Cobalt assessment', slot },
      { title: 'Lumen company visit', slot: future(10) + 'T11:00' },
    ],
    queue: [
      {
        id: 'schedule',
        kind: 'Schedule',
        title: 'Lumen interview slot',
        detail: 'Sample company email requests the same slot as the Cobalt assessment.',
        slot,
      },
      {
        id: 'support',
        kind: 'Support flag',
        student: college === colleges[0] ? 'north-2' : 'lake-2',
        title: 'Review early support recommendation',
        detail:
          'Six months before placement season: low mock score and an unmet verified requirement. Small sample; officer review required.',
      },
      {
        id: 'fairness',
        kind: 'Fairness alert',
        title: 'Review shortlist rate disparity',
        detail:
          'Sample shortlist distribution below the four-fifths threshold. Inspect group counts in Reports before deciding.',
      },
    ],
  }
}
export function fixtures(): Student[] {
  return colleges.flatMap((college, c) =>
    ['Anya Roy', 'Ravi Sen', 'Jo Lin', 'Ira Das'].map((name, i) => {
      const portfolio = structuredClone(sample)
      portfolio.profile = {
        ...portfolio.profile,
        name: c ? ['Dev Rai', 'Ana Li', 'Sam Noor', 'Pia Sen'][i] : name,
        branch: i % 2 ? 'Electronics' : 'Computer Science',
        email: 'fixture-' + c + i + '@example.test',
        year: sample.profile.year + (i === 3 ? 1 : 0),
      }
      portfolio.proofs = portfolio.proofs.filter((p) => !p.pending)
      if (i === 0 || (c===0 && i===3)) {
        portfolio.skills.find((k) => k.skill_id === 'sql')!.verification_status = 'Verified'
        portfolio.proofs.push({
          id: 'sql-review',
          skill: 'sql',
          kind: 'Review',
          title: 'SQL joins lab · mentor approved',
          pending: false,
        })
      }
      return {
        id: (c ? 'lake-' : 'north-') + i,
        college,
        portfolio,
        sharing: true,
        gender: i < 2 ? 'Women' : 'Men',
        category: i % 2 ? 'Group B' : 'Group A',
        tier: c ? 'Tier B' : 'Tier A',
        marks: 82 - i * 6,
        backlogs: i === 2 ? 1 : 0,
        shortlisted: i < 2,
        salary: i === 0 ? 720000 : undefined,
        studies: i === 3,
        days: i < 2 ? 8 + i : undefined,
        results: [
          {
            role: 'Backend Developer' as Target,
            date: future(-28),
            scores: [15 - i, 8, 4],
            weak: ['SQL joins'],
          },
          {
            role: 'Backend Developer' as Target,
            date: future(-7),
            scores: [22 - i * 2, 12 - i, 6 - i],
            weak: ['SQL joins'],
          },
        ],
      }
    }),
  )
}
export function pendingProofs(students: Student[], tenant: Tenant): Proposal[] {
  return students
    .flatMap((s) =>
      s.portfolio.proofs
        .filter((p) => p.pending)
        .map((p) => ({
          id: 'proof:' + s.id + ':' + p.id,
          kind: 'Verification' as Kind,
          title: p.title,
          detail: s.portfolio.profile.name + ' · ' + (names[p.skill] || p.skill),
          student: s.id,
          proof: p.id,
          skill: p.skill,
        })),
    )
    .filter((p) => !tenant.queue.some((q) => q.id === p.id))
}
export function changeDecision(
  t: Tenant,
  students: Student[],
  p: Proposal,
  decision: string,
  reason: string,
  slot: string,
) {
  const accepted = decision !== 'Rejected'
  if (!reason.trim()) throw Error('Enter a review reason.')
  if (accepted && p.kind === 'Schedule' && (!slot || t.calendar.some((e) => e.slot === slot)))
    throw Error('Choose an available slot before approval.')
  if (t.queue.some((q) => q.id === p.id && q.decision))
    throw Error('This proposal already has a decision.')
  const at = today(),
    record = {
      ...p,
      decision,
      reason: reason.trim(),
      at,
      confirmedSlot: accepted && p.kind === 'Schedule' ? slot : undefined,
    }
  t.queue = [...t.queue.filter((q) => q.id !== p.id), record]
  t.audit.push({
    id: crypto.randomUUID(),
    proposal: p.id,
    text: decision + ' · ' + reason,
    date: at, actor:'T&P Officer',
  })
  if (p.kind === 'Recruiter access') {
    const drive=p.driveId||t.driveId
    if(drive) t.grants={...t.grants,[drive]:accepted}
    t.access=!!(t.driveId && t.grants?.[t.driveId])
  }
  if (accepted && p.kind === 'Schedule') t.calendar.push({ id:p.id,driveId:p.driveId,companyId:p.companyId,title: p.title, slot })
  const s = students.find((s) => s.id === p.student)
  if (!s) return
  if (p.kind === 'Verification') {
    const proof = s.portfolio.proofs.find((v) => v.id === p.proof)
    if (proof) {
      proof.pending = false
      proof.detail = decision + ' · ' + reason
    }
    if (accepted) {
      const skill = s.portfolio.skills.find((k) => k.skill_id === p.skill)
      if (skill)
        Object.assign(skill, {
          verification_status: 'Verified',
          review: at,
          expires_at: future(180),
        })
    }
    s.portfolio.proofs.push({
      id: crypto.randomUUID(),
      skill: p.skill!,
      kind: 'Review',
      title: 'Officer review · ' + decision,
      date: at,
      detail: reason,
      pending: false,
    })
  }
  if (accepted && p.kind === 'Shortlist') {
    s.shortlisted = true
    if (p.proposedAt)
      s.days = Math.max(0, Math.floor((Date.parse(at) - Date.parse(p.proposedAt)) / 86400000))
  }
  if (accepted && p.kind === 'Pipeline') {
    const [stage, ...feedback] = p.detail.split(' | ')
    s.pipeline = stage
    s.feedback = feedback.join(' | ')
  }
  if (p.kind === 'Support flag') s.support = accepted
}
