import { canManage } from '../models/account.js';
import { fixtureLabel } from '../models/fixtures.js';
import { eliminationPlacements, standingsFor, STANDINGS_RULES } from '../models/results.js';
import { actions, button, content, element, link, table } from './components.js';
import { matchName, matchTimeText, orderedFixtures } from './matches/common.js';

export function results(tournament, workspace, readOnly = false) {
  const matches = workspace.bracket?.games ?? workspace.matches;
  const places = eliminationPlacements(matches, workspace.bracket?.champion);
  if (places) {
    const podium = element('div', '', { class: 'result-placements' });
    podium.append(element('p', `Champion · ${places.champion}`), element('p', `Runner-up · ${places.runner_up}`));
    content.append(podium);
  }
  const roundRobin = tournament.format === 'round_robin';
  if (roundRobin && workspace.players.length) {
    const standings = standingsFor(workspace.players, matches);
    content.append(element('h2', standings.final ? 'Final standings' : 'Provisional standings'));
    content.append(element('p', `${standings.completed} of ${standings.total} matches completed`));
    content.append(element('p', STANDINGS_RULES, { class: 'hint' }));
    table(['Rank', tournament.entry_type === 'team' ? 'Team' : 'Player', 'Played', 'Won', 'Drawn', 'Lost', 'Difference', 'Points'], standings.rows.map(player =>
      [player.rank, player.name, player.played, player.wins, player.draws, player.losses, player.difference, player.points].map(String)));
  }

  content.append(element('h2', 'Match results', { class: 'results-heading' }));
  const completed = orderedFixtures(tournament, matches).filter(({ match }) => match.scores);
  if (!completed.length) {
    content.append(element('p', 'Results appear after a score has been saved.'));
    if (!readOnly && canManage()) actions(content, link('Open score queue', 'scores', tournament.id));
    return;
  }
  table(['Match', 'Participants', roundRobin ? 'Local time' : 'Round', 'Score', 'Result'], completed.map(entry => {
    const { match } = entry;
    const [a, b] = match.scores;
    return [fixtureLabel(entry), matchName(match), roundRobin ? matchTimeText(match) : match.round || '—',
      `${a} – ${b}`, a === b ? 'Draw' : a > b ? match.home : match.away];
  }));
  if (!readOnly) actions(content, button('Export results (JSON)', () => exportResults(tournament, workspace)));
}

function exportResults(tournament, workspace) {
  const matches = workspace.bracket?.games ?? workspace.matches;
  const circular = tournament.format === 'round_robin';
  const file = new Blob([JSON.stringify({
    tournament, players: workspace.players,
    matches: orderedFixtures(tournament, matches).map(entry =>
      ({ ...entry.match, number: entry.number, ...(circular ? { round: '' } : {}) })),
    champion: workspace.bracket?.champion ?? null,
    placements: eliminationPlacements(matches, workspace.bracket?.champion),
    ...(circular ? { standings: standingsFor(workspace.players, matches), standings_rules: STANDINGS_RULES } : {}),
  }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(file);
  const download = element('a', '', { href: url, download: `tournament-${tournament.id}-results.json` });
  download.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
