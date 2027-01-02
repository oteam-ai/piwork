import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import type { Request } from 'express';
import {
  createHash,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from 'node:crypto';
import type {
  AuthBindingsResponse,
  AuthProvidersResponse,
  CaptchaResponse,
  EmailCodeResponse,
  OAuthProviderId,
} from '@oteam/shared';
import { getWebOrigins, isAllowedWebOrigin } from '../config/web-origins';
import { I18nService } from '../i18n/i18n.service';
import type { User as UserRow } from '../prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../system-config/mail.service';
import type { RequestUser } from './current-user.decorator';
import type {
  EmailCodeLoginDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
  UpdateProfileDto,
} from './dto';
import { OAuthService, type OAuthProfile } from './oauth.service';

export interface PublicUser extends RequestUser {
  username: string | null;
  avatar: string | null;
  createdAt: string;
}

export interface AuthResult {
  user: PublicUser;
  token: string;
}

export type OAuthCompletion =
  | { mode: 'login'; auth: AuthResult }
  | { mode: 'bind'; provider: OAuthProviderId; user: PublicUser };

const EMAIL_CODE_TTL_MS = 10 * 60 * 1000;
const EMAIL_CODE_MAX_ATTEMPTS = 5;
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const CAPTCHA_TTL_MS = 5 * 60 * 1000;
const CAPTCHA_MAX_ATTEMPTS = 5;
const CAPTCHA_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly i18n: I18nService,
    private readonly oauth: OAuthService,
    private readonly mail: MailService,
  ) {}

  async register(dto: RegisterDto): Promise<AuthResult> {
    const email = this.normalizeEmail(dto.email);
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException(this.i18n.t('auth.emailRegistered'));
    }

    const username = dto.username ? this.normalizeUsername(dto.username) : null;
    if (username) {
      const taken = await this.prisma.user.findUnique({ where: { username } });
      if (taken) {
        throw new ConflictException(this.i18n.t('auth.usernameRegistered'));
      }
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const isFirstUser = (await this.prisma.user.count()) === 0;
    const name =
      dto.name?.trim() || username || email.split('@')[0] || 'piwork user';
    const user = await this.prisma.user.create({
      data: {
        email,
        username,
        name,
        passwordHash,
        isAdmin: isFirstUser,
      },
    });
    const token = await this.createSession(user.id);
    return { user: this.toPublic(user), token };
  }

  async login(dto: LoginDto): Promise<AuthResult> {
    const identifier = (dto.identifier ?? dto.email ?? '').trim();
    if (!identifier) {
      throw new UnauthorizedException(this.i18n.t('auth.invalidCredentials'));
    }
    const user = await this.findByIdentifier(identifier);
    const valid = user && (await bcrypt.compare(dto.password, user.passwordHash));
    if (!user || !valid) {
      throw new UnauthorizedException(this.i18n.t('auth.invalidCredentials'));
    }
    const token = await this.createSession(user.id);
    return { user: this.toPublic(user), token };
  }

  providers(): AuthProvidersResponse {
    return { emailCode: true, oauth: this.oauth.status() };
  }

  async createCaptcha(): Promise<CaptchaResponse> {
    const id = randomBytes(16).toString('hex');
    const answer = Array.from(
      { length: 4 },
      () => CAPTCHA_ALPHABET[randomInt(0, CAPTCHA_ALPHABET.length)],
    ).join('');
    await this.prisma.humanChallenge.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });
    await this.prisma.humanChallenge.create({
      data: {
        id,
        answerHash: this.hashCaptchaAnswer(id, answer),
        expiresAt: new Date(Date.now() + CAPTCHA_TTL_MS),
      },
    });
    const svg = this.renderCaptchaSvg(answer);
    return {
      id,
      image: `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`,
      expiresIn: Math.floor(CAPTCHA_TTL_MS / 1000),
    };
  }

  async sendEmailCode(
    rawEmail: string,
    purpose: 'login' | 'register' | 'reset',
    captchaId: string,
    captchaAnswer: string,
  ): Promise<EmailCodeResponse> {
    await this.verifyCaptcha(captchaId, captchaAnswer);
    const email = this.normalizeEmail(rawEmail);
    if (purpose === 'reset') {
      const user = await this.prisma.user.findUnique({ where: { email } });
      if (!user) {
        throw new BadRequestException(this.i18n.t('auth.emailNotRegistered'));
      }
    }
    const cooldownSeconds = this.emailCodeCooldownSeconds();
    const latest = await this.prisma.emailCode.findFirst({
      where: { email, purpose },
      orderBy: { createdAt: 'desc' },
    });
    if (latest) {
      const elapsed = Date.now() - latest.createdAt.getTime();
      if (elapsed < cooldownSeconds * 1000) {
        const wait = Math.max(
          1,
          Math.ceil((cooldownSeconds * 1000 - elapsed) / 1000),
        );
        throw new HttpException(
          this.i18n.t('auth.codeCooldown', { seconds: wait }),
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const delivered = await this.deliverEmailCode(email, code, purpose);
    await this.prisma.emailCode.deleteMany({ where: { email, purpose } });
    await this.prisma.emailCode.create({
      data: {
        email,
        purpose,
        codeHash: this.hashEmailCode(email, code),
        expiresAt: new Date(Date.now() + EMAIL_CODE_TTL_MS),
      },
    });

    const result: EmailCodeResponse = { sent: true, cooldownSeconds };
    const exposeDevCode =
      !delivered &&
      (process.env.NODE_ENV !== 'production' ||
        this.config.get<string>('AUTH_DEV_SHOW_EMAIL_CODE') === '1');
    if (exposeDevCode) result.devCode = code;
    return result;
  }

  async loginWithEmailCode(dto: EmailCodeLoginDto): Promise<AuthResult> {
    const email = this.normalizeEmail(dto.email);
    await this.consumeEmailCode(email, dto.code, 'login');

    let user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      const isFirstUser = (await this.prisma.user.count()) === 0;
      const name = dto.name?.trim() || email.split('@')[0] || 'piwork user';
      user = await this.prisma.user.create({
        data: {
          email,
          name,
          passwordHash: await this.unusablePasswordHash(),
          isAdmin: isFirstUser,
        },
      });
    }
    const token = await this.createSession(user.id);
    return { user: this.toPublic(user), token };
  }

  /** Sets a new password after a reset-purpose email code is verified. */
  async resetPassword(dto: ResetPasswordDto): Promise<{ ok: true }> {
    const email = this.normalizeEmail(dto.email);
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new BadRequestException(this.i18n.t('auth.emailNotRegistered'));
    }
    await this.consumeEmailCode(email, dto.code, 'reset');
    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await bcrypt.hash(dto.password, 10) },
    });
    await this.prisma.session.deleteMany({ where: { userId: user.id } });
    return { ok: true };
  }

  async startOAuth(
    provider: string,
    callbackUrl: string,
    options: { mode?: 'login' | 'bind'; userId?: string } = {},
  ): Promise<string> {
    if (!this.oauth.isProvider(provider)) {
      throw new BadRequestException(this.i18n.t('auth.providerUnsupported'));
    }
    if (!this.oauth.isConfigured(provider)) {
      throw new ServiceUnavailableException(
        this.i18n.t('auth.oauthNotConfigured'),
      );
    }
    await this.prisma.oAuthState.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });
    const state = randomBytes(24).toString('hex');
    await this.prisma.oAuthState.create({
      data: {
        state,
        provider,
        mode: options.mode ?? 'login',
        userId: options.userId ?? null,
        expiresAt: new Date(Date.now() + OAUTH_STATE_TTL_MS),
      },
    });
    return this.oauth.buildAuthorizeUrl(provider, callbackUrl, state);
  }

  async completeOAuth(
    provider: string,
    state: string | undefined,
    code: string | undefined,
    callbackUrl: string,
  ): Promise<OAuthCompletion> {
    if (!this.oauth.isProvider(provider) || !state || !code) {
      throw new UnauthorizedException({
        code: 'state_expired',
        message: this.i18n.t('auth.oauthStateInvalid'),
      });
    }
    const record = await this.prisma.oAuthState.findUnique({
      where: { state },
    });
    if (record) {
      await this.prisma.oAuthState.deleteMany({ where: { state } });
    }
    if (
      !record ||
      record.provider !== provider ||
      record.expiresAt.getTime() < Date.now()
    ) {
      throw new UnauthorizedException({
        code: 'state_expired',
        message: this.i18n.t('auth.oauthStateInvalid'),
      });
    }

    const mode = record.mode === 'bind' ? 'bind' : 'login';
    let profile: OAuthProfile;
    try {
      profile = await this.oauth.exchangeCode(provider, code, callbackUrl);
    } catch (err) {
      console.warn(`[auth] ${provider} OAuth exchange failed:`, err);
      const detail = err instanceof Error ? err.message : String(err);
      throw new BadGatewayException({
        code: 'provider_error',
        mode,
        message: this.i18n.t('auth.oauthFailed'),
        detail,
      });
    }

    if (mode === 'bind') {
      return this.completeOAuthBind(record.userId, provider, profile);
    }

    const user = await this.findOrCreateOAuthUser(provider, profile);
    const token = await this.createSession(user.id);
    return { mode: 'login', auth: { user: this.toPublic(user), token } };
  }

  async oauthIntent(
    provider: string,
    state: string | undefined,
  ): Promise<'login' | 'bind'> {
    if (!state) return 'login';
    const record = await this.prisma.oAuthState.findUnique({
      where: { state },
    });
    return record && record.provider === provider && record.mode === 'bind'
      ? 'bind'
      : 'login';
  }

  async bindings(userId: string): Promise<AuthBindingsResponse> {
    const statuses = this.oauth.status();
    const accounts = await this.prisma.account.findMany({
      where: { userId },
    });
    return {
      providers: this.oauth.providerIds.map((provider) => {
        const account = accounts.find((entry) => entry.provider === provider);
        return {
          provider,
          enabled: Boolean(statuses[provider]),
          bound: Boolean(account),
          email: account?.email ?? null,
        };
      }),
    };
  }

  async unbind(userId: string, provider: string): Promise<AuthBindingsResponse> {
    if (!this.oauth.isProvider(provider)) {
      throw new BadRequestException(this.i18n.t('auth.providerUnsupported'));
    }
    await this.prisma.account.deleteMany({
      where: { userId, provider },
    });
    return this.bindings(userId);
  }

  private async completeOAuthBind(
    userId: string | null,
    provider: OAuthProviderId,
    profile: OAuthProfile,
  ): Promise<OAuthCompletion> {
    if (!userId) {
      throw new UnauthorizedException({
        code: 'state_expired',
        mode: 'bind',
        message: this.i18n.t('auth.oauthStateInvalid'),
      });
    }
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException({
        code: 'state_expired',
        mode: 'bind',
        message: this.i18n.t('auth.oauthStateInvalid'),
      });
    }
    const linked = await this.prisma.account.findUnique({
      where: {
        provider_providerAccountId: {
          provider,
          providerAccountId: profile.providerAccountId,
        },
      },
    });
    if (linked && linked.userId !== userId) {
      throw new ConflictException({
        code: 'account_in_use',
        mode: 'bind',
        message: this.i18n.t('auth.oauthAccountInUse'),
        detail: profile.email ?? provider,
      });
    }
    if (!linked) {
      const existing = await this.prisma.account.findFirst({
        where: { userId, provider },
      });
      if (existing) {
        await this.prisma.account.update({
          where: { id: existing.id },
          data: {
            providerAccountId: profile.providerAccountId,
            email: profile.email,
          },
        });
      } else {
        await this.prisma.account.create({
          data: {
            provider,
            providerAccountId: profile.providerAccountId,
            email: profile.email,
            userId,
          },
        });
      }
    }
    return { mode: 'bind', provider, user: this.toPublic(user) };
  }

  webOrigin(req?: Request): string {
    const configured = getWebOrigins();
    if (req) {
      const hostname = (
        req.hostname ||
        req.get('host')?.split(':')[0] ||
        ''
      ).toLowerCase();
      const match = configured.find((origin) => {
        try {
          return new URL(origin).hostname.toLowerCase() === hostname;
        } catch {
          return false;
        }
      });
      if (match) return match.replace(/\/$/, '');
      const webPort = process.env.WEB_PORT ?? '5080';
      const protocol = req.protocol === 'https' ? 'https' : 'http';
      const candidate = `${protocol}://${hostname}:${webPort}`;
      if (hostname && isAllowedWebOrigin(candidate)) return candidate;
    }
    return (configured[0] ?? 'http://localhost:5080').replace(/\/$/, '');
  }

  async resolveToken(token: string): Promise<RequestUser | null> {
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: this.hashToken(token) },
      include: { user: true },
    });
    if (!session || session.expiresAt.getTime() < Date.now()) {
      return null;
    }
    return this.toPublic(session.user);
  }

  async logout(token: string): Promise<void> {
    await this.prisma.session.deleteMany({
      where: { tokenHash: this.hashToken(token) },
    });
  }

  async me(userId: string): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException(this.i18n.t('auth.userNotFound'));
    }
    return this.toPublic(user);
  }

  async updateProfile(
    userId: string,
    dto: UpdateProfileDto,
  ): Promise<PublicUser> {
    if (dto.email) {
      const email = this.normalizeEmail(dto.email);
      const existing = await this.prisma.user.findUnique({ where: { email } });
      if (existing && existing.id !== userId) {
        throw new ConflictException(this.i18n.t('auth.emailRegistered'));
      }
    }
    if (dto.username) {
      const username = this.normalizeUsername(dto.username);
      const existing = await this.prisma.user.findUnique({
        where: { username },
      });
      if (existing && existing.id !== userId) {
        throw new ConflictException(this.i18n.t('auth.usernameRegistered'));
      }
    }
    const data: {
      name?: string;
      username?: string;
      email?: string;
      passwordHash?: string;
      avatar?: string | null;
    } = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.username !== undefined) {
      data.username = this.normalizeUsername(dto.username);
    }
    if (dto.email !== undefined) data.email = this.normalizeEmail(dto.email);
    if (dto.password !== undefined) {
      data.passwordHash = await bcrypt.hash(dto.password, 10);
    }
    if (dto.avatar !== undefined) {
      data.avatar = dto.avatar === '' ? null : dto.avatar;
    }
    const user = await this.prisma.user.update({ where: { id: userId }, data });
    return this.toPublic(user);
  }

  private async findByIdentifier(identifier: string) {
    const normalized = identifier.trim();
    if (normalized.includes('@')) {
      return this.prisma.user.findUnique({
        where: { email: this.normalizeEmail(normalized) },
      });
    }
    return this.prisma.user.findUnique({
      where: { username: this.normalizeUsername(normalized) },
    });
  }

  private async findOrCreateOAuthUser(
    provider: OAuthProviderId,
    profile: OAuthProfile,
  ) {
    const existingAccount = await this.prisma.account.findUnique({
      where: {
        provider_providerAccountId: {
          provider,
          providerAccountId: profile.providerAccountId,
        },
      },
      include: { user: true },
    });
    if (existingAccount) {
      return this.syncOAuthProfile(existingAccount.user, profile);
    }

    const email =
      profile.email?.toLowerCase() ??
      `${provider}-${this.emailSafeId(profile.providerAccountId)}@oauth.local`;
    let user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      const isFirstUser = (await this.prisma.user.count()) === 0;
      user = await this.prisma.user.create({
        data: {
          email,
          name: profile.name.trim().slice(0, 64) || 'piwork user',
          avatar: profile.avatar,
          passwordHash: await this.unusablePasswordHash(),
          isAdmin: isFirstUser,
        },
      });
    } else {
      user = await this.syncOAuthProfile(user, profile);
    }
    try {
      await this.prisma.account.create({
        data: {
          provider,
          providerAccountId: profile.providerAccountId,
          email: profile.email,
          userId: user.id,
        },
      });
    } catch (err) {
      const linked = await this.prisma.account.findUnique({
        where: {
          provider_providerAccountId: {
            provider,
            providerAccountId: profile.providerAccountId,
          },
        },
        include: { user: true },
      });
      if (linked) {
        return this.syncOAuthProfile(linked.user, profile);
      }
      throw err;
    }
    return user;
  }

  private async syncOAuthProfile(
    user: UserRow,
    profile: OAuthProfile,
  ): Promise<UserRow> {
    const updates: {
      name?: string;
      email?: string;
      avatar?: string;
    } = {};
    const name = profile.name.trim().slice(0, 64);
    if (name && name !== user.name) {
      updates.name = name;
    }
    if (profile.avatar && profile.avatar !== user.avatar) {
      updates.avatar = profile.avatar;
    }
    const email = profile.email?.trim().toLowerCase();
    if (email && email !== user.email) {
      const existing = await this.prisma.user.findUnique({
        where: { email },
      });
      if (!existing || existing.id === user.id) {
        updates.email = email;
      }
    }
    if (Object.keys(updates).length === 0) return user;
    try {
      return await this.prisma.user.update({
        where: { id: user.id },
        data: updates,
      });
    } catch (err) {
      console.warn('[auth] could not sync OAuth profile fields:', err);
      return user;
    }
  }

  private async createSession(userId: string): Promise<string> {
    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + this.sessionTtlMs);
    await this.prisma.session.create({
      data: { tokenHash: this.hashToken(token), userId, expiresAt },
    });
    return token;
  }

  private async unusablePasswordHash(): Promise<string> {
    return bcrypt.hash(randomBytes(24).toString('hex'), 10);
  }

  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  private normalizeUsername(username: string): string {
    return username.trim().toLowerCase();
  }

  private emailSafeId(id: string): string {
    return id.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 80) || 'user';
  }

  private hashEmailCode(email: string, code: string): string {
    return createHash('sha256').update(`${email}:${code}`).digest('hex');
  }

  private hashCaptchaAnswer(id: string, answer: string): string {
    return createHash('sha256')
      .update(`${id}:${answer.trim().toUpperCase()}`)
      .digest('hex');
  }

  private renderCaptchaSvg(answer: string): string {
    const palette = ['#0f172a', '#1e3a8a', '#0f766e', '#9a3412', '#6d28d9'];
    const lines = Array.from({ length: 5 }, () => {
      const x1 = randomInt(0, 128);
      const y1 = randomInt(4, 44);
      const x2 = randomInt(0, 128);
      const y2 = randomInt(4, 44);
      const color = palette[randomInt(0, palette.length)];
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="1" opacity="0.35"/>`;
    }).join('');
    const dots = Array.from({ length: 14 }, () => {
      const cx = randomInt(4, 124);
      const cy = randomInt(4, 44);
      const r = randomInt(1, 3);
      const color = palette[randomInt(0, palette.length)];
      return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}" opacity="0.3"/>`;
    }).join('');
    const chars = answer
      .split('')
      .map((char, index) => {
        const x = 18 + index * 30 + randomInt(-3, 4);
        const y = 32 + randomInt(-4, 5);
        const rotate = randomInt(-18, 19);
        const color = palette[randomInt(0, palette.length)];
        return `<text x="${x}" y="${y}" fill="${color}" font-family="Arial, Helvetica, sans-serif" font-size="26" font-weight="700" text-anchor="middle" transform="rotate(${rotate} ${x} ${y})">${char}</text>`;
      })
      .join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="48" viewBox="0 0 128 48"><rect width="128" height="48" rx="8" fill="#f8fafc"/>${lines}${dots}${chars}</svg>`;
  }

  private async verifyCaptcha(id: string, answer: string): Promise<void> {
    const record = await this.prisma.humanChallenge.findUnique({
      where: { id },
    });
    if (
      !record ||
      record.expiresAt.getTime() < Date.now() ||
      record.attempts >= CAPTCHA_MAX_ATTEMPTS
    ) {
      if (record) {
        await this.prisma.humanChallenge.deleteMany({ where: { id } });
      }
      throw new BadRequestException(this.i18n.t('auth.captchaInvalid'));
    }
    const expected = Buffer.from(record.answerHash);
    const actual = Buffer.from(this.hashCaptchaAnswer(id, answer));
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      const updated = await this.prisma.humanChallenge.update({
        where: { id },
        data: { attempts: { increment: 1 } },
      });
      if (updated.attempts >= CAPTCHA_MAX_ATTEMPTS) {
        await this.prisma.humanChallenge.deleteMany({ where: { id } });
      }
      throw new BadRequestException(this.i18n.t('auth.captchaInvalid'));
    }
    await this.prisma.humanChallenge.deleteMany({ where: { id } });
  }

  private async consumeEmailCode(
    email: string,
    code: string,
    purpose: 'login' | 'reset',
  ): Promise<void> {
    const record = await this.prisma.emailCode.findFirst({
      where: { email, purpose },
      orderBy: { createdAt: 'desc' },
    });
    if (!record || record.expiresAt.getTime() < Date.now()) {
      if (record) {
        await this.prisma.emailCode.deleteMany({ where: { id: record.id } });
      }
      throw new UnauthorizedException(this.i18n.t('auth.codeInvalid'));
    }
    if (record.attempts >= EMAIL_CODE_MAX_ATTEMPTS) {
      throw new HttpException(
        this.i18n.t('auth.codeTooManyAttempts'),
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const expected = Buffer.from(record.codeHash);
    const actual = Buffer.from(this.hashEmailCode(email, code));
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      await this.prisma.emailCode.update({
        where: { id: record.id },
        data: { attempts: { increment: 1 } },
      });
      throw new UnauthorizedException(this.i18n.t('auth.codeInvalid'));
    }
    await this.prisma.emailCode.deleteMany({ where: { email, purpose } });
  }

  private emailCodeCooldownSeconds(): number {
    const configured = Number(
      this.config.get<string>('AUTH_EMAIL_CODE_COOLDOWN_SECONDS') ?? 60,
    );
    if (!Number.isFinite(configured) || configured < 1) return 60;
    return Math.floor(configured);
  }

  private async deliverEmailCode(
    email: string,
    code: string,
    purpose: string,
  ): Promise<boolean> {
    if (!this.mail.isConfigured()) {
      console.log(
        `[auth] ${purpose} verification code for ${email}: ${code}`,
      );
      return false;
    }
    const zh = this.i18n.locale() === 'zh';
    const reset = purpose === 'reset';
    const subject = reset
      ? zh
        ? 'piwork 重置密码验证码'
        : 'Your piwork password reset code'
      : zh
        ? 'piwork 登录验证码'
        : 'Your piwork sign-in code';
    const text = reset
      ? zh
        ? `你的 piwork 重置密码验证码是 ${code}，10 分钟内有效。如非本人操作，请忽略此邮件。`
        : `Your piwork password reset code is ${code}. It expires in 10 minutes. If you did not request this, you can ignore this email.`
      : zh
        ? `你的 piwork 验证码是 ${code}，10 分钟内有效。如非本人操作，请忽略此邮件。`
        : `Your piwork verification code is ${code}. It expires in 10 minutes. If you did not request this, you can ignore this email.`;
    try {
      await this.mail.send({ to: email, subject, text });
      return true;
    } catch (err) {
      console.warn('[auth] failed to send verification email:', err);
      throw new BadGatewayException(this.i18n.t('auth.emailSendFailed'));
    }
  }

  /** Session lifetime; the browser cookie must match it to survive restarts. */
  get sessionTtlMs(): number {
    const ttlDays = Number(this.config.get<string>('SESSION_TTL_DAYS') ?? 30);
    return ttlDays * 24 * 60 * 60 * 1000;
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private toPublic(user: {
    id: string;
    email: string;
    username: string | null;
    name: string;
    avatar: string | null;
    isAdmin: boolean;
    createdAt: Date;
  }): PublicUser {
    return {
      id: user.id,
      email: user.email,
      username: user.username,
      name: user.name,
      avatar: user.avatar,
      isAdmin: user.isAdmin,
      createdAt: user.createdAt.toISOString(),
    };
  }
}
