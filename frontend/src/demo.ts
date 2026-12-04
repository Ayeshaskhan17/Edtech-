import type { Platform, Student } from './placement';
export type SkillStatus = 'Claimed' | 'Observed' | 'Evidence-linked' | 'Verified' | 'Expired';
export interface Profile { name: string; email: string; branch: string; year: number; bio: string }

export interface Skill { skill_id: string; display_name: string; verification_status: SkillStatus; expires_at: string | null; review?: string; confidence?: number }
export interface Proof { id: string; skill: string; title: string; kind: string; detail?: string; date?: string; url?: string; pending: boolean }
export interface Portfolio { profile: Profile; skills: Skill[]; proofs: Proof[]; connected: boolean; githubDate?: string; leetcodeDate?: string }

const year = new Date().getFullYear();
function timestamp(daysAgo: number, hour = 10, minute = 0) {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
}
export function dateLabel(date?: string, time = false) {
  if (!date) return '—';
  return new Date(date).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', ...(time ? { hour: '2-digit', minute: '2-digit' } as const : {}) });
}
export const sample: Portfolio = {
  profile: { name: 'Mira Shah', email: 'mira@example.test', branch: 'Computer Science', year: year + 1,
    bio: 'Computer science student building accessible web apps and exploring how data can improve campus life.' },
  skills: [
    { skill_id: 'python', display_name: 'Python', verification_status: 'Verified', expires_at: timestamp(-180), review: timestamp(2), confidence: 96 },
    { skill_id: 'sql', display_name: 'SQL', verification_status: 'Evidence-linked', expires_at: null, review: timestamp(1) },
    { skill_id: 'docker', display_name: 'Docker', verification_status: 'Claimed', expires_at: null },
    { skill_id: 'git', display_name: 'Git', verification_status: 'Expired', expires_at: timestamp(7), review: timestamp(7) },
    { skill_id: 'algorithms', display_name: 'Algorithms', verification_status: 'Observed', expires_at: null, review: timestamp(3) },
  ],
  proofs: [
    { id: 'commit', skill: 'python', title: 'Repository commit', kind: 'Repository', detail: 'campus-energy · 7a3c91b', date: timestamp(3,9,12), pending: false },
    { id: 'tests', skill: 'python', title: '24/24 tests passed', kind: 'Tests', detail: 'All repository test cases passed.', date: timestamp(3,9,15), pending: false },
    { id: 'mentor', skill: 'python', title: 'Mentor sign-off', kind: 'Review', detail: 'Implementation reviewed and approved.', date: timestamp(2,14,30), pending: false },
    { id: 'lab', skill: 'sql', title: 'Database lab project', kind: 'Lab result', date: timestamp(1), pending: true },
    { id: 'git-lab', skill: 'git', title: 'Version control lab', kind: 'Lab result', date: timestamp(190), pending: false },
    { id: 'leetcode', skill: 'algorithms', title: 'LeetCode activity', kind: 'Activity', detail: '12 algorithm problems solved.', date: timestamp(3), pending: false },
  ],
  connected: true, githubDate: timestamp(14), leetcodeDate: timestamp(10),
};
export const repositories = [
  { name: 'campus-events', language: 'TypeScript', detail: 'Accessible event directory and registration components' },
  { name: 'campus-energy', language: 'Python', detail: 'Weekly energy analysis and visualization notebooks' },
];
export function statusOf(skill: Skill): SkillStatus {
  return skill.expires_at && Date.parse(skill.expires_at) <= Date.now() ? 'Expired' : skill.verification_status;
}
export const emptyPortfolio = (profile: Profile): Portfolio => ({ profile, skills: [], proofs: [], connected: false });

export type AuthRole = 'student' | 'officer' | 'recruiter';
export interface StaffAccount {
  id: string; email: string; name: string; role: Exclude<AuthRole, 'student'>;
  status: 'approved' | 'pending'; designation: string; organization: string; verifier: string;
}
export interface Account extends Student { verifier?: string }
export interface Store { active: string | null; accounts: Account[]; staff?: StaffAccount[]; platform?: Platform }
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
