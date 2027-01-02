'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import type { CaptchaResponse } from '@oteam/shared';
import {
  AtSign,
  KeyRound,
  LockKeyhole,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  AuthError,
  AuthField,
  AuthNotice,
  AuthShell,
  AuthSubmit,
  PasswordToggle,
} from '@/components/auth/auth-shell';
import { SocialAuth } from '@/components/auth/social-auth';
import { api } from '@/lib/api';
import { clearToken, getToken, setToken } from '@/lib/auth';
import { formatOAuthError } from '@/lib/oauth-error';
import { useI18n } from '@/i18n';
import { cn } from '@/lib/utils';

type LoginTab = 'password' | 'emailCode';

export default function LoginPage() {
  const router = useRouter();
  const { t } = useI18n();
  const [tab, setTab] = useState<LoginTab>('password');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [captcha, setCaptcha] = useState<CaptchaResponse | null>(null);
  const [captchaAnswer, setCaptchaAnswer] = useState('');
  const [captchaLoading, setCaptchaLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [sendingCode, setSendingCode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!getToken()) return;
    api
      .me()
      .then(() => router.replace('/chat'))
      .catch(() => clearToken());
  }, [router]);

  useEffect(() => {
    const message = formatOAuthError(window.location.search, t);
    if (message) setError(message);
    if (new URLSearchParams(window.location.search).get('reset') === '1') {
      setNotice(t('reset.success'));
    }
  }, [t]);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = window.setTimeout(() => {
      setCooldown((value) => Math.max(0, value - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  function switchTab(next: LoginTab): void {
    setTab(next);
    setError(null);
    setNotice(null);
    if (next === 'emailCode' && !captcha) {
      void loadCaptcha();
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

  async function onPasswordSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const result = await api.login(identifier.trim(), password);
      setToken(result.token);
      router.push('/chat');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('login.failed'));
    } finally {
      setLoading(false);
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
      const result = await api.sendEmailCode(target, 'login', {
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

  async function onCodeSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const target = email.trim();
    if (!target) {
      setError(t('login.emailRequired'));
      return;
    }
    if (!/^\d{6}$/.test(code)) {
      setError(t('login.codeRequired'));
      return;
    }
    setLoading(true);
    try {
      const result = await api.loginWithEmailCode(target, code);
      setToken(result.token);
      router.push('/chat');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('login.failed'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell title={t('login.title')} subtitle={t('login.subtitle')}>
      <div
        role="tablist"
        aria-label={t('login.methodLabel')}
        className="mb-5 grid grid-cols-2 rounded-xl bg-black/[0.04] p-1 dark:bg-white/[0.06]"
      >
        {(
          [
            ['password', 'login.tabPassword'],
            ['emailCode', 'login.tabEmailCode'],
          ] as const
        ).map(([value, labelKey]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            onClick={() => switchTab(value)}
            className={cn(
              'h-10 rounded-lg text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900/10 dark:focus-visible:ring-white/15',
              tab === value
                ? 'bg-white text-neutral-950 shadow-sm dark:bg-white/[0.12] dark:text-white'
                : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200',
            )}
          >
            {t(labelKey)}
          </button>
        ))}
      </div>

      {tab === 'password' ? (
        <form onSubmit={onPasswordSubmit} className="space-y-4">
          <AuthField
            id="identifier"
            label={t('login.identifier')}
            icon={AtSign}
            placeholder={t('login.identifierPlaceholder')}
            value={identifier}
            onChange={(event) => setIdentifier(event.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            inputMode="email"
            required
          />
          <AuthField
            id="password"
            label={t('login.password')}
            icon={LockKeyhole}
            type={showPassword ? 'text' : 'password'}
            placeholder={t('login.passwordPlaceholder')}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            required
            trailing={
              <PasswordToggle
                visible={showPassword}
                onToggle={() => setShowPassword((value) => !value)}
              />
            }
          />
          <div className="flex justify-end">
            <Link
              href="/reset-password"
              className="text-xs font-medium text-blue-600 underline-offset-4 hover:underline dark:text-blue-400"
            >
              {t('login.forgotPassword')}
            </Link>
          </div>
          {error ? <AuthError message={error} /> : null}
          {!error && notice ? <AuthNotice message={notice} /> : null}
          <AuthSubmit loading={loading} loadingText={t('login.submitting')}>
            {t('login.submit')}
          </AuthSubmit>
        </form>
      ) : (
        <form onSubmit={onCodeSubmit} className="space-y-4" noValidate>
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
            <p className="text-xs leading-5 text-neutral-500 dark:text-neutral-400">
              {t('login.captchaHint')}
            </p>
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
              pattern="[0-9]*"
              maxLength={6}
              required
            />
            <p className="text-xs leading-5 text-neutral-500 dark:text-neutral-400">
              {t('login.emailCodeHint')}
            </p>
          </div>
          {error ? <AuthError message={error} /> : null}
          {!error && notice ? <AuthNotice message={notice} /> : null}
          <AuthSubmit loading={loading} loadingText={t('login.codeSubmitting')}>
            {t('login.codeSubmit')}
          </AuthSubmit>
        </form>
      )}

      <div className="mt-6">
        <SocialAuth onError={setError} />
      </div>

      <p className="mt-5 text-center text-sm text-muted-foreground">
        {t('login.noAccount')}{' '}
        <Link
          href="/register"
          className="text-primary underline-offset-4 hover:underline"
        >
          {t('login.registerLink')}
        </Link>
      </p>
    </AuthShell>
  );
}
