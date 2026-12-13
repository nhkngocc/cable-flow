import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const modulePath = process.argv[2];
if (!modulePath) {
  console.error('Usage: node scripts/test-local-postgres.mjs /path/to/pglite/dist/index.js');
  process.exit(2);
}

const { PGlite } = await import(pathToFileURL(resolve(modulePath)).href);
// No connection string, port, or existing filesystem database is used.
const db = new PGlite();
try {
  const { rows } = await db.query('select version()');
  console.log(rows[0].version);
  // Minimal Supabase Auth SQL contract. Token issuance and verification are outside this harness.
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
    \$\$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid \$\$;
    grant usage on schema auth to anon, authenticated;
  `);
  for (const file of [
    'supabase/migrations/20261210000100_cableflow_schema.sql',
    'supabase/migrations/20261210000200_phase5_workflows.sql',
    'supabase/tests/cf005_core.sql',
    'supabase/tests/cf_phase4_auth_rls.sql',
    'supabase/migrations/20261210000300_phase7_workflow_guards.sql',
  ]) {
    await db.exec(await readFile(new URL('../' + file, import.meta.url), 'utf8'));
    console.log('PASS ' + file);
  }
} finally {
  await db.close();
}
