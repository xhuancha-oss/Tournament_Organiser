import test from 'node:test';
import assert from 'node:assert/strict';
import { validateTournament, toPayload } from '../../views/web/js/models/tournament-model.js';
import { createTournament, TOURNAMENTS_KEY } from '../../views/web/js/models/tournament-service.js';

const valid = { name: '  Campus Open  ', start_time: '2026-11-20T09:00', end_time: '2026-11-20T18:00', format: 'single_elimination', description: ' Welcome players ' };
const api = { mode: 'api', endpoint: '/api/tournaments', timeoutMs: 100 };
function memoryStorage(initial) {
  const records = new Map(initial ? [[TOURNAMENTS_KEY, initial]] : []);
  return { getItem: key => records.get(key) ?? null, setItem: (key, value) => records.set(key, value) };
}

test('required, blank name, invalid format and length validation', () => {
  assert.deepEqual(validateTournament(valid), {});
  assert.deepEqual(Object.keys(validateTournament({ name: '  ', format: 'invalid' })), ['name', 'start_time', 'end_time', 'format']);
  assert.ok(validateTournament({ ...valid, name: 'a'.repeat(81) }).name);
  assert.ok(validateTournament({ ...valid, description: 'a'.repeat(1001) }).description);
  assert.ok(validateTournament({ ...valid, format: 'toString' }).format);
});

test('end time must be strictly later than start time', () => {
  for (const end_time of ['2026-11-19T09:00', valid.start_time, 'invalid']) {
    assert.ok(validateTournament({ ...valid, end_time }).end_time);
  }
});

test('submitted values are trimmed and device local time is converted to UTC', () => {
  const payload = toPayload(valid);
  assert.equal(payload.name, 'Campus Open');
  assert.equal(payload.description, 'Welcome players');
  assert.equal(payload.start_time, new Date(valid.start_time).toISOString());
  assert.throws(() => toPayload({ ...valid, name: '' }));
});

test('local creation keeps existing records and generates a separate ID', async () => {
  const storage = memoryStorage();
  const first = await createTournament(toPayload(valid), { mode: 'local' }, { storage });
  const second = await createTournament(toPayload(valid), { mode: 'local' }, { storage });
  assert.notEqual(first.id, second.id);
  assert.equal(first.status, 'upcoming');
  assert.equal(JSON.parse(storage.getItem(TOURNAMENTS_KEY)).length, 2);
});

test('corrupted local storage or a failed write reports no success and overwrites nothing', async () => {
  const storage = memoryStorage('{bad json');
  await assert.rejects(createTournament(toPayload(valid), { mode: 'local' }, { storage }), /Local save failed/);
  assert.equal(storage.getItem(TOURNAMENTS_KEY), '{bad json');
  await assert.rejects(createTournament(toPayload(valid), { mode: 'local' }, { storage: { getItem: () => '[]', setItem: () => { throw new Error('Quota'); } } }), /Local save failed/);
});

test('API sends JSON and accepts the agreed response', async () => {
  const payload = toPayload(valid);
  const record = await createTournament(payload, api, { fetchImpl: async (url, options) => {
    assert.equal(url, api.endpoint);
    assert.equal(options.method, 'POST');
    assert.equal(options.headers['Content-Type'], 'application/json');
    assert.deepEqual(JSON.parse(options.body), payload);
    return new Response(JSON.stringify({ tournament: { ...payload, id: 12 } }), { status: 201 });
  } });
  assert.equal(record.id, 12);
});

test('backend field errors are preserved and a failure never falls back to a local save', async () => {
  const storage = memoryStorage();
  await assert.rejects(createTournament(toPayload(valid), api, { storage, fetchImpl: async () => new Response(JSON.stringify({ message: 'Name already exists', errors: { name: 'Choose another tournament name' } }), { status: 409 }) }), error => {
    assert.equal(error.message, 'Name already exists');
    assert.equal(error.fieldErrors.name, 'Choose another tournament name');
    return true;
  });
  assert.equal(storage.getItem(TOURNAMENTS_KEY), null);
});

test('non-JSON response, network error and missing ID all report correctly', async () => {
  const payload = toPayload(valid);
  await assert.rejects(createTournament(payload, api, { fetchImpl: async () => new Response('Internal Server Error', { status: 500 }) }), /HTTP 500/);
  await assert.rejects(createTournament(payload, api, { fetchImpl: async () => { throw new TypeError('Network'); } }), /Cannot reach the server/);
  await assert.rejects(createTournament(payload, api, { fetchImpl: async () => new Response('{}') }), /did not return a valid tournament ID/);
});

test('a timeout aborts the request and reminds the user to verify the result', async () => {
  await assert.rejects(createTournament(toPayload(valid), { ...api, timeoutMs: 5 }, { fetchImpl: (url, { signal }) => new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(new Error('Aborted')))) }), /Request timed out/);
});
