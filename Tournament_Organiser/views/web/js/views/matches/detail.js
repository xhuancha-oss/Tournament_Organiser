import { address } from '../../controllers/navigation.js';
import { canManage } from '../../models/account.js';
import { fixtureLabel, updateEntry } from '../../models/fixtures.js';
import { logoBadge } from '../branding.js';
import { participantAvatar } from '../participant-avatar.js';
import { fieldError, rejectField, validateForm } from '../input-validation.js';
import { actions, button, content, element, field, link, signInPrompt } from '../components.js';
import { fixtureCodes, matchParticipants, matchTimeText, orderedFixtures } from './common.js';

export function matchDetails(tournament, workspace, save, matchIndex, matches, origin) {
  const label = { bracket: 'bracket', 'match-list': 'schedule', schedule: 'schedule management', scores: 'score queue' };
  const back = link(`← Back to ${label[origin]}`, origin, tournament.id);
  if (origin === 'bracket' && tournament.format !== 'round_robin') back.href = `${address(origin, tournament.id)}/tree`;
  back.classList.add('match-back');
  content.append(back);
  const ordered = orderedFixtures(tournament, matches);
  const entry = ordered.find(({ index }) => index === matchIndex);
  if (!entry) {
    content.append(element('p', 'This match could not be found.'));
    return;
  }

  const { match } = entry;
  const ready = Boolean(match.home && match.away);
  const editable = ready && canManage();
  const roundRobin = tournament.format === 'round_robin';
  const [homeName, awayName] = matchParticipants(match, fixtureCodes(ordered));
  const [homeScore, awayScore] = match.scores ?? [];
  const panel = element('section', '', { class: 'match-summary', 'aria-labelledby': 'match-summary-title' });
  const header = element('div', '', { class: 'match-summary-header' });
  const summary = element('div');
  const heading = element('h2', fixtureLabel(entry), { id: 'match-summary-title' });
  const metadata = [roundRobin ? '' : match.round, match.starts_at ? matchTimeText(match) : 'Date to be scheduled'];
  const event = element('div', '', { class: 'brand-title match-event-brand' });
  event.append(logoBadge(tournament.name, tournament.logo), element('strong', tournament.name));
  summary.append(event, heading, element('p', metadata.filter(Boolean).join(' · ')));
  header.append(summary, element('span', match.scores ? 'Scored' : ready ? 'Awaiting score' : 'Awaiting participants', {
    class: match.scores ? 'pill pill-ok' : 'pill',
  }));

  function participant(name, player, won) {
    const side = element('div', '', { class: 'match-side' });
    side.classList.toggle('board-player-pending', !player);
    side.append(participantAvatar(player, workspace.players.indexOf(player), workspace.teams?.[player]?.logo), element('strong', name));
    if (won) side.append(element('span', 'Winner', { class: 'match-winner' }));
    return side;
  }

  const lineup = element('div', '', { class: 'match-lineup' });
  const result = element('div', '', { class: 'match-current-score', 'aria-label': 'Current score' });
  result.append(element('strong', match.scores ? `${homeScore} : ${awayScore}` : 'VS'));
  if (match.scores) result.append(element('span', homeScore === awayScore ? 'Draw' : 'Final score'));
  lineup.append(participant(homeName, match.home, homeScore > awayScore), result,
    participant(awayName, match.away, awayScore > homeScore));
  panel.append(header, lineup);
  content.append(panel);
  if (tournament.entry_type === 'team') matchTeamLineups(workspace.teams ?? {}, match, [homeName, awayName]);

  if (!ready) {
    content.append(element('p', 'Both participants must qualify before scores can be entered.', { class: 'match-availability' }));
    return;
  }
  if (!editable) {
    signInPrompt(content, 'Sign in to record or edit this score.');
    return;
  }

  const scoring = element('section', '', { class: 'match-scoring card', 'aria-labelledby': 'match-scoring-title' });
  scoring.append(element('h2', match.scores ? 'Edit score' : 'Record score', { id: 'match-scoring-title' }));
  const form = element('form', '', { class: 'match-score-form', novalidate: '' });
  const fields = element('div', '', { class: 'match-score-fields' });
  const input = (name, value) => field(fields, `${name} score`, element('input', '', {
    type: 'number', inputmode: 'numeric', min: '0', max: '9999', step: '1', required: '', value: value ?? '',
  }));
  const home = input(homeName, homeScore);
  const away = input(awayName, awayScore);
  const rules = roundRobin ? 'A draw is allowed in this round robin.' : 'Elimination matches require a winner. Ties cannot be saved.';
  form.append(fields, element('p', rules, { class: 'hint' }));

  function saveResult(scores, notice) {
    const update = workspace.bracket
      ? updateEntry(workspace, match, { scores })
      : { matches: matches.map((fixture, index) => index === matchIndex ? { ...fixture, scores } : fixture) };
    save(update, notice, { returnTo: back.hash, focusMatch: matchIndex, errorAnchor: scoring });
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!validateForm(form)) return;
    const scores = [home.valueAsNumber, away.valueAsNumber];
    if (!roundRobin && scores[0] === scores[1]) {
      fieldError(away, 'Enter the final score after the tiebreak.');
      rejectField(home, 'Elimination matches cannot end in a tie. Enter the final score after the tiebreak.');
      return;
    }
    saveResult(scores, 'Score saved.');
  });
  const submit = element('button', 'Save score', { class: 'btn', type: 'submit' });
  actions(form, submit, ...(match.scores ? [button('Clear score', () => saveResult(null, 'Score cleared.'))] : []));
  scoring.append(form);
  content.append(scoring);
}

function matchTeamLineups(teams, match, names) {
  const section = element('section', '', { class: 'team-lineups card', 'aria-labelledby': 'lineup-title' });
  const heading = element('h2', 'Team lineups', { id: 'lineup-title' });
  const groups = element('div', '', { class: 'team-lineup-groups' });
  for (const [index, player] of [match.home, match.away].entries()) {
    const team = player ? teams[player] : null;
    const group = element('div', '', { class: 'team-lineup-group' });
    const label = element('h3', '', { class: 'brand-title' });
    label.append(logoBadge(player, team?.logo), element('span', names[index]));
    group.append(label);
    if (!team?.members.length) {
      group.append(element('p', player ? 'No members listed yet.' : 'Lineup will appear when the team qualifies.'));
    } else {
      const list = element('ul', '', { class: 'team-members' });
      for (const member of team.members) {
        const row = element('li');
        row.append(logoBadge(member.logo ? member.name : player, member.logo || team.logo), element('span', member.name));
        list.append(row);
      }
      group.append(list);
    }
    groups.append(group);
  }
  section.append(heading, groups);
  content.append(section);
}
