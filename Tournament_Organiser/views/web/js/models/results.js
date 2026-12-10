import { pairKey } from './fixtures.js';

export const STANDINGS_RULES = 'Win: 3 points. Draw: 1 point. Loss: 0 points. Ties are broken by score difference, then points scored. Players still tied share a rank.';

export function standingsFor(players, matches) {
  const participants = new Map(players.map(name =>
    [name, { name, played: 0, wins: 0, draws: 0, losses: 0, scored: 0, conceded: 0 }]));
  const pairs = new Set();
  for (const { home, away, scores } of matches) {
    if (!scores) continue;
    const first = participants.get(home);
    const second = participants.get(away);
    if (!first || !second) continue;
    const key = pairKey(home, away);
    if (pairs.has(key)) continue;
    pairs.add(key);
    const [a, b] = scores;
    first.played++;
    second.played++;
    first.scored += a;
    second.scored += b;
    first.conceded += b;
    second.conceded += a;
    if (a === b) {
      first.draws++;
      second.draws++;
    } else {
      (a > b ? first : second).wins++;
      (a > b ? second : first).losses++;
    }
  }

  const order = (a, b) => b.points - a.points || b.difference - a.difference || b.scored - a.scored;
  const rows = [...participants.values()].map(player => ({
    ...player, points: player.wins * 3 + player.draws, difference: player.scored - player.conceded,
  })).sort((a, b) => order(a, b) || a.name.localeCompare(b.name));
  const ranked = rows.map((player, index) => ({ ...player, rank: index + 1 }));
  for (let i = 1; i < ranked.length; i++) {
    if (order(ranked[i - 1], ranked[i]) === 0) ranked[i].rank = ranked[i - 1].rank;
  }
  const total = players.length * (players.length - 1) / 2;
  return { rows: ranked, completed: pairs.size, total, final: total > 0 && pairs.size === total };
}

export function eliminationPlacements(matches, champion) {
  if (!champion) return null;
  const final = matches.find(match => match.id === 'GF2') ??
    matches.find(match => match.id === 'GF') ?? matches.at(-1);
  if (!final?.scores || ![final.home, final.away].includes(champion)) return null;
  return { champion, runner_up: final.home === champion ? final.away : final.home };
}

export function standingsLeaders(standings) {
  return standings.final ? standings.rows.filter(player => player.rank === 1).map(player => player.name) : [];
}

export function csvRows(rows) {
  return rows.map(row => row.map(value => {
    const text = String(value ?? '');
    const safe = typeof value === 'string' && /^[\s]*[=+@-]|^[\t\r\n]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  }).join(',')).join('\r\n');
}
