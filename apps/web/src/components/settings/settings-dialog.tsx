'use client';

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ComponentType,
  type FormEvent,
} from 'react';
import type { OAuthProviderId, User } from '@oteam/shared';
import type { AuthBindingsResponse } from '@oteam/shared';
import { ProviderIcon } from '@/components/auth/provider-icons';
import {
  Camera,
  Check,
  ChevronDown,
  Loader2,
  LogOut,
  Monitor,
  Moon,
  Settings as SettingsIcon,
  SlidersHorizontal,
  Sun,
  UserRound,
  X,
} from 'lucide-react';
import { useTheme, type Theme } from '@/components/theme-provider';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { useI18n } from '@/i18n';
import type { Locale } from '@/i18n/messages';
import { ConfigSection } from './config-section';
import { ModelsIcon, ModelsSection } from './models-section';
import { UsersIcon, UsersSection } from './users-section';
import { SkillsIcon, SkillsSection } from './skills-section';
import { SandboxIcon, SandboxSection } from './sandbox-section';
import { cn } from '@/lib/utils';

type SettingsTab =
  | 'profile'
  | 'general'
  | 'config'
  | 'models'
  | 'users'
  | 'skills'
  | 'sandbox';

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: User | null;
  onUserUpdated: (user: User) => void;
  onLogout: () => void;
}

function BindingsSection() {
  const { t } = useI18n();
  const [providers, setProviders] = useState<
    AuthBindingsResponse['providers']
  >([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<OAuthProviderId | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function refreshBindings(): Promise<void> {
    const result = await api.authBindings();
    setProviders(result.providers);
  }

  useEffect(() => {
    let cancelled = false;
    api
      .authBindings()
      .then((result) => {
        if (!cancelled) setProviders(result.providers);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : t('settings.bindings.loadFailed'),
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    function onMessage(event: MessageEvent): void {
      if (event.origin !== window.location.origin) return;
      const data = event.data as
        | { type?: string; ok?: boolean; error?: string }
        | null;
      if (!data || data.type !== 'piwork-oauth-bind') return;
      if (data.ok) {
        setError('');
        setNotice(t('settings.bindings.boundSuccess'));
        void refreshBindings().catch(() => undefined);
      } else {
        setNotice('');
        setError(data.error || t('settings.bindings.bindFailed'));
      }
    }
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t]);

  function onBind(provider: OAuthProviderId): void {
    setError('');
    setNotice('');
    const popup = window.open(
      `${api.oauthStartUrl(provider)}?intent=bind`,
      `piwork-oauth-bind-${provider}`,
      'popup=yes,width=560,height=720',
    );
    if (!popup) {
      setError(t('settings.bindings.popupBlocked'));
      return;
    }
    popup.focus();
  }

  async function onUnbind(provider: OAuthProviderId): Promise<void> {
    setBusy(provider);
    setError('');
    setNotice('');
    try {
      const result = await api.unbindAccount(provider);
      setProviders(result.providers);
      setNotice(t('settings.bindings.unboundSuccess'));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t('settings.bindings.unbindFailed'),
      );
    } finally {
      setBusy(null);
    }
  }

  const visible = providers.filter(
    (provider) => provider.enabled || provider.bound,
  );

  return (
    <section className="space-y-4 rounded-2xl border bg-background p-5 sm:p-6">
      <div>
        <h3 className="text-base font-normal">{t('settings.bindings.title')}</h3>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          {t('settings.bindings.hint')}
        </p>
      </div>
      {loading ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          {t('chat.loading')}
        </p>
      ) : visible.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t('settings.bindings.empty')}
        </p>
      ) : (
        <div className="space-y-2">
          {visible.map((provider) => (
            <div
              key={provider.provider}
              className="flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-background">
                  <ProviderIcon
                    provider={provider.provider}
                    className="size-[18px]"
                  />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">
                    {t(`auth.provider.${provider.provider}`)}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {provider.bound
                      ? provider.email || t('settings.bindings.bound')
                      : provider.enabled
                        ? t('settings.bindings.notBound')
                        : t('settings.bindings.disabled')}
                  </p>
                </div>
              </div>
              {provider.bound ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busy === provider.provider}
                  onClick={() => void onUnbind(provider.provider)}
                >
                  {busy === provider.provider
                    ? t('settings.saving')
                    : t('settings.bindings.unbind')}
                </Button>
              ) : provider.enabled ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onBind(provider.provider)}
                >
                  {t('settings.bindings.bind')}
                </Button>
              ) : null}
            </div>
          ))}
        </div>
      )}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {notice ? (
        <p className="flex items-center gap-1 text-xs text-green-600">
          <Check className="size-3.5" /> {notice}
        </p>
      ) : null}
    </section>
  );
}

