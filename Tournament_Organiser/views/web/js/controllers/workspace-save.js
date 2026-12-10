import { profile } from '../models/account.js';
import { saveWorkspace } from '../models/workspace-service.js';
import { $, actions, button, content, message, signInLink } from '../views/components.js';
import { address } from './navigation.js';

export function workspaceSaver(tournament, workspace, { isCurrent, navigate, reload }) {
  let saving = false;
  let recovery;
  return async function save(updates, notice, options = {}) {
    if (saving) return;
    const { nextView, returnTo, focusMatch, playerCount, errorAnchor, onSaved, onConflict, base = workspace } = options;
    saving = true;
    recovery?.remove();
    const controls = [...content.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)')];
    controls.forEach(node => { node.disabled = true; });
    function releaseControls() {
      for (const control of controls.splice(0)) control.disabled = false;
    }
    message('workspace-error', '');
    message('workspace-notice', 'Saving…');
    try {
      const saved = await saveWorkspace(tournament.id, { ...base, ...updates }, playerCount, profile.account?.id);
      if (!isCurrent()) return;
      Object.assign(workspace, saved);
      if (returnTo || nextView) {
        navigate(returnTo || address(nextView, tournament.id), notice, focusMatch);
      } else if (onSaved) {
        message('workspace-notice', '');
        releaseControls();
        onSaved();
      } else {
        await reload(notice);
      }
    } catch (error) {
      if (!isCurrent()) return;
      message('workspace-notice', '');
      message('workspace-error', error.message);
      const errorNode = $('workspace-error');
      if (errorAnchor) {
        errorAnchor.prepend(errorNode);
        errorNode.scrollIntoView({ block: 'nearest' });
      }
      const review = error.status === 401 ? signInLink()
        : [0, 408, 409].includes(error.status)
          ? onConflict?.() ?? button('Reload tournament', () => {
            if (window.confirm('Reload the latest saved version? Unsaved changes on this page will be lost.')) reload();
          })
          : null;
      if (review) {
        actions(errorAnchor || content, review);
        recovery = review.parentElement;
      }
    } finally {
      saving = false;
      releaseControls();
    }
  };
}
