import { canManage } from '../models/account.js';
import { fixtureKey, fixtureLabel } from '../models/fixtures.js';
import { csvRows, eliminationPlacements, standingsFor, standingsLeaders, STANDINGS_RULES } from '../models/results.js';
import { actions, button, content, element, link, table } from './components.js';
import { matchName, matchTimeText, orderedFixtures } from './matches/common.js';

export function results(tournament, workspace, readOnly = false) {
  const report = element('section', '', { class: 'printable-results', 'aria-label': 'Tournament results' });
  content.append(report);
  report.append(element('h2', tournament.name, { class: 'print-event-title' }));
  const matches = workspace.bracket?.games ?? workspace.matches;
  const places = workspace.placements ?? eliminationPlacements(matches, workspace.bracket?.champion);
  const roundRobin = tournament.format === 'round_robin';
  const standings = roundRobin && workspace.players.length ? standingsFor(workspace.players, matches) : null;
  if (places) {
    const podium = element('div', '', { class: 'result-placements' });
    podium.append(element('p', `Champion · ${places.champion}`), element('p', `Runner-up · ${places.runner_up}`));
    report.append(podium);
  }
  if (standings) {
    const leaders = standingsLeaders(standings);
    if (leaders.length) {
      report.append(element('p', `${leaders.length === 1 ? 'Champion' : 'Joint first'} · ${leaders.join(', ')}`,
        { class: 'result-placements' }));
    }
    report.append(element('h2', standings.final ? 'Final standings' : 'Provisional standings'));
    report.append(element('p', `${standings.completed} of ${standings.total} matches completed`));
    report.append(element('p', STANDINGS_RULES, { class: 'hint' }));
    table(['Rank', tournament.entry_type === 'team' ? 'Team' : 'Player', 'Played', 'Won', 'Drawn', 'Lost', 'Difference', 'Points'], standings.rows.map(player =>
      [player.rank, player.name, player.played, player.wins, player.draws, player.losses, player.difference, player.points].map(String)), report);
  }

  report.append(element('h2', 'Match results', { class: 'results-heading' }));
  const completed = orderedFixtures(tournament, matches).filter(({ match }) => match.scores);
  if (!completed.length) {
    report.append(element('p', 'Results appear after a score has been saved.'));
    if (!readOnly && canManage() && !tournament.archived) actions(content, link('Open score queue', 'scores', tournament.id));
    return;
  }
  const view = readOnly ? 'public' : 'results';
  table(['Match', 'Participants', roundRobin ? 'Local time' : 'Round', 'Score', 'Result', 'Action'], completed.map(entry => {
    const { match } = entry;
    const [a, b] = match.scores;
    const label = fixtureLabel(entry);
    const details = link('View result', view, tournament.id);
    details.href += `/${encodeURIComponent(fixtureKey(match))}`;
    details.classList.add('btn-ghost');
    details.setAttribute('aria-label', `View result for ${label}`);
    return [label, matchName(match), roundRobin ? matchTimeText(match) : match.final ? 'Final' : match.round || '—',
      `${a} – ${b}`, matchOutcome(match), details];
  }), report);
  const print = button('Print results', () => window.print());
  if (!readOnly) {
    const prefix = `tournament-${tournament.id}`;
    const exportButtons = [
      button('Export results (JSON)', () => exportResults(tournament, workspace, matches, places, standings)),
      button('Export matches (CSV)', () => downloadCsv(`${prefix}-matches.csv`, [
        ['Match', 'ID', 'Home', 'Away', 'Round', 'Starts at', 'Home score', 'Away score', 'Result'],
        ...completed.map(({ match, number }) => [number, fixtureKey(match), match.home, match.away,
          roundRobin ? '' : match.final ? 'Final' : match.round, match.starts_at, ...match.scores, matchOutcome(match)]),
      ])),
    ];
    if (standings) exportButtons.push(button('Export standings (CSV)', () => downloadCsv(`${prefix}-standings.csv`, [
      ['Rank', 'Participant', 'Played', 'Won', 'Drawn', 'Lost', 'Difference', 'Points', 'Standing'],
      ...standings.rows.map(row => [row.rank, row.name, row.played, row.wins, row.draws,
        row.losses, row.difference, row.points, !standings.final ? 'Provisional' :
          row.rank === 1 ? standingsLeaders(standings).length === 1 ? 'Champion' : 'Joint first' : 'Final']),
    ])));
    actions(content, print, ...exportButtons);
  } else {
    actions(content, print);
  }
}

function matchOutcome({ home, away, scores: [a, b] }) {
  return a === b ? 'Draw' : a > b ? home : away;
}

function exportResults(tournament, workspace, matches, places, standings) {
  const circular = tournament.format === 'round_robin';
  const firstPlace = standings ? standingsLeaders(standings) : [];
  const data = {
    tournament, players: workspace.players,
    matches: orderedFixtures(tournament, matches).map(entry =>
      ({ ...entry.match, number: entry.number, ...(circular ? { round: '' } : {}) })),
    champion: places?.champion ?? (firstPlace.length === 1 ? firstPlace[0] : null),
    placements: places,
    ...(standings ? { standings, first_place: firstPlace, standings_rules: STANDINGS_RULES } : {}),
  };
  download(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
    `tournament-${tournament.id}-results.json`);
}

function downloadCsv(name, rows) {
  download(new Blob(['\ufeff', csvRows(rows)], { type: 'text/csv;charset=utf-8' }), name);
}

function download(file, name) {
  const url = URL.createObjectURL(file);
  element('a', '', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
