const numberedRound = /^round\s+(\d+)$/i;
const eliminationStages = new Map([
  ['round of 32', 32], ['round of 16', 16], ['quarter-finals', 8], ['quarterfinals', 8],
  ['semi-finals', 4], ['semifinals', 4], ['final', 2], ['grand final', 2],
]);

function compareRounds(a, b) {
  if (!a || !b) return Number(!a) - Number(!b);
  const firstNumber = Number(numberedRound.exec(a)?.[1]);
  const secondNumber = Number(numberedRound.exec(b)?.[1]);
  if (Number.isFinite(firstNumber) && Number.isFinite(secondNumber)) return firstNumber - secondNumber;
  const firstStage = eliminationStages.get(a.toLowerCase());
  const secondStage = eliminationStages.get(b.toLowerCase());
  if (firstStage && secondStage) return secondStage - firstStage;
  const category = (number, stage) => Number.isFinite(number) ? 0 : stage ? 2 : 1;
  return category(firstNumber, firstStage) - category(secondNumber, secondStage);
}

function localOrder(time = '') {
  const value = time ? Date.parse(time) : NaN;
  return Number.isFinite(value) ? value : Infinity;
}

export function fixtureOrder(matches, roundRobin = false, localTime = time => time) {
  if (matches.some(match => match.lineups)) {
    return matches.map((match, index) => ({ index, match, group: match.round, number: index + 1 }));
  }
  const groups = new Map();
  for (const [index, match] of matches.entries()) {
    const round = roundRobin ? localTime(match.starts_at || '').slice(0, 10) : match.round || '';
    if (!groups.has(round)) groups.set(round, []);
    groups.get(round).push({ index, match, group: round });
  }
  const generated = matches.some(match => match.home_label !== undefined || /^[WLG]/.test(match.id ?? ''));
  const ordered = [...groups];
  if (roundRobin) ordered.sort(([a], [b]) => Number(!a) - Number(!b) || a.localeCompare(b));
  else if (!generated) ordered.sort(([a], [b]) => compareRounds(a, b));
  return ordered.flatMap(([, fixtures]) => generated ? fixtures : fixtures.sort((a, b) =>
    (roundRobin ? localTime(a.match.starts_at || '').localeCompare(localTime(b.match.starts_at || '')) : 0) ||
    localOrder(a.match.starts_at) - localOrder(b.match.starts_at) || a.index - b.index
  )).map((fixture, position) => ({ ...fixture, number: position + 1 }));
}

export function fixtureLabel({ number }) {
  return `Match ${number}`;
}

export function fixtureKey(match) {
  return match.link_id ?? match.id;
}

export function pairKey(home, away) {
  return JSON.stringify([home, away].sort());
}

export function missingRoundRobinFixtures(players, existing) {
  const rotation = [...players];
  if (rotation.length % 2) rotation.push(null);
  const matches = [];
  const seen = new Set(existing.map(match => pairKey(match.home, match.away)));
  for (let round = 1; round < rotation.length; round++) {
    for (let slot = 0; slot < rotation.length / 2; slot++) {
      const home = rotation[slot];
      const away = rotation[rotation.length - 1 - slot];
      if (home && away && !seen.has(pairKey(home, away))) {
        matches.push({ home, away, round: '', starts_at: '', scores: null });
      }
    }
    rotation.splice(1, 0, rotation.pop());
  }
  return matches;
}

export function updateEntry(workspace, match, changes) {
  return { bracket: { entries: {
    ...workspace.bracket.entries,
    [match.id]: { ...workspace.bracket.entries[match.id], ...changes },
  } } };
}
