import { canManage } from '../models/account.js';
import { FORMATS } from '../models/tournament-model.js';
import { toLocalInput } from '../models/local-time.js';
import { logoBadge } from './branding.js';
import { content, element, field, link, table } from './components.js';

const listFilters = { search: '', status: '' };
try {
  const saved = JSON.parse(sessionStorage.getItem('tos.tournament-list.filters') || 'null');
  if (typeof saved?.search === 'string') listFilters.search = saved.search;
  if (typeof saved?.status === 'string') listFilters.status = saved.status;
} catch {}
const statuses = { upcoming: 'Setup', scheduled: 'Scheduled', in_progress: 'In progress', completed: 'Completed' };

export function tournamentList(tournaments) {
  const filters = element('div', '', { class: 'tournament-filters', role: 'search', 'aria-label': 'Find tournaments' });
  const search = field(filters, 'Search by name', element('input', '', {
    type: 'search', placeholder: 'Tournament name', maxlength: '80',
  }));
  const status = field(filters, 'Status', element('select'));
  status.append(element('option', 'All statuses', { value: '' }));
  for (const [value, label] of Object.entries(statuses)) status.append(element('option', label, { value }));
  search.value = listFilters.search;
  status.value = listFilters.status;
  const count = element('p', '', { role: 'status', class: 'hint' });
  const listing = element('div');
  content.append(filters, count, listing);
  function show() {
    listFilters.search = search.value;
    listFilters.status = status.value;
    try { sessionStorage.setItem('tos.tournament-list.filters', JSON.stringify(listFilters)); } catch {}
    const query = search.value.trim().toLocaleLowerCase();
    const matches = tournaments.filter(item => item.name.toLocaleLowerCase().includes(query) &&
      (!status.value || item.status === status.value));
    count.textContent = `${matches.length} of ${tournaments.length} tournaments`;
    listing.replaceChildren();
    if (!matches.length) {
      listing.append(element('p', 'No tournaments match these filters.'));
      return;
    }
    table(['Tournament', 'Dates', 'Status', 'Participants', 'Progress', 'Action'], matches.map(item => {
      const route = item.status === 'completed' ? ['View results', 'results'] :
        item.status === 'upcoming' && canManage() ? ['Continue setup', 'players'] : ['View matches', 'bracket'];
      const dates = [item.start_time, item.end_time].map(time => toLocalInput(time).slice(0, 10));
      const period = dates[0] === dates[1] ? dates[0] : dates.join(' – ');
      const total = item.total_matches ?? 0;
      const completed = item.completed_matches ?? 0;
      const progress = element('div', `${completed} / ${total} finished`, { class: 'event-progress' });
      if (total) progress.append(element('progress', '', { value: completed, max: total, 'aria-label': 'Matches completed' }));
      const event = element('div', '', { class: 'event-name' });
      const name = element('span', '', { class: 'brand-title' });
      name.append(logoBadge(item.name, item.logo), element('strong', item.name));
      event.append(name, element('small', `${FORMATS[item.format]} · ${item.entry_type === 'team' ? 'Team' : 'Individual'}`));
      return [event, period, element('span', statuses[item.status] ?? item.status, { class: 'pill' }),
        String(item.participant_count ?? 0), progress, link(route[0], route[1], item.id)];
    }), listing);
  }
  search.addEventListener('input', show);
  status.addEventListener('change', show);
  show();
}
