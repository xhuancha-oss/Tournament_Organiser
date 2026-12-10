import { canManage } from '../models/account.js';
import { FORMATS, TOURNAMENT_STATUSES } from '../models/tournament-model.js';
import { toLocalInput } from '../models/local-time.js';
import { logoBadge } from './branding.js';
import { button, content, element, field, link, message, table } from './components.js';

const listFilters = { search: '', status: '', format: '', start: '', sort: '' };
try {
  const saved = JSON.parse(sessionStorage.getItem('tos.tournament-list.filters') || 'null');
  for (const key of Object.keys(listFilters)) {
    if (typeof saved?.[key] === 'string') listFilters[key] = saved[key];
  }
} catch {}

let archiveView = false;

export function tournamentList(tournaments, changeArchive) {
  const tabs = element('div', '', { class: 'matches-nav', role: 'group', 'aria-label': 'Tournament lists' });
  const changeView = archived => { archiveView = archived; show(); };
  const activeTab = button('Active', () => changeView(false));
  const archiveTab = button('Archived', () => changeView(true));
  tabs.append(activeTab, archiveTab);
  if (changeArchive) content.append(tabs);
  else archiveView = false;
  const filters = element('div', '', { class: 'tournament-filters', role: 'search', 'aria-label': 'Find tournaments' });
  const search = field(filters, 'Search by name', element('input', '', {
    type: 'search', placeholder: 'Tournament name', maxlength: '80',
  }));
  const status = field(filters, 'Status', element('select'));
  status.append(element('option', 'All statuses', { value: '' }));
  for (const [value, label] of Object.entries(TOURNAMENT_STATUSES)) status.append(element('option', label, { value }));
  const format = field(filters, 'Format', element('select'));
  format.append(element('option', 'All formats', { value: '' }));
  for (const [value, label] of Object.entries(FORMATS)) format.append(element('option', label, { value }));
  const start = field(filters, 'Starts on or after', element('input', '', { type: 'date' }), '');
  const sort = field(filters, 'Order', element('select'));
  for (const [value, label] of [['', 'Recently created'], ['first', 'Earliest start'], ['last', 'Latest start']]) {
    sort.append(element('option', label, { value }));
  }
  const controls = { search, status, format, start, sort };
  for (const [key, control] of Object.entries(controls)) control.value = listFilters[key];
  const reset = button('Clear filters', clearFilters);
  filters.append(reset);
  const count = element('p', '', { role: 'status', class: 'hint' });
  const listing = element('div');
  content.append(filters, count, listing);
  function clearFilters() {
    for (const control of Object.values(controls)) control.value = '';
    show();
    search.focus();
  }
  function show() {
    for (const [key, control] of Object.entries(controls)) listFilters[key] = control.value;
    try { sessionStorage.setItem('tos.tournament-list.filters', JSON.stringify(listFilters)); } catch {}
    const query = search.value.trim().toLocaleLowerCase();
    activeTab.setAttribute('aria-pressed', String(!archiveView));
    archiveTab.setAttribute('aria-pressed', String(archiveView));
    const visibleTournaments = tournaments.filter(item => Boolean(item.archived) === archiveView);
    const matches = visibleTournaments.filter(item => item.name.toLocaleLowerCase().includes(query) &&
      (!status.value || item.status === status.value) && (!format.value || item.format === format.value) &&
      (!start.value || toLocalInput(item.start_time).slice(0, 10) >= start.value));
    if (sort.value) {
      const direction = sort.value === 'first' ? 1 : -1;
      matches.sort((a, b) => direction * (Date.parse(a.start_time) - Date.parse(b.start_time)));
    }
    count.textContent = `${matches.length} of ${visibleTournaments.length} tournaments`;
    reset.disabled = !Object.values(listFilters).some(Boolean);
    listing.replaceChildren();
    if (!matches.length) {
      const empty = element('div', '', { class: 'tournament-filter-empty' });
      if (!visibleTournaments.length) {
        empty.append(element('p', archiveView ? 'No archived tournaments.' : 'No active tournaments.'));
        if (!archiveView) empty.append(link('Create tournament', 'create'));
      } else {
        empty.append(element('p', 'No tournaments match these filters.'), button('Clear filters', clearFilters));
      }
      listing.append(empty);
      return;
    }
    table(['Tournament', 'Dates', 'Status', 'Participants', 'Progress', 'Action'], matches.map(item => {
      const route = item.status === 'completed' ? ['View results', 'results'] :
        item.status === 'upcoming' && canManage() && !item.archived ? ['Continue setup', 'players'] : ['View matches', 'bracket'];
      const dates = [item.start_time, item.end_time].map(time => toLocalInput(time).slice(0, 10));
      const period = dates[0] === dates[1] ? dates[0] : dates.join(' – ');
      const total = item.total_matches ?? 0;
      const completed = item.completed_matches ?? 0;
      const progress = element('div', `${completed} / ${total} finished`, { class: 'event-progress' });
      if (total) progress.append(element('progress', '', { value: completed, max: total, 'aria-label': 'Matches completed' }));
      const event = element('div', '', { class: 'event-name' });
      const name = link('', 'overview', item.id);
      name.className = 'brand-title tournament-name-link';
      name.append(logoBadge(item.name, item.logo), element('strong', item.name));
      const entry = item.format === 'match_series' ? 'Mixed' : item.entry_type === 'team' ? 'Team' : 'Individual';
      event.append(name, element('small', `${FORMATS[item.format]} · ${entry}`));
      const controls = element('div');
      controls.append(link(route[0], route[1], item.id));
      if (canManage() && !item.archived) {
        const edit = link('Edit details', 'edit', item.id);
        edit.classList.add('btn-ghost');
        edit.setAttribute('aria-label', `Edit details for ${item.name}`);
        controls.append(edit);
      }
      if (changeArchive) {
        const archived = !item.archived;
        const change = button(archived ? 'Archive' : 'Restore', async () => {
          if (archived && !window.confirm(`Archive ${item.name}? Existing results remain available and editing and sign-ups pause until restored.`)) return;
          change.disabled = true;
          message('workspace-error', '');
          try {
            const updated = await changeArchive(item.id, archived);
            if (!listing.isConnected) return;
            Object.assign(item, { ...updated, archived });
            show();
            (archiveView ? archiveTab : activeTab).focus();
            message('workspace-notice', archived ? 'Tournament archived.' : 'Tournament restored.');
          } catch (error) {
            if (listing.isConnected) message('workspace-error', error.message);
          } finally {
            change.disabled = false;
          }
        });
        change.setAttribute('aria-label', `${change.textContent} ${item.name}`);
        controls.append(change);
      }
      return [event, period, element('span', TOURNAMENT_STATUSES[item.status] ?? item.status, { class: 'pill' }),
        String(item.participant_count ?? 0), progress, controls];
    }), listing);
  }
  search.addEventListener('input', show);
  for (const control of [status, format, start, sort]) control.addEventListener('change', show);
  show();
}
