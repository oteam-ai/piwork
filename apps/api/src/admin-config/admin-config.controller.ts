import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthGuard } from '../auth/auth.guard';
import type { RequestUser } from '../auth/current-user.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { I18nService } from '../i18n/i18n.service';
import { AdminConfigService } from './admin-config.service';

@Controller('admin/config')
@UseGuards(AuthGuard)
export class AdminConfigController {
  constructor(
    private readonly config: AdminConfigService,
    private readonly i18n: I18nService,
  ) {}

  @Get()
  get(@CurrentUser() user: RequestUser, @Req() req: Request) {
    this.requireAdmin(user);
    return this.config.get(this.callbackBase(req));
  }

  @Put('smtp')
  updateSmtp(@CurrentUser() user: RequestUser, @Body() body: unknown) {
    this.requireAdmin(user);
    return this.config
      .updateSmtp(body)
      .then((smtp) => ({ smtp }));
  }

  @Post('smtp/test')
  @HttpCode(200)
  testSmtp(@CurrentUser() user: RequestUser) {
    this.requireAdmin(user);
    return this.config.testSmtp(user.email);
  }

  @Put('accounts')
  updateAccounts(@CurrentUser() user: RequestUser, @Body() body: unknown) {
    this.requireAdmin(user);
    return this.config
      .updateAccounts(body)
      .then((accounts) => ({ accounts }));
  }

  private callbackBase(req: Request): string {
    const configured = process.env.API_PUBLIC_URL?.trim();
    if (configured) return configured.replace(/\/$/, '');
    return `${req.protocol}://${req.get('host')}`;
  }

  private requireAdmin(user: RequestUser): void {
    if (!user.isAdmin) {
      throw new ForbiddenException(this.i18n.t('auth.adminOnly'));
    }
  }
}
