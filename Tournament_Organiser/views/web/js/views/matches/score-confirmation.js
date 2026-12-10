import { fixtureRoute } from '../../controllers/navigation.js';
import { fixtureKey, fixtureLabel } from '../../models/fixtures.js';
import { dependentGames } from '../../models/score-impact.js';
import { actions, button, element, link } from '../components.js';
import { matchName } from './common.js';

export function confirmClearScore(tournament, ordered, match, origin, onConfirm) {
  const dialog = element('dialog', '', {
    class: 'seed-confirmation', 'aria-labelledby': 'clear-score-title',
  });
  const isCircular = tournament.format === 'round_robin';
  const affected = new Set(dependentGames(ordered.map(entry => entry.match), match));
  const next = ordered.filter(entry => affected.has(entry.match));
  const blocked = next.some(({ match: game }) => game.scores);
  const heading = blocked ? 'Clear affected scores first' : 'Clear this score?';
  const summary = `${matchName(match)} · ${match.scores.join(' – ')}`;
  dialog.append(element('h2', heading, { id: 'clear-score-title' }), element('p', summary));
  dialog.append(element('p', blocked ? 'Open the scored matches below and clear their results first.'
    : isCircular ? 'The standings will be recalculated.'
      : tournament.format === 'match_series' ? 'This match will return to awaiting score.'
        : 'Advancement and tournament results will be recalculated.'));
  if (next.length) {
    dialog.append(element('h3', 'Affected matches'));
    const list = element('ul');
    for (const entry of next) {
      const label = `${fixtureLabel(entry)} · ${entry.match.round}`;
      const row = element('li');
      if (entry.match.scores) {
        const later = link(`${label} · Edit score`, 'scores', tournament.id);
        later.href = fixtureRoute(fixtureKey(entry.match), tournament.id, origin);
        later.addEventListener('click', () => dialog.close());
        row.append(later);
      } else {
        row.textContent = label;
      }
      list.append(row);
    }
    dialog.append(list);
  }
  const cancel = button(blocked ? 'Close' : 'Cancel', () => dialog.close());
  actions(dialog, cancel, ...(blocked ? [] : [button('Clear score', () => {
    dialog.close();
    onConfirm();
  }, '')]));
  const closeOnLeave = () => dialog.close();
  dialog.addEventListener('close', () => {
    dialog.remove();
    window.removeEventListener('hashchange', closeOnLeave);
  }, { once: true });
  window.addEventListener('hashchange', closeOnLeave);
  document.body.append(dialog);
  dialog.showModal();
  cancel.focus();
}
