import { supabase } from './supabase'

export async function aiRequest(path, { body, method = 'POST', universityId } = {}) {
  const { data } = await supabase?.auth.getSession() || {}
  const token = data?.session?.access_token
  if (!token) throw new Error('Sign in using your Edulink account to use AI features.')
  const headers = new Headers({ Authorization: `Bearer ${token}` })
  if (body !== undefined) headers.set('Content-Type', 'application/json')
  if (universityId) headers.set('X-University-ID', universityId)
  const response = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  const result = response.headers.get('content-type')?.includes('application/json') ? await response.json() : null
  if (!response.ok) throw new Error(result?.detail || 'The AI request could not be completed.')
  return result
}
