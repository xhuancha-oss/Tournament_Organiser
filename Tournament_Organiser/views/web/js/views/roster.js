import { config } from '../config.js';
import { toLocalInput } from '../models/local-time.js';
import { validateUniqueNames } from './input-validation.js';
import { logoBadge } from './branding.js';
import { teamEditor } from './team-editor.js';
import { rosterBracketPreview } from './roster-bracket-preview.js';
import { content, actions, button, element, field, formWithSubmit, link, message, table } from './components.js';

export function roster(tournament, workspace, save, onLeave) {
  const locked = workspace.bracket || workspace.roster_locked ||
    (tournament.format === 'round_robin' && workspace.matches.some(match => match.scores));
  if (locked) {
    content.append(element('p', workspace.bracket
      ? 'The participant list and seed order are locked. Before scores are saved, you can reset the bracket in Manage schedule.'
      : 'The round robin roster is locked after the first saved score. Attendance remains editable.'));
    actions(content, link('View matches', 'bracket', tournament.id));
  }
  let list = participantList(tournament, workspace, save);
  content.append(list);
  if (!locked) {
    const editor = element('details', '', { class: 'workspace-section' });
    editor.open = !workspace.players.length;
    editor.append(element('summary', tournament.entry_type === 'team' ? 'Edit teams, members and seeds' : 'Edit participants and seeds'));
    content.append(editor);
    rosterForm(tournament, workspace, save, editor, () => {
      const updated = participantList(tournament, workspace, save);
      list.replaceWith(updated);
      list = updated;
    }, onLeave);
  }
  if (config.mode === 'api') registrationSettings(tournament, workspace, save);
}

function participantList(tournament, workspace, save) {
  const saved = workspace.check_in ?? { enabled: false, players: [] };
  const panel = element('section', '', { class: 'participant-list-section' });
  panel.append(element('h2', 'Participants'));
  if (!workspace.players.length) {
    panel.append(element('p', 'No participants yet.'));
    return panel;
  }
  const form = element('form', '', { class: 'workspace-form' });
  const enabled = field(form, 'Track attendance', element('input', '', { type: 'checkbox' }));
  enabled.checked = saved.enabled;
  const inputs = workspace.players.map(name => {
    const input = element('input', '', { type: 'checkbox', 'aria-label': `Check in ${name}` });
    input.checked = saved.players.includes(name);
    return input;
  });
  const teamEvent = tournament.entry_type === 'team';
  table(['Seed', teamEvent ? 'Team' : 'Participant', 'Check-in'], workspace.players.map((name, index) => {
    if (!teamEvent) return [String(index + 1), name, inputs[index]];
    const team = workspace.teams?.[name];
    const entry = element('div', '', { class: 'team-directory-entry' });
    const heading = element('span', '', { class: 'brand-title' });
    heading.append(logoBadge(name, team?.logo), element('strong', name));
    entry.append(heading, element('small', team?.members.map(member => member.name).join(', ') || 'No members listed'));
    return [String(index + 1), entry, inputs[index]];
  }), form);
  const summary = element('p', '', { role: 'status', class: 'hint' });
  form.append(summary);
  function updateAttendance() {
    for (const input of inputs) input.disabled = !enabled.checked;
    summary.textContent = enabled.checked ? `${inputs.filter(input => input.checked).length} of ${inputs.length} checked in` : 'Attendance tracking is off.';
  }
  form.addEventListener('change', updateAttendance);
  form.addEventListener('submit', event => {
    event.preventDefault();
    save({ check_in: {
      enabled: enabled.checked,
      players: workspace.players.filter((_, index) => inputs[index].checked),
    } }, 'Attendance saved.');
  });
  actions(form,
    element('button', 'Save attendance', { type: 'submit', class: 'btn btn-ghost' }),
    link('Set up matches', 'schedule', tournament.id));
  panel.append(form);
  updateAttendance();
  return panel;
}

