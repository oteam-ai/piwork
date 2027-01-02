import type {
  AdminConfig,
  Agent,
  AuthBindingsResponse,
  AuthProvidersResponse,
  AuthResponse,
  CaptchaResponse,
  Conversation,
  EmailCodeResponse,
  Message,
  ModelDefinition,
  ModelProviderConfig,
  OAuthAccountsConfig,
  OAuthProviderId,
  Skill,
  SkillSummary,
  SkillVisibility,
  SmtpConfig,
  User,
  Workspace,
  WorkspaceDirListing,
  WorkspaceFile,
} from '@oteam/shared';
import { getToken } from './auth';
import { browserApiBase } from './api-base';

const BASE = process.env.NEXT_PUBLIC_API_URL || browserApiBase();

function acceptLanguage(): string {
  if (typeof window === 'undefined') return 'en';
  return window.localStorage.getItem('oteam_locale') === 'en' ? 'en' : 'zh-CN';
}

/** Form preview parsed server-side from an uploaded .zip skill package. */
export interface SkillPackagePreview {
  name: string;
  slug: string;
  description: string;
  instructions: string;
  files: { relPath: string; bytes: number }[];
}

async function request<T>(
  path: string,
  init: RequestInit = {},
  networkRetries = 0,
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    ...(init.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    'Accept-Language': acceptLanguage(),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...((init.headers as Record<string, string> | undefined) ?? {}),
  };

  let res: Response | undefined;
  for (let attempt = 0; ; attempt += 1) {
    try {
      res = await fetch(`${BASE}/api${path}`, {
        ...init,
        headers,
        credentials: 'include',
      });
      break;
    } catch (err) {
      // Browsers surface dropped/reset connections as a TypeError
      // ("NetworkError when attempting to fetch resource" in Firefox).
      // Long MCP stdio tests are the most likely to be cut mid-flight.
      if (attempt < networkRetries && err instanceof TypeError) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        continue;
      }
      throw err;
    }
  }

  if (!res) throw new Error('request failed (no response)');

  if (res.status === 204) {
    return undefined as T;
  }

  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(body.message ?? `request failed (${res.status})`);
  }

  const body = await res.text();
  return (body ? JSON.parse(body) : undefined) as T;
}

