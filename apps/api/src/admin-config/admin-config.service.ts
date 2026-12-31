import {
  BadGatewayException,
  BadRequestException,
  Injectable,
} from '@nestjs/common';
import type {
  AdminConfig,
  OAuthAccountsConfig,
  SmtpConfig,
} from '@oteam/shared';
import { I18nService } from '../i18n/i18n.service';
import { MailService } from '../system-config/mail.service';
import { SystemConfigService } from '../system-config/system-config.service';

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function obj(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object'
    ? (value as Record<string, unknown>)
    : {};
}

function section(root: Record<string, unknown>, key: string) {
  return obj(root[key]);
}

function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

@Injectable()
export class AdminConfigService {
  constructor(
    private readonly settings: SystemConfigService,
    private readonly mail: MailService,
    private readonly i18n: I18nService,
  ) {}

  get(callbackBase: string): AdminConfig {
    return {
      smtp: this.settings.smtp(),
      accounts: this.settings.accounts(),
      callbackBase,
    };
  }

  async updateSmtp(body: unknown): Promise<SmtpConfig> {
    const input = obj(body);
    const host = str(input.host).trim();
    const fromEmail = str(input.fromEmail).trim();
    const fromName = str(input.fromName).trim() || 'piwork';
    const username = str(input.username).trim();
    const password = str(input.password);
    const port = Number(input.port ?? 587);
    const secure = input.secure === true;
    const disabled = !host && !fromEmail;
    if (
      !disabled &&
      (!host ||
        !fromEmail ||
        !isEmail(fromEmail) ||
        !Number.isInteger(port) ||
        port < 1 ||
        port > 65535)
    ) {
      throw new BadRequestException(this.i18n.t('adminConfig.invalidSmtp'));
    }
    return this.settings.updateSmtp({
      host,
      port: Number.isInteger(port) && port > 0 && port <= 65535 ? port : 587,
      secure,
      username,
      password,
      fromEmail,
      fromName,
    });
  }

  async testSmtp(to: string): Promise<{ sent: boolean }> {
    if (!this.mail.isConfigured()) {
      throw new BadRequestException(
        this.i18n.t('adminConfig.smtpNotConfigured'),
      );
    }
    if (!isEmail(to)) {
      throw new BadRequestException(this.i18n.t('adminConfig.invalidRecipient'));
    }
    const zh = this.i18n.locale() === 'zh';
    const subject = zh ? 'piwork SMTP 测试邮件' : 'piwork SMTP test email';
    const text = zh
      ? '如果你收到这封邮件，说明 piwork 的 SMTP 邮件配置已生效。'
      : 'If you received this email, your piwork SMTP configuration is working.';
    try {
      await this.mail.send({ to, subject, text });
      return { sent: true };
    } catch (err) {
      console.warn('[admin-config] SMTP test failed:', err);
      const message = err instanceof Error ? err.message : String(err);
      throw new BadGatewayException(
        this.i18n.t('adminConfig.smtpTestFailed', { message }),
      );
    }
  }

  async updateAccounts(body: unknown): Promise<OAuthAccountsConfig> {
    const input = obj(body);
    const wechat = section(input, 'wechat');
    const google = section(input, 'google');
    const apple = section(input, 'apple');
    const microsoft = section(input, 'microsoft');
    const meta = section(input, 'meta');
    const next: OAuthAccountsConfig = {
      wechat: {
        enabled: wechat.enabled === true,
        appId: str(wechat.appId).trim(),
        appSecret: str(wechat.appSecret).trim(),
      },
      google: {
        enabled: google.enabled === true,
        clientId: str(google.clientId).trim(),
        clientSecret: str(google.clientSecret).trim(),
      },
      apple: {
        enabled: apple.enabled === true,
        clientId: str(apple.clientId).trim(),
        teamId: str(apple.teamId).trim(),
        keyId: str(apple.keyId).trim(),
        privateKey: str(apple.privateKey).trim(),
      },
      microsoft: {
        enabled: microsoft.enabled === true,
        clientId: str(microsoft.clientId).trim(),
        clientSecret: str(microsoft.clientSecret).trim(),
      },
      meta: {
        enabled: meta.enabled === true,
        appId: str(meta.appId).trim(),
        appSecret: str(meta.appSecret).trim(),
      },
    };

    const groups: { name: string; enabled: boolean; values: string[] }[] = [
      {
        name: 'WeChat',
        enabled: next.wechat.enabled,
        values: [next.wechat.appId, next.wechat.appSecret],
      },
      {
        name: 'Google',
        enabled: next.google.enabled,
        values: [next.google.clientId, next.google.clientSecret],
      },
      {
        name: 'Apple',
        enabled: next.apple.enabled,
        values: [
          next.apple.clientId,
          next.apple.teamId,
          next.apple.keyId,
          next.apple.privateKey,
        ],
      },
      {
        name: 'Windows Live',
        enabled: next.microsoft.enabled,
        values: [next.microsoft.clientId, next.microsoft.clientSecret],
      },
      {
        name: 'Meta',
        enabled: next.meta.enabled,
        values: [next.meta.appId, next.meta.appSecret],
      },
    ];
    for (const { name, enabled, values } of groups) {
      if (enabled && !values.every((value) => value.length > 0)) {
        throw new BadRequestException(
          this.i18n.t('adminConfig.incompleteProvider', { provider: name }),
        );
      }
    }
    return this.settings.updateAccounts(next);
  }
}
