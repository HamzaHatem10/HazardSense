// User accounts: talks to the AI server's /api/auth endpoints (ml/auth.py), which keep users and
// sessions in the SQLite database. The browser keeps only a session token: in localStorage when
// "Remember me" is ticked, otherwise in sessionStorage (gone when the browser closes).
import { ASSETS } from './data/initialData';
import { UserProfile } from './types';

export const TOKEN_KEY = 'hazardsense_token';
export const DEMO_PASSWORD = 'HazardSense2026!';

type ServerUser = Omit<UserProfile, 'avatarUrl'>;

export class AuthError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

const toProfile = (u: ServerUser): UserProfile => ({ ...u, avatarUrl: ASSETS.avatarSupervisor });

async function call(path: string, init: RequestInit = {}): Promise<Record<string, unknown>> {
  let res: Response;
  try {
    res = await fetch(`/api/auth/${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(init.headers || {}) },
    });
  } catch {
    throw new AuthError('offline', 0);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = typeof body.detail === 'string' ? body.detail : `Request failed (${res.status})`;
    throw new AuthError(detail, res.status);
  }
  return body;
}

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function saveToken(token: string, remember: boolean) {
  try {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token);
  } catch {
    // storage blocked: the session lasts until the page is reloaded
  }
}

export function clearToken() {
  try {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore
  }
}

export async function login(email: string, password: string, remember: boolean): Promise<UserProfile> {
  const body = await call('login', { method: 'POST', body: JSON.stringify({ email, password, remember }) });
  saveToken(body.token as string, remember);
  return toProfile(body.user as ServerUser);
}

export async function signup(
  data: { name: string; email: string; password: string; role: 'Supervisor' | 'Safety Manager' },
  remember: boolean
): Promise<UserProfile> {
  const body = await call('signup', { method: 'POST', body: JSON.stringify({ ...data, remember }) });
  saveToken(body.token as string, remember);
  return toProfile(body.user as ServerUser);
}

/** The signed-in user for the saved token. Throws AuthError 401 if the session is gone,
 *  status 0 if the server can't be reached. */
export async function currentUser(): Promise<UserProfile> {
  const token = getToken();
  if (!token) throw new AuthError('Not signed in.', 401);
  const body = await call('me', { headers: { Authorization: `Bearer ${token}` } });
  return toProfile(body.user as ServerUser);
}

const authHeader = (): Record<string, string> => ({ Authorization: `Bearer ${getToken() ?? ''}` });

/** Change your own name and/or password (a new password needs the current one). */
export async function updateMe(changes: {
  name?: string;
  currentPassword?: string;
  newPassword?: string;
}): Promise<UserProfile> {
  const body = await call('me', { method: 'PATCH', headers: authHeader(), body: JSON.stringify(changes) });
  return toProfile(body.user as ServerUser);
}

// ---- user management (the server only allows these for admins)
export type Role = UserProfile['role'];
export interface ManagedUser extends ServerUser {
  id: number;
  createdAt: string;
  lastLoginAt: string | null;
}

export async function listUsers(): Promise<ManagedUser[]> {
  return (await call('users', { headers: authHeader() })).users as ManagedUser[];
}

export async function createUser(data: {
  name: string;
  email: string;
  password: string;
  role: Role;
}): Promise<ManagedUser> {
  return (await call('users', { method: 'POST', headers: authHeader(), body: JSON.stringify(data) }))
    .user as ManagedUser;
}

export async function updateUser(
  id: number,
  changes: { name?: string; role?: Role; password?: string }
): Promise<ManagedUser> {
  return (await call(`users/${id}`, { method: 'PATCH', headers: authHeader(), body: JSON.stringify(changes) }))
    .user as ManagedUser;
}

export async function deleteUser(id: number): Promise<void> {
  await call(`users/${id}`, { method: 'DELETE', headers: authHeader() });
}

export async function logout(): Promise<void> {
  const token = getToken();
  clearToken();
  if (token) {
    await call('logout', { method: 'POST', headers: { Authorization: `Bearer ${token}` } }).catch(() => undefined);
  }
}