function rosterForm(tournament, workspace, save, parent, refreshList, onLeave) {
  const teamEvent = tournament.entry_type === 'team';
  const participant = teamEvent ? 'Team' : 'Player';
  const canGenerateBracket = config.mode === 'api' && ['single_elimination', 'double_elimination'].includes(tournament.format) && !workspace.matches.length;
  const entries = [];
  const { form, submit } = formWithSubmit(teamEvent ? 'Save teams' : 'Save players', async event => {
    const active = entries.slice(0, Number(count.value));
    const players = active.map(entry => entry.name.value.trim());
    if (players.some(name => !name)) {
      message('workspace-error', `Enter a name for each ${participant.toLowerCase()}.`);
      return;
    }
    if (!validateUniqueNames(active.map(entry => entry.name), `${participant} name`)) return;
    const usedPlayers = workspace.matches.flatMap(match => tournament.format === 'match_series'
      ? Object.values(match.lineups ?? {}).flatMap(lineup => lineup.members.map(member => member.name))
      : [match.home, match.away]);
    if (usedPlayers.some(name => !players.includes(name))) {
      message('workspace-error', `Remove the matches using those ${participant.toLowerCase()}s before removing or renaming them.`);
      return;
    }
    const setUpMatches = event.submitter === continueButton;
    const generateBracket = setUpMatches && canGenerateBracket;
    const nextView = generateBracket ? 'bracket' : setUpMatches ? 'schedule' : '';
    let teams = {};
    if (teamEvent) {
      if (submit.disabled) return;
      submit.disabled = continueButton.disabled = true;
      try {
        const details = await Promise.all(active.map(entry => entry.team.value()));
        teams = { teams: Object.fromEntries(players.map((name, index) => [name, details[index]])) };
      } catch (error) {
        message('workspace-error', error.message);
        return;
      } finally {
        submit.disabled = false;
        continueButton.disabled = Number(count.value) < 2;
      }
    }
    const checkIn = workspace.check_in;
    const filtered = checkIn ? { check_in: {
      ...checkIn, players: checkIn.players.filter(name => players.includes(name)),
    } } : {};
    const notice = teamEvent ? 'Teams saved.' : 'Players saved.';
    const bracket = generateBracket ? { bracket: { entries: {} } } : {};
    save({ players, ...teams, ...filtered, ...bracket }, generateBracket
      ? `${notice} Bracket generated. Registration is closed.` : notice, {
      nextView,
      playerCount: players.length,
      onSaved: nextView ? undefined : () => {
        const buttonTop = submit.getBoundingClientRect().top;
        refreshList();
        window.scrollBy(0, submit.getBoundingClientRect().top - buttonTop);
        if (players.length && !count.querySelector('option[value="0"]')) {
          count.options[0].after(element('option', '0 — Clear roster', { value: '0' }));
        }
        showSaveConfirmation(notice, submit);
      },
    });
  }, parent);

  form.append(element('p', teamEvent ? 'Enter the teams in seed order and add each team’s members.' : 'Enter the players in seed order.'));
  const count = field(form, `Number of ${participant.toLowerCase()}s`, element('select', '', { required: '' }));
  count.append(element('option', 'Select a number', { value: '', disabled: '' }));
  if (workspace.players.length) count.append(element('option', '0 — Clear roster', { value: '0' }));
  for (let size = 1; size <= 32; size++) {
    count.append(element('option', String(size), { value: String(size) }));
  }
  count.value = workspace.players.length ? String(workspace.players.length) : '';

  const preview = element('section', '', { class: 'roster-bracket-preview' });
  let updatePreview;
  if (canGenerateBracket) {
    form.append(preview);
    updatePreview = rosterBracketPreview(tournament, preview, count, entries, onLeave);
  }
  const names = element('div', '', { class: 'roster-fields' });
  form.append(names);
  function showNames() {
    const size = Number(count.value);
    for (let index = entries.length; index < size; index++) {
      const prefix = teamEvent ? `Team ${index + 1}` : `Player ${index + 1}`;
      const row = element(teamEvent ? 'fieldset' : 'div', '', { class: teamEvent ? 'team-entry' : '' });
      if (teamEvent) row.append(element('legend', `Seed ${index + 1}`));
      const name = field(row, teamEvent ? `${prefix} name` : prefix, element('input', '', {
        type: 'text', maxlength: '80', required: '',
      }), `Required. Up to 80 characters. ${participant} names must be unique within this tournament.`);
      name.value = workspace.players[index] ?? '';
      if (updatePreview) name.addEventListener('input', updatePreview);
      const team = teamEvent ? teamEditor({ element, field, button, name, value: workspace.teams?.[name.value], memberPrefix: prefix }) : null;
      if (team) row.append(team.panel);
      entries.push({ row, name, team });
    }
    names.replaceChildren(...entries.slice(0, size).map(entry => entry.row));
    submit.disabled = count.value === '';
    continueButton.disabled = Number(count.value) < 2;
    updatePreview?.();
  }
  const continueButton = element('button', 'Save and set up matches', {
    type: 'submit', class: 'btn',
  });
  count.addEventListener('change', showNames);
  showNames();
  const controls = element('div', '', { class: 'workspace-actions roster-save-actions' });
  controls.append(submit, continueButton);
  if (canGenerateBracket) {
    const hint = element('p', 'Setting up matches generates the bracket and locks the roster, seed order and registration.', {
      id: 'roster-bracket-lock-note', class: 'hint',
    });
    controls.append(hint);
    continueButton.setAttribute('aria-describedby', hint.id);
  }
  form.append(controls);
}

