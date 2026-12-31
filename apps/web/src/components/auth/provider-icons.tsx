import type { OAuthProviderId } from '@oteam/shared';

interface ProviderIconProps {
  provider: OAuthProviderId;
  className?: string;
}

export function ProviderIcon({ provider, className }: ProviderIconProps) {
  switch (provider) {
    case 'wechat':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            fill="#07C160"
            d="M9.4 3.5C5.2 3.5 1.8 6.3 1.8 9.8c0 1.9.97 3.6 2.53 4.76l-.68 2.34 2.73-1.4c.88.26 1.82.4 2.82.4h.44a5.3 5.3 0 0 1-.23-1.55c0-3.38 3.28-6.12 7.32-6.12.25 0 .5.01.74.03C16.77 5.35 13.42 3.5 9.4 3.5Z"
          />
          <circle cx="6.7" cy="8.3" r="1.05" fill="#fff" />
          <circle cx="11.7" cy="8.3" r="1.05" fill="#fff" />
          <path
            fill="#07C160"
            d="M22.2 13.7c0-2.85-2.82-5.16-6.3-5.16s-6.3 2.31-6.3 5.16c0 2.86 2.82 5.17 6.3 5.17.72 0 1.4-.1 2.05-.28l2.14 1.16-.58-1.86c1.6-.94 2.69-2.47 2.69-4.19Z"
          />
          <circle cx="13.7" cy="12.5" r=".9" fill="#fff" />
          <circle cx="18.1" cy="12.5" r=".9" fill="#fff" />
        </svg>
      );
    case 'google':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            fill="#4285F4"
            d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3.01h3.88c2.27-2.09 3.54-5.17 3.54-8.88Z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.01c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.94H1.29v3.09C3.26 21.3 7.31 24 12 24Z"
          />
          <path
            fill="#FBBC05"
            d="M5.28 14.3A7.2 7.2 0 0 1 4.91 12c0-.8.14-1.57.37-2.3V6.61H1.29A11.96 11.96 0 0 0 0 12c0 1.94.46 3.77 1.29 5.39l3.99-3.09Z"
          />
          <path
            fill="#EA4335"
            d="M12 4.76c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.61l3.99 3.09C6.23 6.87 8.88 4.76 12 4.76Z"
          />
        </svg>
      );
    case 'apple':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            fill="currentColor"
            d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83ZM13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11Z"
          />
        </svg>
      );
    case 'microsoft':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect x="2.5" y="2.5" width="8.6" height="8.6" fill="#F25022" />
          <rect x="12.9" y="2.5" width="8.6" height="8.6" fill="#7FBA00" />
          <rect x="2.5" y="12.9" width="8.6" height="8.6" fill="#00A4EF" />
          <rect x="12.9" y="12.9" width="8.6" height="8.6" fill="#FFB900" />
        </svg>
      );
    case 'meta':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            fill="none"
            stroke="#0866FF"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M2.7 15.7c0-4 1.4-7.1 4-7.1 2.7 0 4.3 4.6 7.2 8.7 2.1 3 5.4 1.8 5.4-3.2 0-3.4-1.1-5.8-3.2-5.8-2 0-3.4 2.4-5.8 6.8-1.9 3.5-5.3 2.4-5.3-2.1"
          />
        </svg>
      );
  }
}

export const PROVIDER_ICON_SURFACE: Record<OAuthProviderId, string> = {
  wechat: 'text-[#07C160]',
  google: 'text-neutral-900 dark:text-white',
  apple: 'text-neutral-950 dark:text-white',
  microsoft: 'text-neutral-900 dark:text-white',
  meta: 'text-[#0866FF]',
};
