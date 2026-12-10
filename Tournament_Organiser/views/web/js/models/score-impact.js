export function dependentGames(games, source) {
  const affected = new Set([source.id]);
  const dependencies = game => [game.home_label, game.away_label]
    .map(label => /^(?:Winner|Loser) of (\S+)$/.exec(label)?.[1]);
  // Brackets are stored in progression order. The grand final can also
  // enable or remove the reset match without changing its participants.
  for (const game of games) {
    if (dependencies(game).some(id => affected.has(id)) || (game.id === 'GF2' && affected.has('GF'))) {
      affected.add(game.id);
    }
  }
  return games.filter(game => game.id !== source.id && affected.has(game.id));
}
