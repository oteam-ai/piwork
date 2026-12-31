'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  FormEvent,
  useEffect,
  useState,
  type FocusEvent as ReactFocusEvent,
} from 'react';
import { Check, LockKeyhole, Mail, X } from 'lucide-react';
import {
  AuthError,
  AuthField,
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

export default function RegisterPage() {
  const router = useRouter();
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [passwordHovered, setPasswordHovered] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const passwordRules = [
    {
      key: 'length',
      label: t('register.passwordRuleLength'),
      met: password.length >= 8,
    },
    {
      key: 'upper',
      label: t('register.passwordRuleUpper'),
      met: /[A-Z]/.test(password),
    },
    {
      key: 'lower',
      label: t('register.passwordRuleLower'),
      met: /[a-z]/.test(password),
    },
    {
      key: 'number',
      label: t('register.passwordRuleNumber'),
      met: /\d/.test(password),
    },
    {
      key: 'symbol',
      label: t('register.passwordRuleSymbol'),
      met: /[^A-Za-z0-9\s]/.test(password),
    },
  ];
  const passwordValid = passwordRules.every((rule) => rule.met);
  const rulesOpen = passwordFocused || passwordHovered;

  function onPasswordBlur(event: ReactFocusEvent<HTMLDivElement>): void {
    const next = event.relatedTarget as Node | null;
    if (!next || !event.currentTarget.contains(next)) {
      setPasswordFocused(false);
    }
  }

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
  }, [t]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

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
      const result = await api.register({
        email: email.trim(),
        password,
      });
      setToken(result.token);
      router.push('/chat');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('register.failed'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell title={t('register.title')} subtitle={t('register.subtitle')}>
      <form onSubmit={onSubmit} className="space-y-4">
        <AuthField
          id="email"
          label={t('register.email')}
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
        <div
          className="relative"
          onFocusCapture={() => setPasswordFocused(true)}
          onBlur={onPasswordBlur}
          onMouseEnter={() => setPasswordHovered(true)}
          onMouseLeave={() => setPasswordHovered(false)}
        >
          <AuthField
            id="password"
            label={t('register.password')}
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
            <span
              aria-hidden="true"
              className="absolute -top-1 left-6 size-2 rotate-45 border-l border-t border-black/[0.08] bg-white dark:border-white/10 dark:bg-neutral-900"
            />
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
          label={t('register.confirm')}
          icon={LockKeyhole}
          type={showPassword ? 'text' : 'password'}
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={128}
        />
        {error ? <AuthError message={error} /> : null}
        <AuthSubmit loading={loading} loadingText={t('register.submitting')}>
          {t('register.submit')}
        </AuthSubmit>
      </form>

      <div className="mt-6">
        <SocialAuth onError={setError} />
      </div>

      <p className="mt-5 text-center text-xs leading-5 text-neutral-500 dark:text-neutral-400">
        {t('register.socialNote')}
      </p>
      <p className="mt-4 text-center text-sm text-muted-foreground">
        {t('register.haveAccount')}{' '}
        <Link
          href="/login"
          className="text-primary underline-offset-4 hover:underline"
        >
          {t('register.loginLink')}
        </Link>
      </p>
    </AuthShell>
  );
}
