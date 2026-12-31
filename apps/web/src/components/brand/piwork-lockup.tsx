import { cn } from '@/lib/utils';

interface PiworkLockupProps {
  className?: string;
}

/** P mark + "iwork" wordmark; light and dark assets swap with the theme. */
export function PiworkLockup({ className }: PiworkLockupProps) {
  return (
    <span className={cn('piwork-lockup', className)} role="img" aria-label="piwork">
      <img
        src="/brand/piwork-lockup-light.png"
        alt=""
        aria-hidden="true"
        draggable={false}
        className="piwork-lockup__image piwork-lockup__image--light"
      />
      <img
        src="/brand/piwork-lockup-dark.png"
        alt=""
        aria-hidden="true"
        draggable={false}
        className="piwork-lockup__image piwork-lockup__image--dark"
      />
    </span>
  );
}
