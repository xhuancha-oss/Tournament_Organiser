import { config } from '../config.js';
import { loadProfile } from '../models/account.js';
import { applySettings } from '../views/account-theme.js';

export async function refreshAccount() {
  const profile = await loadProfile();
  if (config.mode === 'api') {
    applySettings(profile.settings);
    document.querySelector('.sidebar-foot .who strong').textContent = profile.account?.username ?? 'Organiser';
  }
  return profile;
}

export const accountReady = refreshAccount().then(() => null, error => error);
