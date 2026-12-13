import { createClient } from '@supabase/supabase-js';
import { createAuthService } from './auth.mjs';

export function createSupabaseClient(env, fetchImpl = globalThis.fetch) {
 const url = env.VITE_SUPABASE_URL?.trim();
 const key = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
 if (!url || !key) return null;

 const project = new URL(url);
 if (project.protocol !== 'https:' || !/^[a-z0-9]+\.supabase\.co$/.test(project.host) ||
     project.href !== project.origin + '/' || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
  throw new Error('Provide a Supabase project URL and a publishable key.');
 }

 return createClient(project.origin, key, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  global: { fetch: fetchImpl },
 });
}

export const supabase = import.meta.env ? createSupabaseClient(import.meta.env) : null;

export const auth = supabase ? createAuthService(supabase) : null;
