'use client';

import { Settings } from 'lucide-react';
import type { User } from '@oteam/shared';
import { useI18n } from '@/i18n';
import { cn } from '@/lib/utils';

interface SidebarUserMenuProps {
  user: User | null;
  collapsed: boolean;
  onOpenSettings: () => void;
}

export function SidebarUserMenu({
  user,
  collapsed,
  onOpenSettings,
}: SidebarUserMenuProps) {
  const { t } = useI18n();
  const identity = user?.name || user?.email || '?';

  return (
    <div className={cn('flex shrink-0 items-center', collapsed ? 'size-10' : 'h-12 w-full')}>
      <button
        type="button"
        aria-label={collapsed ? t('settings.title') : t('chat.userMenu', { name: identity })}
        title={collapsed ? identity : undefined}
        onClick={collapsed ? onOpenSettings : undefined}
        className={cn(
          'flex min-w-0 items-center rounded-xl text-left text-foreground transition-colors',
          collapsed
            ? 'size-10 cursor-pointer justify-center hover:bg-[var(--oteam-nav-hover)]'
            : 'h-12 flex-1 cursor-default gap-2.5 pl-2 pr-1',
        )}
      >
        {user?.avatar ? (
          // eslint-disable-next-line @next/next/no-img-element -- data URL avatar
          <img src={user.avatar} alt="" className="size-7 shrink-0 rounded-full object-cover" />
        ) : (
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#34373c] text-sm font-medium text-white">
            {identity.slice(0, 1).toUpperCase()}
          </span>
        )}
        {collapsed ? null : (
          <span className="min-w-0 flex-1 truncate text-sm leading-5">{user?.name || '-'}</span>
        )}
      </button>
      {collapsed ? null : (
        <button
          type="button"
          aria-label={t('settings.title')}
          title={t('settings.title')}
          onClick={onOpenSettings}
          className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-[var(--oteam-nav-hover)] hover:text-foreground"
        >
          <Settings className="size-4" />
        </button>
      )}
    </div>
  );
}