function ProfileSection({
  user,
  onUserUpdated,
}: {
  user: User | null;
  onUserUpdated: (user: User) => void;
}) {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');
  const [avatarSaving, setAvatarSaving] = useState(false);
  const [avatarError, setAvatarError] = useState('');

  useEffect(() => {
    setName(user?.name ?? '');
    setEmail(user?.email ?? '');
    setPassword('');
    setConfirm('');
    setError('');
    setEditing(false);
    setAvatarError('');
  }, [user]);

  /** Downscale to a 256px square JPEG data URL, small enough for the profile API. */
  async function readAvatar(file: File): Promise<string> {
    if (!file.type.startsWith('image/') || file.size > 10 * 1024 * 1024) {
      throw new Error('invalid avatar');
    }
    const bitmap = await createImageBitmap(file);
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d');
    if (context === null) {
      bitmap.close();
      throw new Error('canvas unavailable');
    }
    const scale = Math.max(size / bitmap.width, size / bitmap.height);
    const width = bitmap.width * scale;
    const height = bitmap.height * scale;
    context.drawImage(bitmap, (size - width) / 2, (size - height) / 2, width, height);
    bitmap.close();
    return canvas.toDataURL('image/jpeg', 0.85);
  }

  async function saveAvatar(next: string): Promise<void> {
    setAvatarSaving(true);
    setAvatarError('');
    try {
      const { user: updated } = await api.updateProfile({ avatar: next });
      onUserUpdated(updated);
    } catch (err) {
      setAvatarError(
        err instanceof Error ? err.message : t('settings.updateFailed'),
      );
    } finally {
      setAvatarSaving(false);
    }
  }

  async function onAvatarChange(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file === undefined) return;
    let dataUrl: string;
    try {
      dataUrl = await readAvatar(file);
    } catch {
      setAvatarError(t('settings.avatar.invalid'));
      return;
    }
    await saveAvatar(dataUrl);
  }

  function removeAvatar(): void {
    void saveAvatar('');
  }

  function cancelEdit(): void {
    setName(user?.name ?? '');
    setEmail(user?.email ?? '');
    setPassword('');
    setConfirm('');
    setError('');
    setEditing(false);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (password && password !== confirm) {
      setError(t('register.passwordMismatch'));
      return;
    }
    setSaving(true);
    setError('');
    try {
      const { user: updated } = await api.updateProfile({
        name,
        email,
        ...(password ? { password } : {}),
      });
      onUserUpdated(updated);
      setPassword('');
      setConfirm('');
      setSaved(true);
      setEditing(false);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('settings.updateFailed'));
    } finally {
      setSaving(false);
    }
  }

  const identity = user?.name ?? user?.email ?? '';

  return (
    <>
    <form
      id="settings-profile-form"
      onSubmit={(event) => void onSubmit(event)}
      className="space-y-4 sm:space-y-5"
    >
      <section className="flex items-center gap-4 rounded-2xl border bg-background p-5 sm:p-6">
        <input
          id="settings-avatar"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          onChange={(event) => void onAvatarChange(event)}
        />
        <label
          htmlFor="settings-avatar"
          className="group relative shrink-0 cursor-pointer"
          aria-label={t('settings.avatar.change')}
        >
          {user?.avatar ? (
            // eslint-disable-next-line @next/next/no-img-element -- data URL avatar
            <img
              src={user.avatar}
              alt=""
              className="size-14 rounded-full object-cover"
            />
          ) : (
            <span className="flex size-14 items-center justify-center rounded-full bg-muted text-lg font-medium">
              {identity.slice(0, 1).toUpperCase() || '?'}
            </span>
          )}
          <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40 text-white opacity-0 transition-opacity group-hover:opacity-100">
            {avatarSaving ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
          </span>
          {avatarSaving ? (
            <span className="absolute inset-0 rounded-full bg-background/50" aria-hidden="true" />
          ) : null}
        </label>
        <div className="min-w-0">
          <p className="truncate text-base">{user?.name ?? '-'}</p>
          <p className="truncate text-sm text-muted-foreground">
            {user?.email ?? ''}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
            <label
              htmlFor="settings-avatar"
              className={cn(
                'cursor-pointer text-muted-foreground hover:text-foreground',
                avatarSaving && 'pointer-events-none opacity-50',
              )}
            >
              {avatarSaving ? t('settings.saving') : t('settings.avatar.change')}
            </label>
            {user?.avatar ? (
              <button
                type="button"
                onClick={removeAvatar}
                disabled={avatarSaving}
                className="text-muted-foreground hover:text-destructive disabled:opacity-50"
              >
                {t('settings.avatar.remove')}
              </button>
            ) : null}
          </div>
          {avatarError ? (
            <p className="mt-1 text-xs text-destructive">{avatarError}</p>
          ) : null}
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {saved ? (
            <span className="flex items-center gap-1 text-xs text-green-600">
              <Check className="size-3.5" /> {t('settings.saved')}
            </span>
          ) : null}
          {editing ? null : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setEditing(true)}
            >
              {t('settings.edit')}
            </Button>
          )}
        </div>
      </section>

      {editing ? (
      <section className="space-y-4 rounded-2xl border bg-background p-5 sm:p-6">
        <div className="space-y-2">
          <Label htmlFor="settings-name">{t('register.name')}</Label>
          <Input
            id="settings-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            minLength={2}
            maxLength={64}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="settings-email">{t('register.email')}</Label>
          <Input
            id="settings-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="settings-password">{t('register.password')}</Label>
          <Input
            id="settings-password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder={t('settings.passwordHint')}
            minLength={8}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="settings-confirm">{t('register.confirm')}</Label>
          <Input
            id="settings-confirm"
            type="password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
          />
        </div>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <div className="flex items-center gap-2">
          <Button type="submit" disabled={saving}>
            {saving ? t('settings.saving') : t('settings.save')}
          </Button>
          <Button type="button" variant="ghost" onClick={cancelEdit}>
            {t('settings.cancel')}
          </Button>
        </div>
      </section>
      ) : null}
    </form>
    <div className="mt-4 sm:mt-5">
      <BindingsSection />
    </div>
    </>
  );
}

