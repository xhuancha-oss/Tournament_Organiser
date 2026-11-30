import { profile } from '../models/account.js';
import { saveWorkspace } from '../models/workspace-service.js';
import { $, actions, button, content, message, signInLink } from '../views/components.js';
import { address } from './navigation.js';

export function workspaceSaver(tournament, workspace, { isCurrent, navigate, reload }) {
  let saving = false;
  return async function save(updates, notice, { nextView = '', returnTo, focusMatch, playerCount, errorAnchor, onSaved } = {}) {
    if (saving) return;
    saving = true;
    const buttons = [...content.querySelectorAll('button:not(:disabled)')];
    buttons.forEach(node => { node.disabled = true; });
    message('workspace-error', '');
    message('workspace-notice', 'Saving…');
    try {
      const saved = await saveWorkspace(tournament.id, { ...workspace, ...updates }, playerCount, profile.account?.id);
      if (!isCurrent()) return;
      if (returnTo || nextView) {
        navigate(returnTo || address(nextView, tournament.id), notice, focusMatch);
      } else if (onSaved) {
        Object.assign(workspace, saved);
        buttons.forEach(node => { node.disabled = false; });
        saving = false;
        message('workspace-notice', '');
        onSaved();
      } else {
        await reload(notice);
      }
    } catch (error) {
      if (isCurrent()) {
        message('workspace-notice', '');
        message('workspace-error', error.message);
        if (errorAnchor) {
          errorAnchor.prepend($('workspace-error'));
          $('workspace-error').scrollIntoView({ block: 'nearest' });
        }
        if (error.status === 401) {
          actions(content, signInLink());
        } else if (error.status === 409 || error.status === 408) {
          actions(content, button('Reload tournament', () => reload()));
        } else {
          buttons.forEach(node => { node.disabled = false; });
          saving = false;
        }
      }
    }
  };
}
