import { canManage } from '../../models/account.js';
import { toLocalInput } from '../../models/local-time.js';
import { address, fixtureRoute } from '../../controllers/navigation.js';
import { fixtureKey } from '../../models/fixtures.js';
import { content, element, link } from '../components.js';
import { renderMatchBoard } from '../match-board.js';

function matchNavigation(tournament, current) {
  const options = ['round_robin', 'match_series'].includes(tournament.format)
    ? [['Schedule', 'match-list']]
    : [['Schedule', 'match-list'], ['Bracket', 'bracket']];
  const bar = element('nav', '', { class: 'matches-nav', 'aria-label': 'Match views' });
  for (const [label, route] of options) {
    const entry = link(label, route, tournament.id);
    if (route === 'bracket') entry.href = `${address(route, tournament.id)}/tree`;
    if (route === current) entry.setAttribute('aria-current', 'page');
    bar.append(entry);
  }
  if (canManage() && !tournament.archived) bar.append(link('Manage schedule', 'schedule', tournament.id));
  content.append(bar);
}

export function matchesView(tournament, workspace, { list, explicit, onLeave }) {
  const isList = list || ['round_robin', 'match_series'].includes(tournament.format) || (!explicit && matchMedia('(max-width: 720px)').matches);
  const current = isList ? 'match-list' : 'bracket';
  const matches = workspace.bracket?.games ?? workspace.matches;
  const roundRobin = tournament.format === 'round_robin';
  if (roundRobin) content.append(element('p', 'Round robin · Each pair plays once. Standings use recorded scores.', { class: 'match-format-note' }));
  else if (workspace.bracket) content.append(element('p', 'Elimination · Each match opens for scoring once both participants qualify.', { class: 'match-format-note' }));
  else if (matches.length && tournament.format !== 'match_series') content.append(element('p', 'Manual schedule · Assign qualified players to later matches in Manage schedule.', { class: 'match-format-note' }));
  matchNavigation(tournament, current);
  if (workspace.bracket?.champion) {
    content.append(element('p', `Champion · ${workspace.bracket.champion}`, { class: 'board-champion' }));
  }
  if (!matches.length) {
    content.append(element('p', 'No matches scheduled yet.'));
    return;
  }
  const observer = renderMatchBoard(content, matches, {
    generated: Boolean(workspace.bracket),
    roundRobin,
    name: tournament.name,
    playerNames: workspace.players,
    teams: workspace.teams,
    matchHref: match => fixtureRoute(fixtureKey(match), tournament.id, current),
    localTime: toLocalInput,
    list: isList,
  });
  onLeave(() => observer?.disconnect());
}
