import { loadEnv } from 'vite';
import { createSupabaseClient } from '../src/supabase.mjs';

try {
 const env = loadEnv('development', process.cwd(), 'VITE_SUPABASE_');
 const client = createSupabaseClient(env);
 if (!client) {
  console.error('Supabase client not initialized. Configure both values in .env.local.');
  process.exitCode = 1;
 } else {
  console.log('Supabase client initialized.');
  // Supabase Auth health is a GET endpoint and does not query application tables.
  const health = new URL('/auth/v1/health', env.VITE_SUPABASE_URL.trim());
  const response = await fetch(health, {
   headers: { apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY.trim() },
   redirect: 'error',
   signal: AbortSignal.timeout(10000),
  });
  console.log(`Supabase Auth health: HTTP ${response.status}.`);
  if (!response.ok) process.exitCode = 1;
 }
} catch {
 console.error('Supabase check failed. Verify the project URL, publishable key and network access.');
 process.exitCode = 1;
}
