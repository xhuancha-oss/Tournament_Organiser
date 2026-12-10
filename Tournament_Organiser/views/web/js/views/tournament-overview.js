import { fixtureKey, fixtureLabel } from '../models/fixtures.js';
import { fixtureRoute } from '../controllers/navigation.js';
import { canManage } from '../models/account.js';
import { TOURNAMENT_STATUSES } from '../models/tournament-model.js';
import { actions, content, element, link } from './components.js';
import { matchName, matchTimeText, orderedFixtures } from './matches/common.js';

export function tournamentOverview(tournament, workspace) {
  const matches = workspace.bracket?.games ?? workspace.matches;
  const ready = orderedFixtures(tournament, matches).filter(({ match }) => match.home && match.away && !match.scores);
  const scheduled = ready.filter(({ match }) => match.starts_at)
    .sort((a, b) => Date.parse(a.match.starts_at) - Date.parse(b.match.starts_at))[0];
  content.append(element('p', TOURNAMENT_STATUSES[tournament.status] ?? tournament.status, { class: 'pill' }),
    element('p', `${tournament.completed_matches ?? 0} of ${tournament.total_matches ?? matches.length} matches finished · ${ready.length} ready to score`));
  if (tournament.description) content.append(element('p', tournament.description));
  content.append(element('h2', 'Next scheduled match'));
  if (scheduled) {
    const detail = link(fixtureLabel(scheduled), 'scores', tournament.id);
    detail.href = fixtureRoute(fixtureKey(scheduled.match), tournament.id, 'bracket');
    detail.classList.add('btn-ghost');
    content.append(element('p', `${matchName(scheduled.match)} · ${matchTimeText(scheduled.match)}`));
    actions(content, detail);
  } else {
    content.append(element('p', 'No upcoming match has a scheduled time.'));
  }
  const primary = tournament.status === 'completed' ? link('View results', 'results', tournament.id)
    : !matches.length && (canManage() && !tournament.archived) ? link('Set up participants', 'players', tournament.id)
      : link('View matches', 'bracket', tournament.id);
  const links = [primary];
  if ((canManage() && !tournament.archived)) links.push(link('Edit details', 'edit', tournament.id), link('Score queue', 'scores', tournament.id));
  actions(content, ...links, link('Back to tournaments', 'tournaments'));
}
