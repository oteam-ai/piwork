import { cn } from '@/lib/utils';

interface PiworkMarkProps {
  /** Pulse the mark while work is in progress. */
  animated?: boolean;
  className?: string;
}

export function PiworkMark({ animated = false, className }: PiworkMarkProps) {
  return (
    <img
      src="/brand/piwork-mark.png"
      alt=""
      aria-hidden="true"
      draggable={false}
      className={cn('piwork-mark', animated && 'piwork-mark--animated', className)}
    />
  );
}
