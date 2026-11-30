import { fixtureLabel } from '../models/fixtures.js';
import { FORMATS } from '../models/tournament-model.js';
import { registerParticipant } from '../models/workspace-service.js';
import { logoBadge } from './branding.js';
import { teamEditor } from './team-editor.js';
import { results } from './results.js';
import { $, actions, button, content, element, field, formWithSubmit, message, table } from './components.js';
import { fixtureCodes, matchName, matchTimeText, orderedFixtures } from './matches/common.js';

export function publicEvent(event, isCurrent, onRegistered) {
  const { tournament, players, teams = {}, matches, champion } = event;
  const teamEvent = tournament.entry_type === 'team';
  const eventBrand = element('p', '', { class: 'brand-title public-event-logo' });
  eventBrand.append(logoBadge(tournament.name, tournament.logo),
    element('strong', teamEvent ? 'Team event' : 'Individual event'));
  content.append(eventBrand);
  $('management-title').textContent = tournament.name;
  $('management-summary').textContent =
    `${FORMATS[tournament.format]} · ${tournament.status.replace(/_/g, ' ')}`;
  content.append(element('p',
    `${new Date(tournament.start_time).toLocaleString()} – ${new Date(tournament.end_time).toLocaleString()}`));
  if (tournament.description) content.append(element('p', tournament.description));
  if (event.registration_open) {
    const { form, submit } = formWithSubmit('Register for this tournament', async () => {
      submit.disabled = true;
      message('workspace-error', '');
      try {
        await registerParticipant(tournament.id, name.value.trim(), team ? await team.value() : undefined);
        if (isCurrent()) await onRegistered();
      } catch (error) {
        if (isCurrent()) message('workspace-error', error.message);
        submit.disabled = false;
      }
    });
    form.prepend(element('h2', 'Participant registration'));
    const name = field(form, teamEvent ? 'Team name' : 'Player name', element('input', '', { type: 'text', maxlength: '80', required: '' }),
      `Required. Up to 80 characters. This ${teamEvent ? 'team' : 'player'} name must be unique within the tournament.`);
    const team = teamEvent ? teamEditor({ element, field, button, name, memberPrefix: 'Team' }) : null;
    if (team) form.append(team.panel);
    actions(form, submit);
  } else {
    content.append(element('p', 'Participant registration is closed.'));
  }
  content.append(element('h2', 'Participants'));
  if (players.length) table(teamEvent ? ['Team', 'Members'] : ['Player'], players.map(name => {
    if (!teamEvent) return [name];
    const team = teams[name];
    const title = element('span', '', { class: 'brand-title' });
    title.append(logoBadge(name, team?.logo), element('strong', name));
    return [title, team?.members.map(member => member.name).join(', ') || '—'];
  }));
  else content.append(element('p', 'No participants yet.'));
  if (matches.length) {
    content.append(element('h2', 'Schedule'));
    const circular = tournament.format === 'round_robin';
    const ordered = orderedFixtures(tournament, matches);
    const codes = fixtureCodes(ordered);
    table(['Match', 'Participants', ...(circular ? [] : ['Round']), 'Local time'],
      ordered.map(entry =>
        [fixtureLabel(entry), matchName(entry.match, codes), ...(circular ? [] : [entry.match.round || '—']), matchTimeText(entry.match)]));
  }
  results(tournament, { players, matches, bracket: champion ? { games: matches, champion } : undefined }, true);
}
