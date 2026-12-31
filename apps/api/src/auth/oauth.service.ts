import { Injectable } from '@nestjs/common';
import { createPrivateKey, sign as signPayload } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import * as http from 'node:http';
import * as https from 'node:https';
import type { OAuthProviderId } from '@oteam/shared';
import { SystemConfigService } from '../system-config/system-config.service';

class OAuthHttpError extends Error {}

export interface OAuthProfile {
  providerAccountId: string;
  email: string | null;
  name: string;
  avatar: string | null;
}

interface TokenResponse {
  access_token?: string;
  id_token?: string;
  token_type?: string;
  expires_in?: number;
  errcode?: number;
  errmsg?: string;
}

interface JsonObject {
  [key: string]: unknown;
}

const PROVIDERS: readonly OAuthProviderId[] = [
  'wechat',
  'google',
  'apple',
  'microsoft',
  'meta',
];

function isProvider(value: string): value is OAuthProviderId {
  return (PROVIDERS as readonly string[]).includes(value);
}

function stringValue(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function base64url(value: Buffer | string): string {
  return Buffer.from(value).toString('base64url');
}

@Injectable()
export class OAuthService {
  constructor(private readonly settings: SystemConfigService) {}

  readonly providerIds = PROVIDERS;

  isProvider(value: string): value is OAuthProviderId {
    return isProvider(value);
  }

  isConfigured(provider: OAuthProviderId): boolean {
    const accounts = this.settings.accounts();
    switch (provider) {
      case 'wechat':
        return Boolean(
          accounts.wechat.enabled &&
            accounts.wechat.appId.trim() &&
            accounts.wechat.appSecret.trim(),
        );
      case 'google':
        return Boolean(
          accounts.google.enabled &&
            accounts.google.clientId.trim() &&
            accounts.google.clientSecret.trim(),
        );
      case 'apple':
        return Boolean(
          accounts.apple.enabled &&
            accounts.apple.clientId.trim() &&
            accounts.apple.teamId.trim() &&
            accounts.apple.keyId.trim() &&
            accounts.apple.privateKey.trim(),
        );
      case 'microsoft':
        return Boolean(
          accounts.microsoft.enabled &&
            accounts.microsoft.clientId.trim() &&
            accounts.microsoft.clientSecret.trim(),
        );
      case 'meta':
        return Boolean(
          accounts.meta.enabled &&
            accounts.meta.appId.trim() &&
            accounts.meta.appSecret.trim(),
        );
    }
  }

  status(): Record<OAuthProviderId, boolean> {
    return {
      wechat: this.isConfigured('wechat'),
      google: this.isConfigured('google'),
      apple: this.isConfigured('apple'),
      microsoft: this.isConfigured('microsoft'),
      meta: this.isConfigured('meta'),
    };
  }

  buildAuthorizeUrl(
    provider: OAuthProviderId,
    callbackUrl: string,
    state: string,
  ): string {
    const accounts = this.settings.accounts();
    const redirectUri = callbackUrl;
    let url: URL;

    switch (provider) {
      case 'wechat': {
        url = new URL('https://open.weixin.qq.com/connect/qrconnect');
        url.searchParams.set(
          'appid',
          this.requiredField(accounts.wechat.appId, 'WeChat App ID'),
        );
        url.searchParams.set('redirect_uri', redirectUri);
        url.searchParams.set('response_type', 'code');
        url.searchParams.set('scope', 'snsapi_login');
        url.searchParams.set('state', state);
        return `${url.toString()}#wechat_redirect`;
      }
      case 'google': {
        url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
        url.searchParams.set(
          'client_id',
          this.requiredField(accounts.google.clientId, 'Google Client ID'),
        );
        url.searchParams.set('redirect_uri', redirectUri);
        url.searchParams.set('response_type', 'code');
        url.searchParams.set('scope', 'openid email profile');
        url.searchParams.set('state', state);
        url.searchParams.set('access_type', 'online');
        url.searchParams.set('prompt', 'select_account');
        return url.toString();
      }
      case 'apple': {
        url = new URL('https://appleid.apple.com/auth/authorize');
        url.searchParams.set(
          'client_id',
          this.requiredField(accounts.apple.clientId, 'Apple Service ID'),
        );
        url.searchParams.set('redirect_uri', redirectUri);
        url.searchParams.set('response_type', 'code');
        url.searchParams.set('scope', 'name email');
        url.searchParams.set('response_mode', 'query');
        url.searchParams.set('state', state);
        return url.toString();
      }
      case 'microsoft': {
        url = new URL(
          'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
        );
        url.searchParams.set('client_id', this.microsoftClientId(accounts));
        url.searchParams.set('redirect_uri', redirectUri);
        url.searchParams.set('response_type', 'code');
        url.searchParams.set('response_mode', 'query');
        url.searchParams.set('scope', 'openid email profile User.Read');
        url.searchParams.set('state', state);
        return url.toString();
      }
      case 'meta': {
        url = new URL('https://www.facebook.com/v19.0/dialog/oauth');
        url.searchParams.set('client_id', this.metaAppId(accounts));
        url.searchParams.set('redirect_uri', redirectUri);
        url.searchParams.set('response_type', 'code');
        url.searchParams.set('scope', 'email,public_profile');
        url.searchParams.set('state', state);
        return url.toString();
      }
    }
  }

  async exchangeCode(
    provider: OAuthProviderId,
    code: string,
    callbackUrl: string,
  ): Promise<OAuthProfile> {
    switch (provider) {
      case 'google':
        return this.exchangeGoogle(code, callbackUrl);
      case 'microsoft':
        return this.exchangeMicrosoft(code, callbackUrl);
      case 'meta':
        return this.exchangeMeta(code, callbackUrl);
      case 'wechat':
        return this.exchangeWechat(code);
      case 'apple':
        return this.exchangeApple(code, callbackUrl);
    }
  }

  private async exchangeGoogle(
    code: string,
    callbackUrl: string,
  ): Promise<OAuthProfile> {
    const accounts = this.settings.accounts();
    const token = await this.postForm<TokenResponse>(
      'https://oauth2.googleapis.com/token',
      {
        code,
        client_id: this.requiredField(
          accounts.google.clientId,
          'Google Client ID',
        ),
        client_secret: this.requiredField(
          accounts.google.clientSecret,
          'Google Client Secret',
        ),
        redirect_uri: callbackUrl,
        grant_type: 'authorization_code',
      },
    );
    const accessToken = this.requireAccessToken(token);
    const info = await this.getJson<JsonObject>(
      'https://openidconnect.googleapis.com/v1/userinfo',
      { Authorization: `Bearer ${accessToken}` },
      30_000,
    );
    const id = stringValue(info.sub);
    if (!id) throw new Error('Google profile is missing sub');
    const email = stringValue(info.email)?.toLowerCase() ?? null;
    const avatar = await this.downloadAvatar(stringValue(info.picture));
    return {
      providerAccountId: id,
      email,
      name: stringValue(info.name) ?? email?.split('@')[0] ?? 'Google user',
      avatar,
    };
  }

  private async exchangeMicrosoft(
    code: string,
    callbackUrl: string,
  ): Promise<OAuthProfile> {
    const accounts = this.settings.accounts();
    const token = await this.postForm<TokenResponse>(
      'https://login.microsoftonline.com/common/oauth2/v2.0/token',
      {
        code,
        client_id: this.microsoftClientId(accounts),
        client_secret: this.microsoftClientSecret(accounts),
        redirect_uri: callbackUrl,
        grant_type: 'authorization_code',
      },
    );
    const accessToken = this.requireAccessToken(token);
    const info = await this.getJson<JsonObject>(
      'https://graph.microsoft.com/oidc/userinfo',
      { Authorization: `Bearer ${accessToken}` },
      30_000,
    );
    const id = stringValue(info.sub) ?? stringValue(info.id);
    if (!id) throw new Error('Microsoft profile is missing sub');
    const email =
      stringValue(info.email)?.toLowerCase() ??
      stringValue(info.preferred_username)?.toLowerCase() ??
      null;
    let avatar = await this.downloadAvatar(stringValue(info.picture));
    if (!avatar) {
      avatar = await this.downloadAvatar(
        'https://graph.microsoft.com/v1.0/me/photo/$value',
        { Authorization: `Bearer ${accessToken}` },
      );
    }
    return {
      providerAccountId: id,
      email,
      name: stringValue(info.name) ?? email?.split('@')[0] ?? 'Microsoft user',
      avatar,
    };
  }

  private async exchangeMeta(
    code: string,
    callbackUrl: string,
  ): Promise<OAuthProfile> {
    const accounts = this.settings.accounts();
    const tokenUrl = new URL(
      'https://graph.facebook.com/v19.0/oauth/access_token',
    );
    tokenUrl.searchParams.set('client_id', this.metaAppId(accounts));
    tokenUrl.searchParams.set('client_secret', this.metaAppSecret(accounts));
    tokenUrl.searchParams.set('redirect_uri', callbackUrl);
    tokenUrl.searchParams.set('code', code);
    const token = await this.getJson<TokenResponse>(tokenUrl.toString());
    const accessToken = this.requireAccessToken(token);
    const infoUrl = new URL('https://graph.facebook.com/me');
    infoUrl.searchParams.set('fields', 'id,name,email,picture.type(large)');
    infoUrl.searchParams.set('access_token', accessToken);
    const info = await this.getJson<JsonObject>(
      infoUrl.toString(),
      {},
      30_000,
    );
    const id = stringValue(info.id);
    if (!id) throw new Error('Meta profile is missing id');
    const email = stringValue(info.email)?.toLowerCase() ?? null;
    const picture =
      info.picture && typeof info.picture === 'object'
        ? (info.picture as JsonObject).data
        : null;
    const pictureUrl =
      picture && typeof picture === 'object'
        ? stringValue((picture as JsonObject).url)
        : null;
    const avatar = await this.downloadAvatar(pictureUrl);
    return {
      providerAccountId: id,
      email,
      name: stringValue(info.name) ?? email?.split('@')[0] ?? 'Meta user',
      avatar,
    };
  }

  private async exchangeWechat(code: string): Promise<OAuthProfile> {
    const accounts = this.settings.accounts();
    const tokenUrl = new URL(
      'https://api.weixin.qq.com/sns/oauth2/access_token',
    );
    tokenUrl.searchParams.set(
      'appid',
      this.requiredField(accounts.wechat.appId, 'WeChat App ID'),
    );
    tokenUrl.searchParams.set(
      'secret',
      this.requiredField(accounts.wechat.appSecret, 'WeChat App Secret'),
    );
    tokenUrl.searchParams.set('code', code);
    tokenUrl.searchParams.set('grant_type', 'authorization_code');
    const token = await this.getJson<TokenResponse>(tokenUrl.toString());
    if (token.errcode) {
      throw new Error(`WeChat token error: ${token.errmsg ?? token.errcode}`);
    }
    const accessToken = this.requireAccessToken(token);
    const openid = stringValue((token as JsonObject).openid);
    if (!openid) throw new Error('WeChat profile is missing openid');
    const infoUrl = new URL('https://api.weixin.qq.com/sns/userinfo');
    infoUrl.searchParams.set('access_token', accessToken);
    infoUrl.searchParams.set('openid', openid);
    infoUrl.searchParams.set('lang', 'zh_CN');
    const info = await this.getJson<JsonObject>(
      infoUrl.toString(),
      {},
      30_000,
    );
    const avatar = await this.downloadAvatar(stringValue(info.headimgurl));
    return {
      providerAccountId: openid,
      email: null,
      name: stringValue(info.nickname) ?? 'WeChat user',
      avatar,
    };
  }

  private async exchangeApple(
    code: string,
    callbackUrl: string,
  ): Promise<OAuthProfile> {
    const accounts = this.settings.accounts();
    const token = await this.postForm<TokenResponse>(
      'https://appleid.apple.com/auth/token',
      {
        code,
        client_id: this.requiredField(
          accounts.apple.clientId,
          'Apple Service ID',
        ),
        client_secret: this.appleClientSecret(accounts),
        redirect_uri: callbackUrl,
        grant_type: 'authorization_code',
      },
    );
    if (!token.id_token) throw new Error('Apple response is missing id_token');
    const claims = this.decodeIdToken(token.id_token);
    if (!claims) throw new Error('Apple id_token is malformed');
    const id = stringValue(claims.sub);
    if (!id) throw new Error('Apple profile is missing sub');
    const email = stringValue(claims.email)?.toLowerCase() ?? null;
    return {
      providerAccountId: id,
      email,
      name: stringValue(claims.name) ?? email?.split('@')[0] ?? 'Apple user',
      avatar: null,
    };
  }

  private appleClientSecret(
    accounts: ReturnType<SystemConfigService['accounts']>,
  ): string {
    const now = Math.floor(Date.now() / 1000);
    const header = {
      alg: 'ES256',
      kid: this.requiredField(accounts.apple.keyId, 'Apple Key ID'),
    };
    const payload = {
      iss: this.requiredField(accounts.apple.teamId, 'Apple Team ID'),
      iat: now,
      exp: now + 300,
      aud: 'https://appleid.apple.com',
      sub: this.requiredField(accounts.apple.clientId, 'Apple Service ID'),
    };
    const signingInput = `${base64url(JSON.stringify(header))}.${base64url(
      JSON.stringify(payload),
    )}`;
    const privateKey = createPrivateKey(
      this.requiredField(
        accounts.apple.privateKey,
        'Apple Private Key',
      ).replace(/\\n/g, '\n'),
    );
    const signature = signPayload('sha256', Buffer.from(signingInput), {
      key: privateKey,
      dsaEncoding: 'ieee-p1363',
    });
    return `${signingInput}.${base64url(signature)}`;
  }

  private async postForm<T>(url: string, fields: Record<string, string>): Promise<T> {
    const body = new URLSearchParams(fields).toString();
    const parsed = new URL(url);
    let ipv4Available = false;
    try {
      await lookup(parsed.hostname, { family: 4 });
      ipv4Available = true;
    } catch {
      ipv4Available = false;
    }
    if (ipv4Available) {
      try {
        return await this.httpsPostJson<T>(url, body, 15_000);
      } catch (err) {
        if (err instanceof OAuthHttpError) throw err;
        console.warn(
          `[oauth] IPv4 POST to ${parsed.host} failed, retrying with default resolver:`,
          err,
        );
      }
    }
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body,
      signal: AbortSignal.timeout(15_000),
    });
    return this.parseJson<T>(res, url);
  }

  private httpsPostJson<T>(
    url: string,
    body: string,
    timeoutMs: number,
  ): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const req = https.request(
        url,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Accept: 'application/json',
            'Content-Length': Buffer.byteLength(body),
          },
          family: 4,
          timeout: timeoutMs,
        },
        (res) => {
          let data = '';
          res.setEncoding('utf8');
          res.on('data', (chunk: string) => {
            data += chunk;
          });
          res.on('end', () => {
            let parsed: unknown;
            try {
              parsed = data ? JSON.parse(data) : {};
            } catch {
              parsed = {};
            }
            const status = res.statusCode ?? 0;
            if (status < 200 || status >= 300) {
              const detail =
                (parsed as JsonObject)?.error_description ??
                (parsed as JsonObject)?.error ??
                res.statusMessage ??
                String(status);
              reject(
                new OAuthHttpError(
                  `OAuth request to ${new URL(url).host} failed: ${String(detail)}`,
                ),
              );
              return;
            }
            resolve(parsed as T);
          });
          res.on('error', reject);
        },
      );
      req.on('timeout', () => {
        req.destroy(new Error('OAuth request timed out'));
      });
      req.on('error', reject);
      req.write(body);
      req.end();
    });
  }

  private async getJson<T>(
    url: string,
    headers: Record<string, string> = {},
    timeoutMs = 15_000,
  ): Promise<T> {
    const parsed = new URL(url);
    let ipv4Available = false;
    try {
      await lookup(parsed.hostname, { family: 4 });
      ipv4Available = true;
    } catch {
      ipv4Available = false;
    }
    if (ipv4Available) {
      try {
        return await this.httpsJson<T>(url, headers, timeoutMs);
      } catch (err) {
        if (err instanceof OAuthHttpError) throw err;
        console.warn(
          `[oauth] IPv4 request to ${parsed.host} failed, retrying with default resolver:`,
          err,
        );
      }
    }
    const res = await fetch(url, {
      headers: { Accept: 'application/json', ...headers },
      signal: AbortSignal.timeout(timeoutMs),
    });
    return this.parseJson<T>(res, url);
  }

  private httpsJson<T>(
    url: string,
    headers: Record<string, string>,
    timeoutMs: number,
  ): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const req = https.request(
        url,
        {
          method: 'GET',
          headers: { Accept: 'application/json', ...headers },
          family: 4,
          timeout: timeoutMs,
        },
        (res) => {
          let data = '';
          res.setEncoding('utf8');
          res.on('data', (chunk: string) => {
            data += chunk;
          });
          res.on('end', () => {
            let body: unknown;
            try {
              body = data ? JSON.parse(data) : {};
            } catch {
              body = {};
            }
            const status = res.statusCode ?? 0;
            if (status < 200 || status >= 300) {
              const detail =
                (body as JsonObject)?.error_description ??
                (body as JsonObject)?.error ??
                res.statusMessage ??
                String(status);
              reject(
                new OAuthHttpError(
                  `OAuth request to ${new URL(url).host} failed: ${String(detail)}`,
                ),
              );
              return;
            }
            resolve(body as T);
          });
          res.on('error', reject);
        },
      );
      req.on('timeout', () => {
        req.destroy(new Error('OAuth request timed out'));
      });
      req.on('error', reject);
      req.end();
    });
  }

  private async parseJson<T>(res: Response, url: string): Promise<T> {
    const text = await res.text();
    let body: unknown;
    try {
      body = text ? JSON.parse(text) : {};
    } catch {
      body = {};
    }
    if (!res.ok) {
      const detail =
        (body as JsonObject)?.error_description ??
        (body as JsonObject)?.error ??
        res.statusText;
      throw new Error(
        `OAuth request to ${new URL(url).host} failed: ${String(detail)}`,
      );
    }
    return body as T;
  }

  private async downloadAvatar(
    url: string | null,
    headers: Record<string, string> = {},
    redirects = 3,
  ): Promise<string | null> {
    if (!url) return null;
    try {
      const image = await this.fetchBinary(url, headers, 10_000, redirects);
      if (!image) return null;
      const { buffer, contentType } = image;
      if (buffer.length === 0 || buffer.length > 1_048_576) return null;
      const mime = contentType.split(';')[0].trim().toLowerCase();
      if (!/^image\/(?:png|jpe?g|webp)$/.test(mime)) return null;
      return `data:${mime};base64,${buffer.toString('base64')}`;
    } catch (err) {
      console.warn(
        '[oauth] could not download avatar:',
        err instanceof Error ? err.message : err,
      );
      return null;
    }
  }

  private fetchBinary(
    url: string,
    headers: Record<string, string>,
    timeoutMs: number,
    redirects: number,
  ): Promise<{ buffer: Buffer; contentType: string } | null> {
    return new Promise((resolve, reject) => {
      const parsed = new URL(url);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        resolve(null);
        return;
      }
      const request = parsed.protocol === 'http:' ? http.request : https.request;
      const req = request(
        url,
        {
          method: 'GET',
          headers: {
            Accept: 'image/*',
            'User-Agent': 'piwork/1.0',
            ...headers,
          },
          family: 4,
          timeout: timeoutMs,
        },
        (res) => {
          const status = res.statusCode ?? 0;
          if (
            status >= 300 &&
            status < 400 &&
            res.headers.location &&
            redirects > 0
          ) {
            res.resume();
            const nextUrl = new URL(res.headers.location, url).toString();
            resolve(
              this.fetchBinary(nextUrl, headers, timeoutMs, redirects - 1),
            );
            return;
          }
          if (status < 200 || status >= 300) {
            res.resume();
            resolve(null);
            return;
          }
          const chunks: Buffer[] = [];
          let total = 0;
          res.on('data', (chunk: Buffer) => {
            total += chunk.length;
            if (total > 1_048_576) {
              res.destroy();
              resolve(null);
              return;
            }
            chunks.push(chunk);
          });
          res.on('end', () => {
            resolve({
              buffer: Buffer.concat(chunks),
              contentType: String(res.headers['content-type'] ?? ''),
            });
          });
          res.on('error', reject);
        },
      );
      req.on('timeout', () => {
        req.destroy(new Error('avatar request timed out'));
      });
      req.on('error', reject);
      req.end();
    });
  }

  private requireAccessToken(token: TokenResponse): string {
    if (!token.access_token) {
      throw new Error('OAuth response is missing access_token');
    }
    return token.access_token;
  }

  private decodeIdToken(idToken: string | undefined): JsonObject | null {
    if (!idToken) return null;
    const payloadPart = idToken.split('.')[1];
    if (!payloadPart) return null;
    try {
      return JSON.parse(
        Buffer.from(payloadPart, 'base64url').toString('utf8'),
      ) as JsonObject;
    } catch {
      return null;
    }
  }

  private microsoftClientId(
    accounts: ReturnType<SystemConfigService['accounts']>,
  ): string {
    return this.requiredField(accounts.microsoft.clientId, 'Windows Live Client ID');
  }

  private microsoftClientSecret(
    accounts: ReturnType<SystemConfigService['accounts']>,
  ): string {
    return this.requiredField(
      accounts.microsoft.clientSecret,
      'Windows Live Client Secret',
    );
  }

  private metaAppId(
    accounts: ReturnType<SystemConfigService['accounts']>,
  ): string {
    return this.requiredField(accounts.meta.appId, 'Meta App ID');
  }

  private metaAppSecret(
    accounts: ReturnType<SystemConfigService['accounts']>,
  ): string {
    return this.requiredField(accounts.meta.appSecret, 'Meta App Secret');
  }

  private requiredField(value: string, label: string): string {
    const trimmed = value.trim();
    if (!trimmed) throw new Error(`Missing OAuth configuration: ${label}`);
    return trimmed;
  }
}
