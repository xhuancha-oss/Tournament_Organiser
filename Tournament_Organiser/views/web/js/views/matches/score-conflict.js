import { fixtureKey } from '../../models/fixtures.js';
import { loadWorkspace } from '../../models/workspace-service.js';
import { actions, button, element } from '../components.js';

const describeScore = scores => scores ? scores.join(' – ') : 'Awaiting score';

export function reviewScoreConflict(tournamentId, match, attempted, retry) {
  return button('Compare with saved score', async event => {
    const compare = event.currentTarget;
    const panel = compare.parentElement;
    compare.disabled = true;
    panel.querySelector('.score-comparison')?.remove();
    const comparison = element('div', '', { class: 'score-comparison', 'aria-live': 'polite' });
    panel.append(comparison);
    try {
      const latest = await loadWorkspace(tournamentId);
      if (!comparison.isConnected) return;
      const current = (latest.bracket?.games ?? latest.matches).find(game => fixtureKey(game) === fixtureKey(match));
      comparison.append(element('p', `Your change · ${attempted ? describeScore(attempted) : 'Clear score'}`));
      if (!current || current.home !== match.home || current.away !== match.away) {
        comparison.append(element('p', 'The match or its participants changed. Open it again before recording a score.'));
        return;
      }
      comparison.append(element('p', `Saved score · ${describeScore(current.scores)}`));
      const alreadySaved = JSON.stringify(attempted) === JSON.stringify(current.scores);
      if (alreadySaved) {
        comparison.append(element('p', 'The saved score already matches your change.'));
      } else {
        actions(comparison, button(attempted ? 'Apply my score' : 'Clear the saved score',
          () => retry(latest, current), ''));
      }
    } catch (error) {
      comparison.append(element('p', error.message));
    } finally {
      compare.disabled = false;
    }
  });
}
