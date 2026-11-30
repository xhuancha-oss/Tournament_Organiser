import { config } from '../config.js';

export const browserDraftKey = 'tos.create-tournament.draft.v1';
export const sidebarColors = { navy: 'Navy', slate: 'Slate', plum: 'Plum', forest: 'Forest' };
const defaults = { sidebar_color: 'navy', night_mode: false };
export let profile = { account: null, settings: defaults, draft: null };

export async function accountRequest(path = '', method = 'GET', data) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);
  try {
    const response = await fetch(`/api/account${path}`, {
      method,
      credentials: 'same-origin',
      signal: controller.signal,
      headers: { Accept: 'application/json', ...(data && { 'Content-Type': 'application/json' }) },
      body: data ? JSON.stringify(data) : undefined,
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) {
      const error = new Error(result?.message || 'The account request failed.');
      error.status = response.status;
      error.fieldErrors = result?.errors ?? {};
      throw error;
    }
    if (!result || typeof result !== 'object') throw new Error('The server returned an unreadable response. Try again.');
    return result;
  } catch (error) {
    if (controller.signal.aborted) throw new Error('The server took too long to respond. Try again.');
    if (error instanceof TypeError) throw new Error('Could not reach the server. Check that it is running, then try again.');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export async function loadProfile() {
  if (config.mode === 'local') return profile;
  profile = await accountRequest();
  return profile;
}

export function browserDraft() {
  try { return JSON.parse(localStorage.getItem(browserDraftKey) || 'null'); }
  catch { return null; }
}

export async function importBrowserDraft(draft) {
  await accountRequest('/draft', 'PUT', { draft, account_id: profile.account.id });
  profile.draft = draft;
  try { localStorage.removeItem(browserDraftKey); } catch {}
}

export function canManage() {
  return config.mode === 'local' || Boolean(profile.account);
}
