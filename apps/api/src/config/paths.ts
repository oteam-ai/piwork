import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const DATABASE_FILENAME = 'piwork.db';

/**
 * Data home directory. Override with PIWORK_HOME; defaults to ~/.piwork
 * (on Windows: %USERPROFILE%\.piwork) via os.homedir().
 */
export function resolvePiworkHome(): string {
  const home = process.env.PIWORK_HOME ?? join(homedir(), '.piwork');
  process.env.PIWORK_HOME = home;
  return home;
}

/** The resolved data home (`PIWORK_HOME`, default ~/.piwork). */
export function getPiworkHome(): string {
  return resolvePiworkHome();
}

/** Per-user home directory: `$PIWORK_HOME/<userId>`. */
export function getUserHome(userId: string): string {
  return join(getPiworkHome(), userId);
}

/**
 * Per-user skill store root: `$OTEAM_USER_HOME/.skills`, the user home being
 * `$PIWORK_HOME/<userId>`. Each skill owns `<root>/<slug>/` holding SKILL.md
 * plus the installed package files.
 */
export function getSkillsHome(userId: string): string {
  return join(getUserHome(userId), '.skills');
}

/** Legacy skill root (`$PIWORK_HOME/skills`), read only by the startup migration. */
export function getLegacySkillsHome(): string {
  return join(getPiworkHome(), 'skills');
}

/**
 * Private runtime state (models.json with provider keys, Pi agent dir, sandbox
 * assets). Never mounted into agent sandboxes. Override with OTEAM_RUNTIME_DIR.
 */
export function getRuntimeDir(): string {
  return process.env.OTEAM_RUNTIME_DIR ?? join(getPiworkHome(), '.runtime');
}

export function getModelsRuntimeDir(): string {
  return join(getRuntimeDir(), 'models');
}

export function getPiAgentDir(): string {
  return join(getRuntimeDir(), 'pi-agent');
}

export function getSandboxRuntimeDir(): string {
  return join(getRuntimeDir(), 'sandbox');
}

/**
 * Prisma reads DATABASE_URL when the client is constructed, i.e. before the
 * Nest container wires providers. Default it to $PIWORK_HOME/piwork.db early
 * in bootstrap; an explicitly provided DATABASE_URL wins (Prisma CLI use).
 */
export function ensureDatabaseUrl(): string {
  const home = resolvePiworkHome();
  mkdirSync(home, { recursive: true });
  const url =
    process.env.DATABASE_URL ??
    `file:${join(home, DATABASE_FILENAME).replace(/\\/g, '/')}`;
  process.env.DATABASE_URL = url;
  return url;
}
