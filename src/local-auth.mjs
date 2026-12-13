import { createClient } from '@supabase/supabase-js';
import { createInventoryService } from './inventory.mjs';
import { createWorkflowService } from './workflows.mjs';
import { createAuthService } from './auth.mjs';

export function createLocalAuth(url, key) {
  const endpoint = new URL(url);
  if (endpoint.protocol !== 'http:' || endpoint.hostname !== '127.0.0.1' ||
      !endpoint.port || endpoint.href !== endpoint.origin + '/' ||
      !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
    throw new Error('Invalid local authentication settings.');
  }
  const storage = window.sessionStorage;
  const tabKey = 'cableflow-local-auth-tab';
  let tabId = storage.getItem(tabKey);
  if (!tabId) {
    tabId = crypto.randomUUID();
    storage.setItem(tabKey, tabId);
  }
  const storageKey = 'cableflow-local-auth:' + endpoint.origin + ':' + tabId;
  const client = createClient(endpoint.origin, key, {
    auth: {
      storage, storageKey, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false,
    },
    global: {
      fetch(input, options) {
        const requestUrl = new URL(input instanceof Request ? input.url : String(input));
        if (requestUrl.origin !== endpoint.origin) throw new Error('Invalid local Auth request.');
        return fetch(input, { ...options, redirect: 'error' });
      },
    },
  });
  const auth = createAuthService(client);
  return {
    auth: {
      ...auth,
      async signOut() {
        try {
          await auth.signOut();
        } finally {
          storage.removeItem(storageKey);
        }
      },
    },
    inventory: createInventoryService(client),
    workflow: createWorkflowService(client),
    onSessionLost(callback) {
      client.auth.onAuthStateChange(event => {
        if (event === 'SIGNED_OUT') queueMicrotask(callback);
      });
    },
  };
}
