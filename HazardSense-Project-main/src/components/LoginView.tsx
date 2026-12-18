import { useState, FormEvent } from 'react';
import {
  Eye,
  EyeOff,
  HardHat,
  Lock,
  Mail,
  User,
  ShieldAlert,
  ShieldCheck,
  Video,
} from 'lucide-react';
import { Language, UserProfile } from '../types';
import { useT } from '../i18n';
import { DEMO_USERS } from '../data/initialData';
import { AuthError, DEMO_PASSWORD, login, signup } from '../auth';
import { BrandLogo } from './BrandLogo';
import { Modal } from './Modal';

interface LoginViewProps {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  onLogin: (user: UserProfile, remember: boolean) => void;
}

type SignupRole = 'Supervisor' | 'Safety Manager';

const inputClass =
  'w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container ps-10 pe-3.5 py-2.5 font-body text-[14px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none transition-colors duration-100';

export function LoginView({ lang, onChangeLang, onLogin }: LoginViewProps) {
  const t = useT(lang);
  const ar = lang === 'ar';
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [role, setRole] = useState<SignupRole>('Supervisor');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSent, setResetSent] = useState(false);

  const errorText = (err: unknown) => {
    if (err instanceof AuthError && err.status === 0) {
      return ar
        ? 'تعذر الاتصال بخادم HazardSense. شغّل ml\\server.cmd ثم حاول مرة أخرى.'
        : "Can't reach the HazardSense server. Start ml\\server.cmd and try again.";
    }
    if (ar && err instanceof AuthError && err.status === 401) return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
    if (ar && err instanceof AuthError && err.status === 409) return 'يوجد حساب بهذا البريد الإلكتروني بالفعل.';
    return err instanceof Error ? err.message : String(err);
  };

  const run = async (action: () => Promise<UserProfile>) => {
    setBusy(true);
    setError('');
    try {
      onLogin(await action(), remember);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  const switchMode = (next: 'signin' | 'signup') => {
    setMode(next);
    setError('');
    setPassword('');
    setConfirm('');
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim().toLowerCase();
    if (!trimmed || !password) {
      setError(ar ? 'يرجى إدخال البريد الإلكتروني وكلمة المرور.' : 'Please enter both email and password.');
      return;
    }
    if (mode === 'signin') {
      void run(() => login(trimmed, password, remember));
      return;
    }
    if (!name.trim()) {
      setError(ar ? 'يرجى إدخال اسمك.' : 'Please enter your name.');
      return;
    }
    if (password.length < 8) {
      setError(ar ? 'يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.' : 'The password must be at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setError(ar ? 'كلمتا المرور غير متطابقتين.' : "The passwords don't match.");
      return;
    }
    void run(() => signup({ name: name.trim(), email: trimmed, password, role }, remember));
  };

  const handleQuickRole = (roleKey: 'admin' | 'manager' | 'supervisor') => {
    const user = DEMO_USERS[roleKey];
    setMode('signin');
    setEmail(user.email);
    setPassword(DEMO_PASSWORD);
    void run(() => login(user.email, DEMO_PASSWORD, remember));
  };

  const handleResetSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!resetEmail.trim()) return;
    setResetSent(true);
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12">
      {/* Left Branded Panel (Navy) */}
      <aside className="lg:col-span-5 bg-navy text-on-navy p-8 lg:p-12 flex flex-col justify-between relative overflow-hidden">
        {/* Top Brand Mark */}
        <div className="flex items-center relative z-10">
          <BrandLogo onDark className="h-16 sm:h-20 w-auto" />
        </div>

        {/* Center Tagline & Key Capabilities */}
        <div className="my-12 lg:my-0 flex flex-col gap-8 relative z-10 max-w-md">
          <div className="w-12 h-1 rounded-full bg-safety-orange" />
          <h1 className="font-headline text-[28px] lg:text-[40px] font-bold leading-[36px] lg:leading-[48px] tracking-[-0.5px] text-on-navy text-balance">
            {t.tagline}
          </h1>
          <p className="font-body text-[16px] leading-6 text-on-navy/80 text-pretty">
            {t.leftDesc}
          </p>

          <ul className="flex flex-col gap-4 pt-2">
            <li className="flex items-center gap-3.5">
              <span className="w-9 h-9 rounded bg-on-navy/10 border border-on-navy/15 flex items-center justify-center shrink-0 text-safety-orange">
                <HardHat className="w-5 h-5" aria-hidden="true" />
              </span>
              <span className="font-body text-[14px] leading-5 text-on-navy/90">{t.feat1}</span>
            </li>
            <li className="flex items-center gap-3.5">
              <span className="w-9 h-9 rounded bg-on-navy/10 border border-on-navy/15 flex items-center justify-center shrink-0 text-safety-orange">
                <ShieldAlert className="w-5 h-5" aria-hidden="true" />
              </span>
              <span className="font-body text-[14px] leading-5 text-on-navy/90">{t.feat2}</span>
            </li>
            <li className="flex items-center gap-3.5">
              <span className="w-9 h-9 rounded bg-on-navy/10 border border-on-navy/15 flex items-center justify-center shrink-0 text-safety-orange">
                <Video className="w-5 h-5" aria-hidden="true" />
              </span>
              <span className="font-body text-[14px] leading-5 text-on-navy/90">{t.feat3}</span>
            </li>
          </ul>
        </div>

        {/* Footer Metadata */}
        <div className="flex items-center justify-between pt-6 border-t border-on-navy/15 relative z-10">
          <span className="font-label text-[12px] font-medium leading-4 text-on-navy/70">
            {t.footerLeft}
          </span>
          <span className="font-mono text-[13px] font-medium leading-[18px] text-on-navy/70 tabular-nums">
            v1.0
          </span>
        </div>
      </aside>

      {/* Right Side Login Area */}
      <main className="lg:col-span-7 bg-light-surface dark:bg-dark-surface p-6 lg:p-12 flex flex-col justify-between">
        {/* Top Bar with EN/AR Switch */}
        <header className="flex items-center justify-end w-full">
          <div
            role="group"
            aria-label="Language switcher"
            className="inline-flex items-center p-1 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-sm"
          >
            <button
              type="button"
              onClick={() => onChangeLang('en')}
              className={`px-3 py-1.5 rounded-sm font-label text-[12px] font-semibold transition-colors duration-100 whitespace-nowrap ${
                lang === 'en'
                  ? 'bg-light-primary text-light-on-primary'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => onChangeLang('ar')}
              className={`px-3 py-1.5 rounded-sm font-label text-[12px] font-semibold transition-colors duration-100 whitespace-nowrap ${
                lang === 'ar'
                  ? 'bg-light-primary text-light-on-primary'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
              }`}
            >
              العربية
            </button>
          </div>
        </header>

        {/* Centered Login Card */}
        <div className="flex-1 flex items-center justify-center py-8">
          <article className="w-full max-w-[440px] rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-sm p-8 flex flex-col gap-6">
            <header className="flex flex-col gap-1.5">
              <h2 className="font-headline text-[22px] font-semibold leading-7 tracking-[-0.15px] text-light-on-surface dark:text-dark-on-surface">
                {mode === 'signin' ? t.cardTitle : ar ? 'إنشاء حساب' : 'Create an account'}
              </h2>
              <p className="font-body text-[14px] leading-5 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {mode === 'signin'
                  ? t.cardSub
                  : ar
                    ? 'سجّل للوصول إلى بوابة السلامة.'
                    : 'Register to access the safety portal.'}
              </p>
            </header>

            <form className="flex flex-col gap-5" onSubmit={handleSubmit} noValidate={mode === 'signup'}>
              {error && (
                <div
                  role="alert"
                  className="px-3 py-2 rounded bg-severity-critical-container text-on-severity-critical-container text-[13px] font-medium"
                >
                  {error}
                </div>
              )}

              {mode === 'signup' && (
                <label className="flex flex-col gap-1.5 w-full">
                  <span className="font-label text-[12px] font-semibold leading-4 text-light-on-surface dark:text-dark-on-surface">
                    {ar ? 'الاسم الكامل' : 'Full name'}
                  </span>
                  <div className="relative flex items-center">
                    <User
                      className="w-[18px] h-[18px] text-light-outline dark:text-dark-outline absolute start-3.5 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      name="name"
                      autoComplete="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={ar ? 'اسمك' : 'Your name'}
                      required
                      className={inputClass}
                    />
                  </div>
                </label>
              )}

              {/* Email Input */}
              <label className="flex flex-col gap-1.5 w-full">
                <span className="font-label text-[12px] font-semibold leading-4 text-light-on-surface dark:text-dark-on-surface">
                  {t.emailLabel}
                </span>
                <div className="relative flex items-center">
                  <Mail
                    className="w-[18px] h-[18px] text-light-outline dark:text-dark-outline absolute start-3.5 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="email"
                    name="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="manager@hazardsense.io"
                    inputMode="email"
                    required
                    className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container ps-10 pe-3.5 py-2.5 font-body text-[14px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none transition-colors duration-100"
                  />
                </div>
              </label>

              {/* Password Input */}
              <label className="flex flex-col gap-1.5 w-full">
                <span className="font-label text-[12px] font-semibold leading-4 text-light-on-surface dark:text-dark-on-surface">
                  {t.passLabel}
                </span>
                <div className="relative flex items-center">
                  <Lock
                    className="w-[18px] h-[18px] text-light-outline dark:text-dark-outline absolute start-3.5 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    name="password"
                    autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      mode === 'signin'
                        ? ar ? 'أدخل كلمة المرور' : 'Enter your password'
                        : ar ? '8 أحرف على الأقل' : 'At least 8 characters'
                    }
                    required
                    className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container ps-10 pe-11 py-2.5 font-body text-[14px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none transition-colors duration-100"
                  />
                  <button
                    type="button"
                    aria-label="Toggle password visibility"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="inline-flex items-center justify-center w-8 h-8 rounded text-light-outline hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high absolute end-1.5 transition-colors duration-100"
                  >
                    {showPassword ? <EyeOff className="w-[18px] h-[18px]" /> : <Eye className="w-[18px] h-[18px]" />}
                  </button>
                </div>
              </label>

              {mode === 'signup' && (
                <>
                  <label className="flex flex-col gap-1.5 w-full">
                    <span className="font-label text-[12px] font-semibold leading-4 text-light-on-surface dark:text-dark-on-surface">
                      {ar ? 'تأكيد كلمة المرور' : 'Confirm password'}
                    </span>
                    <div className="relative flex items-center">
                      <Lock
                        className="w-[18px] h-[18px] text-light-outline dark:text-dark-outline absolute start-3.5 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        name="confirm"
                        autoComplete="new-password"
                        value={confirm}
                        onChange={(e) => setConfirm(e.target.value)}
                        placeholder={ar ? 'أعد إدخال كلمة المرور' : 'Type the password again'}
                        required
                        className={inputClass}
                      />
                    </div>
                  </label>
                  <fieldset className="flex flex-col gap-1.5">
                    <legend className="font-label text-[12px] font-semibold leading-4 text-light-on-surface dark:text-dark-on-surface mb-1.5">
                      {ar ? 'الدور' : 'Role'}
                    </legend>
                    <div className="grid grid-cols-2 gap-2">
                      {(['Supervisor', 'Safety Manager'] as SignupRole[]).map((r) => (
                        <label
                          key={r}
                          className={`flex items-center gap-2 px-3 py-2 rounded border cursor-pointer text-[13px] font-medium transition-colors ${
                            role === r
                              ? 'border-light-primary bg-light-primary/5 text-light-on-surface dark:text-dark-on-surface'
                              : 'border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant'
                          }`}
                        >
                          <input
                            type="radio"
                            name="role"
                            value={r}
                            checked={role === r}
                            onChange={() => setRole(r)}
                            className="text-light-primary focus:ring-light-primary"
                          />
                          {ar ? (r === 'Supervisor' ? 'مشرف الموقع' : 'مدير السلامة') : r}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                </>
              )}

              {/* Remember Me & Forgot Password */}
              <div className="flex items-center justify-between gap-4">
                <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    className="w-4 h-4 rounded-sm border-light-outline-variant text-light-primary focus:ring-light-primary"
                  />
                  <span className="font-body text-[14px] text-light-on-surface dark:text-dark-on-surface">
                    {t.rememberMe}
                  </span>
                </label>
                {mode === 'signin' && (
                  <button
                    type="button"
                    onClick={() => {
                      setResetEmail(email);
                      setResetSent(false);
                      setShowResetModal(true);
                    }}
                    className="font-label text-[12px] font-semibold text-light-primary dark:text-dark-primary hover:underline"
                  >
                    {t.forgotPass}
                  </button>
                )}
              </div>

              {/* Primary Sign In / Create Account Button */}
              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded bg-light-primary text-light-on-primary font-label text-[14px] font-semibold hover:bg-navy/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 active:scale-[0.99] transition-colors duration-100 whitespace-nowrap disabled:opacity-60 disabled:cursor-wait"
              >
                {mode === 'signin' ? t.signInBtn : ar ? 'إنشاء الحساب' : 'Create Account'}
              </button>

              <p className="text-center font-body text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {mode === 'signin'
                  ? ar ? 'ليس لديك حساب؟' : "Don't have an account?"
                  : ar ? 'لديك حساب بالفعل؟' : 'Already have an account?'}{' '}
                <button
                  type="button"
                  onClick={() => switchMode(mode === 'signin' ? 'signup' : 'signin')}
                  className="font-semibold text-light-primary dark:text-dark-primary hover:underline"
                >
                  {mode === 'signin' ? (ar ? 'إنشاء حساب' : 'Create one') : ar ? 'تسجيل الدخول' : 'Sign in'}
                </button>
              </p>
            </form>

            {/* Quick role shortcuts */}
            <div className="flex flex-col gap-2 pt-1">
              <span className="font-label text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {t.quickDemo}:
              </span>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleQuickRole('admin')}
                  className="px-2.5 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors whitespace-nowrap"
                >
                  Admin
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickRole('manager')}
                  className="px-2.5 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors whitespace-nowrap"
                >
                  Manager
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickRole('supervisor')}
                  className="px-2.5 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors whitespace-nowrap"
                >
                  Supervisor
                </button>
              </div>
            </div>

            {/* Role Scope Footer */}
            <footer className="pt-4 border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center gap-2 text-center">
              <ShieldCheck className="w-4 h-4 text-light-outline shrink-0" aria-hidden="true" />
              <span className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {t.rolesNote}
              </span>
            </footer>
          </article>
        </div>

        {/* Bottom Copyright */}
        <footer className="flex items-center justify-center lg:justify-start">
          <span className="font-body text-[12px] text-light-outline dark:text-dark-outline">
            {t.copyright}
          </span>
        </footer>
      </main>

      <Modal
        isOpen={showResetModal}
        onClose={() => setShowResetModal(false)}
        title={t.forgotPass}
        titleId="reset-modal-title"
        maxWidthClass="max-w-md"
      >
        <div className="p-5">
          {resetSent ? (
            <div className="flex flex-col gap-4">
              <p className="text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {lang === 'ar'
                  ? `لا يرسل هذا الإصدار رسائل بريد إلكتروني بعد. اطلب من مسؤول النظام إعادة تعيين كلمة مرور ${resetEmail} من صفحة المستخدمين.`
                  : `This version can't send emails yet. Ask an admin to reset the password for ${resetEmail} on the Users page.`}
              </p>
              <button
                type="button"
                onClick={() => setShowResetModal(false)}
                className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-[14px] font-semibold self-end"
              >
                {lang === 'ar' ? 'إغلاق' : 'Done'}
              </button>
            </div>
          ) : (
            <form onSubmit={handleResetSubmit} className="flex flex-col gap-4">
              <p className="text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {lang === 'ar'
                  ? 'أدخل بريدك الإلكتروني لإرسال رابط استعادة الحساب.'
                  : 'Enter your work email address to receive a reset link.'}
              </p>
              <input
                type="email"
                required
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder="manager@hazardsense.io"
                className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface px-3.5 py-2.5 text-[14px] text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowResetModal(false)}
                  className="px-4 py-2 rounded border border-light-outline-variant text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-[13px] font-semibold"
                >
                  {lang === 'ar' ? 'إرسال' : 'Send Reset Link'}
                </button>
              </div>
            </form>
          )}
        </div>
      </Modal>
    </div>
  );
}
