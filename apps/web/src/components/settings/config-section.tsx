'use client';

import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type {
  AdminConfig,
  OAuthAccountsConfig,
  OAuthProviderId,
  SmtpConfig,
} from '@oteam/shared';
import {
  Check,
  Copy,
  CreditCard,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Mail,
  UsersRound,
} from 'lucide-react';
import { ProviderIcon } from '@/components/auth/provider-icons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { useI18n } from '@/i18n';
import { cn } from '@/lib/utils';

type ConfigTab = 'email' | 'accounts' | 'payment';

const EMPTY_SMTP: SmtpConfig = {
  host: '',
  port: 587,
  secure: false,
  username: '',
  password: '',
  fromEmail: '',
  fromName: 'piwork',
};

const EMPTY_ACCOUNTS: OAuthAccountsConfig = {
  wechat: { enabled: false, appId: '', appSecret: '' },
  google: { enabled: false, clientId: '', clientSecret: '' },
  apple: {
    enabled: false,
    clientId: '',
    teamId: '',
    keyId: '',
    privateKey: '',
  },
  microsoft: { enabled: false, clientId: '', clientSecret: '' },
  meta: { enabled: false, appId: '', appSecret: '' },
};

const FIELD_CLASS =
  'h-9 rounded-lg border-input [border-width:0.5px] text-sm font-normal text-foreground shadow-none placeholder:text-muted-foreground/70 focus-visible:border-foreground/30 focus-visible:ring-0';

const PROVIDER_HELP: Record<
  OAuthProviderId,
  { applyUrl: string; docsUrl: string }
> = {
  wechat: {
    applyUrl: 'https://open.weixin.qq.com/',
    docsUrl:
      'https://developers.weixin.qq.com/doc/oplatform/Website_App/WeChat_Login/Wechat_Login.html',
  },
  google: {
    applyUrl: 'https://console.cloud.google.com/apis/credentials',
    docsUrl: 'https://developers.google.com/identity/protocols/oauth2/web-server',
  },
  apple: {
    applyUrl: 'https://developer.apple.com/account/resources/identifiers/list',
    docsUrl: 'https://developer.apple.com/sign-in-with-apple/get-started/',
  },
  microsoft: {
    applyUrl:
      'https://portal.azure.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade',
    docsUrl: 'https://learn.microsoft.com/entra/identity-platform/v2-oauth2-auth-code-flow',
  },
  meta: {
    applyUrl: 'https://developers.facebook.com/apps/',
    docsUrl: 'https://developers.facebook.com/docs/facebook-login/web',
  },
};

function Notice({
  tone,
  children,
}: {
  tone: 'error' | 'success';
  children: ReactNode;
}) {
  return (
    <p
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'rounded-xl border px-3.5 py-2.5 text-[13px] leading-5',
        tone === 'error'
          ? 'border-red-200/80 bg-red-50/80 text-red-600 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-300'
          : 'border-emerald-200/80 bg-emerald-50/80 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300',
      )}
    >
      {children}
    </p>
  );
}

function SecretInput({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input
        id={id}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete="new-password"
        spellCheck={false}
        className={cn(FIELD_CLASS, 'pr-10')}
      />
      <button
        type="button"
        onClick={() => setVisible((next) => !next)}
        aria-label={
          visible ? t('auth.hidePassword') : t('auth.showPassword')
        }
        aria-pressed={visible}
        className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
      >
        {visible ? (
          <EyeOff className="size-4" strokeWidth={1.7} />
        ) : (
          <Eye className="size-4" strokeWidth={1.7} />
        )}
      </button>
    </div>
  );
}

