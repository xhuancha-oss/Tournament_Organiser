import { browserDraft, importBrowserDraft, profile } from '../models/account.js';
import { actions, button, element } from './components.js';

export function offerBrowserDraft(editor, restore) {
  const draft = profile.account && browserDraft();
  if (!draft) return;
  const panel = element('section', '', { id: 'creation-draft-choice', class: 'access-prompt' });
  const existing = profile.draft;
  panel.append(element('p', existing
    ? 'You have an account draft and a browser draft. Continuing the browser draft replaces the account draft.'
    : 'You have an unfinished tournament in this browser.'));
  const message = element('p', '', { role: 'alert' });
  const useBrowser = button('Continue browser draft', async () => {
    useBrowser.disabled = useAccount.disabled = true;
    message.textContent = '';
    try {
      await importBrowserDraft(draft);
      panel.remove();
      restore(profile.draft);
    } catch (error) {
      message.textContent = error.message;
      useBrowser.disabled = useAccount.disabled = false;
    }
  }, '');
  const useAccount = button(existing ? 'Continue account draft' : 'Dismiss', () => panel.remove());
  actions(panel, useBrowser, useAccount);
  panel.append(message);
  editor.before(panel);
}
