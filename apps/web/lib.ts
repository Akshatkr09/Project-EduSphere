export const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001/api/v1';
export type Course = {
  id: string; slug: string; title: string; shortDescription: string; description?: string;
  category: string; level: string; language: string; estimatedMinutes: number;
  instructor?: { fullName: string }; _count?: { enrollments: number; topics: number };
};
export type SessionUser = { id: string; email: string; fullName: string; role: 'LEARNER' | 'INSTRUCTOR' | 'COURSE_AUTHOR' | 'ASSESSOR' | 'ADMIN' };
export function readToken() { return typeof window === 'undefined' ? '' : localStorage.getItem('edusphere_access_token') || ''; }
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = readToken();
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (token && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${token}`);
  const response = await fetch(`${API}${path}`, { ...init, headers, cache: 'no-store' });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body?.error?.message || `Request failed (${response.status})`);
  return body as T;
}
export function roleName(role: SessionUser['role']) {
  return ({ LEARNER: 'Learner', INSTRUCTOR: 'Instructor', COURSE_AUTHOR: 'Course author', ASSESSOR: 'Assessor', ADMIN: 'Administrator' })[role];
}
