import { createLocalAuth } from './local-auth.mjs';

const mode = import.meta.env.VITE_CABLEFLOW_AUTH_MODE;
if (!mode || mode === 'demo') {
  globalThis.startCableFlow({ mode: 'demo' });
} else {
  let service;
  try {
    if (mode === 'local') {
      service = createLocalAuth(import.meta.env.VITE_CABLEFLOW_LOCAL_URL,
        import.meta.env.VITE_CABLEFLOW_LOCAL_PUBLISHABLE_KEY);
    }
  } catch {
    // Keep the login form visible but disabled when local Auth is misconfigured.
  }
  globalThis.startCableFlow({ mode: 'local', service });
}