function ProviderCard({
  provider,
  enabled,
  configured,
  callbackBase,
  onToggle,
  children,
}: {
  provider: OAuthProviderId;
  enabled: boolean;
  configured: boolean;
  callbackBase: string;
  onToggle: () => void;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const callbackUrl = callbackBase
    ? `${callbackBase}/api/auth/oauth/${provider}/callback`
    : '';

  async function copyCallbackUrl(): Promise<void> {
    if (!callbackUrl) return;
    try {
      await navigator.clipboard.writeText(callbackUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard may be unavailable on insecure origins
    }
  }
  return (
    <section className="rounded-2xl border bg-background p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-background">
            <ProviderIcon provider={provider} className="size-[18px]" />
          </span>
          <h4 className="truncate text-sm font-medium text-foreground">
            {t(`auth.provider.${provider}`)}
          </h4>
          {enabled ? (
            <span
              className={cn(
                'shrink-0 rounded-full px-2 py-0.5 text-[11px] font-normal',
                configured
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                  : 'bg-muted text-muted-foreground',
              )}
            >
              {configured
                ? t('settings.config.configured')
                : t('settings.config.notConfigured')}
            </span>
          ) : null}
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          onClick={onToggle}
          className="inline-flex shrink-0 items-center gap-2 text-xs font-normal text-muted-foreground transition-colors hover:text-foreground"
        >
          <span>
            {enabled
              ? t('settings.config.enabled')
              : t('settings.config.enable')}
          </span>
          <span
            className={cn(
              'relative h-5 w-9 rounded-full transition-colors',
              enabled ? 'bg-emerald-500' : 'bg-muted-foreground/25',
            )}
          >
            <span
              className={cn(
                'absolute left-0.5 top-0.5 size-4 rounded-full bg-white shadow-sm transition-transform',
                enabled && 'translate-x-4',
              )}
            />
          </span>
        </button>
      </div>
      <p className="mt-3 text-xs leading-5 text-muted-foreground">
        {t(`settings.config.${provider}Help`)}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        <a
          href={PROVIDER_HELP[provider].applyUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-foreground underline-offset-4 transition-colors hover:underline"
        >
          {t('settings.config.applyLink')}
          <ExternalLink className="size-3" strokeWidth={1.7} />
        </a>
        <a
          href={PROVIDER_HELP[provider].docsUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
        >
          {t('settings.config.docsLink')}
          <ExternalLink className="size-3" strokeWidth={1.7} />
        </a>
      </div>
      {callbackUrl ? (
        <div className="mt-2 flex items-start gap-2 rounded-lg bg-muted/50 px-2.5 py-2 text-[11px] leading-5">
          <span className="shrink-0 text-muted-foreground">
            {t('settings.config.callbackUrl')}
          </span>
          <code className="min-w-0 flex-1 break-all font-mono text-[11px] text-foreground">
            {callbackUrl}
          </code>
          <button
            type="button"
            onClick={() => void copyCallbackUrl()}
            className="inline-flex shrink-0 items-center gap-1 text-muted-foreground transition-colors hover:text-foreground"
          >
            {copied ? (
              <Check className="size-3" strokeWidth={2} />
            ) : (
              <Copy className="size-3" strokeWidth={1.8} />
            )}
            {copied ? t('settings.config.copied') : t('settings.config.copy')}
          </button>
        </div>
      ) : null}
      {enabled ? <div className="mt-4 space-y-4">{children}</div> : null}
    </section>
  );
}

function isProviderConfigured(
  provider: OAuthProviderId,
  accounts: OAuthAccountsConfig,
): boolean {
  switch (provider) {
    case 'wechat':
      return Boolean(accounts.wechat.appId.trim() && accounts.wechat.appSecret.trim());
    case 'google':
      return Boolean(
        accounts.google.clientId.trim() && accounts.google.clientSecret.trim(),
      );
    case 'apple':
      return Boolean(
        accounts.apple.clientId.trim() &&
          accounts.apple.teamId.trim() &&
          accounts.apple.keyId.trim() &&
          accounts.apple.privateKey.trim(),
      );
    case 'microsoft':
      return Boolean(
        accounts.microsoft.clientId.trim() &&
          accounts.microsoft.clientSecret.trim(),
      );
    case 'meta':
      return Boolean(accounts.meta.appId.trim() && accounts.meta.appSecret.trim());
  }
}

export function ConfigSection() {
  const { t } = useI18n();
  const [tab, setTab] = useState<ConfigTab>('email');
  const [smtp, setSmtp] = useState<SmtpConfig>(EMPTY_SMTP);
  const [accounts, setAccounts] = useState<OAuthAccountsConfig>(EMPTY_ACCOUNTS);
  const [callbackBase, setCallbackBase] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [savingSmtp, setSavingSmtp] = useState(false);
  const [testingSmtp, setTestingSmtp] = useState(false);
  const [smtpError, setSmtpError] = useState('');
  const [smtpNotice, setSmtpNotice] = useState('');
  const [savingAccounts, setSavingAccounts] = useState(false);
  const [accountsError, setAccountsError] = useState('');
  const [accountsNotice, setAccountsNotice] = useState('');

  async function load(): Promise<void> {
    setLoading(true);
    setLoadError('');
    try {
      const config: AdminConfig = await api.adminConfig();
      setSmtp({ ...EMPTY_SMTP, ...config.smtp });
      setAccounts(config.accounts);
      setCallbackBase(config.callbackBase ?? '');
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : t('settings.config.loadFailed'),
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function updateAccount<K extends keyof OAuthAccountsConfig>(
    provider: K,
    patch: Partial<OAuthAccountsConfig[K]>,
  ): void {
    setAccounts(
      (previous) =>
        ({
          ...previous,
          [provider]: { ...previous[provider], ...patch },
        }) as OAuthAccountsConfig,
    );
  }

  async function onSaveSmtp(event: FormEvent): Promise<void> {
    event.preventDefault();
    setSmtpError('');
    setSmtpNotice('');
    setSavingSmtp(true);
    try {
      const result = await api.updateSmtpConfig(smtp);
      setSmtp(result.smtp);
      setSmtpNotice(t('settings.config.smtpSaved'));
    } catch (err) {
      setSmtpError(
        err instanceof Error ? err.message : t('settings.config.saveFailed'),
      );
    } finally {
      setSavingSmtp(false);
    }
  }

  async function onTestSmtp(): Promise<void> {
    setSmtpError('');
    setSmtpNotice('');
    setTestingSmtp(true);
    try {
      await api.updateSmtpConfig(smtp);
      await api.testSmtpConfig();
      setSmtpNotice(t('settings.config.smtpTestSent'));
    } catch (err) {
      setSmtpError(
        err instanceof Error ? err.message : t('settings.config.saveFailed'),
      );
    } finally {
      setTestingSmtp(false);
    }
  }

  async function onSaveAccounts(event: FormEvent): Promise<void> {
    event.preventDefault();
    setAccountsError('');
    setAccountsNotice('');
    setSavingAccounts(true);
    try {
      const result = await api.updateAccountConfig(accounts);
      setAccounts(result.accounts);
      setAccountsNotice(t('settings.config.accountsSaved'));
    } catch (err) {
      setAccountsError(
        err instanceof Error ? err.message : t('settings.config.saveFailed'),
      );
    } finally {
      setSavingAccounts(false);
    }
  }

  const tabs: { key: ConfigTab; label: string; Icon: typeof Mail }[] = [
    { key: 'email', label: t('settings.config.email'), Icon: Mail },
    { key: 'accounts', label: t('settings.config.accounts'), Icon: UsersRound },
    { key: 'payment', label: t('settings.config.payment'), Icon: CreditCard },
  ];

  return (
    <div>
      <div
        role="tablist"
        aria-label={t('settings.config')}
        className="mb-6 inline-flex w-full max-w-md rounded-xl bg-muted/70 p-1"
      >
        {tabs.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            onClick={() => setTab(item.key)}
            className={cn(
              'inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
              tab === item.key
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <item.Icon className="size-4 shrink-0" />
            <span className="whitespace-nowrap">{item.label}</span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          {t('chat.loading')}
        </div>
      ) : loadError ? (
        <div className="space-y-3">
          <Notice tone="error">{loadError}</Notice>
          <Button type="button" variant="outline" size="sm" onClick={() => void load()}>
            {t('settings.config.retry')}
          </Button>
        </div>
      ) : tab === 'email' ? (
        <form onSubmit={(event) => void onSaveSmtp(event)} className="space-y-4">
          <section className="space-y-4 rounded-2xl border bg-background p-4 sm:p-5">
            <div>
              <h3 className="text-sm font-medium text-foreground">
                {t('settings.config.smtpTitle')}
              </h3>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                {t('settings.config.smtpHint')}
              </p>
            </div>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="smtp-host" className="text-xs font-normal text-muted-foreground">
                  {t('settings.config.smtpHost')}
                </Label>
                <Input
                  id="smtp-host"
                  value={smtp.host}
                  onChange={(event) =>
                    setSmtp((previous) => ({ ...previous, host: event.target.value }))
                  }
                  placeholder="smtp.example.com"
                  autoComplete="off"
                  spellCheck={false}
                  className={FIELD_CLASS}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="smtp-port" className="text-xs font-normal text-muted-foreground">
                  {t('settings.config.smtpPort')}
                </Label>
                <Input
                  id="smtp-port"
                  type="number"
                  min={1}
                  max={65535}
                  value={smtp.port || ''}
                  onChange={(event) =>
                    setSmtp((previous) => ({
                      ...previous,
                      port: Number(event.target.value) || 0,
                    }))
                  }
                  placeholder="587"
                  className={FIELD_CLASS}
                />
              </div>
            </div>
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border bg-muted/20 px-3.5 py-3">
              <input
                type="checkbox"
                checked={smtp.secure}
                onChange={(event) =>
                  setSmtp((previous) => ({
                    ...previous,
                    secure: event.target.checked,
                  }))
                }
                className="mt-0.5 size-4 accent-foreground"
              />
              <span className="min-w-0">
                <span className="block text-sm text-foreground">
                  {t('settings.config.smtpSecure')}
                </span>
                <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">
                  {t('settings.config.smtpSecureHint')}
                </span>
              </span>
            </label>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="smtp-username" className="text-xs font-normal text-muted-foreground">
                  {t('settings.config.smtpUsername')}
                </Label>
                <Input
                  id="smtp-username"
                  value={smtp.username}
                  onChange={(event) =>
                    setSmtp((previous) => ({
                      ...previous,
                      username: event.target.value,
                    }))
                  }
                  autoComplete="off"
                  spellCheck={false}
                  className={FIELD_CLASS}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="smtp-password" className="text-xs font-normal text-muted-foreground">
                  {t('settings.config.smtpPassword')}
                </Label>
                <SecretInput
                  id="smtp-password"
                  value={smtp.password}
                  onChange={(value) =>
                    setSmtp((previous) => ({ ...previous, password: value }))
                  }
                />
              </div>
            </div>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="smtp-from-email" className="text-xs font-normal text-muted-foreground">
                  {t('settings.config.smtpFromEmail')}
                </Label>
                <Input
                  id="smtp-from-email"
                  type="email"
                  value={smtp.fromEmail}
                  onChange={(event) =>
                    setSmtp((previous) => ({
                      ...previous,
                      fromEmail: event.target.value,
                    }))
                  }
                  placeholder="no-reply@example.com"
                  autoComplete="off"
                  spellCheck={false}
                  className={FIELD_CLASS}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="smtp-from-name" className="text-xs font-normal text-muted-foreground">
                  {t('settings.config.smtpFromName')}
                </Label>
                <Input
                  id="smtp-from-name"
                  value={smtp.fromName}
                  onChange={(event) =>
                    setSmtp((previous) => ({
                      ...previous,
                      fromName: event.target.value,
                    }))
                  }
                  placeholder="piwork"
                  autoComplete="off"
                  className={FIELD_CLASS}
                />
              </div>
            </div>
          </section>
          {smtpError ? <Notice tone="error">{smtpError}</Notice> : null}
          {smtpNotice ? <Notice tone="success">{smtpNotice}</Notice> : null}
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" size="sm" disabled={savingSmtp || testingSmtp}>
              {savingSmtp ? t('settings.saving') : t('settings.config.saveSmtp')}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={savingSmtp || testingSmtp}
              onClick={() => void onTestSmtp()}
            >
              {testingSmtp
                ? t('settings.config.testingSmtp')
                : t('settings.config.testSmtp')}
            </Button>
          </div>
          <p className="text-xs leading-5 text-muted-foreground">
            {t('settings.config.smtpTestHint')}
          </p>
        </form>
      ) : tab === 'accounts' ? (
        <form onSubmit={(event) => void onSaveAccounts(event)} className="space-y-4">
          <div>
            <h3 className="text-sm font-medium text-foreground">
              {t('settings.config.accountsTitle')}
            </h3>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              {t('settings.config.accountsHint')}
            </p>
          </div>

          <ProviderCard
            provider="wechat"
            enabled={accounts.wechat.enabled}
            configured={isProviderConfigured('wechat', accounts)}
            callbackBase={callbackBase}
            onToggle={() => updateAccount('wechat', { enabled: !accounts.wechat.enabled })}
          >
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="wechat-app-id" className="text-xs font-normal text-muted-foreground">
                  {t('settings.config.wechatAppId')}
                </Label>
                <Input
                  id="wechat-app-id"
                  value={accounts.wechat.appId}
                  onChange={(event) =>
                    updateAccount('wechat', { appId: event.target.value })
                  }
                  autoComplete="off"
                  spellCheck={false}
                  className={FIELD_CLASS}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="wechat-app-secret" className="text-xs font-normal text-muted-foreground">
                  {t('settings.config.wechatAppSecret')}
                </Label>
                <SecretInput
                  id="wechat-app-secret"
                  value={accounts.wechat.appSecret}
                  onChange={(value) => updateAccount('wechat', { appSecret: value })}
                />
              </div>
            </div>
          </ProviderCard>

          <ProviderCard
            provider="google"
            enabled={accounts.google.enabled}
            configured={isProviderConfigured('google', accounts)}
            callbackBase={callbackBase}
            onToggle={() => updateAccount('google', { enabled: !accounts.google.enabled })}
          >
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="google-client-id" className="text-xs font-normal text-muted-foreground">
                  {t('settings.config.googleClientId')}
                </Label>
                <Input
                  id="google-client-id"
                  value={accounts.google.clientId}
                  onChange={(event) =>
                    updateAccount('google', { clientId: event.target.value })
                  }
                  autoComplete="off"
                  spellCheck={false}
                  className={FIELD_CLASS}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="google-client-secret" className="text-xs font-normal text-muted-foreground">
                  {t('settings.config.googleClientSecret')}
                </Label>
                <SecretInput
                  id="google-client-secret"
                  value={accounts.google.clientSecret}
                  onChange={(value) => updateAccount('google', { clientSecret: value })}
                />
              </div>
            </div>
          </ProviderCard>

          <ProviderCard
            provider="apple"
            enabled={accounts.apple.enabled}
            configured={isProviderConfigured('apple', accounts)}
            callbackBase={callbackBase}
            onToggle={() => updateAccount('apple', { enabled: !accounts.apple.enabled })}
          >
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="apple-client-id" className="text-xs font-normal text-muted-foreground">
                  {t('settings.config.appleClientId')}
                </Label>
                <Input
                  id="apple-client-id"
                  value={accounts.apple.clientId}
                  onChange={(event) =>
                    updateAccount('apple', { clientId: event.target.value })
                  }
                  autoComplete="off"
                  spellCheck={false}
                  className={FIELD_CLASS}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="apple-team-id" className="text-xs font-normal text-muted-foreground">
                  {t('settings.config.appleTeamId')}
                </Label>
                <Input
                  id="apple-team-id"
                  value={accounts.apple.teamId}
                  onChange={(event) =>
                    updateAccount('apple', { teamId: event.target.value })
                  }
                  autoComplete="off"
                  spellCheck={false}
                  className={FIELD_CLASS}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="apple-key-id" className="text-xs font-normal text-muted-foreground">
                  {t('settings.config.appleKeyId')}
                </Label>
                <Input
                  id="apple-key-id"
                  value={accounts.apple.keyId}
                  onChange={(event) =>
                    updateAccount('apple', { keyId: event.target.value })
                  }
                  autoComplete="off"
                  spellCheck={false}
                  className={FIELD_CLASS}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="apple-private-key" className="text-xs font-normal text-muted-foreground">
                {t('settings.config.applePrivateKey')}
              </Label>
              <Textarea
                id="apple-private-key"
                value={accounts.apple.privateKey}
                onChange={(event) =>
                  updateAccount('apple', { privateKey: event.target.value })
                }
                rows={4}
                spellCheck={false}
                placeholder="-----BEGIN PRIVATE KEY-----"
                className="min-h-24 rounded-lg border-input [border-width:0.5px] font-mono text-xs font-normal shadow-none focus-visible:border-foreground/30 focus-visible:ring-0"
              />
            </div>
          </ProviderCard>

          <ProviderCard
            provider="microsoft"
            enabled={accounts.microsoft.enabled}
            configured={isProviderConfigured('microsoft', accounts)}
            callbackBase={callbackBase}
            onToggle={() => updateAccount('microsoft', { enabled: !accounts.microsoft.enabled })}
          >
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="microsoft-client-id" className="text-xs font-normal text-muted-foreground">
                  {t('settings.config.microsoftClientId')}
                </Label>
                <Input
                  id="microsoft-client-id"
                  value={accounts.microsoft.clientId}
                  onChange={(event) =>
                    updateAccount('microsoft', { clientId: event.target.value })
                  }
                  autoComplete="off"
                  spellCheck={false}
                  className={FIELD_CLASS}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="microsoft-client-secret" className="text-xs font-normal text-muted-foreground">
                  {t('settings.config.microsoftClientSecret')}
                </Label>
                <SecretInput
                  id="microsoft-client-secret"
                  value={accounts.microsoft.clientSecret}
                  onChange={(value) =>
                    updateAccount('microsoft', { clientSecret: value })
                  }
                />
              </div>
            </div>
          </ProviderCard>

          <ProviderCard
            provider="meta"
            enabled={accounts.meta.enabled}
            configured={isProviderConfigured('meta', accounts)}
            callbackBase={callbackBase}
            onToggle={() => updateAccount('meta', { enabled: !accounts.meta.enabled })}
          >
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="meta-app-id" className="text-xs font-normal text-muted-foreground">
                  {t('settings.config.metaAppId')}
                </Label>
                <Input
                  id="meta-app-id"
                  value={accounts.meta.appId}
                  onChange={(event) =>
                    updateAccount('meta', { appId: event.target.value })
                  }
                  autoComplete="off"
                  spellCheck={false}
                  className={FIELD_CLASS}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="meta-app-secret" className="text-xs font-normal text-muted-foreground">
                  {t('settings.config.metaAppSecret')}
                </Label>
                <SecretInput
                  id="meta-app-secret"
                  value={accounts.meta.appSecret}
                  onChange={(value) => updateAccount('meta', { appSecret: value })}
                />
              </div>
            </div>
          </ProviderCard>

          {accountsError ? <Notice tone="error">{accountsError}</Notice> : null}
          {accountsNotice ? <Notice tone="success">{accountsNotice}</Notice> : null}
          <Button type="submit" size="sm" disabled={savingAccounts}>
            {savingAccounts
              ? t('settings.saving')
              : t('settings.config.saveAccounts')}
          </Button>
        </form>
      ) : (
        <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed px-6 py-14 text-center">
          <CreditCard className="size-6 text-muted-foreground" strokeWidth={1.5} />
          <p className="text-sm text-muted-foreground">
            {t('settings.config.paymentHint')}
          </p>
        </div>
      )}
    </div>
  );
}
