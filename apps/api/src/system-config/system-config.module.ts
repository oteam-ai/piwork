import { Global, Module } from '@nestjs/common';
import { MailService } from './mail.service';
import { SystemConfigService } from './system-config.service';

@Global()
@Module({
  providers: [SystemConfigService, MailService],
  exports: [SystemConfigService, MailService],
})
export class SystemConfigModule {}
