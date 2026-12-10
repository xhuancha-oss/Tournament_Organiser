export const TOURNAMENTS_KEY = 'tos.tournaments.v1';

export class TournamentError extends Error {
  constructor(message, fieldErrors = {}) {
    super(message);
    this.name = 'TournamentError';
    this.fieldErrors = fieldErrors;
  }
}

// storage and fetchImpl can be injected for team integration and automated tests.
export async function createTournament(payload, config, { storage, fetchImpl = globalThis.fetch, requestKey } = {}) {
  if (config.mode === 'local') {
    try {
      storage ??= globalThis.localStorage;
      const records = JSON.parse(storage.getItem(TOURNAMENTS_KEY) || '[]');
      if (!Array.isArray(records)) throw new Error('Invalid local data');
      const record = { ...payload, id: crypto.randomUUID(), status: 'upcoming', created_at: new Date().toISOString() };
      storage.setItem(TOURNAMENTS_KEY, JSON.stringify([...records, record]));
      return record;
    } catch {
      throw new TournamentError('Local save failed. Browser storage may be full, disabled or the existing data may be corrupted. Keep the form content and try again.');
    }
  }
  if (config.mode !== 'api') throw new TournamentError('Invalid submit mode configuration. Check config.js.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs || 15000);
  try {
    const response = await fetchImpl(config.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json',
        ...(requestKey ? { 'Idempotency-Key': requestKey } : {}) },
      credentials: 'same-origin',
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      throw new TournamentError(
        typeof data?.message === 'string' ? data.message : `Creation failed (HTTP ${response.status}). Please try again later.`,
        data?.errors && typeof data.errors === 'object' ? data.errors : {},
      );
    }
    const record = data?.tournament || data;
    if (!record || typeof record !== 'object' || !record.id) {
      throw new TournamentError('The server responded but did not return a valid tournament ID. Check whether the tournament was created first to avoid duplicate submissions.');
    }
    return record;
  } catch (error) {
    if (error instanceof TournamentError) throw error;
    if (controller.signal.aborted) throw new TournamentError('Request timed out. Confirm whether the tournament was created, then try to submit again.');
    throw new TournamentError('Cannot reach the server. Check the network and endpoint configuration. Form content has been kept.');
  } finally {
    clearTimeout(timer);
  }
}
