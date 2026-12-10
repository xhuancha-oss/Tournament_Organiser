import { address, fixtureRoute } from '../../controllers/navigation.js';
import { canManage } from '../../models/account.js';
import { fixtureKey, fixtureLabel, updateEntry } from '../../models/fixtures.js';
import { logoBadge } from '../branding.js';
import { sideAvatars } from '../participant-avatar.js';
import { fieldError, rejectField, validateForm } from '../input-validation.js';
import { actions, button, content, element, field, link, signInPrompt } from '../components.js';
import { fixtureCodes, matchParticipants, matchTimeText, orderedFixtures } from './common.js';
import { confirmClearScore } from './score-confirmation.js';
import { reviewScoreConflict } from './score-conflict.js';

export function matchDetails(tournament, workspace, matchKey, { origin, save }) {
  const readOnly = origin === 'results' || origin === 'public';
  const label = { bracket: 'bracket', 'match-list': 'schedule', schedule: 'schedule management',
    scores: 'score queue', results: 'results', public: 'tournament overview' };
  const back = link(`← Back to ${label[origin]}`, origin, tournament.id);
  if (origin === 'bracket' && !['round_robin', 'match_series'].includes(tournament.format)) back.href = `${address(origin, tournament.id)}/tree`;
  back.classList.add('match-back');
  content.append(back);
  const matches = workspace.bracket?.games ?? workspace.matches;
  const ordered = orderedFixtures(tournament, matches);
  const entry = ordered.find(({ match }) => fixtureKey(match) === matchKey);
  if (!entry || (readOnly && !entry.match.scores)) {
    const problem = /^\d+$/.test(matchKey)
      ? 'This match link is from an older schedule. Open the match again from the list.'
      : readOnly ? 'This match result is unavailable.' : 'This match could not be found.';
    content.append(element('p', problem));
    return;
  }

  const { match } = entry;
  const ready = Boolean(match.home && match.away);
  const roundRobin = tournament.format === 'round_robin';
  const series = tournament.format === 'match_series';
  const teams = match.lineups ?? workspace.teams ?? {};
  const [homeName, awayName] = matchParticipants(match, fixtureCodes(ordered));
  const [homeScore, awayScore] = match.scores ?? [];
  const panel = element('section', '', { class: 'match-summary', 'aria-labelledby': 'match-summary-title' });
  const header = element('div', '', { class: 'match-summary-header' });
  const summary = element('div');
  const heading = element('h2', fixtureLabel(entry), { id: 'match-summary-title' });
  const metadata = [roundRobin ? '' : match.round, match.starts_at ? matchTimeText(match) : series ? '' : 'Date to be scheduled',
    match.venue, match.duration_minutes ? `${match.duration_minutes} min` : ''];
  const event = element('div', '', { class: 'brand-title match-event-brand' });
  event.append(logoBadge(tournament.name, tournament.logo), element('strong', tournament.name));
  summary.append(event, heading, element('p', metadata.filter(Boolean).join(' · ')));
  if (match.notes) summary.append(element('p', match.notes));
  if (match.source_url?.startsWith('https://')) {
    summary.append(element('a', 'Watch this match', { href: match.source_url, target: '_blank', rel: 'noopener noreferrer' }));
  }
  header.append(summary, element('span', match.scores ? 'Scored' : ready ? 'Awaiting score' : 'Awaiting participants', {
    class: match.scores ? 'pill pill-ok' : 'pill',
  }));

  function participant(name, player, won) {
    const side = element('div', '', { class: 'match-side' });
    side.classList.toggle('board-player-pending', !player);
    side.append(sideAvatars(player, workspace.players.indexOf(player), teams[player]), element('strong', name));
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
  if (tournament.entry_type === 'team' || Object.values(match.lineups ?? {}).some(side => side.members.length > 1)) {
    matchTeamLineups(teams, match, [homeName, awayName]);
  }

  if (readOnly || tournament.archived) return;
  if (!ready) {
    content.append(element('p', 'Both participants must qualify before scores can be entered.', { class: 'match-availability' }));
    return;
  }
  if (!canManage()) {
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
  const allowsDraw = roundRobin || series;
  const rules = allowsDraw ? 'A draw is allowed.' : 'Elimination matches require a winner. Ties cannot be saved.';
  form.append(fields, element('p', rules, { class: 'hint' }));

  const queue = origin === 'scores' ? [...ordered.slice(ordered.indexOf(entry) + 1), ...ordered.slice(0, ordered.indexOf(entry))] : [];
  const next = queue.find(({ match: game }) => game.home && game.away && !game.scores);
  function saveResult(scores, notice, advance = false, base = workspace, current = match) {
    const update = base.bracket
      ? updateEntry(base, current, { scores })
      : { matches: base.matches.map(fixture => fixtureKey(fixture) === fixtureKey(current) ? { ...fixture, scores } : fixture) };
    const returnTo = advance ? fixtureRoute(fixtureKey(next.match), tournament.id, origin) : back.hash;
    save(update, notice, {
      returnTo, errorAnchor: scoring, base,
      focusMatch: advance ? undefined : (base.bracket?.games ?? base.matches).indexOf(current),
      onConflict: () => reviewScoreConflict(tournament.id, current, scores, (latest, saved) => {
        saveResult(scores, notice, false, latest, saved);
      }),
    });
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!validateForm(form)) return;
    const scores = [home.valueAsNumber, away.valueAsNumber];
    if (!allowsDraw && scores[0] === scores[1]) {
      fieldError(away, 'Enter the final score after the tiebreak.');
      rejectField(home, 'Elimination matches cannot end in a tie. Enter the final score after the tiebreak.');
      return;
    }
    saveResult(scores, 'Score saved.', event.submitter === saveNext);
  });
  const submit = element('button', 'Save score', { class: 'btn', type: 'submit' });
  const saveNext = next && element('button', 'Save & next', { class: 'btn btn-ghost', type: 'submit' });
  actions(form, submit, ...(saveNext ? [saveNext] : []),
    ...(match.scores ? [button('Clear score', () => confirmClearScore(tournament, ordered, match, origin,
      () => saveResult(null, 'Score cleared.')))] : []));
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