export const api = {
  login: (identifier: string, password: string) =>
    request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    }),
  register: (data: {
    username?: string;
    email: string;
    password: string;
    name?: string;
  }) =>
    request<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  authProviders: () => request<AuthProvidersResponse>('/auth/providers'),
  authBindings: () => request<AuthBindingsResponse>('/auth/bindings'),
  unbindAccount: (provider: OAuthProviderId) =>
    request<AuthBindingsResponse>(
      `/auth/bindings/${encodeURIComponent(provider)}`,
      { method: 'DELETE' },
    ),
  captcha: () => request<CaptchaResponse>('/auth/captcha'),
  sendEmailCode: (
    email: string,
    purpose: 'login' | 'register' | 'reset' = 'login',
    captcha?: { captchaId: string; captchaAnswer: string },
  ) =>
    request<EmailCodeResponse>('/auth/email-code/send', {
      method: 'POST',
      body: JSON.stringify({ email, purpose, ...captcha }),
    }),
  loginWithEmailCode: (email: string, code: string, name?: string) =>
    request<AuthResponse>('/auth/email-code/login', {
      method: 'POST',
      body: JSON.stringify({ email, code, ...(name ? { name } : {}) }),
    }),
  resetPassword: (email: string, code: string, password: string) =>
    request<{ ok: true }>('/auth/password/reset', {
      method: 'POST',
      body: JSON.stringify({ email, code, password }),
    }),
  oauthStartUrl: (provider: OAuthProviderId) =>
    `${BASE}/api/auth/oauth/${encodeURIComponent(provider)}/start`,
  me: () => request<{ user: User }>('/auth/me'),
  updateProfile: (data: {
    name?: string;
    email?: string;
    password?: string;
    avatar?: string;
  }) =>
    request<{ user: User }>('/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  logout: () => request<void>('/auth/logout', { method: 'POST' }),
  adminConfig: () => request<AdminConfig>('/admin/config'),
  updateSmtpConfig: (smtp: SmtpConfig) =>
    request<{ smtp: SmtpConfig }>('/admin/config/smtp', {
      method: 'PUT',
      body: JSON.stringify(smtp),
    }),
  testSmtpConfig: () =>
    request<{ sent: boolean }>('/admin/config/smtp/test', {
      method: 'POST',
    }),
  updateAccountConfig: (accounts: OAuthAccountsConfig) =>
    request<{ accounts: OAuthAccountsConfig }>('/admin/config/accounts', {
      method: 'PUT',
      body: JSON.stringify(accounts),
    }),
  users: () => request<User[]>('/users'),
  updateUserAdmin: (id: string, isAdmin: boolean) =>
    request<User>(`/users/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ isAdmin }),
    }),
  fetchProviderModels: (baseUrl: string, apiKey: string) =>
    request<{ models: string[] }>('/model-providers/models', {
      method: 'POST',
      body: JSON.stringify({ baseUrl, apiKey }),
    }),
  resolveApproval: (approvalId: string, approved: boolean) =>
    request<{ ok: boolean }>(
      `/chat/approvals/${encodeURIComponent(approvalId)}`,
      { method: 'POST', body: JSON.stringify({ approved }) },
    ),
  modelProviders: () => request<ModelProviderConfig[]>('/model-providers'),
  sandboxSettings: () => request<{ backend: 'host' | 'bwrap' | 'docker' }>('/sandbox-settings'),
  updateSandboxSettings: (backend: 'host' | 'bwrap' | 'docker') =>
    request<{ backend: 'host' | 'bwrap' | 'docker' }>('/sandbox-settings', {
      method: 'PUT',
      body: JSON.stringify({ backend }),
    }),
  updateModelProvider: (
    key: string,
    data: {
      name?: string;
      custom?: boolean;
      protocol?: string;
      verified?: boolean;
      baseUrl?: string;
      apiKey?: string;
      model?: string;
      models?: ModelDefinition[];
      enabled?: boolean;
    },
  ) =>
    request<ModelProviderConfig>(
      `/model-providers/${encodeURIComponent(key)}`,
      { method: 'PATCH', body: JSON.stringify(data) },
    ),
  deleteModelProvider: (key: string) =>
    request<void>(`/model-providers/${encodeURIComponent(key)}`, {
      method: 'DELETE',
    }),
  agents: () => request<Agent[]>('/agents'),
  createConversation: (data: {
    agentId?: string;
    title?: string;
    workspaceId?: string;
  }) =>
    request<Conversation>('/conversations', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  conversations: (options?: {
    archived?: 'hidden' | 'all' | 'only';
    sort?: 'updated' | 'manual';
    q?: string;
  }) => {
    const params = new URLSearchParams();
    if (options?.archived !== undefined) params.set('archived', options.archived);
    if (options?.sort !== undefined) params.set('sort', options.sort);
    if (options?.q !== undefined && options.q !== '') params.set('q', options.q);
    const query = params.toString();
    return request<Conversation[]>(`/conversations${query === '' ? '' : `?${query}`}`);
  },
  workspaces: () => request<Workspace[]>('/workspaces'),
  homeDir: (path: string) =>
    request<WorkspaceDirListing>(`/home/list?path=${encodeURIComponent(path)}`),
  workspaceDir: (workspaceId: string, path: string) =>
    request<WorkspaceDirListing>(
      `/workspaces/${encodeURIComponent(workspaceId)}/list?path=${encodeURIComponent(path)}`,
    ),
  createWorkspace: (name: string) =>
    request<Workspace>('/workspaces', {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),
  renameWorkspace: (id: string, name: string) =>
    request<Workspace>(`/workspaces/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    }),
  deleteWorkspace: (id: string) =>
    request<{ ok: boolean }>(`/workspaces/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  uploadWorkspaceFile: (workspaceId: string, file: File): Promise<WorkspaceFile> => {
    const token = getToken();
    const form = new FormData();
    form.append('file', file, file.name);
    return fetch(
      `${BASE}/api/workspaces/${encodeURIComponent(workspaceId)}/files`,
      {
        method: 'POST',
        body: form,
        credentials: 'include',
        headers: {
          'Accept-Language': acceptLanguage(),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      },
    ).then(async (res) => {
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(body.message ?? `upload failed (${res.status})`);
      }
      return (await res.json()) as WorkspaceFile;
    });
  },
  reorderConversations: (ids: string[]) =>
    request<{ ok: boolean }>('/conversations/reorder', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    }),
  conversation: (id: string) =>
    request<Conversation & { messages: Message[] }>(`/conversations/${id}`),
  updateConversation: (
    id: string,
    data: { title?: string; pinned?: boolean; archived?: boolean; workspaceId?: string | null },
  ) =>
    request<Conversation>(`/conversations/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  forkConversation: (id: string) =>
    request<Conversation & { messages: Message[] }>(
      `/conversations/${encodeURIComponent(id)}/fork`,
      { method: 'POST' },
    ),
  skills: (scope: 'all' | 'mine' | 'shared' = 'all') =>
    request<SkillSummary[]>(`/skills?scope=${scope}`),
  skill: (id: string) => request<Skill>(`/skills/${encodeURIComponent(id)}`),
  createSkill: (data: {
    name: string;
    slug: string;
    description: string;
    instructions: string;
    tags: string[];
    visibility: SkillVisibility;
  }) =>
    request<Skill>('/skills', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  createSkillWithPackage: (
    data: {
      name: string;
      slug: string;
      description: string;
      instructions: string;
      tags: string[];
      visibility: SkillVisibility;
    },
    file: File,
  ) => {
    const form = new FormData();
    form.append('file', file);
    form.append('name', data.name);
    form.append('slug', data.slug);
    form.append('description', data.description);
    form.append('instructions', data.instructions);
    form.append('tags', JSON.stringify(data.tags));
    form.append('visibility', data.visibility);
    return request<Skill>('/skills/package', { method: 'POST', body: form });
  },
  parseSkillPackage: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<SkillPackagePreview>('/skills/package/parse', {
      method: 'POST',
      body: form,
    });
  },
  updateSkill: (
    id: string,
    data: {
      name?: string;
      description?: string;
      instructions?: string;
      tags?: string[];
      visibility?: SkillVisibility;
    },
  ) =>
    request<Skill>(`/skills/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  deleteSkill: (id: string) =>
    request<{ ok: boolean }>(`/skills/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
};
