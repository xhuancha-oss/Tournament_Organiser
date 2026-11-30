import test from 'node:test';
import assert from 'node:assert/strict';
import { standingsFor, eliminationPlacements } from '../../views/web/js/models/results.js';

test('standings preserve zero, share ties, and stay provisional until all pairs have scores', () => {
  const matches = [
    { home: 'A', away: 'B', scores: [0, 0] },
    { home: 'A', away: 'C', scores: null },
    { home: 'B', away: 'C', scores: null },
  ];
  const standings = standingsFor(['A', 'B', 'C'], matches);
  assert.deepEqual(standings.rows.map(row => [row.rank, row.played, row.points]), [[1, 1, 1], [1, 1, 1], [3, 0, 0]]);
  assert.equal(standings.final, false);
  matches[1].scores = [0, 3];
  matches[2].scores = [0, 1];
  const final = standingsFor(['A', 'B', 'C'], matches);
  assert.equal(final.final, true);
  assert.deepEqual(final.rows.map(row => row.name), ['C', 'B', 'A']);
});

test('elimination uses the grand-final reset for placements and does not assign third place', () => {
  const games = [
    { id: 'GF', home: 'A', away: 'B', scores: [0, 2] },
    { id: 'GF2', home: 'A', away: 'B', scores: [2, 0] },
  ];
  assert.deepEqual(eliminationPlacements(games, 'A'), { champion: 'A', runner_up: 'B' });
  assert.equal(eliminationPlacements(games, null), null);
});
