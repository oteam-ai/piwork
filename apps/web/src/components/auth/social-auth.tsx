'use client';

import { useEffect, useState } from 'react';
import { ExternalLink, QrCode } from 'lucide-react';
import type { AuthProvidersResponse, OAuthProviderId } from '@oteam/shared';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { api } from '@/lib/api';
import { useI18n } from '@/i18n';
import { cn } from '@/lib/utils';
import { ProviderIcon } from './provider-icons';

interface SocialAuthProps {
  onError: (message: string | null) => void;
}

const PROVIDERS: OAuthProviderId[] = [
  'wechat',
  'google',
  'apple',
  'microsoft',
  'meta',
];

const LABEL_KEYS = {
  wechat: 'auth.provider.wechat',
  google: 'auth.provider.google',
  apple: 'auth.provider.apple',
  microsoft: 'auth.provider.microsoft',
  meta: 'auth.provider.meta',
} as const;

const EMPTY_STATUS: AuthProvidersResponse = {
  emailCode: true,
  oauth: {
    wechat: false,
    google: false,
    apple: false,
    microsoft: false,
    meta: false,
  },
};

function QrPlaceholder() {
  const cells: { x: number; y: number }[] = [];
  const finder = (x: number, y: number) => {
    const inBox = (ox: number, oy: number) =>
      x >= ox && x < ox + 7 && y >= oy && y < oy + 7;
    const ring = (ox: number, oy: number) => {
      const dx = x - ox;
      const dy = y - oy;
      return dx === 0 || dx === 6 || dy === 0 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4);
    };
    if (inBox(0, 0)) return ring(0, 0);
    if (inBox(14, 0)) return ring(14, 0);
    if (inBox(0, 14)) return ring(0, 14);
    return null;
  };
  for (let y = 0; y < 21; y += 1) {
    for (let x = 0; x < 21; x += 1) {
      const fixed = finder(x, y);
      if (fixed === false) continue;
      if (fixed === true) {
        cells.push({ x, y });
        continue;
      }
      if ((x * 17 + y * 31 + (x * y) % 7) % 3 === 0) {
        cells.push({ x, y });
      }
    }
  }
  return (
    <svg viewBox="-1 -1 23 23" className="size-[190px]" role="img" aria-hidden="true">
      <rect x="-1" y="-1" width="23" height="23" rx="1.4" fill="#ffffff" />
      {cells.map(({ x, y }) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="#111214" />
      ))}
    </svg>
  );
}

export function SocialAuth({ onError }: SocialAuthProps) {
  const { t } = useI18n();
  const [status, setStatus] = useState<AuthProvidersResponse>(EMPTY_STATUS);
  const [statusLoaded, setStatusLoaded] = useState(false);
  const [wechatOpen, setWechatOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .authProviders()
      .then((next) => {
        if (cancelled) return;
        setStatus(next);
      })
      .catch(() => {
        if (!cancelled) setStatus(EMPTY_STATUS);
      })
      .finally(() => {
        if (!cancelled) setStatusLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const enabledProviders = PROVIDERS.filter(
    (provider) => status.oauth[provider],
  );

  function onProviderClick(provider: OAuthProviderId): void {
    onError(null);
    if (provider === 'wechat') {
      setWechatOpen(true);
      return;
    }
    window.location.assign(api.oauthStartUrl(provider));
  }

  if (!statusLoaded || enabledProviders.length === 0) {
    return null;
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <span className="h-px flex-1 bg-black/[0.07] dark:bg-white/10" />
        <span className="text-xs text-neutral-400 dark:text-neutral-500">
          {t('auth.orContinue')}
        </span>
        <span className="h-px flex-1 bg-black/[0.07] dark:bg-white/10" />
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        {enabledProviders.map((provider) => {
          const isWechat = provider === 'wechat';
          return (
            <button
              key={provider}
              type="button"
              onClick={() => onProviderClick(provider)}
              aria-haspopup={isWechat ? 'dialog' : undefined}
              className={cn(
                'group inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-black/[0.08] bg-white/60 px-3 text-[13px] font-medium text-neutral-700 shadow-none transition-colors hover:border-black/15 hover:bg-white active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900/10 sm:h-11 dark:border-white/10 dark:bg-white/[0.03] dark:text-neutral-200 dark:hover:border-white/20 dark:hover:bg-white/[0.07] dark:focus-visible:ring-white/15',
                isWechat && 'col-span-2',
              )}
            >
              <ProviderIcon provider={provider} className="size-[18px] shrink-0" />
              <span className="truncate">{t(LABEL_KEYS[provider])}</span>
            </button>
          );
        })}
      </div>

      <Dialog open={wechatOpen} onOpenChange={setWechatOpen}>
        <DialogContent className="max-h-[90dvh] w-[calc(100vw-2rem)] max-w-sm overflow-y-auto rounded-3xl border-black/[0.08] bg-white p-0 shadow-2xl dark:border-white/10 dark:bg-neutral-950">
          <DialogHeader className="px-6 pt-6">
            <DialogTitle className="flex items-center gap-2 text-base">
              <QrCode className="size-4" strokeWidth={1.8} />
              {t('auth.wechatQrTitle')}
            </DialogTitle>
            <DialogDescription>{t('auth.wechatQrHint')}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col items-center gap-4 px-6 pb-6 pt-2">
            {status.oauth.wechat ? (
              <>
                <div className="w-full overflow-hidden rounded-2xl border border-black/[0.06] bg-white dark:border-white/10">
                  <iframe
                    title={t('auth.wechatQrTitle')}
                    src={api.oauthStartUrl('wechat')}
                    className="h-[350px] w-full"
                  />
                </div>
                <a
                  href={api.oauthStartUrl('wechat')}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs text-neutral-500 transition-colors hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white"
                >
                  {t('auth.openWechatPage')}
                  <ExternalLink className="size-3.5" strokeWidth={1.7} />
                </a>
              </>
            ) : (
              <>
                <div className="relative overflow-hidden rounded-2xl border border-black/[0.06] bg-white p-2 shadow-sm">
                  <QrPlaceholder />
                  <span className="absolute inset-0 flex items-center justify-center">
                    <span className="flex size-11 items-center justify-center rounded-2xl border border-black/[0.06] bg-white shadow-sm">
                      <ProviderIcon provider="wechat" className="size-7" />
                    </span>
                  </span>
                </div>
                <p className="rounded-xl border border-amber-200/70 bg-amber-50/80 px-3.5 py-2.5 text-center text-xs leading-5 text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300">
                  {t('auth.wechatNotConfigured')}
                </p>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
