import test from 'node:test';
import assert from 'node:assert/strict';
import { dependentGames } from '../../views/web/js/models/score-impact.js';

test('clearing a score identifies later games in both paths, including a reset final', () => {
  const games = [
    { id: 'W1' }, { id: 'W2' },
    { id: 'W3', home_label: 'Winner of W1', away_label: 'Winner of W2' },
    { id: 'L1', home_label: 'Loser of W1', away_label: 'Loser of W2' },
    { id: 'GF', home_label: 'Winner of W3', away_label: 'Winner of L1' },
    { id: 'GF2', home_label: 'Winner of W3', away_label: 'Winner of L1' },
  ];
  assert.deepEqual(dependentGames(games, games[0]).map(game => game.id), ['W3', 'L1', 'GF', 'GF2']);
  assert.deepEqual(dependentGames(games, games[4]).map(game => game.id), ['GF2']);
  assert.deepEqual(dependentGames(games, games[5]), []);
});
