import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';

function renderAt(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  );
}

const MANAGER = {
  name: 'Tariq Al-Mansoor',
  nameAr: 'طارق المنصور',
  email: 'manager@hazardsense.io',
  role: 'Safety Manager',
  roleAr: 'مدير السلامة',
};

/** A fake /api/auth server: one account, manager@hazardsense.io / right-password. Other requests fail
 *  like an unreachable server. Returns the list of auth calls made. */
function fakeAuthServer() {
  const calls: string[] = [];
  const users: Record<string, { password: string; user: Record<string, string> }> = {
    'manager@hazardsense.io': { password: 'right-password', user: MANAGER },
  };
  const sessions: Record<string, Record<string, string>> = { 'tok-saved': MANAGER };
  const json = (status: number, body: unknown) =>
    Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
  vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (!url.startsWith('/api/auth/')) return Promise.reject(new TypeError('offline'));
    const path = url.slice('/api/auth/'.length);
    calls.push(path);
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    if (path === 'login') {
      const u = users[body.email];
      if (!u || u.password !== body.password) return json(401, { detail: 'Wrong email or password.' });
      sessions['tok-login'] = u.user;
      return json(200, { token: 'tok-login', user: u.user });
    }
    if (path === 'signup') {
      if (users[body.email]) return json(409, { detail: 'An account with this email already exists.' });
      const user = { name: body.name, nameAr: body.name, email: body.email, role: body.role, roleAr: '' };
      users[body.email] = { password: body.password, user };
      sessions['tok-signup'] = user;
      return json(200, { token: 'tok-signup', user });
    }
    if (path === 'me') {
      const token = String(new Headers(init?.headers).get('Authorization')).replace('Bearer ', '');
      return sessions[token] ? json(200, { user: sessions[token] }) : json(401, { detail: 'expired' });
    }
    return json(200, { ok: true });
  });
  return calls;
}

function signedIn() {
  localStorage.setItem('hazardsense_user', JSON.stringify({ ...MANAGER, avatarUrl: '/avatar.jpg' }));
  localStorage.setItem('hazardsense_token', 'tok-saved');
}

