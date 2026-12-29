import assert from 'node:assert/strict';
import { mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  SANDBOX_BACKENDS,
  isSandboxBackend,
  sandboxSettingsEnvOverlay,
  sandboxSettingsPath,
  writeSandboxSettings,
  readSandboxSettings,
  clearSandboxSettingsCache,
} from '../src/agents/sandbox/settings.ts';

function fixture() {
  const runtimeDir = mkdtempSync(join(tmpdir(), 'piwork-sbx-settings-'));
  return { OTEAM_RUNTIME_DIR: runtimeDir };
}

test('isSandboxBackend accepts only bwrap', () => {
  assert.deepEqual([...SANDBOX_BACKENDS], ['bwrap']);
  assert.equal(isSandboxBackend('bwrap'), true);
  for (const bad of ['host', 'docker', 'vm', '', null, undefined, 1, {}]) {
    assert.equal(isSandboxBackend(bad), false);
  }
});

test('sandboxSettingsPath honors OTEAM_RUNTIME_DIR and PIWORK_HOME', () => {
  const env = fixture();
  assert.equal(
    sandboxSettingsPath(env),
    join(env.OTEAM_RUNTIME_DIR, 'sandbox-settings.json'),
  );
  assert.equal(
    sandboxSettingsPath({ PIWORK_HOME: '/tmp/oteam-home' }),
    join('/tmp/oteam-home', '.runtime', 'sandbox-settings.json'),
  );
});

test('overlay always forces bwrap + required', () => {
  const env = fixture();
  assert.deepEqual(sandboxSettingsEnvOverlay(env), {
    OTEAM_SANDBOX_BACKEND: 'bwrap',
    OTEAM_SANDBOX: 'required',
  });
});

test('write then read round-trips bwrap and file is 0600', () => {
  const env = fixture();
  writeSandboxSettings(env, { backend: 'bwrap' });
  const path = sandboxSettingsPath(env);
  assert.equal(statSync(path).mode & 0o777, 0o600);
  clearSandboxSettingsCache();
  assert.deepEqual(readSandboxSettings(env), { backend: 'bwrap' });
});
