import { emptyPortfolio, sample, verifier, type AuthRole, type StaffAccount, type Store } from './demo'
import { colleges } from './placement'

export const roleInfo = {
  student: { label: 'Student', destination: '/dashboard', email: sample.profile.email },
  officer: { label: 'T&P Officer', destination: '/officer', email: 'officer@example.test' },
  recruiter: { label: 'Recruiter', destination: '/recruiter', email: 'recruiter@example.test' },
}
export const roles = Object.keys(roleInfo) as AuthRole[]
export const authPath = (role: AuthRole, kind: 'login' | 'register') => '/' + role + '/' + kind
export const demoPassword = 'EdulinkDemo2026!'
export const pendingMessage = {
  officer: 'Pending approval',
  recruiter: 'Pending T&P approval',
}

export class WrongRoleError extends Error {
  constructor(readonly role: AuthRole) {
    super('This account belongs to the ' + roleInfo[role].label + ' portal.')
  }
}

export function accountRole(store: Store): AuthRole | undefined {
  if (!store.active) return
  if (store.accounts.some(account => account.id === store.active && (account.verifier || account.id === 'sample'))) return 'student'
  return store.staff?.find(account => account.id === store.active && account.status === 'approved')?.role
}

export async function signIn(store: Store, role: AuthRole, email: string, password: string): Promise<Store> {
  const student = store.accounts.find(account => account.portfolio.profile.email.toLowerCase() === email)
  const staff = store.staff?.find(account => account.email === email)
  const fixtureRole = roles.find(key => roleInfo[key].email === email)
  const actualRole = fixtureRole || staff?.role || (student && 'student')
  if (fixtureRole ? password !== demoPassword : !await matchesPassword(staff || student, password)) {
    throw Error('Email or password does not match a demo account in this tab.')
  }
  if (actualRole !== role && actualRole) {
    throw new WrongRoleError(actualRole)
  }
  if (staff?.status === 'pending') throw Error(pendingMessage[staff.role] + '. This demo access request cannot sign in yet.')
  if (!fixtureRole) return { ...store, active: (staff || student)?.id ?? null }
  if (role === 'student') {
    if (!student) store.accounts.push({
      id: 'sample', portfolio: sample,
      results: [{ role: 'Backend Developer', date: new Date(Date.now()-7*86400000).toISOString(), scores: [21,12,6], weak: ['SQL joins','Interview explanations'] }],
    })
    return { ...store, active: 'sample' }
  }
  const id = 'demo-' + role
  const account: StaffAccount = staff || {
    id, role, status: 'approved', email, name: role === 'officer' ? 'Alex Rao' : 'Robin Sen',
    designation: roleInfo[role].label, organization: role === 'officer' ? colleges[0] : 'Cobalt Systems',
    verifier: await verifier(password, id),
  }
  const platform = store.platform
  const tenant = platform?.tenants[platform.college]
  if (role === 'recruiter' && tenant?.driveId && !tenant.queue.some(q => q.kind === 'Recruiter access')) {
    tenant.grants = { ...tenant.grants, [tenant.driveId]: true }
    tenant.access = true
  }
  return { ...store, staff: staff ? store.staff : [...(store.staff || []), account], active: id }
}

async function matchesPassword(account: { id: string; verifier?: string } | undefined, password: string) {
  return !!account?.verifier && account.verifier === await verifier(password, account.id)
}

export async function registerAccount(store: Store, role: AuthRole, values: Record<string, string>): Promise<Store> {
  const email = values.email.trim().toLowerCase()
  const name = values.name.trim()
  if (values.password !== values.confirm) throw Error('Passwords do not match.')
  if (!name || !/^[^\s@]+@[^\s@]+$/.test(email) || values.password.length < 8) throw Error('Enter a name, valid email and a password with at least eight characters.')
  if (roles.some(key => roleInfo[key].email === email) || store.staff?.some(account => account.email === email) ||
      store.accounts.some(account => account.portfolio.profile.email.toLowerCase() === email)) {
    throw Error('This email already has a local demo account.')
  }
  const id = crypto.randomUUID()
  const digest = await verifier(values.password, id)
  if (role === 'student') {
    const year = Number(values.year)
    if (!values.branch.trim() || !colleges.includes(values.college) || !Number.isInteger(year) || year < 1900 || year > 2100) {
      throw Error('Choose a college and enter a branch and valid graduation year.')
    }
    const portfolio = emptyPortfolio({ name, email, year, branch: values.branch.trim(), bio: '' })
    return { ...store, active: null, accounts: [...store.accounts, { id, portfolio, college: values.college, verifier: digest }] }
  }
  const organization = (role === 'officer' ? values.college : values.company).trim()
  if (!organization || !values.designation.trim() || (role === 'officer' && !colleges.includes(organization))) {
    throw Error('Enter your organization and designation.')
  }
  const account: StaffAccount = { id, email, name, role, status: 'pending', organization, designation: values.designation.trim(), verifier: digest }
  return { ...store, active: null, staff: [...(store.staff || []), account] }
}
