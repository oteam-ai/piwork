import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthGuard } from './auth.guard';
import { AuthService } from './auth.service';
import type { RequestUser } from './current-user.decorator';
import { CurrentUser } from './current-user.decorator';
import {
  EmailCodeLoginDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
  SendEmailCodeDto,
  UpdateProfileDto,
} from './dto';

const SESSION_COOKIE = 'oteam_session';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.register(dto);
    this.setCookie(res, result.token);
    return result;
  }

  @Post('login')
  @HttpCode(200)
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.login(dto);
    this.setCookie(res, result.token);
    return result;
  }

  @Get('providers')
  providers() {
    return this.authService.providers();
  }

  @Get('captcha')
  captcha() {
    return this.authService.createCaptcha();
  }

  @Post('email-code/send')
  @HttpCode(200)
  sendEmailCode(@Body() dto: SendEmailCodeDto) {
    return this.authService.sendEmailCode(
      dto.email,
      dto.purpose ?? 'login',
      dto.captchaId,
      dto.captchaAnswer,
    );
  }

  @Post('password/reset')
  @HttpCode(200)
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @Post('email-code/login')
  @HttpCode(200)
  async loginWithEmailCode(
    @Body() dto: EmailCodeLoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.loginWithEmailCode(dto);
    this.setCookie(res, result.token);
    return result;
  }

  @Get('oauth/:provider/start')
  async oauthStart(
    @Param('provider') provider: string,
    @Query('intent') intent: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const origin = this.authService.webOrigin(req);
    const binding = intent === 'bind';
    if (binding) {
      const token = this.readToken(req);
      const user = token ? await this.authService.resolveToken(token) : null;
      if (!user) {
        this.redirectBindError(res, origin, provider, {
          code: 'state_expired',
          detail: 'not signed in',
        });
        return;
      }
      try {
        const url = await this.authService.startOAuth(
          provider,
          this.callbackUrl(provider, req),
          { mode: 'bind', userId: user.id },
        );
        res.redirect(url);
      } catch (err) {
        console.warn(`[auth] could not start ${provider} OAuth binding:`, err);
        this.redirectBindError(
          res,
          origin,
          provider,
          this.describeOAuthFailure(err),
        );
      }
      return;
    }
    try {
      const url = await this.authService.startOAuth(
        provider,
        this.callbackUrl(provider, req),
      );
      res.redirect(url);
    } catch (err) {
      console.warn(`[auth] could not start ${provider} OAuth:`, err);
      this.redirectOAuthError(
        res,
        origin,
        provider,
        this.describeOAuthFailure(err),
      );
    }
  }

  @Get('oauth/:provider/callback')
  async oauthCallback(
    @Param('provider') provider: string,
    @Query('state') state: string | undefined,
    @Query('code') code: string | undefined,
    @Query('error') oauthError: string | undefined,
    @Query('error_description') errorDescription: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const origin = this.authService.webOrigin(req);
    const intent = await this.authService.oauthIntent(provider, state);
    if (oauthError) {
      const failure = this.describeProviderError(oauthError, errorDescription);
      console.warn(
        `[auth] ${provider} OAuth provider returned error:`,
        failure,
      );
      if (intent === 'bind') {
        this.redirectBindError(res, origin, provider, failure);
      } else {
        this.redirectOAuthError(res, origin, provider, failure);
      }
      return;
    }
    try {
      const result = await this.authService.completeOAuth(
        provider,
        state,
        code,
        this.callbackUrl(provider, req),
      );
      if (result.mode === 'bind') {
        res.redirect(
          `${origin}/auth/callback#bind=${encodeURIComponent(result.provider)}`,
        );
      } else {
        res.redirect(
          `${origin}/auth/callback#token=${encodeURIComponent(result.auth.token)}`,
        );
      }
    } catch (err) {
      console.warn(`[auth] ${provider} OAuth callback failed:`, err);
      const failure = this.describeOAuthFailure(err);
      if (intent === 'bind' || failure.mode === 'bind') {
        this.redirectBindError(res, origin, provider, failure);
      } else {
        this.redirectOAuthError(res, origin, provider, failure);
      }
    }
  }

  @Get('bindings')
  @UseGuards(AuthGuard)
  bindings(@CurrentUser() user: RequestUser) {
    return this.authService.bindings(user.id);
  }

  @Delete('bindings/:provider')
  @UseGuards(AuthGuard)
  async unbind(
    @CurrentUser() user: RequestUser,
    @Param('provider') provider: string,
  ) {
    return this.authService.unbind(user.id, provider);
  }

  @Post('logout')
  @HttpCode(204)
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    const token = this.readToken(req);
    if (token) {
      await this.authService.logout(token);
    }
    res.clearCookie(SESSION_COOKIE);
  }

  @Get('me')
  @UseGuards(AuthGuard)
  async me(@CurrentUser() user: RequestUser) {
    const full = await this.authService.me(user.id);
    return { user: full };
  }

  @Patch('profile')
  @UseGuards(AuthGuard)
  async updateProfile(
    @CurrentUser() user: RequestUser,
    @Body() dto: UpdateProfileDto,
  ) {
    const updated = await this.authService.updateProfile(user.id, dto);
    return { user: updated };
  }

  private redirectOAuthError(
    res: Response,
    origin: string,
    provider: string,
    failure: { code: string; detail: string },
  ): void {
    const params = new URLSearchParams({
      oauthError: provider,
      oauthCode: failure.code,
      oauthDetail: failure.detail.slice(0, 300),
    });
    res.redirect(`${origin}/login?${params.toString()}`);
  }

  private redirectBindError(
    res: Response,
    origin: string,
    provider: string,
    failure: { code: string; detail: string },
  ): void {
    const params = new URLSearchParams({
      bind: provider,
      bindError: failure.code,
      bindDetail: failure.detail.slice(0, 300),
    });
    res.redirect(`${origin}/auth/callback#${params.toString()}`);
  }

  private describeProviderError(
    error: string,
    description?: string,
  ): { code: string; detail: string } {
    const detail = [error, description].filter(Boolean).join(': ');
    if (error === 'access_denied') return { code: 'cancelled', detail };
    if (error === 'redirect_uri_mismatch') {
      return { code: 'callback_mismatch', detail };
    }
    if (error === 'invalid_client' || error === 'unauthorized_client') {
      return { code: 'invalid_credentials', detail };
    }
    return { code: this.classifyOAuthDetail(detail), detail };
  }

  private describeOAuthFailure(err: unknown): {
    code: string;
    detail: string;
    mode?: 'login' | 'bind';
  } {
    let code = 'unknown';
    let detail = '';
    let mode: 'login' | 'bind' | undefined;
    if (err instanceof HttpException) {
      const response = err.getResponse();
      if (typeof response === 'string') {
        detail = response;
      } else if (response && typeof response === 'object') {
        const data = response as Record<string, unknown>;
        if (typeof data.code === 'string') code = data.code;
        if (data.mode === 'bind' || data.mode === 'login') {
          mode = data.mode;
        }
        if (typeof data.detail === 'string') detail = data.detail;
        else if (typeof data.message === 'string') detail = data.message;
        else detail = JSON.stringify(data);
      }
    } else if (err instanceof Error) {
      detail = err.message;
    } else {
      detail = String(err);
    }
    if (!detail) detail = code;
    if (code === 'unknown' || code === 'provider_error') {
      code = this.classifyOAuthDetail(detail);
    }
    return { code, detail, mode };
  }

  private classifyOAuthDetail(detail: string): string {
    const lower = detail.toLowerCase();
    if (
      /redirect_uri|redirect uri|aadsts50011|redirecturimismatch/.test(lower)
    ) {
      return 'callback_mismatch';
    }
    if (
      /invalid_client|unauthorized_client|aadsts7000215|aadsts7000222|client secret|client_secret|invalid client/.test(
        lower,
      )
    ) {
      return 'invalid_credentials';
    }
    if (
      /aadsts50020|aadsts50059|aadsts50194|aadsts650057|personal microsoft|tenant|account type/.test(
        lower,
      )
    ) {
      return 'account_type';
    }
    if (
      /timeout|timed out|connect|fetch failed|econn|enotfound|network|und_err|eai_again/.test(
        lower,
      )
    ) {
      return 'network';
    }
    if (/missing oauth configuration|not configured/.test(lower)) return 'config';
    if (
      /state_expired|oauthstate|state invalid|session expired|登录会话已过期/.test(
        lower,
      )
    ) {
      return 'state_expired';
    }
    if (/access_denied|consent|admin approval/.test(lower)) {
      return 'denied';
    }
    if (
      /missing access_token|missing sub|missing email|missing id|missing openid|id_token|profile is missing|oauth response is missing/.test(
        lower,
      )
    ) {
      return 'profile_failed';
    }
    return 'provider_error';
  }

  private apiOrigin(req: Request): string {
    const configured = process.env.API_PUBLIC_URL?.trim();
    if (configured) return configured.replace(/\/$/, '');
    return `${req.protocol}://${req.get('host')}`;
  }

  private callbackUrl(provider: string, req: Request): string {
    return `${this.apiOrigin(req)}/api/auth/oauth/${encodeURIComponent(provider)}/callback`;
  }

  private setCookie(res: Response, token: string): void {
    res.cookie(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: this.authService.sessionTtlMs,
    });
  }

  private readToken(req: Request): string | null {
    const header = req.headers.authorization;
    if (header?.startsWith('Bearer ')) {
      return header.slice('Bearer '.length);
    }
    const cookies = req.cookies as Record<string, string> | undefined;
    return cookies?.[SESSION_COOKIE] ?? null;
  }
}
