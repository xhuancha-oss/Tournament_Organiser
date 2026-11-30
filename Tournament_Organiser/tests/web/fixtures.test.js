import test from 'node:test';
import assert from 'node:assert/strict';
import { fixtureLabel, fixtureOrder, missingRoundRobinFixtures, pairKey } from '../../views/web/js/models/fixtures.js';

test('round robin uses local dates and preserves original match selection across views', () => {
  const matches = [
    { home: 'A', away: 'B', starts_at: '2026-11-15T00:00', round: 'Round 3' },
    { home: 'A', away: 'C', starts_at: '', round: 'Round 1' },
    { home: 'B', away: 'C', starts_at: '2026-11-14T16:30:00Z', round: 'Round 2' },
    { home: 'D', away: 'E', starts_at: '2026-11-14T20:00', round: '' },
    { home: 'G', away: 'H', starts_at: '', round: 'Round 10' },
  ];
  const toLocal = time => time.endsWith('Z') ? '2026-11-15T00:30' : time;
  const ordered = fixtureOrder(matches, true, toLocal);
  assert.deepEqual(ordered.map(({ index }) => index), [3, 0, 2, 1, 4]);
  assert.deepEqual(ordered.map(({ group }) => group), ['2026-11-14', '2026-11-15', '2026-11-15', '', '']);
  assert.deepEqual(ordered.map(fixtureLabel), ['Match 1', 'Match 2', 'Match 3', 'Match 4', 'Match 5']);
  assert.equal(ordered[0].match, matches[3]);
});

test('round robin generates every missing pair without creating artificial rounds', () => {
  const players = ['A', 'B', 'C', 'D', 'E'];
  const existing = [{ home: 'B', away: 'A', starts_at: '2026-11-14T15:00', round: '', scores: [3, 3] }];
  const additions = missingRoundRobinFixtures(players, existing);
  assert.equal(additions.length, 9);
  const all = [...existing, ...additions];
  assert.equal(new Set(all.map(({ home, away }) => pairKey(home, away))).size, 10);
  assert.ok(additions.every(match => !match.round && !match.starts_at && !match.scores));
  assert.deepEqual(missingRoundRobinFixtures(players, all), []);
  assert.deepEqual(existing[0].scores, [3, 3]);
});

test('elimination orders manual stages and preserves generated topology and IDs', () => {
  const manual = [{ round: 'Final' }, { round: '' }, { round: 'Semi-finals' }, { round: 'Quarter-finals' }];
  assert.deepEqual(fixtureOrder(manual).map(({ index }) => index), [3, 2, 0, 1]);
  const generated = [{ id: 'W1-3', round: 'Winners round 1' }, { id: 'W2-1', round: 'Winners round 2' }];
  const ordered = fixtureOrder(generated);
  assert.deepEqual(ordered.map(fixtureLabel), ['Match 1', 'Match 2']);
  assert.deepEqual(ordered.map(({ match }) => match.id), ['W1-3', 'W2-1']);
});
