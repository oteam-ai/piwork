'use client';

import { useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import { PiworkLockup } from '@/components/brand/piwork-lockup';
import { setToken } from '@/lib/auth';
import { formatOAuthError } from '@/lib/oauth-error';
import { useI18n } from '@/i18n';

export default function AuthCallbackPage() {
  const { t } = useI18n();

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const bindProvider = params.get('bind');
    if (bindProvider) {
      const errorCode = params.get('bindError');
      const detail = params.get('bindDetail') ?? '';
      const ok = !errorCode;
      const search = new URLSearchParams({
        oauthError: bindProvider,
        oauthCode: errorCode ?? 'unknown',
        oauthDetail: detail,
      }).toString();
      const errorMessage = ok
        ? ''
        : formatOAuthError(`?${search}`, t) ?? detail;

      let opener: Window | null = null;
      try {
        opener =
          window.opener && !window.opener.closed
            ? (window.opener as Window)
            : null;
      } catch {
        opener = null;
      }
      if (opener) {
        opener.postMessage(
          {
            type: 'piwork-oauth-bind',
            provider: bindProvider,
            ok,
            error: errorMessage,
          },
          window.location.origin,
        );
        window.close();
        return;
      }
      if (ok) {
        window.location.replace('/chat');
      } else {
        window.location.replace(`/login?${search}`);
      }
      return;
    }

    const token = params.get('token');
    if (!token) {
      window.location.replace('/login?oauthError=1');
      return;
    }
    setToken(token);
    const target =
      window.top && window.top !== window.self ? window.top : window;
    try {
      target.location.replace('/chat');
    } catch {
      window.location.replace('/chat');
    }
  }, [t]);

  return (
    <main className="auth-shell flex min-h-[100dvh] flex-col items-center justify-center gap-5 px-6 text-center">
      <PiworkLockup className="piwork-auth-brand" />
      <p className="inline-flex items-center gap-2 text-sm text-neutral-500 dark:text-neutral-400">
        <Loader2 className="size-4 animate-spin" />
        {t('auth.redirecting')}
      </p>
    </main>
  );
}