describe('HazardSense Frontend', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    document.documentElement.className = '';
    document.documentElement.setAttribute('dir', 'ltr');
    document.documentElement.setAttribute('lang', 'en');
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('redirects unauthenticated users to login and signs in to dashboard', async () => {
    fakeAuthServer();
    renderAt('/alerts');
    expect(screen.getByText('Sign in to your account')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'manager@hazardsense.io' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'right-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
    expect(await screen.findByText('Safety Overview')).toBeInTheDocument();
    expect(localStorage.getItem('hazardsense_user')).toContain('manager@hazardsense.io');
    expect(localStorage.getItem('hazardsense_token')).toBe('tok-login');
  });

  it('rejects a wrong password and stays on the login page', async () => {
    fakeAuthServer();
    renderAt('/login');
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'manager@hazardsense.io' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrong-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong email or password.');
    expect(localStorage.getItem('hazardsense_token')).toBeNull();
  });

  it('creates an account and signs in; a second sign-up with the same email fails', async () => {
    const calls = fakeAuthServer();
    renderAt('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Create one' }));
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Sara Ali' } });
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'sara@site.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'longpass1' } });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'different1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Account' }));
    expect(screen.getByRole('alert')).toHaveTextContent("The passwords don't match.");
    expect(calls).not.toContain('signup');

    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'longpass1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Account' }));
    expect(await screen.findByText('Safety Overview')).toBeInTheDocument();
    expect(localStorage.getItem('hazardsense_user')).toContain('sara@site.com');
  });

  it('shows the Users page to admins only', async () => {
    const ADMIN = { ...MANAGER, name: 'Nadia Al-Harbi', email: 'admin@hazardsense.io', role: 'Admin', roleAr: '' };
    const list = [
      { id: 1, ...ADMIN, createdAt: '2026-12-12 19:00:00', lastLoginAt: null },
      { id: 2, ...MANAGER, createdAt: '2026-12-12 19:00:00', lastLoginAt: '2026-12-12 19:05:00' },
    ];
    const calls: string[] = [];
    vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (!url.startsWith('/api/auth/')) return Promise.reject(new TypeError('offline'));
      calls.push(`${init?.method ?? 'GET'} ${url}`);
      const body = url.endsWith('/users') ? { users: list } : url.endsWith('/me') ? { user: ADMIN } : { user: list[1] };
      return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
    });
    localStorage.setItem('hazardsense_user', JSON.stringify({ ...ADMIN, avatarUrl: '/a.jpg' }));
    localStorage.setItem('hazardsense_token', 'tok-admin');
    renderAt('/users');
    expect(await screen.findByText('manager@hazardsense.io')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Users' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete Nadia Al-Harbi' })).toBeDisabled(); // can't delete yourself

    fireEvent.change(screen.getByRole('combobox', { name: 'Role of Tariq Al-Mansoor' }), {
      target: { value: 'Supervisor' },
    });
    await vi.waitFor(() => expect(calls).toContain('PATCH /api/auth/users/2'));
  });

  it('hides the Users page from non-admins', () => {
    signedIn();
    renderAt('/users');
    expect(screen.getByText('Safety Overview')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Users' })).not.toBeInTheDocument();
  });

  it('checks the new password in My account before sending it', () => {
    signedIn();
    renderAt('/settings');
    fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'oldpass12' } });
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'newpass123' } });
    fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'newpass999' } });
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }));
    expect(screen.getByRole('alert')).toHaveTextContent("The new passwords don't match.");
  });

  it('signs out when the saved session is no longer valid', async () => {
    signedIn();
    vi.stubGlobal('fetch', (input: RequestInfo | URL) =>
      String(input).startsWith('/api/auth/')
        ? Promise.resolve(new Response(JSON.stringify({ detail: 'expired' }), { status: 401 }))
        : Promise.reject(new TypeError('offline'))
    );
    renderAt('/dashboard');
    expect(await screen.findByText('Sign in to your account')).toBeInTheDocument();
    expect(localStorage.getItem('hazardsense_user')).toBeNull();
  });

  it('switches to Arabic RTL and translates secondary views', () => {
    signedIn();

    renderAt('/alerts');
    fireEvent.click(screen.getByRole('button', { name: 'AR' }));

    expect(document.documentElement.getAttribute('dir')).toBe('rtl');
    expect(screen.getByRole('heading', { name: 'التنبيهات' })).toBeInTheDocument();
    expect(screen.getAllByText('تأكيد الاستلام').length).toBeGreaterThan(0);
  });

  it('acknowledges an alert and updates reactive dashboard KPIs', () => {
    signedIn();

    renderAt('/dashboard');
    expect(screen.getByText('3 Active')).toBeInTheDocument();

    const ackButtons = screen.getAllByRole('button', { name: 'Acknowledge' });
    fireEvent.click(ackButtons[0]);

    expect(screen.getByText('2 Active')).toBeInTheDocument();
    const persistedAlerts = JSON.parse(localStorage.getItem('hazardsense_alerts') || '[]');
    expect(persistedAlerts[0].status).toBe('acknowledged');
  });

  it('closes Reset Password modal on Escape key', () => {
    renderAt('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Forgot password?' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('nudges polygon vertices with keyboard arrow keys in Zones & Rules', () => {
    signedIn();

    renderAt('/zones-rules');
    const vertex = screen.getByRole('slider', { name: /Vertex 1 \(472, 386\)/i });
    fireEvent.keyDown(vertex, { key: 'ArrowRight', shiftKey: true });

    expect(screen.getByRole('slider', { name: /Vertex 1 \(482, 386\)/i })).toBeInTheDocument();
  });

  it('switches Analytics dataset between Last 7 Days and Last 30 Days', () => {
    signedIn();

    renderAt('/analytics');
    expect(screen.getByText('Total: 105')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Last 30 Days' }));
    expect(screen.getByText('Total: 300')).toBeInTheDocument();
    expect(screen.getAllByText('W1').length).toBeGreaterThan(0);
  });
});
