import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthGuard } from '../auth/auth.guard';
import type { RequestUser } from '../auth/current-user.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { I18nService } from '../i18n/i18n.service';
import {
  CreateSkillDto,
  CreateSkillPackageDto,
  ListSkillsQueryDto,
  UpdateSkillDto,
} from './dto';
import { PACKAGE_MAX_ARCHIVE_BYTES } from './market/zip';
import { SkillsService } from './skills.service';

@Controller('skills')
@UseGuards(AuthGuard)
export class SkillsController {
  constructor(
    private readonly skillsService: SkillsService,
    private readonly i18n: I18nService,
  ) {}

  /** Skills available to the current user. Regular users never receive details. */
  @Get()
  list(@CurrentUser() user: RequestUser, @Query() query: ListSkillsQueryDto) {
    return this.skillsService.list(user.id, query.scope ?? 'all', user.isAdmin);
  }

  /** Full skill detail is administrator-only. */
  @Get(':id')
  get(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    this.requireAdmin(user);
    return this.skillsService.get(user.id, id);
  }

  @Post('package/parse')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: PACKAGE_MAX_ARCHIVE_BYTES } }),
  )
  parsePackage(
    @CurrentUser() user: RequestUser,
    @UploadedFile() file: { buffer: Buffer; originalname?: string } | undefined,
  ) {
    this.requireAdmin(user);
    return this.skillsService.parseUploadedPackage(file?.buffer, file?.originalname);
  }

  @Post('package')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: PACKAGE_MAX_ARCHIVE_BYTES } }),
  )
  async createFromPackage(
    @CurrentUser() user: RequestUser,
    @Body() dto: CreateSkillPackageDto,
    @UploadedFile() file: { buffer: Buffer } | undefined,
  ) {
    this.requireAdmin(user);
    const created = await this.skillsService.createFromPackage(user.id, dto, file?.buffer);
    return this.skillsService.publishInstalledSkill(user, created.id);
  }

  @Post()
  async create(@CurrentUser() user: RequestUser, @Body() dto: CreateSkillDto) {
    this.requireAdmin(user);
    const created = await this.skillsService.create(user.id, dto);
    return this.skillsService.publishInstalledSkill(user, created.id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: RequestUser,
    @Param('id') id: string,
    @Body() dto: UpdateSkillDto,
  ) {
    this.requireAdmin(user);
    return this.skillsService.update(user.id, id, dto);
  }

  @Delete(':id')
  remove(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    this.requireAdmin(user);
    return this.skillsService.remove(user.id, id);
  }

  private requireAdmin(user: RequestUser): void {
    if (!user.isAdmin) {
      throw new ForbiddenException(this.i18n.t('auth.adminOnly'));
    }
  }
}
