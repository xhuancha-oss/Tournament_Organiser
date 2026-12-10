import { config } from '../config.js';
import { canManage, profile } from '../models/account.js';
import { FORMATS } from '../models/tournament-model.js';
import { listTournaments, loadPublicEvent, loadWorkspace, saveArchiveState, saveTournamentDetails } from '../models/workspace-service.js';
import { $, actions, button, content, element, link, message, signInPrompt } from '../views/components.js';
import { editTournament } from '../views/edit-tournament.js';
import { matchesView } from '../views/matches/board.js';
import { matchDetails } from '../views/matches/detail.js';
import { schedule } from '../views/matches/schedule.js';
import { scores } from '../views/matches/scores.js';
import { myAccount } from '../views/my-account.js';
import { publicEvent } from '../views/public-event.js';
import { results } from '../views/results.js';
import { roster } from '../views/roster.js';
import { tournamentList } from '../views/tournament-list.js';
import { tournamentOverview } from '../views/tournament-overview.js';
import { accountReady } from './account.js';
import { address } from './navigation.js';
import { workspaceSaver } from './workspace-save.js';

const nav = [...document.querySelectorAll('[data-view]')];
const picker = $('active-tournament');
const titles = {
  tournaments: 'Tournaments', overview: 'Tournament overview', create: 'Create tournament', edit: 'Edit tournament details', players: 'Players',
  bracket: 'Matches', 'match-list': 'Matches', schedule: 'Manage schedule', mine: 'My account', scores: 'Scores', results: 'Results', public: 'Tournament overview',
};
let selectedId = '';
let renderId = 0;
let nextNotice = '';
let nextMatchFocus;
const viewCleanups = [];

const renderers = {
  overview: tournamentOverview,
  players: (tournament, workspace, save, { onLeave }) => roster(tournament, workspace, save, onLeave),
  bracket: (tournament, workspace, _save, options) => matchesView(tournament, workspace, options),
  'match-list': (tournament, workspace, _save, options) => matchesView(tournament, workspace, { ...options, list: true }),
  schedule,
  scores,
  results: (tournament, workspace, _save, { detail, matchKey }) => {
    if (detail) matchDetails(tournament, workspace, matchKey, { origin: 'results' });
    else results(tournament, workspace);
  },
};

function navigate(destination, notice, focusMatch) {
  nextNotice = notice;
  nextMatchFocus = focusMatch;
  location.hash = destination;
}