function GeneralSection() {
  const { t, locale, setLocale } = useI18n();
  const { theme, setTheme } = useTheme();
  const [languageOpen, setLanguageOpen] = useState(false);
  const languageRef = useRef<HTMLDivElement>(null);
  const appearanceOptions: { value: Theme; label: string; Icon: typeof Sun }[] = [
    { value: 'light', label: t('settings.theme.light'), Icon: Sun },
    { value: 'dark', label: t('settings.theme.dark'), Icon: Moon },
    { value: 'system', label: t('settings.theme.system'), Icon: Monitor },
  ];
  const languageOptions: { value: Locale; label: string }[] = [
    { value: 'zh', label: t('language.zh') },
    { value: 'en', label: t('language.en') },
  ];

  useEffect(() => {
    if (!languageOpen) return undefined;
    const onPointerDown = (event: PointerEvent): void => {
      if (languageRef.current?.contains(event.target as Node) !== true) {
        setLanguageOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setLanguageOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [languageOpen]);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <h3 className="text-base font-normal">{t('settings.language')}</h3>
        <div className="relative" ref={languageRef}>
          <button
            type="button"
            onClick={() => setLanguageOpen((open) => !open)}
            aria-haspopup="listbox"
            aria-expanded={languageOpen}
            aria-label={t('settings.language')}
            className="flex items-center gap-2 rounded-xl bg-[var(--oteam-nav-hover)] py-2 pl-4 pr-3 text-sm font-normal outline-none transition-colors hover:opacity-90 focus-visible:ring-1 focus-visible:ring-ring"
          >
            <span>{locale === 'zh' ? t('language.zh') : t('language.en')}</span>
            <ChevronDown
              className={cn(
                'size-4 text-muted-foreground transition-transform',
                languageOpen && 'rotate-180',
              )}
              aria-hidden="true"
            />
          </button>
          {languageOpen ? (
            <div
              role="listbox"
              aria-label={t('settings.language')}
              className="absolute right-0 top-full z-20 mt-2 flex w-40 flex-col gap-1.5 rounded-xl border bg-popover p-3 shadow-lg"
            >
              {languageOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  role="option"
                  aria-selected={locale === option.value}
                  onClick={() => {
                    setLocale(option.value);
                    setLanguageOpen(false);
                  }}
                  className={cn(
                    'flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm font-normal transition-colors hover:bg-[var(--oteam-nav-hover)] hover:text-[var(--oteam-nav-hover-foreground)]',
                    locale === option.value &&
                      'bg-[var(--oteam-nav-hover)] text-[var(--oteam-nav-hover-foreground)]',
                  )}
                >
                  <span>{option.label}</span>
                  {locale === option.value ? (
                    <Check className="size-4" aria-hidden="true" />
                  ) : null}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      <div className="border-t" />

      <div className="space-y-3">
        <h3 className="text-base font-normal">{t('settings.appearance')}</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {appearanceOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setTheme(option.value)}
              aria-pressed={theme === option.value}
              className={cn(
                'flex flex-col items-center justify-center gap-2 rounded-2xl border px-4 py-6 text-sm font-normal transition-colors',
                theme === option.value
                  ? 'border-transparent bg-[var(--oteam-nav-hover)]'
                  : 'bg-background hover:bg-[var(--oteam-nav-hover)]',
              )}
            >
              <option.Icon className="size-5" />
              <span>{option.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function SettingsDialog({
  open,
  onOpenChange,
  user,
  onUserUpdated,
  onLogout,
}: SettingsDialogProps) {
  const { t } = useI18n();
  const [tab, setTab] = useState<SettingsTab>('profile');

  // Admin tabs disappear when the viewer is not (or no longer) an admin;
  // fall back to profile so a stale selection never renders admin content.
  useEffect(() => {
    if (
      !user?.isAdmin &&
      (tab === 'config' ||
        tab === 'models' ||
        tab === 'users' ||
        tab === 'skills' ||
        tab === 'sandbox')
    ) {
      setTab('profile');
    }
  }, [user?.isAdmin, tab]);

  type TabDef = { key: SettingsTab; label: string; Icon: ComponentType<{ className?: string }> };
  const generalTabs: TabDef[] = [
    { key: 'profile', label: t('settings.profile'), Icon: UserRound },
    { key: 'general', label: t('settings.general'), Icon: SettingsIcon },
  ];
  const adminTabs: TabDef[] = user?.isAdmin
      ? [
        { key: 'config', label: t('settings.config'), Icon: SlidersHorizontal },
        { key: 'users', label: t('settings.users'), Icon: UsersIcon },
        { key: 'models', label: t('settings.models'), Icon: ModelsIcon },
        { key: 'skills', label: t('settings.skills'), Icon: SkillsIcon },
        { key: 'sandbox', label: t('settings.sandbox'), Icon: SandboxIcon },
      ]
    : [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        hideClose
        className={cn(
          'oteam-settings-dialog flex h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-none flex-col gap-0 overflow-hidden rounded-2xl p-0',
          'sm:h-[90dvh] sm:w-[min(747px,calc(100vw-3rem))] sm:rounded-3xl',
        )}
      >
        <DialogHeader className="flex shrink-0 flex-row items-center justify-between gap-3 px-4 py-3 sm:px-8 sm:py-5">
          <DialogTitle className="text-base font-semibold sm:text-lg">
            {t('settings.title')}
          </DialogTitle>
          <DialogClose asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label="关闭"
              className="-mr-2 shrink-0 text-muted-foreground hover:text-foreground"
            >
              <X className="size-5" />
            </Button>
          </DialogClose>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <nav
            className={cn(
              'flex shrink-0 gap-1 overflow-x-auto px-2 pb-2 md:min-h-0 md:w-48 md:flex-col md:self-stretch md:overflow-y-auto md:px-4 md:py-2',
            )}
          >
            {generalTabs.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={cn(
                  'flex shrink-0 items-center gap-2 rounded-xl px-3 py-2.5 text-sm transition-colors md:w-full md:gap-3 md:px-4 md:text-[15px]',
                  tab === item.key
                    ? 'bg-[var(--oteam-nav-hover)] text-foreground'
                    : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                )}
              >
                <item.Icon className="size-4 shrink-0" />
                <span className="whitespace-nowrap">{item.label}</span>
              </button>
            ))}
            {adminTabs.length > 0 ? (
              <>
                <div className="px-3 pt-3 pb-1 md:px-4">
                  <span className="text-xs text-muted-foreground">
                    {t('settings.admin')}
                  </span>
                </div>
                {adminTabs.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setTab(item.key)}
                    className={cn(
                      'flex shrink-0 items-center gap-2 rounded-xl px-3 py-2.5 text-sm transition-colors md:w-full md:gap-3 md:px-4 md:text-[15px]',
                      tab === item.key
                        ? 'bg-[var(--oteam-nav-hover)] text-foreground'
                        : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                    )}
                  >
                    <item.Icon className="size-4 shrink-0" />
                    <span className="whitespace-nowrap">{item.label}</span>
                  </button>
                ))}
              </>
            ) : null}
            <button
              type="button"
              onClick={() => {
                onOpenChange(false);
                onLogout();
              }}
              className="mt-auto flex shrink-0 items-center gap-2 rounded-xl px-3 py-2.5 text-sm text-destructive transition-colors hover:bg-destructive/10 md:w-full md:gap-3 md:px-4 md:text-[15px]"
            >
              <LogOut className="size-4 shrink-0" />
              <span className="whitespace-nowrap">{t('chat.logout')}</span>
            </button>
          </nav>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-8 sm:py-8 md:pt-2">
            <div className="mx-auto w-full max-w-3xl">
              {tab === 'profile' ? (
                <ProfileSection user={user} onUserUpdated={onUserUpdated} />
              ) : tab === 'general' ? (
                <GeneralSection />
              ) : tab === 'users' ? (
                user?.isAdmin && <UsersSection me={user} />
              ) : tab === 'config' ? (
                user?.isAdmin && <ConfigSection />
              ) : tab === 'skills' ? (
                user?.isAdmin && <SkillsSection />
              ) : tab === 'sandbox' ? (
                user?.isAdmin && <SandboxSection />
              ) : user?.isAdmin ? (
                <ModelsSection />
              ) : null}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
