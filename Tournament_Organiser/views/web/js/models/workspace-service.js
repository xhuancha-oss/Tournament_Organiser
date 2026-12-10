import { config } from '../config.js';
import { TOURNAMENTS_KEY } from './tournament-service.js';

const empty = () => ({ version: 0, players: [], matches: [] });
const workspaceKey = id => `tos.tournament.workspace.${id}`;

export class WorkspaceError extends Error {
  constructor(message, status, fieldErrors = {}) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

async function request(path, options) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);
  try {
    const response = await fetch(path, { ...options, signal: controller.signal });
    const data = await response.json().catch(() => null);
    // Domain-level 404s include field errors; a route-level 404 lacks the workspace API.
    if (response.status === 404 && path.endsWith('/workspace') && !data?.errors) {
      throw new WorkspaceError('The running backend does not have the match configuration API. Stop it with Ctrl+C, run python3 -m server.run from the project root, then retry.', 404);
    }
    if (!response.ok) {
      throw new WorkspaceError(data?.message || `Request failed (HTTP ${response.status}).`, response.status, data?.errors);
    }
    if (controller.signal.aborted) throw new Error('Response timed out');
    if (!data || typeof data !== 'object') {
      throw new WorkspaceError('The server returned an invalid response.', response.status);
    }
    return data;
  } catch (error) {
    if (controller.signal.aborted) {
      const hint = options?.method === 'PUT' ? ' Reload this tournament to check whether your changes were saved.' : ' Try loading the tournament again.';
      throw new WorkspaceError('The server took too long to respond.' + hint, 408);
    }
    if (error instanceof WorkspaceError) throw error;
    throw new WorkspaceError('Could not reach the tournament server. Check that it is running.', 0);
  } finally {
    clearTimeout(timer);
  }
}

export async function listTournaments() {
  if (config.mode === 'local') {
    return JSON.parse(localStorage.getItem(TOURNAMENTS_KEY) || '[]').slice().reverse();
  }
  return (await request(config.endpoint)).tournaments;
}

export function saveArchiveState(id, archived, accountId) {
  return request(`${config.endpoint}/${id}/archive`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ archived, account_id: accountId }),
  });
}

export async function loadWorkspace(id) {
  if (config.mode === 'local') {
    return readLocalWorkspace(id);
  }
  return request(`${config.endpoint}/${id}/workspace`);
}

function readLocalWorkspace(id) {
  const workspace = JSON.parse(localStorage.getItem(workspaceKey(id)) || 'null') || empty();
  workspace.matches.forEach((match, index) => { match.id ??= `m-legacy-${index}`; });
  return workspace;
}

export function datesLocked(workspace) {
  return Boolean(workspace.bracket || workspace.matches.length);
}

export async function saveTournamentDetails(id, changes, accountId) {
  if (config.mode === 'local') {
    const tournaments = JSON.parse(localStorage.getItem(TOURNAMENTS_KEY) || '[]');
    const tournament = tournaments.find(item => item.id === id);
    if (!tournament) throw new WorkspaceError('Tournament not found.', 404);
    if ((changes.start_time || changes.end_time) && datesLocked(readLocalWorkspace(id))) {
      throw new WorkspaceError('Tournament dates are locked once matches are scheduled.', 409);
    }
    Object.assign(tournament, changes);
    localStorage.setItem(TOURNAMENTS_KEY, JSON.stringify(tournaments));
    return tournament;
  }
  return request(`${config.endpoint}/${id}/details`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...changes, account_id: accountId }),
  });
}

export async function saveWorkspace(id, workspace, playerCount, accountId) {
  if (config.mode === 'local') {
    const current = readLocalWorkspace(id);
    if (current.version !== workspace.version) {
      throw new WorkspaceError('This tournament changed in another tab. Reload it and try again.', 409);
    }
    const rosterLocked = workspace.roster_locked || current.matches.some(match => match.scores);
    const tournaments = JSON.parse(localStorage.getItem(TOURNAMENTS_KEY) || '[]');
    const isRoundRobin = tournaments.find(item => item.id === id)?.format === 'round_robin';
    if (isRoundRobin && rosterLocked && JSON.stringify(current.players) !== JSON.stringify(workspace.players)) {
      throw new WorkspaceError('The round robin roster is locked after the first saved score.', 400);
    }
    const matches = workspace.matches.map(match => match.id ? match : { ...match, id: `m-${crypto.randomUUID()}` });
    const saved = { ...workspace, matches, version: workspace.version + 1 };
    if (isRoundRobin && (rosterLocked || matches.some(match => match.scores))) saved.roster_locked = true;
    localStorage.setItem(workspaceKey(id), JSON.stringify(saved));
    return saved;
  }
  const payload = { ...workspace, account_id: accountId, player_count: playerCount };
  const saved = await request(`${config.endpoint}/${id}/workspace`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (playerCount !== undefined &&
      (!Array.isArray(saved.players) || saved.players.length !== playerCount ||
        saved.players.some((name, index) => name !== workspace.players[index]))) {
    throw new WorkspaceError('The server did not confirm the saved roster. Reload to check the stored names.', 409);
  }
  return saved;
}

export function loadPublicEvent(id) {
  return request(`/api/public/tournaments/${id}`);
}

export function registerParticipant(id, name, team) {
  return request(`/api/public/tournaments/${id}/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, team }),
  });
}

export async function loadBracketPreview(format, size) {
  const query = new URLSearchParams({ format, size });
  return (await request(`${config.endpoint}/bracket-preview?${query}`)).games;
}