async function render(focus = false, success = '', matchToFocus) {
  const token = ++renderId;
  for (const cleanup of viewCleanups.splice(0)) cleanup();
  const isCurrent = () => token === renderId;
  const [requested, rawId, rawMatch, rawOrigin] = location.hash.slice(1).split('/');
  const origin = ['bracket', 'match-list', 'schedule', 'scores'].includes(rawOrigin) ? rawOrigin : 'bracket';
  const view = Object.prototype.hasOwnProperty.call(titles, requested) ? requested : 'create';
  $('creation-view').hidden = view !== 'create';
  $('management-view').hidden = view === 'create';
  const scoreDetail = view === 'scores' && rawMatch !== undefined;
  const resultDetail = (view === 'results' || view === 'public') && rawMatch !== undefined;
  const title = resultDetail ? 'Match result' : scoreDetail ? 'Match details' : titles[view];
  const page = document.querySelector('.page');
  page.classList.remove('sign-in-page');
  page.classList.toggle('bracket-page', view === 'bracket' || view === 'match-list');
  page.classList.toggle('match-detail-page', scoreDetail || resultDetail);
  document.title = `${title} · Tournament Organiser`;
  $('current-view').textContent = title;
  document.querySelector('.sidebar').hidden = view === 'public';
  const activeView = ['edit', 'overview'].includes(view) ? 'tournaments' : ['schedule', 'match-list'].includes(view) ? 'bracket' : view;
  for (const item of nav) {
    const active = item.dataset.view === activeView;
    item.classList.toggle('is-active', active);
    if (active) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  }
  if (view === 'create') {
    const error = await accountReady;
    if (!isCurrent()) return;
    $('create-sign-in').hidden = canManage();
    $('create-sign-in').replaceChildren();
    if (!canManage()) {
      if (error) $('create-sign-in').append(element('p', error.message));
      else signInPrompt($('create-sign-in'), 'Sign in to create a tournament. You can start a draft here.');
    }
    $('submit-button').disabled = !canManage();
    if (focus) $('creation-view').querySelector('h1').focus();
    return;
  }

  $('management-title').textContent = title;
  if (focus) {
    $('management-title').focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  $('management-summary').textContent = '';
  $('tournament-picker').hidden = true;
  const error = $('workspace-error');
  content.before(error);
  content.replaceChildren();
  message('workspace-error', '');
  message('workspace-notice', 'Loading…');
  try {
    const accountError = await accountReady;
    if (!isCurrent()) return;
    if (view === 'mine') {
      await myAccount(isCurrent, accountError);
      return;
    }
    if (view === 'public') {
      if (!rawId || !/^\d+$/.test(rawId)) throw new Error('Tournament not found.');
      const event = await loadPublicEvent(rawId);
      if (isCurrent()) {
        message('workspace-notice', success);
        if (resultDetail) matchDetails(event.tournament, event, rawMatch, { origin: 'public' });
        else publicEvent(event, isCurrent, notice => render(false, notice));
      }
      return;
    }
    if (accountError && config.mode === 'api') throw accountError;
    const tournaments = await listTournaments();
    if (!isCurrent()) return;
    message('workspace-notice', success);
    if (view === 'tournaments' && (tournaments.length || canManage())) {
      const changeArchive = config.mode === 'api' && canManage()
        ? (id, archived) => saveArchiveState(id, archived, profile.account.id)
        : null;
      tournamentList(tournaments, changeArchive);
      return;
    }
    if (!tournaments.length) {
      content.append(element('p', 'Create a tournament to add players and schedule matches.'));
      actions(content, link('Create tournament', 'create'));
      return;
    }
    const id = rawId ? decodeURIComponent(rawId) : selectedId;
    const tournament = tournaments.find(item => String(item.id) === id) ?? (!rawId ? tournaments[0] : null);
    if (!tournament) {
      message('workspace-error', 'Tournament not found.');
      actions(content, link('View tournaments', 'tournaments'));
      return;
    }
    selectedId = String(tournament.id);
    $('management-summary').textContent = `${tournament.name} · ${FORMATS[tournament.format]}`;
    for (const item of nav) {
      item.href = address(item.dataset.view, renderers[item.dataset.view] ? selectedId : '');
    }
    picker.replaceChildren(...tournaments.map(item =>
      element('option', `${item.name} (#${item.id})`, { value: item.id })));
    picker.value = selectedId;
    picker.onchange = () => { location.hash = address(view, picker.value); };
    $('tournament-picker').hidden = scoreDetail || resultDetail || view === 'edit';
    if (tournament.archived) {
      content.append(element('p', 'Archived · Restore this tournament from Tournaments to make changes.', { class: 'hint' }));
      if (['players', 'schedule', 'edit'].includes(view)) {
        actions(content, link('View matches', 'match-list', tournament.id), link('View results', 'results', tournament.id),
          link('Back to tournaments', 'tournaments'));
        return;
      }
    }
    if (['players', 'schedule', 'edit'].includes(view) && !canManage()) {
      if (accountError) throw accountError;
      signInPrompt(content, 'Sign in to manage this tournament.');
      actions(content, link('View bracket', 'bracket', tournament.id));
      return;
    }
    const workspace = await loadWorkspace(tournament.id);
    if (!isCurrent()) return;
    if (view === 'edit') {
      editTournament(tournament, workspace, async changes => {
        const changed = Object.keys(changes).length > 0;
        if (changed) await saveTournamentDetails(tournament.id, changes, profile.account?.id);
        if (isCurrent()) navigate(address('tournaments'), changed ? 'Tournament details saved.' : '');
      });
      return;
    }
    const save = workspaceSaver(tournament, workspace, {
      isCurrent,
      navigate,
      reload: notice => render(false, notice),
    });
    renderers[view](tournament, workspace, save, {
      onLeave: cleanup => viewCleanups.push(cleanup),
      matchKey: rawMatch,
      detail: rawMatch !== undefined,
      explicit: rawMatch !== undefined,
      origin,
      showAll: matchToFocus !== undefined,
    });
    if (matchToFocus !== undefined) {
      const item = content.querySelector(`[data-match-index="${matchToFocus}"]`);
      if (item) {
        item.classList.add('updated-match');
        item.querySelector('a')?.focus({ preventScroll: true });
        item.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    }
  } catch (error) {
    if (isCurrent()) {
      message('workspace-notice', '');
      message('workspace-error', error.message);
      actions(content, button('Retry', () => render()));
    }
  }
}

window.addEventListener('hashchange', () => {
  const notice = nextNotice;
  const match = nextMatchFocus;
  nextNotice = '';
  nextMatchFocus = undefined;
  render(true, notice, match);
});
render();
