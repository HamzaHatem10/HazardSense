import { FormEvent, useCallback, useEffect, useState } from 'react';
import { KeyRound, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { Language } from '../types';
import { AuthError, ManagedUser, Role, createUser, deleteUser, listUsers, updateUser } from '../auth';
import { Modal } from './Modal';

// Admin-only page: every account in the users table, with add / change role / reset password / delete.
// The server checks the admin role too; this page is only hidden from other roles for convenience.

const ROLES: Role[] = ['Admin', 'Safety Manager', 'Supervisor'];
const ROLE_AR: Record<Role, string> = { Admin: 'مدير النظام', 'Safety Manager': 'مدير السلامة', Supervisor: 'مشرف الموقع' };

const field =
  'w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface px-3 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary';
const primaryBtn =
  'inline-flex items-center gap-1.5 px-4 py-2 rounded bg-light-primary text-light-on-primary font-label text-[13px] font-semibold hover:bg-navy/90 disabled:opacity-60';
const plainBtn =
  'px-4 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface';

interface UsersViewProps {
  lang: Language;
  currentEmail: string;
  onToast: (msg: string) => void;
  /** Called after the signed-in admin changed their own account, so the app reloads their profile. */
  onSelfChanged: () => void;
}

export function UsersView({ lang, currentEmail, onToast, onSelfChanged }: UsersViewProps) {
  const ar = lang === 'ar';
  const [users, setUsers] = useState<ManagedUser[] | null>(null);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [resetting, setResetting] = useState<ManagedUser | null>(null);
  const [deleting, setDeleting] = useState<ManagedUser | null>(null);

  const message = (err: unknown) =>
    err instanceof AuthError && err.status === 0
      ? ar
        ? 'تعذر الاتصال بخادم HazardSense.'
        : "Can't reach the HazardSense server."
      : err instanceof Error
        ? err.message
        : String(err);

  const load = useCallback(async () => {
    try {
      setUsers(await listUsers());
      setError('');
    } catch (err) {
      setError(message(err));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  useEffect(() => {
    void load();
  }, [load]);

  const changeRole = async (u: ManagedUser, role: Role) => {
    try {
      const updated = await updateUser(u.id, { role });
      setUsers((prev) => prev && prev.map((x) => (x.id === u.id ? updated : x)));
      onToast(ar ? `تم تغيير دور ${u.name}` : `${u.name} is now ${role}`);
      if (u.email === currentEmail) onSelfChanged(); // e.g. no longer an admin: leaves this page
    } catch (err) {
      setError(message(err));
    }
  };

  const fmt = (s: string | null) => s ?? (ar ? 'لم يسجل الدخول بعد' : 'Never');

  return (
    <div className="flex flex-col gap-5 max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-headline text-[22px] font-semibold leading-7 text-light-on-surface dark:text-dark-on-surface">
            {ar ? 'المستخدمون' : 'Users'}
          </h1>
          <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {ar
              ? 'إدارة الحسابات التي يمكنها تسجيل الدخول إلى البوابة.'
              : 'Manage the accounts that can sign in to the portal.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => void load()} className={plainBtn} aria-label={ar ? 'تحديث' : 'Refresh'}>
            <RefreshCw className="w-4 h-4" />
          </button>
          <button type="button" onClick={() => setAdding(true)} className={primaryBtn}>
            <Plus className="w-4 h-4" />
            {ar ? 'إضافة مستخدم' : 'Add user'}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="px-3 py-2 rounded bg-severity-critical-container text-on-severity-critical-container text-[13px] font-medium"
        >
          {error}
        </div>
      )}

      <section className="rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-sm overflow-x-auto">
        {users === null ? (
          <p className="p-5 text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {error ? '' : ar ? 'جارٍ التحميل…' : 'Loading…'}
          </p>
        ) : (
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-start text-light-on-surface-variant dark:text-dark-on-surface-variant border-b border-light-outline-variant dark:border-dark-outline-variant">
                <th className="text-start font-semibold px-4 py-2.5">{ar ? 'الاسم' : 'Name'}</th>
                <th className="text-start font-semibold px-4 py-2.5">{ar ? 'الدور' : 'Role'}</th>
                <th className="hidden xl:table-cell text-start font-semibold px-4 py-2.5">{ar ? 'تاريخ الإنشاء' : 'Created'}</th>
                <th className="text-start font-semibold px-4 py-2.5">{ar ? 'آخر تسجيل دخول' : 'Last sign-in'}</th>
                <th className="text-end font-semibold px-4 py-2.5">{ar ? 'إجراءات' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const me = u.email === currentEmail;
                return (
                  <tr key={u.id} className="border-b last:border-b-0 border-light-outline-variant dark:border-dark-outline-variant">
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                        {u.name}
                        {me && (
                          <span className="ms-2 text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            ({ar ? 'أنت' : 'you'})
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {u.email}
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <select
                        aria-label={ar ? `دور ${u.name}` : `Role of ${u.name}`}
                        value={u.role}
                        onChange={(e) => void changeRole(u, e.target.value as Role)}
                        className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface px-2 py-1.5 text-[13px]"
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {ar ? ROLE_AR[r] : r}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="hidden xl:table-cell px-4 py-2.5 font-mono text-[12px] tabular-nums whitespace-nowrap">{u.createdAt}</td>
                    <td className="px-4 py-2.5 font-mono text-[12px] tabular-nums whitespace-nowrap">{fmt(u.lastLoginAt)}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setResetting(u)}
                          aria-label={ar ? `إعادة تعيين كلمة مرور ${u.name}` : `Reset password of ${u.name}`}
                          title={ar ? 'إعادة تعيين كلمة المرور' : 'Reset password'}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant text-[12px] font-semibold whitespace-nowrap"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span className="hidden xl:inline">{ar ? 'إعادة تعيين كلمة المرور' : 'Reset password'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={me}
                          title={me ? (ar ? 'لا يمكنك حذف حسابك' : "You can't delete your own account") : undefined}
                          onClick={() => setDeleting(u)}
                          aria-label={ar ? `حذف ${u.name}` : `Delete ${u.name}`}
                          className="inline-flex items-center justify-center w-8 h-8 rounded text-severity-critical hover:bg-severity-critical-container disabled:opacity-30 disabled:hover:bg-transparent"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <AddUserModal
        lang={lang}
        isOpen={adding}
        onClose={() => setAdding(false)}
        onAdded={(u) => {
          setUsers((prev) => (prev ? [...prev, u] : [u]));
          setAdding(false);
          onToast(ar ? `تمت إضافة ${u.name}` : `Added ${u.name}`);
        }}
        message={message}
      />

      <ResetPasswordModal
        lang={lang}
        user={resetting}
        onClose={() => setResetting(null)}
        onDone={(u) => {
          setResetting(null);
          onToast(ar ? `تم تعيين كلمة مرور جديدة لـ ${u.name}` : `New password set for ${u.name}`);
        }}
        message={message}
      />

      <Modal
        isOpen={deleting !== null}
        onClose={() => setDeleting(null)}
        title={ar ? 'حذف المستخدم' : 'Delete user'}
        titleId="delete-user-title"
        maxWidthClass="max-w-md"
      >
        {deleting && (
          <div className="p-5 flex flex-col gap-4">
            <p className="text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {ar
                ? `سيتم حذف حساب ${deleting.name} (${deleting.email}) وتسجيل خروجه. لا يمكن التراجع عن ذلك.`
                : `${deleting.name} (${deleting.email}) will be deleted and signed out. This can't be undone.`}
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeleting(null)} className={plainBtn}>
                {ar ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const u = deleting;
                  try {
                    await deleteUser(u.id);
                    setUsers((prev) => prev && prev.filter((x) => x.id !== u.id));
                    onToast(ar ? `تم حذف ${u.name}` : `Deleted ${u.name}`);
                  } catch (err) {
                    setError(message(err));
                  }
                  setDeleting(null);
                }}
                className="px-4 py-2 rounded bg-severity-critical text-on-severity-critical text-[13px] font-semibold"
              >
                {ar ? 'حذف' : 'Delete'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function AddUserModal({
  lang,
  isOpen,
  onClose,
  onAdded,
  message,
}: {
  lang: Language;
  isOpen: boolean;
  onClose: () => void;
  onAdded: (u: ManagedUser) => void;
  message: (err: unknown) => string;
}) {
  const ar = lang === 'ar';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('Supervisor');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setName('');
      setEmail('');
      setPassword('');
      setRole('Supervisor');
      setError('');
    }
  }, [isOpen]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      setError(ar ? 'يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.' : 'The password must be at least 8 characters.');
      return;
    }
    setBusy(true);
    try {
      onAdded(await createUser({ name: name.trim(), email: email.trim().toLowerCase(), password, role }));
    } catch (err) {
      setError(message(err));
    }
    setBusy(false);
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={ar ? 'إضافة مستخدم' : 'Add user'} titleId="add-user-title" maxWidthClass="max-w-md">
      <form onSubmit={submit} className="p-5 flex flex-col gap-3.5">
        {error && (
          <div role="alert" className="px-3 py-2 rounded bg-severity-critical-container text-on-severity-critical-container text-[13px] font-medium">
            {error}
          </div>
        )}
        <label className="flex flex-col gap-1.5 text-[13px] font-medium">
          {ar ? 'الاسم الكامل' : 'Full name'}
          <input className={field} value={name} onChange={(e) => setName(e.target.value)} required />
        </label>
        <label className="flex flex-col gap-1.5 text-[13px] font-medium">
          {ar ? 'البريد الإلكتروني' : 'Email'}
          <input className={field} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label className="flex flex-col gap-1.5 text-[13px] font-medium">
          {ar ? 'كلمة المرور المبدئية' : 'Starting password'}
          <input
            className={field}
            type="text"
            autoComplete="off"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={ar ? '8 أحرف على الأقل' : 'At least 8 characters'}
            required
          />
          <span className="text-[12px] font-normal text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {ar ? 'أعطها للمستخدم؛ يمكنه تغييرها من الإعدادات.' : 'Give it to the user; they can change it in Settings.'}
          </span>
        </label>
        <label className="flex flex-col gap-1.5 text-[13px] font-medium">
          {ar ? 'الدور' : 'Role'}
          <select className={field} value={role} onChange={(e) => setRole(e.target.value as Role)}>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ar ? ROLE_AR[r] : r}
              </option>
            ))}
          </select>
        </label>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className={plainBtn}>
            {ar ? 'إلغاء' : 'Cancel'}
          </button>
          <button type="submit" disabled={busy} className={primaryBtn}>
            {ar ? 'إضافة' : 'Add user'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ResetPasswordModal({
  lang,
  user,
  onClose,
  onDone,
  message,
}: {
  lang: Language;
  user: ManagedUser | null;
  onClose: () => void;
  onDone: (u: ManagedUser) => void;
  message: (err: unknown) => string;
}) {
  const ar = lang === 'ar';
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setPassword('');
    setError('');
  }, [user]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (password.length < 8) {
      setError(ar ? 'يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.' : 'The password must be at least 8 characters.');
      return;
    }
    try {
      await updateUser(user.id, { password });
      onDone(user);
    } catch (err) {
      setError(message(err));
    }
  };

  return (
    <Modal
      isOpen={user !== null}
      onClose={onClose}
      title={ar ? 'إعادة تعيين كلمة المرور' : 'Reset password'}
      titleId="reset-user-password-title"
      maxWidthClass="max-w-md"
    >
      <form onSubmit={submit} className="p-5 flex flex-col gap-3.5">
        {error && (
          <div role="alert" className="px-3 py-2 rounded bg-severity-critical-container text-on-severity-critical-container text-[13px] font-medium">
            {error}
          </div>
        )}
        <p className="text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {ar
            ? `كلمة مرور جديدة لـ ${user?.name ?? ''}. سيتم تسجيل خروجه من جميع الأجهزة.`
            : `New password for ${user?.name ?? ''}. They'll be signed out everywhere.`}
        </p>
        <label className="flex flex-col gap-1.5 text-[13px] font-medium">
          {ar ? 'كلمة المرور الجديدة' : 'New password'}
          <input
            className={field}
            type="text"
            autoComplete="off"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={ar ? '8 أحرف على الأقل' : 'At least 8 characters'}
          />
        </label>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className={plainBtn}>
            {ar ? 'إلغاء' : 'Cancel'}
          </button>
          <button type="submit" className={primaryBtn}>
            {ar ? 'تعيين كلمة المرور' : 'Set password'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
