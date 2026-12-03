export type SkillStatus = 'Claimed' | 'Observed' | 'Evidence-linked' | 'Verified' | 'Expired';
export interface Profile { name: string; email: string; branch: string; year: number; bio: string }
export interface Skill { skill_id: string; display_name: string; verification_status: SkillStatus; expires_at: string | null }
export interface Proof { id: string; skill: string; title: string; kind: string; url?: string; pending: boolean }
export interface Portfolio { profile: Profile; skills: Skill[]; proofs: Proof[]; connected: boolean }

const year = new Date().getFullYear();
const expiry = (offset: number) => new Date(Date.UTC(year + offset, 5, 30)).toISOString();
export const sample: Portfolio = {
  profile: { name: 'Mira Shah', email: 'mira@example.test', branch: 'Computer Science', year: year + 1,
    bio: 'Computer science student building accessible web apps and exploring how data can improve campus life.' },
  skills: [
    { skill_id: 'react', display_name: 'React', verification_status: 'Verified', expires_at: expiry(1) },
    { skill_id: 'sql', display_name: 'SQL', verification_status: 'Verified', expires_at: expiry(1) },
    { skill_id: 'python', display_name: 'Python', verification_status: 'Evidence-linked', expires_at: null },
    { skill_id: 'git', display_name: 'Git', verification_status: 'Observed', expires_at: null },
    { skill_id: 'ux', display_name: 'Interaction design', verification_status: 'Claimed', expires_at: null },
    { skill_id: 'cloud', display_name: 'Cloud fundamentals', verification_status: 'Expired', expires_at: expiry(-1) },
  ],
  proofs: [
    { id: 'p1', skill: 'react', title: 'Campus events application', kind: 'Project link', pending: false },
    { id: 'p2', skill: 'sql', title: 'Relational database assessment', kind: 'Lab work', pending: false },
    { id: 'p3', skill: 'python', title: 'Campus energy analysis', kind: 'Lab work', pending: true },
    { id: 'p4', skill: 'git', title: 'Version control lab observation', kind: 'Lab work', pending: false },
    { id: 'p5', skill: 'cloud', title: 'Cloud foundations certificate', kind: 'Certificate', pending: false },
  ],
  connected: false,
};
export const repositories = [
  { name: 'campus-events', language: 'TypeScript', detail: 'Accessible event directory and registration components' },
  { name: 'campus-energy', language: 'Python', detail: 'Weekly energy analysis and visualization notebooks' },
];
export function statusOf(skill: Skill): SkillStatus {
  return skill.expires_at && Date.parse(skill.expires_at) <= Date.now() ? 'Expired' : skill.verification_status;
}
export const emptyPortfolio = (profile: Profile): Portfolio => ({ profile, skills: [], proofs: [], connected: false });

interface Account { id: string; portfolio: Portfolio; verifier?: string }
interface Store { active: string | null; accounts: Account[] }
const key = 'edulink.student.demo.v1';
export function readStore(): Store {
  const raw = sessionStorage.getItem(key);
  return raw ? JSON.parse(raw) : { active: null, accounts: [] };
}
export function writeStore(store: Store) { sessionStorage.setItem(key, JSON.stringify(store)); }
export async function verifier(password: string, salt: string) {
  const encoder = new TextEncoder();
  const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bytes = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: encoder.encode(salt), iterations: 100000, hash: 'SHA-256' }, material, 256);
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
}
