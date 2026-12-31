import type { OAuthProviderId } from '@oteam/shared';
import type { MessageKey } from '@/i18n/messages';

type Translate = (key: MessageKey, vars?: Record<string, string | number>) => string;

const PROVIDER_IDS: readonly OAuthProviderId[] = [
  'wechat',
  'google',
  'apple',
  'microsoft',
  'meta',
];

const ERROR_KEYS: Record<string, MessageKey> = {
  cancelled: 'auth.oauthError.cancelled',
  denied: 'auth.oauthError.denied',
  account_in_use: 'auth.oauthError.accountInUse',
  callback_mismatch: 'auth.oauthError.callbackMismatch',
  invalid_credentials: 'auth.oauthError.invalidCredentials',
  account_type: 'auth.oauthError.accountType',
  network: 'auth.oauthError.network',
  config: 'auth.oauthError.config',
  state_expired: 'auth.oauthError.stateExpired',
  profile_failed: 'auth.oauthError.profileFailed',
  provider_error: 'auth.oauthError.providerError',
  unknown: 'auth.oauthError.unknown',
};

export function formatOAuthError(
  search: string,
  t: Translate,
): string | null {
  const params = new URLSearchParams(search);
  const provider = params.get('oauthError');
  if (!provider) return null;

  const providerLabel = PROVIDER_IDS.includes(provider as OAuthProviderId)
    ? t(`auth.provider.${provider}` as MessageKey)
    : provider;
  const code = params.get('oauthCode') ?? 'unknown';
  const detail = (params.get('oauthDetail') ?? '').trim();
  const key = ERROR_KEYS[code] ?? 'auth.oauthError.unknown';
  const base = t(key, { detail: detail || '-' });
  const message =
    detail && !base.includes(detail) ? `${base} (${detail})` : base;
  return `${providerLabel}: ${message}`;
}
