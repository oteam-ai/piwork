import { cn } from '@/lib/utils';
import { PiworkLockup } from './piwork-lockup';

interface BrandSplashProps {
  /** Announced to screen readers while the app boots. */
  label?: string;
  /** Fade the splash out while it is being unmounted. */
  exiting?: boolean;
}

export function BrandSplash({ label = '加载中…', exiting = false }: BrandSplashProps) {
  return (
    <div
      className={cn('piwork-splash', exiting && 'piwork-splash--leaving')}
      role="status"
      aria-live="polite"
      aria-busy={!exiting}
    >
      <PiworkLockup className="piwork-splash__lockup" />
      <p className="piwork-splash__slogan">一句话，创建你的行业 Agent</p>
      <span className="sr-only">{label}</span>
    </div>
  );
}