function showSaveConfirmation(notice, trigger) {
  const dialog = element('dialog', '', { class: 'roster-saved-dialog', 'aria-labelledby': 'roster-saved-title', 'aria-describedby': 'roster-saved-message' });
  const dismiss = button('Done', () => dialog.close(), '');
  dismiss.autofocus = true;
  dialog.append(element('h2', 'Saved successfully', { id: 'roster-saved-title' }),
    element('p', notice, { id: 'roster-saved-message' }));
  actions(dialog, dismiss);
  dialog.addEventListener('close', () => {
    dialog.remove();
    if (trigger.isConnected) trigger.focus({ preventScroll: true });
  }, { once: true });
  document.body.append(dialog);
  dialog.showModal();
}

function registrationSettings(tournament, workspace, save) {
  const locked = Boolean(workspace.bracket) || workspace.roster_locked || workspace.matches.some(match => match.scores);
  let current = workspace.registration ?? {};
  const panel = element('section', '', { class: 'workspace-section' });
  panel.append(element('h2', 'Participant registration and event page'));
  const form = element('form', '', { class: 'workspace-form' });
  const published = field(form, 'Show read-only event page', element('input', '', { type: 'checkbox' }));
  const open = field(form, 'Accept entries on the public event page', element('input', '', { type: 'checkbox' }));
  const deadline = field(form, 'Registration deadline', element('input', '', { type: 'datetime-local' }),
    'Optional. Registration closes by the end of the tournament.');
  const limit = field(form, 'Registration capacity', element('input', '', { type: 'number', min: '1', max: '32', step: '1', required: '' }),
    'Enter the total number of places, from 1 to 32.');
  deadline.disabled = limit.disabled = locked;
  published.addEventListener('change', () => {
    open.disabled = !published.checked || locked;
    if (open.disabled) open.checked = false;
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const cutoff = deadline.value === toLocalInput(current.deadline ?? '') ? current.deadline ?? '' :
      deadline.value ? new Date(deadline.value).toISOString().replace('.000Z', 'Z') : '';
    save({ registration: {
      published: published.checked, open: open.checked, deadline: cutoff, limit: Number(limit.value),
    } }, 'Registration settings saved.', { onSaved: () => {
      current = workspace.registration ?? {};
      refresh();
      feedback.textContent = 'Registration settings saved.';
    } });
  });
  if (locked) form.append(element('p', 'Participant registration is closed for this event.', { class: 'hint' }));
  const page = link('Open event page', 'public', tournament.id);
  page.target = '_blank';
  page.rel = 'noopener';
  const feedback = element('p', '', { role: 'status', class: 'hint' });
  function refresh() {
    deadline.value = toLocalInput(current.deadline ?? '');
    limit.value = current.limit ?? 32;
    published.checked = current.published ?? false;
    open.checked = (current.open ?? false) && !locked && published.checked;
    open.disabled = locked || !published.checked;
    page.hidden = !published.checked;
  }
  refresh();
  form.append(feedback);
  actions(form, element('button', 'Save registration settings', { type: 'submit', class: 'btn btn-ghost' }), page);
  panel.append(form);
  content.append(panel);
}
