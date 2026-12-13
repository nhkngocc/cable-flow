import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAuthService } from '../src/auth.mjs';
import { createSupabaseClient } from '../src/supabase.mjs';

const memberId = '00000000-0000-0000-0000-000000000510';
const email = 'synthetic@example.invalid';
const password = 'synthetic test password only';
const token = 'synthetic-access-token';
const baseUrl = 'https://synthetic.supabase.co';

function setup({ role = 'staff', enabled = true, rejectCredentials = false } = {}) {
  const calls = [];
  const user = { id: memberId, email, user_metadata: { role: 'admin' }, app_metadata: {} };
  const client = createSupabaseClient({
    VITE_SUPABASE_URL: baseUrl, VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_synthetic',
  }, async (input, init) => {
    const url = new URL(input);
    const headers = new Headers(init?.headers);
    assert.equal(url.origin, baseUrl);
    calls.push(url.pathname);
    const json = (result, status = 200) => new Response(JSON.stringify(result), {
      status,
      headers: { 'content-type': 'application/json' },
    });
    if (url.pathname === '/auth/v1/token') {
      assert.equal(url.searchParams.get('grant_type'), 'password');
      assert.deepEqual(JSON.parse(init.body), { email, password, gotrue_meta_security: {} });
      if (rejectCredentials) return json({ code: 'invalid_credentials', msg: 'bad password' }, 400);
      return json({ access_token: token, refresh_token: 'synthetic-refresh-token',
        expires_in: 3600, token_type: 'bearer', user });
    }
    assert.equal(headers.get('authorization'), 'Bearer ' + token);
    if (url.pathname === '/auth/v1/user') return json(user);
    if (url.pathname === '/rest/v1/profiles') {
      assert.equal(url.searchParams.get('id'), 'eq.' + memberId);
      return json(enabled ? [{
        id: memberId, display_name: 'Synthetic member', role, active: true,
      }] : []);
    }
    if (url.pathname === '/auth/v1/logout') {
      assert.equal(url.searchParams.get('scope'), 'local');
      return new Response(null, { status: 204 });
    }
    assert.fail('Unexpected request to synthetic transport: ' + url.pathname);
  });
  return { auth: createAuthService(client), calls };
}

test('SDK sign-in, verification and sign-out use the DB role and hide tokens', async () => {
  const { auth, calls } = setup();
  const member = { id: memberId, email, displayName: 'Synthetic member', role: 'staff' };
  assert.equal(await auth.currentMember(), null);
  assert.deepEqual(await auth.signIn(' ' + email, password), member);
  assert.deepEqual(await auth.currentMember(), member);
  await auth.signOut();
  assert.equal(await auth.currentMember(), null);
  assert.deepEqual(calls, ['/auth/v1/token', '/rest/v1/profiles', '/auth/v1/user',
    '/rest/v1/profiles', '/auth/v1/logout']);
});

test('SDK sign-in accepts Admin from active profile and denies absent/inactive profile', async () => {
  const admin = setup({ role: 'admin' });
  assert.equal((await admin.auth.signIn(email, password)).role, 'admin');
  await admin.auth.signOut();
  const blocked = setup({ enabled: false });
  await assert.rejects(blocked.auth.signIn(email, password), { code: 'profile_required' });
  assert.equal(await blocked.auth.currentMember(), null);
});

test('invalid credentials do not fetch a profile', async () => {
  const { auth, calls } = setup({ rejectCredentials: true });
  await assert.rejects(auth.signIn(email, password), { code: 'sign_in_failed' });
  assert.deepEqual(calls, ['/auth/v1/token']);
});
