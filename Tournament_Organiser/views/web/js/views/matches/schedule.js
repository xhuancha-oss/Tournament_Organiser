import { config } from '../../config.js';
import { fixtureLabel, missingRoundRobinFixtures, pairKey, updateEntry } from '../../models/fixtures.js';
import { localTimeIssue, toLocalInput } from '../../models/local-time.js';
import { guideField, rejectField } from '../input-validation.js';
import { actions, button, content, element, field, formWithSubmit, link, message, table } from '../components.js';
import { fixtureCodes, matchName, matchTimeText, orderedFixtures, scoreLink } from './common.js';

function guideMatchTime(input, tournament) {
  guideField(input, { hint: `Optional. Choose a local time from ${toLocalInput(tournament.start_time).replace('T', ' ')} to ${toLocalInput(tournament.end_time).replace('T', ' ')}. Leave blank if the time is undecided.` });
}

function plannedTime(input, previous, tournament) {
  if (previous.endsWith('Z') && input.value === toLocalInput(previous)) return previous;
  if (!input.value) return '';
  const problem = localTimeIssue(input.value);
  if (problem) {
    rejectField(input, problem);
    return null;
  }
  const date = new Date(input.value);
  const start = new Date(tournament.start_time);
  const end = new Date(tournament.end_time);
  if (Number.isNaN(date.getTime()) || date < start || date > end) {
    const localTime = new Intl.DateTimeFormat(undefined, {
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
      ...(start.getSeconds() || end.getSeconds() ? { second: '2-digit' } : {}),
    });
    rejectField(input,
      `Choose a match time between ${localTime.format(start)} and ${localTime.format(end)} (local time).`);
    return null;
  }
  return date.toISOString().replace('.000Z', 'Z');
}

function scheduleFields(form, tournament, match, label = 'Match date and time (optional)') {
  const time = field(form, label, element('input', '', { type: 'datetime-local' }));
  time.value = toLocalInput(match?.starts_at ?? '');
  guideMatchTime(time, tournament);
  const venue = field(form, 'Venue (optional)', element('input', '', { type: 'text', maxlength: '80' }));
  venue.value = match?.venue ?? '';
  const duration = field(form, 'Duration in minutes (optional)', element('input', '', {
    type: 'number', min: '1', max: '1440', step: '1',
  }), 'Enter 1–1440 minutes to check overlapping match times.');
  duration.value = match?.duration_minutes ?? '';
  return { time, value() {
    const starts_at = plannedTime(time, match?.starts_at ?? '', tournament);
    if (starts_at === null) return null;
    const minutes = duration.value ? Number(duration.value) : null;
    if (minutes !== null && (minutes < 1 || minutes > 1440)) {
      rejectField(duration, 'Enter a duration from 1 to 1440 minutes.');
      return null;
    }
    return { starts_at, venue: venue.value.trim(), duration_minutes: minutes };
  } };
}

function timingText(match) {
  return [matchTimeText(match), match.venue, match.duration_minutes ? `${match.duration_minutes} min` : '']
    .filter(Boolean).join(' · ');
}

