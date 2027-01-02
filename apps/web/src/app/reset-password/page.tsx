'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  FormEvent,
  useEffect,
  useState,
  type FocusEvent as ReactFocusEvent,
} from 'react';
import type { CaptchaResponse } from '@oteam/shared';
import {
  Check,
  KeyRound,
  LockKeyhole,
  Mail,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  AuthError,
  AuthField,
  AuthNotice,
  AuthShell,
  AuthSubmit,
  PasswordToggle,
} from '@/components/auth/auth-shell';
import { api } from '@/lib/api';
import { clearToken, getToken } from '@/lib/auth';
import { useI18n } from '@/i18n';
import { cn } from '@/lib/utils';

export default function ResetPasswordPage() {
  const router = useRouter();
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [passwordHovered, setPasswordHovered] = useState(false);
  const [captcha, setCaptcha] = useState<CaptchaResponse | null>(null);
  const [captchaAnswer, setCaptchaAnswer] = useState('');
  const [captchaLoading, setCaptchaLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [sendingCode, setSendingCode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const passwordRules = [
    { key: 'length', label: t('register.passwordRuleLength'), met: password.length >= 8 },
    { key: 'upper', label: t('register.passwordRuleUpper'), met: /[A-Z]/.test(password) },
    { key: 'lower', label: t('register.passwordRuleLower'), met: /[a-z]/.test(password) },
    { key: 'number', label: t('register.passwordRuleNumber'), met: /\d/.test(password) },
    {
      key: 'symbol',
      label: t('register.passwordRuleSymbol'),
      met: /[^A-Za-z0-9\s]/.test(password),
    },
  ];
  const passwordValid = passwordRules.every((rule) => rule.met);
  const rulesOpen = passwordFocused || passwordHovered;

  useEffect(() => {
    if (!getToken()) return;
    api
      .me()
      .then(() => router.replace('/chat'))
      .catch(() => clearToken());
  }, [router]);

  useEffect(() => {
    void loadCaptcha();
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = window.setTimeout(() => {
      setCooldown((value) => Math.max(0, value - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  function onPasswordBlur(event: ReactFocusEvent<HTMLDivElement>): void {
    const next = event.relatedTarget as Node | null;
    if (!next || !event.currentTarget.contains(next)) {
      setPasswordFocused(false);
    }
  }

  async function loadCaptcha(): Promise<void> {
    setCaptchaLoading(true);
    try {
      const challenge = await api.captcha();
      setCaptcha(challenge);
      setCaptchaAnswer('');
    } catch {
      setCaptcha(null);
      setError(t('login.captchaLoadFailed'));
    } finally {
      setCaptchaLoading(false);
    }
  }

  async function onSendCode(): Promise<void> {
    setError(null);
    setNotice(null);
    const target = email.trim();
    if (!target) {
      setError(t('login.emailRequired'));
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) {
      setError(t('login.emailInvalid'));
      return;
    }
    const answer = captchaAnswer.trim().toUpperCase();
    if (!captcha || !/^[A-Z0-9]{4}$/.test(answer)) {
      setError(t('login.captchaRequired'));
      return;
    }
    setSendingCode(true);
    try {
      const result = await api.sendEmailCode(target, 'reset', {
        captchaId: captcha.id,
        captchaAnswer: answer,
      });
      setCooldown(result.cooldownSeconds);
      if (result.devCode) setCode(result.devCode);
      setNotice(
        result.devCode
          ? t('login.devCode', { code: result.devCode })
          : t('login.codeSent', { email: target }),
      );
      void loadCaptcha();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('login.sendCodeFailed'));
      void loadCaptcha();
    } finally {
      setSendingCode(false);
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const target = email.trim();
    if (!target) {
      setError(t('login.emailRequired'));
      return;
    }
    if (!/^\d{6}$/.test(code)) {
      setError(t('login.codeRequired'));
      return;
    }
    if (!passwordValid) {
      setError(t('register.passwordWeak'));
      return;
    }
    if (password !== confirm) {
      setError(t('register.passwordMismatch'));
      return;
    }
    setLoading(true);
    try {
      await api.resetPassword(target, code, password);
      router.push('/login?reset=1');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('reset.failed'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell title={t('reset.title')} subtitle={t('reset.subtitle')}>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <AuthField
          id="email"
          label={t('login.email')}
          icon={Mail}
          type="email"
          placeholder={t('login.emailPlaceholder')}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          inputMode="email"
          required
        />
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="captcha-answer"
              className="text-[13px] font-medium text-neutral-700 dark:text-neutral-300"
            >
              {t('login.humanCheck')}
            </label>
            <button
              type="button"
              onClick={() => void loadCaptcha()}
              disabled={captchaLoading}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 underline-offset-4 transition-colors hover:underline disabled:cursor-not-allowed disabled:text-neutral-400 dark:text-blue-400 dark:disabled:text-neutral-500"
            >
              <RefreshCw
                className={cn('size-3.5', captchaLoading && 'animate-spin')}
                strokeWidth={1.8}
              />
              {t('login.refreshCaptcha')}
            </button>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="min-w-0 flex-1">
              <AuthField
                id="captcha-answer"
                aria-label={t('login.humanCheck')}
                icon={ShieldCheck}
                placeholder={t('login.captchaPlaceholder')}
                value={captchaAnswer}
                onChange={(event) =>
                  setCaptchaAnswer(
                    event.target.value
                      .replace(/[^A-Za-z0-9]/g, '')
                      .toUpperCase()
                      .slice(0, 4),
                  )
                }
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={4}
                required
              />
            </div>
            <button
              type="button"
              onClick={() => void loadCaptcha()}
              aria-label={t('login.refreshCaptcha')}
              className="h-12 w-[128px] shrink-0 overflow-hidden rounded-xl border border-black/[0.08] bg-white sm:h-11 dark:border-white/10"
            >
              {captcha ? (
                // eslint-disable-next-line @next/next/no-img-element -- inline SVG data URL
                <img
                  src={captcha.image}
                  alt={t('login.captchaAlt')}
                  className="h-full w-full object-contain"
                />
              ) : (
                <span className="flex h-full items-center justify-center text-xs text-neutral-400">
                  {captchaLoading ? '…' : t('login.captchaLoad')}
                </span>
              )}
            </button>
          </div>
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-neutral-700 dark:text-neutral-300">
              {t('login.code')}
            </span>
            <button
              type="button"
              onClick={() => void onSendCode()}
              disabled={sendingCode || cooldown > 0}
              className="text-xs font-medium text-blue-600 underline-offset-4 transition-colors hover:underline disabled:cursor-not-allowed disabled:text-neutral-400 dark:text-blue-400 dark:disabled:text-neutral-500"
            >
              {sendingCode
                ? t('login.sendingCode')
                : cooldown > 0
                  ? t('login.resendIn', { seconds: cooldown })
                  : t('login.sendCode')}
            </button>
          </div>
          <AuthField
            id="code"
            aria-label={t('login.code')}
            icon={KeyRound}
            placeholder={t('login.codePlaceholder')}
            value={code}
            onChange={(event) =>
              setCode(event.target.value.replace(/\D/g, '').slice(0, 6))
            }
            autoComplete="one-time-code"
            inputMode="numeric"
            maxLength={6}
            required
          />
          <p className="text-xs leading-5 text-neutral-500 dark:text-neutral-400">
            {t('reset.hint')}
          </p>
        </div>
        <div
          className="relative"
          onFocusCapture={() => setPasswordFocused(true)}
          onBlur={onPasswordBlur}
          onMouseEnter={() => setPasswordHovered(true)}
          onMouseLeave={() => setPasswordHovered(false)}
        >
          <AuthField
            id="password"
            label={t('reset.password')}
            icon={LockKeyhole}
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="new-password"
            aria-describedby="password-rules"
            required
            minLength={8}
            maxLength={128}
            trailing={
              <PasswordToggle
                visible={showPassword}
                onToggle={() => setShowPassword((value) => !value)}
              />
            }
          />
          <div
            id="password-rules"
            role="tooltip"
            className={cn(
              'pointer-events-none absolute left-0 right-0 top-[calc(100%+10px)] z-30 rounded-2xl border border-black/[0.08] bg-white/95 p-3.5 shadow-[0_18px_45px_-18px_rgba(15,17,21,0.35)] backdrop-blur-xl transition-all duration-150 dark:border-white/10 dark:bg-neutral-900/95 dark:shadow-[0_18px_45px_-18px_rgba(0,0,0,0.9)]',
              rulesOpen
                ? 'visible translate-y-0 scale-100 opacity-100'
                : 'invisible -translate-y-1 scale-[0.98] opacity-0',
            )}
          >
            <p className="mb-2.5 text-[11px] font-medium uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              {t('register.passwordRules')}
            </p>
            <ul className="grid grid-cols-1 gap-x-3 gap-y-1.5 min-[380px]:grid-cols-2">
              {passwordRules.map((rule) => (
                <li
                  key={rule.key}
                  className={cn(
                    'flex items-center gap-1.5 text-xs leading-5 transition-colors',
                    rule.met
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-neutral-400 dark:text-neutral-500',
                  )}
                >
                  {rule.met ? (
                    <Check className="size-3.5 shrink-0" strokeWidth={2} />
                  ) : (
                    <X className="size-3.5 shrink-0" strokeWidth={2} />
                  )}
                  <span>{rule.label}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <AuthField
          id="confirm"
          label={t('reset.confirm')}
          icon={LockKeyhole}
          type={showPassword ? 'text' : 'password'}
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
          autoComplete="new-password"
          required
        />
        {error ? <AuthError message={error} /> : null}
        {!error && notice ? <AuthNotice message={notice} /> : null}
        <AuthSubmit loading={loading} loadingText={t('reset.submitting')}>
          {t('reset.submit')}
        </AuthSubmit>
      </form>
      <p className="mt-5 text-center text-sm text-muted-foreground">
        <Link
          href="/login"
          className="text-primary underline-offset-4 hover:underline"
        >
          {t('reset.backToLogin')}
        </Link>
      </p>
    </AuthShell>
  );
}
