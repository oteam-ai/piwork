'use client';

import type { InputHTMLAttributes, ReactNode } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  type LucideIcon,
} from 'lucide-react';
import { PiworkLockup } from '@/components/brand/piwork-lockup';
import { LanguageSwitcher } from '@/components/language-switcher';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useI18n } from '@/i18n';
import { cn } from '@/lib/utils';

interface AuthShellProps {
  title: string;
  subtitle: string;
  children: ReactNode;
}

export function AuthShell({ title, subtitle, children }: AuthShellProps) {
  const { t } = useI18n();
  const [taglineBrand, ...taglineRestParts] = t('auth.tagline').split('\n');
  const taglineRest = taglineRestParts.join(' ');

  return (
    <main className="auth-shell relative min-h-[100dvh] overflow-x-hidden text-neutral-950 dark:text-neutral-50">
      <header className="relative z-20 mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 pb-2 pt-[max(1rem,env(safe-area-inset-top))] sm:px-8 sm:py-6">
        <PiworkLockup className="piwork-auth-brand" />
        <LanguageSwitcher className="h-10 px-3.5 text-xs sm:h-9" />
      </header>

      <div className="relative z-10 mx-auto grid w-full max-w-6xl grid-cols-1 items-start justify-items-center gap-8 px-4 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-2 sm:px-8 lg:min-h-[calc(100dvh-92px)] lg:grid-cols-[minmax(0,1fr)_440px] lg:items-center lg:gap-16 lg:py-10">
        <section className="hidden flex-col items-center justify-center text-center lg:flex">
          <span
            aria-hidden="true"
            className="mb-7 block h-1 w-10 rounded-full bg-gradient-to-r from-[#38bdf8] via-[#2563eb] to-[#1e3a8a]"
          />
          <h1 className="text-[42px] font-semibold leading-[1.16] tracking-[-0.03em] text-neutral-950 xl:text-[52px] dark:text-white">
            <span className="block">{taglineBrand}</span>
            {taglineRest ? <span className="mt-2 block">{taglineRest}</span> : null}
          </h1>
          <p className="mt-7 max-w-sm text-[15px] leading-7 text-neutral-500 dark:text-neutral-400">
            {t('auth.description')}
          </p>
        </section>

        <section className="w-full max-w-[440px] justify-self-center">
          <div className="rounded-3xl border border-black/[0.06] bg-white/70 p-5 shadow-[0_1px_2px_rgba(15,17,21,0.04),0_30px_70px_-40px_rgba(15,17,21,0.25)] backdrop-blur-2xl sm:p-8 dark:border-white/[0.07] dark:bg-white/[0.035] dark:shadow-[0_30px_70px_-40px_rgba(0,0,0,0.9)]">
            <div className="mb-6 sm:mb-7">
              <h2 className="text-[22px] font-semibold leading-tight tracking-[-0.02em] text-neutral-950 sm:text-[24px] dark:text-white">
                {title}
              </h2>
              <p className="mt-2 text-sm leading-6 text-neutral-500 dark:text-neutral-400">
                {subtitle}
              </p>
            </div>
            {children}
          </div>
        </section>
      </div>
    </main>
  );
}

interface AuthFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label?: string;
  icon: LucideIcon;
  trailing?: ReactNode;
}

export function AuthField({
  id,
  label,
  icon: Icon,
  trailing,
  className,
  ...props
}: AuthFieldProps) {
  return (
    <div className="space-y-2">
      {label ? (
        <label
          htmlFor={id}
          className="block text-[13px] font-medium text-neutral-700 dark:text-neutral-300"
        >
          {label}
        </label>
      ) : null}
      <div className="relative">
        <Icon
          className="pointer-events-none absolute left-3.5 top-1/2 z-10 size-4 -translate-y-1/2 text-neutral-400 dark:text-neutral-500"
          strokeWidth={1.7}
        />
        <Input
          id={id}
          className={cn(
            'h-12 rounded-xl border-black/[0.08] bg-white/60 px-3 pl-10 text-base shadow-none transition-colors placeholder:text-neutral-400 focus-visible:border-neutral-400 focus-visible:ring-2 focus-visible:ring-neutral-950/[0.06] sm:h-11 sm:text-[15px] dark:border-white/10 dark:bg-white/[0.03] dark:text-white dark:placeholder:text-neutral-500 dark:focus-visible:border-white/25 dark:focus-visible:ring-white/[0.08]',
            trailing && 'pr-12',
            className,
          )}
          {...props}
        />
        {trailing ? (
          <div className="absolute inset-y-0 right-1.5 flex items-center">{trailing}</div>
        ) : null}
      </div>
    </div>
  );
}

export function PasswordToggle({
  visible,
  onToggle,
}: {
  visible: boolean;
  onToggle: () => void;
}) {
  const { t } = useI18n();

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={visible ? t('auth.hidePassword') : t('auth.showPassword')}
      aria-pressed={visible}
      className="flex size-10 items-center justify-center rounded-lg text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900/15 sm:size-8 dark:hover:bg-white/10 dark:hover:text-neutral-200 dark:focus-visible:ring-white/20"
    >
      {visible ? (
        <EyeOff className="size-4" strokeWidth={1.7} />
      ) : (
        <Eye className="size-4" strokeWidth={1.7} />
      )}
    </button>
  );
}

export function AuthError({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-xl border border-red-200/80 bg-red-50/80 px-3.5 py-3 text-[13px] leading-5 text-red-600 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-300"
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0" strokeWidth={1.8} />
      <span>{message}</span>
    </div>
  );
}

export function AuthNotice({ message }: { message: string }) {
  return (
    <div
      role="status"
      className="flex items-start gap-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50/80 px-3.5 py-3 text-[13px] leading-5 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300"
    >
      <CheckCircle2 className="mt-0.5 size-4 shrink-0" strokeWidth={1.8} />
      <span>{message}</span>
    </div>
  );
}

export function AuthSubmit({
  loading,
  loadingText,
  children,
}: {
  loading: boolean;
  loadingText: string;
  children: ReactNode;
}) {
  return (
    <Button
      type="submit"
      disabled={loading}
      className="h-12 w-full rounded-xl bg-neutral-950 px-4 text-sm font-medium text-white shadow-none transition-colors hover:bg-neutral-800 active:scale-[0.99] sm:h-11 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
    >
      {loading ? (
        <>
          <Loader2 className="size-4 animate-spin" />
          {loadingText}
        </>
      ) : (
        children
      )}
    </Button>
  );
}
