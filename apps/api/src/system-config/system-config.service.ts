import { Injectable, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  OAuthAccountsConfig,
  SmtpConfig,
} from '@oteam/shared';
import { PrismaService } from '../prisma/prisma.service';

const SMTP_KEY = 'smtp';
const ACCOUNTS_KEY = 'oauth';

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function emptyAccounts(): OAuthAccountsConfig {
  return {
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
}

function normalizeAccounts(value: unknown): OAuthAccountsConfig {
  const root =
    value && typeof value === 'object'
      ? (value as Record<string, unknown>)
      : {};
  const section = (key: keyof OAuthAccountsConfig): Record<string, unknown> => {
    const entry = root[key];
    return entry && typeof entry === 'object'
      ? (entry as Record<string, unknown>)
      : {};
  };
  const wechat = section('wechat');
  const google = section('google');
  const apple = section('apple');
  const microsoft = section('microsoft');
  const meta = section('meta');
  return {
    wechat: {
      enabled: bool(wechat.enabled, false),
      appId: text(wechat.appId),
      appSecret: text(wechat.appSecret),
    },
    google: {
      enabled: bool(google.enabled, false),
      clientId: text(google.clientId),
      clientSecret: text(google.clientSecret),
    },
    apple: {
      enabled: bool(apple.enabled, false),
      clientId: text(apple.clientId),
      teamId: text(apple.teamId),
      keyId: text(apple.keyId),
      privateKey: text(apple.privateKey),
    },
    microsoft: {
      enabled: bool(microsoft.enabled, false),
      clientId: text(microsoft.clientId),
      clientSecret: text(microsoft.clientSecret),
    },
    meta: {
      enabled: bool(meta.enabled, false),
      appId: text(meta.appId),
      appSecret: text(meta.appSecret),
    },
  };
}

function normalizeSmtp(value: unknown, fallbackPort = 587): SmtpConfig {
  const root =
    value && typeof value === 'object'
      ? (value as Record<string, unknown>)
      : {};
  const port = Number(root.port);
  return {
    host: text(root.host).trim(),
    port:
      Number.isInteger(port) && port > 0 && port <= 65535
        ? port
        : fallbackPort,
    secure: bool(root.secure, false),
    username: text(root.username).trim(),
    password: text(root.password),
    fromEmail: text(root.fromEmail).trim(),
    fromName: text(root.fromName).trim() || 'piwork',
  };
}

@Injectable()
export class SystemConfigService implements OnModuleInit {
  private smtpCache: SmtpConfig;
  private accountsCache: OAuthAccountsConfig;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {
    this.smtpCache = this.envSmtp();
    this.accountsCache = this.envAccounts();
  }

  async onModuleInit(): Promise<void> {
    await this.reload();
  }

  smtp(): SmtpConfig {
    return { ...this.smtpCache };
  }

  accounts(): OAuthAccountsConfig {
    const source = this.accountsCache;
    return {
      wechat: { ...source.wechat },
      google: { ...source.google },
      apple: { ...source.apple },
      microsoft: { ...source.microsoft },
      meta: { ...source.meta },
    };
  }

  async updateSmtp(next: SmtpConfig): Promise<SmtpConfig> {
    const value = normalizeSmtp(next);
    await this.save(SMTP_KEY, value);
    this.smtpCache = value;
    return { ...value };
  }

  async updateAccounts(next: OAuthAccountsConfig): Promise<OAuthAccountsConfig> {
    const value = normalizeAccounts(next);
    await this.save(ACCOUNTS_KEY, value);
    this.accountsCache = value;
    return this.accounts();
  }

  private async save(key: string, value: unknown): Promise<void> {
    const encoded = JSON.stringify(value);
    await this.prisma.systemSetting.upsert({
      where: { key },
      create: { key, value: encoded },
      update: { value: encoded },
    });
  }

  private async reload(): Promise<void> {
    try {
      const rows = await this.prisma.systemSetting.findMany({
        where: { key: { in: [SMTP_KEY, ACCOUNTS_KEY] } },
      });
      for (const row of rows) {
        try {
          const parsed: unknown = JSON.parse(row.value);
          if (row.key === SMTP_KEY) {
            this.smtpCache = normalizeSmtp(parsed);
          } else if (row.key === ACCOUNTS_KEY) {
            this.accountsCache = normalizeAccounts(parsed);
          }
        } catch (err) {
          console.warn(`[config] ignoring invalid stored setting "${row.key}":`, err);
        }
      }
    } catch (err) {
      console.warn('[config] could not load stored system settings:', err);
    }
  }

  private envSmtp(): SmtpConfig {
    const portRaw = Number(this.config.get<string>('SMTP_PORT') ?? 587);
    const port = Number.isFinite(portRaw) && portRaw > 0 ? portRaw : 587;
    const secureRaw = this.config.get<string>('SMTP_SECURE');
    const secure =
      secureRaw === undefined || secureRaw === ''
        ? port === 465
        : ['1', 'true', 'yes', 'on'].includes(secureRaw.trim().toLowerCase());
    return normalizeSmtp(
      {
        host: this.config.get<string>('SMTP_HOST') ?? '',
        port,
        secure,
        username:
          this.config.get<string>('SMTP_USER') ??
          this.config.get<string>('SMTP_USERNAME') ??
          '',
        password:
          this.config.get<string>('SMTP_PASS') ??
          this.config.get<string>('SMTP_PASSWORD') ??
          '',
        fromEmail:
          this.config.get<string>('SMTP_FROM_EMAIL') ??
          this.config.get<string>('AUTH_EMAIL_FROM') ??
          '',
        fromName: this.config.get<string>('SMTP_FROM_NAME') ?? 'piwork',
      },
      port,
    );
  }

  private envAccounts(): OAuthAccountsConfig {
    const accounts = emptyAccounts();
    accounts.wechat = {
      enabled: false,
      appId:
        this.config.get<string>('WECHAT_APP_ID') ??
        this.config.get<string>('WECHAT_CLIENT_ID') ??
        '',
      appSecret:
        this.config.get<string>('WECHAT_APP_SECRET') ??
        this.config.get<string>('WECHAT_CLIENT_SECRET') ??
        '',
    };
    accounts.google = {
      enabled: false,
      clientId: this.config.get<string>('GOOGLE_CLIENT_ID') ?? '',
      clientSecret: this.config.get<string>('GOOGLE_CLIENT_SECRET') ?? '',
    };
    accounts.apple = {
      enabled: false,
      clientId: this.config.get<string>('APPLE_CLIENT_ID') ?? '',
      teamId: this.config.get<string>('APPLE_TEAM_ID') ?? '',
      keyId: this.config.get<string>('APPLE_KEY_ID') ?? '',
      privateKey: this.config.get<string>('APPLE_PRIVATE_KEY') ?? '',
    };
    accounts.microsoft = {
      enabled: false,
      clientId:
        this.config.get<string>('MICROSOFT_CLIENT_ID') ??
        this.config.get<string>('WINDOWS_LIVE_CLIENT_ID') ??
        '',
      clientSecret:
        this.config.get<string>('MICROSOFT_CLIENT_SECRET') ??
        this.config.get<string>('WINDOWS_LIVE_CLIENT_SECRET') ??
        '',
    };
    accounts.meta = {
      enabled: false,
      appId:
        this.config.get<string>('META_APP_ID') ??
        this.config.get<string>('META_CLIENT_ID') ??
        '',
      appSecret:
        this.config.get<string>('META_APP_SECRET') ??
        this.config.get<string>('META_CLIENT_SECRET') ??
        '',
    };
    return normalizeAccounts(accounts);
  }
}