export function schedule(tournament, workspace, save) {
  actions(content, link('View matches', 'bracket', tournament.id));

  const { players, matches } = workspace;
  const participant = tournament.entry_type === 'team' ? 'team' : 'player';
  if (workspace.bracket) return generatedBracket(tournament, workspace, save);
  if (tournament.format === 'match_series') {
    table(['Match', 'Participants', 'Round', 'Schedule', 'Actions'], orderedFixtures(tournament, matches).map(entry => {
      const { match } = entry;
      return [fixtureLabel(entry), matchName(match), match.round, timingText(match), matchTimeActions(tournament, workspace, entry, save)];
    }));
    return;
  }
  if (workspace.check_in?.enabled && workspace.check_in.players.length < players.length) {
    content.append(element('p',
      `${workspace.check_in.players.length} of ${players.length} checked in. Scheduling uses the full saved roster.`,
      { class: 'hint' }));
  }
  const circular = tournament.format === 'round_robin';
  if (players.length < 2) {
    content.append(element('p', `Save at least two ${participant}s to schedule a match.`));
    actions(content, link(`Add ${participant}s`, 'players', tournament.id));
    return;
  }

  if (!circular && !matches.length && config.mode === 'api') {
    actions(content, button('Generate seeded bracket', () => {
      confirmSeeds(players, () => save({ bracket: { entries: {} } },
        'Bracket generated. Registration is closed.', { nextView: 'bracket' }));
    }, ''));
    content.append(element('p', 'Generate the bracket first, then edit match times and venues.'));
    return;
  }
  content.append(element('p', circular
    ? 'Generate one match per pair, or add matches individually. Set a date and time to place a match in the schedule.'
    : 'For an existing manual elimination, mark the final and record each result. New elimination events use a seeded bracket.'));
  if (circular) {
    actions(content, button('Generate round robin', () => {
      const generated = missingRoundRobinFixtures(players, matches);
      if (!generated.length) {
        message('workspace-notice', `All ${participant} pairs are already scheduled.`);
        return;
      }
      save({ matches: [...matches, ...generated] }, `Added ${generated.length} matches.`);
    }));
  }

  function showForm(index = -1) {
    content.querySelector('form')?.remove();
    const match = matches[index];
    const { form, submit } = formWithSubmit(match ? 'Save changes' : 'Add fixture', () => {
      if (home.value === away.value) {
        rejectField(away, `Choose a different ${participant} from the first selection.`);
        return;
      }
      const planned = timing.value();
      if (!planned) return;
      const updated = {
        ...match, ...planned,
        home: home.value, away: away.value, round: circular ? match?.round ?? '' : round.value.trim(),
        scores: match?.scores ?? null,
      };
      const pair = pairKey(updated.home, updated.away);
      if (circular && (!match || pair !== pairKey(match.home, match.away)) &&
          matches.some(fixture => pair === pairKey(fixture.home, fixture.away))) {
        rejectField(away, `This pair is already scheduled. Choose another ${participant}, or edit the existing match.`);
        return;
      }
      const next = matches.slice();
      if (match) next[index] = updated;
      else next.push(updated);
      save({ matches: next }, match ? 'Match updated.' : 'Match added.');
    });
    content.insertBefore(form, content.querySelector('.workspace-table'));
    const makeSelect = () => {
      const select = element('select');
      players.forEach(name => select.append(element('option', name, { value: name })));
      return select;
    };
    const home = field(form, `First ${participant}`, makeSelect());
    const away = field(form, `Second ${participant}`, makeSelect());
    home.value = match?.home ?? players[0];
    away.value = match?.away ?? players[1];
    home.disabled = away.disabled = Boolean(match?.scores);
    const round = circular ? null : field(form, 'Round or stage (optional)', element('input', '', { type: 'text', maxlength: '80' }));
    if (round) {
      round.value = match?.round ?? '';
      guideField(round, { hint: 'Optional. Up to 80 characters, for example Semi-finals. Use the same label for matches in the same round.' });
    }
    const timing = scheduleFields(form, tournament, match);
    actions(form, submit, ...(match ? [button('Cancel', () => showForm())] : []));
    if (match) (round ?? timing.time).focus();
  }

  if (matches.length) {
    const headers = ['Match', 'Participants', ...(circular ? [] : ['Round']), 'Schedule', 'Actions'];
    table(headers, orderedFixtures(tournament, matches).map(fixture => {
      const { match, index } = fixture;
      const controls = element('div');
      controls.append(scoreLink(tournament.id, match, 'schedule'));
      controls.append(button('Edit', () => showForm(index)));
      if (tournament.format === 'single_elimination' && config.mode === 'api' && !match.final) {
        controls.append(button('Mark as final', () => {
          save({ matches: matches.map((item, position) => ({ ...item, final: position === index })) }, 'Final match saved.');
        }));
      }
      controls.append(button('Remove', () => {
        if (window.confirm(`Remove ${matchName(match)}${match.scores ? ' and its recorded score' : ''}?`)) {
          save({ matches: matches.filter((_, position) => position !== index) }, 'Match removed.');
        }
      }));
      const row = [fixtureLabel(fixture), matchName(match), ...(circular ? [] : [match.final ? 'Final' : match.round || '—']),
        timingText(match), controls];
      row.matchIndex = index;
      return row;
    }));
  }
  showForm();
  if (matches.length) actions(content, link('Enter scores', 'scores', tournament.id));
}

function confirmSeeds(players, generate) {
  const dialog = element('dialog', '', { class: 'seed-confirmation', 'aria-labelledby': 'confirm-seeds-title' });
  dialog.append(element('h2', 'Confirm participants and seeds', { id: 'confirm-seeds-title' }),
    element('p', 'Generating the bracket locks participant names, seed order and new entries. Attendance and match times remain editable.'));
  const list = element('ol');
  for (const player of players) list.append(element('li', player));
  dialog.append(list);
  actions(dialog, button('Cancel', () => dialog.close()),
    button('Generate bracket', () => {
      dialog.close();
      generate();
    }, ''));
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
}

function generatedBracket(tournament, workspace, save) {
  const { games, champion } = workspace.bracket;
  content.append(element('p', tournament.format === 'double_elimination'
    ? 'Wins advance through the bracket. The first loss sends the losing side to the lower bracket.'
    : 'Winners advance when scores are saved. The first line of the roster is seed 1.'));
  if (!games.some(match => match.scores)) {
    actions(content, button('Reset bracket', () => {
      if (window.confirm('Remove this bracket and its scheduled match times? The roster and seeds can be edited afterwards.')) {
        save({ bracket: null }, 'Bracket reset. You can edit the roster and seeds.', { nextView: 'players' });
      }
    }));
  }
  if (champion) content.append(element('h2', `Champion: ${champion}`));
  const ordered = orderedFixtures(tournament, games);
  const codes = fixtureCodes(ordered);
  table(['Match', 'Round', 'Participants', 'Schedule', 'Actions'], ordered.map(entry => {
    const row = [fixtureLabel(entry), entry.match.round, matchName(entry.match, codes), timingText(entry.match),
      matchTimeActions(tournament, workspace, entry, save)];
    row.matchIndex = entry.index;
    return row;
  }));
  actions(content, link('Enter scores', 'scores', tournament.id));
}

function matchTimeActions(tournament, workspace, entry, save) {
  const { match, index } = entry;
  const controls = element('div');
  if (match.home && match.away) controls.append(scoreLink(tournament.id, match, 'schedule'));
  controls.append(button('Edit schedule', () => {
    content.querySelector('form')?.remove();
    const { form, submit } = formWithSubmit('Save schedule', () => {
      const planned = timing.value();
      if (!planned) return;
      const changes = workspace.bracket ? updateEntry(workspace, match, planned) : {
        matches: workspace.matches.map((fixture, position) => position === index ? { ...fixture, ...planned } : fixture),
      };
      save(changes, 'Match schedule saved.');
    });
    const timing = scheduleFields(form, tournament, match, fixtureLabel(entry) + ' local match time');
    actions(form, submit);
    timing.time.focus();
  }));
  return controls;
}
