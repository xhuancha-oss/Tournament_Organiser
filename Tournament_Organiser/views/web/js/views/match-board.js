import { sideAvatars } from './participant-avatar.js';
import { fixtureLabel, fixtureOrder } from '../models/fixtures.js';

function node(tag, className, text = '') {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

function roundName(round, finalWinnerRound, hasLowerBracket) {
  const winnerRound = /^Winners round (\d+)$/.exec(round);
  if (!winnerRound || hasLowerBracket) return round;
  const roundsToFinal = finalWinnerRound - Number(winnerRound[1]);
  return ['Final', 'Semi-finals', 'Quarter-finals'][roundsToFinal] ?? round;
}

function addLine(layer, x, y, width, height) {
  const line = node('span', 'board-line');
  Object.assign(line.style, {
    left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px`,
  });
  layer.append(line);
}

export function renderMatchBoard(parent, matches, { generated, roundRobin, name, playerNames, teams, matchHref, localTime, list, previewNames }) {
  const scroll = node('div', 'board-scroll');
  if (!list) scroll.tabIndex = 0;
  scroll.setAttribute('role', 'region');
  scroll.setAttribute('aria-label', `Matches for ${name}`);
  const board = node('div', list ? 'match-board match-board-list' : 'match-board');
  board.classList.toggle('board-fixed', !generated);
  const layer = node('div', 'board-lines');
  layer.setAttribute('aria-hidden', 'true');
  board.append(layer);
  const rounds = new Map();
  const fixtures = fixtureOrder(matches, roundRobin, localTime);
  const codes = new Map(fixtures.filter(({ match }) => match.id).map(fixture => [fixture.match.id, fixtureLabel(fixture)]));
  for (const fixture of fixtures) {
    const round = (fixture.match.lineups ? 'Match series' : fixture.group) || (roundRobin ? 'Date to be scheduled' : 'Unassigned round');
    if (!rounds.has(round)) rounds.set(round, []);
    rounds.get(round).push(fixture);
  }

  const doubleElimination = matches.some(match => match.id === 'GF');
  const lanes = new Map();
  if (doubleElimination && !list) board.classList.add('match-board-lanes');
  else board.style.setProperty('--rounds', rounds.size);
  board.classList.toggle('board-single-group', rounds.size === 1);
  const seeds = new Map(playerNames.map((player, index) => [player, index]));
  const cards = new Map();
  const connectors = [];
  const finalWinnerRound = Math.max(0, ...matches.map(match => Number(/^W(\d+)-/.exec(match.id)?.[1] ?? 0)));

  for (const [round, fixtures] of rounds) {
    const column = node('section', 'board-round');
    let columns = board;
    if (doubleElimination && !list) {
      const lane = round.startsWith('Winners') ? 'Upper bracket' : round.startsWith('Lower') ? 'Lower bracket' : 'Finals';
      if (!lanes.has(lane)) {
        const group = node('section', 'board-lane');
        columns = node('div', 'board-lane-columns');
        group.append(node('h2', 'board-lane-name', lane), columns);
        board.append(group);
        lanes.set(lane, columns);
      } else {
        columns = lanes.get(lane);
      }
      columns.style.setProperty('--rounds', columns.children.length + 1);
    }
    const previousColumn = columns.lastElementChild;
    columns.append(column);
    const title = generated ? roundName(round, finalWinnerRound, doubleElimination) : round;
    column.append(node(columns === board ? 'h2' : 'h3', 'board-round-name', title));
    const slots = node('div', 'board-slots');
    for (const { match, index, number } of fixtures) {
      const fixture = node('div', 'board-fixture');
      fixture.dataset.matchIndex = index;
      const card = node(matchHref ? 'a' : 'div', 'board-match');
      if (matchHref) card.href = matchHref(match);
      const metadata = node('div', 'board-match-meta');
      const sides = [[match.home, match.home_label], [match.away, match.away_label]];
      for (const [side, [player, sourceLabel]] of sides.entries()) {
        const sourceMatch = /^(Winner|Loser) of (\S+)$/.exec(sourceLabel);
        const sourceId = sourceMatch?.[2];
        const source = codes.get(sourceId);
        const placeholder = source ? `${sourceMatch[1]} of ${source}` : sourceLabel;
        const seed = previewNames && /^Seed (\d+)$/.exec(player)?.[1];
        const label = (seed && previewNames[Number(seed) - 1]) || player || placeholder || 'Participant TBD';
        const row = node('span', 'board-player');
        if (!player || seed) row.classList.add('board-player-pending');
        const avatar = sideAvatars(seed ? null : player, seeds.get(player), (match.lineups ?? teams)?.[player]);
        if (seed) avatar.textContent = seed;
        const playerName = node('span', 'board-player-name', label);
        playerName.title = label;
        if (seed) playerName.dataset.seed = seed;
        const score = node('strong', 'board-score', match.scores?.[side] ?? '—');
        if (match.scores && match.scores[side] > match.scores[1 - side]) score.classList.add('board-winner');
        row.append(avatar, playerName, score);
        card.append(row);

        const sourceCard = generated ? cards.get(sourceId) : null;
        // Draw links between consecutive columns. Cross-bracket sources are named in the slots.
        if (!list && sourceCard && sourceCard.column === previousColumn) connectors.push({ source: sourceCard.card, target: row });
      }
      const time = localTime(match.starts_at ?? '').replace('T', ' ');
      const status = match.conditional ? 'If needed' : previewNames ? 'Preview' :
        match.scores ? 'Scored' : match.home && match.away ? 'Awaiting score' : 'Awaiting players';
      const timeLabel = time && (roundRobin ? time.slice(11) : time);
      const statusText = node('span', 'board-match-status', status);
      statusText.title = status;
      metadata.append(
        node('span', 'board-match-number', fixtureLabel({ number })),
        node('span', 'board-match-time', match.conditional ? 'If the lower bracket wins the grand final' : timeLabel || (match.lineups ? match.round : 'Time TBD')),
        statusText,
      );
      card.prepend(metadata);
      fixture.append(card);
      slots.append(fixture);
      if (generated) cards.set(match.id, { card, column });
    }
    column.append(slots);
  }
  scroll.append(board);
  parent.append(scroll);

  if (!connectors.length) return undefined;
  function drawConnectors() {
    layer.replaceChildren();
    const origin = board.getBoundingClientRect();
    for (const { source, target } of connectors) {
      const from = source.getBoundingClientRect();
      const to = target.getBoundingClientRect();
      const start = from.right - origin.left;
      const end = to.left - origin.left;
      const mid = (start + end) / 2;
      const y1 = source.querySelector('.board-player').getBoundingClientRect().bottom - origin.top;
      const y2 = (to.top + to.bottom) / 2 - origin.top;
      addLine(layer, start, y1, mid - start, 2);
      addLine(layer, mid, Math.min(y1, y2), 2, Math.abs(y2 - y1) + 2);
      addLine(layer, mid, y2, end - mid, 2);
    }
  }
  const observer = new ResizeObserver(drawConnectors);
  observer.observe(board);
  return observer;
}
