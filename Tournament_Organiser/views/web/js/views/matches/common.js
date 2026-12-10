import { fixtureKey, fixtureLabel, fixtureOrder } from '../../models/fixtures.js';
import { toLocalInput } from '../../models/local-time.js';
import { canManage } from '../../models/account.js';
import { fixtureRoute } from '../../controllers/navigation.js';
import { link } from '../components.js';

export function matchParticipants(match, codes = new Map()) {
  const participant = (player, label) => {
    if (player) return player;
    const source = /^(Winner|Loser) of (\S+)$/.exec(label);
    return source && codes.has(source[2]) ? `${source[1]} of ${codes.get(source[2])}` : label || 'Participant TBD';
  };
  return [participant(match.home, match.home_label), participant(match.away, match.away_label)];
}

export function matchName(match, codes) {
  return matchParticipants(match, codes).join(' vs ');
}

export function orderedFixtures(tournament, matches) {
  return fixtureOrder(matches, tournament.format === 'round_robin', toLocalInput);
}

export function fixtureCodes(fixtures) {
  return new Map(fixtures.filter(({ match }) => match.id).map(fixture => [fixture.match.id, fixtureLabel(fixture)]));
}

export function matchTimeText(match) {
  return toLocalInput(match.starts_at ?? '').replace('T', ' ') || '—';
}

export function scoreLink(id, match, origin, archived = false) {
  const label = archived || !canManage() || !match.home || !match.away ? 'View match' : match.scores ? 'Edit score' : 'Record score';
  const entry = link(label, 'scores', id);
  entry.href = fixtureRoute(fixtureKey(match), id, origin);
  entry.classList.add('btn-ghost');
  return entry;
}
