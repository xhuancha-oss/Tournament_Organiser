import { canManage } from '../../models/account.js';
import { fixtureLabel } from '../../models/fixtures.js';
import { actions, content, element, field, link, table } from '../components.js';
import { fixtureCodes, matchName, matchTimeText, orderedFixtures, scoreLink } from './common.js';
import { matchDetails } from './detail.js';

let scoreFilter = 'ready';

function scoreQueue(tournament, matches) {
  const section = element('section', '', { class: 'workspace-section' });
  section.append(element('h2', 'Score queue'));
  const filter = field(section, 'Match status', element('select'));
  for (const [value, label] of [['all', 'All matches'], ['ready', 'Ready to score'],
    ['completed', 'Scored'], ['waiting', tournament.entry_type === 'team' ? 'Waiting for teams' : 'Waiting for players']]) {
    filter.append(element('option', label, { value }));
  }
  const queue = element('div');
  const ordered = orderedFixtures(tournament, matches);
  const codes = fixtureCodes(ordered);
  section.append(queue);
  content.append(section);
  function showMatches() {
    queue.replaceChildren();
    scoreFilter = filter.value;
    const rows = [];
    const roundRobin = tournament.format === 'round_robin';
    for (const fixture of ordered) {
      const { index, match } = fixture;
      const status = match.scores ? 'completed' : match.home && match.away ? 'ready' : 'waiting';
      if (filter.value !== 'all' && filter.value !== status) continue;
      const label = { ready: 'Ready', completed: match.scores?.join(' – '), waiting: 'Waiting' }[status];
      const row = [fixtureLabel(fixture), roundRobin ? matchTimeText(match) : match.round || '—', matchName(match, codes), label,
        scoreLink(tournament.id, match, 'scores', tournament.archived)];
      row.matchIndex = index;
      rows.push(row);
    }
    if (rows.length) table(['Match', roundRobin ? 'Local time' : 'Round', 'Participants', 'Score or status', 'Action'], rows, queue);
    else queue.append(element('p', 'No matches with this status.', { class: 'hint' }));
  }
  filter.value = scoreFilter;
  filter.addEventListener('change', showMatches);
  showMatches();
}

export function scores(tournament, workspace, save, { matchKey, detail, origin, showAll }) {
  const matches = workspace.bracket?.games ?? workspace.matches;
  if (detail) {
    matchDetails(tournament, workspace, matchKey, { origin, save });
  } else if (!matches.length) {
    content.append(element('p', 'No matches scheduled yet.'));
    if (canManage() && !tournament.archived) actions(content, link('Set up matches', 'schedule', tournament.id));
  } else {
    if (showAll) scoreFilter = 'all';
    scoreQueue(tournament, matches);
  }
}
