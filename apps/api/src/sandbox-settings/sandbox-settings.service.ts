import { BadRequestException, Injectable } from '@nestjs/common';
import { I18nService } from '../i18n/i18n.service';
import { clearSandboxDetectCache, detectSandboxRuntime } from '../agents/sandbox/bwrap/bwrap';

@Injectable()
export class SandboxSettingsService {
  constructor(private readonly i18n: I18nService) {}

  get(): { backend: 'bwrap' } {
    return { backend: 'bwrap' };
  }

  /** piwork only supports bubblewrap; reject any other backend. */
  async update(backend: unknown): Promise<{ backend: 'bwrap' }> {
    if (backend !== 'bwrap') {
      throw new BadRequestException(this.i18n.t('sandboxSettings.invalidBackend'));
    }
    clearSandboxDetectCache();
    const result = await detectSandboxRuntime({
      bwrapPath: process.env.OTEAM_SANDBOX_BIN,
      nodePath: process.env.OTEAM_SANDBOX_NODE,
    });
    if (!result.ok) {
      throw new BadRequestException(
        this.i18n.t('sandboxSettings.unavailable', { message: result.detail }),
      );
    }
    return { backend: 'bwrap' };
  }
}
