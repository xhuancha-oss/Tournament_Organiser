import { loadBracketPreview } from '../models/workspace-service.js';
import { renderMatchBoard } from './match-board.js';
import { button, element } from './components.js';

export function rosterBracketPreview(tournament, section, count, entries, onLeave) {
  const participant = tournament.entry_type === 'team' ? 'team' : 'player';
  const heading = element('h3', 'Bracket preview');
  const hint = element('p', tournament.format === 'double_elimination'
    ? `The first loss sends a ${participant} to the lower bracket. The second loss eliminates them. A lower-bracket win in the grand final triggers a reset.`
    : 'Enter names in seed order below to see the opening matchups.');
  const output = element('div');
  section.append(heading, hint, output);
  const requests = new Map();
  let requestedSize;
  let previewObserver;
  onLeave(() => previewObserver?.disconnect());
  return async () => {
    const size = Number(count.value);
    if (size !== requestedSize) {
      requestedSize = size;
      previewObserver?.disconnect();
      const placeholder = size < 2 ? `Choose at least two ${participant}s to preview the bracket.` : 'Loading bracket…';
      output.replaceChildren(element('p', placeholder, { role: 'status', class: 'hint' }));
    }
    if (size < 2) return;
    if (!requests.has(size)) requests.set(size, loadBracketPreview(tournament.format, size));
    try {
      const games = await requests.get(size);
      if (!section.isConnected || size !== requestedSize) return;
      const names = entries.slice(0, size).map(({ name }) => name.value.trim());
      if (output.querySelector('.match-board')) {
        for (const label of output.querySelectorAll('[data-seed]')) {
          const name = names[Number(label.dataset.seed) - 1] || `Seed ${label.dataset.seed}`;
          label.textContent = label.title = name;
        }
        return;
      }
      output.replaceChildren();
      previewObserver = renderMatchBoard(output, games, {
        generated: true, name: tournament.name, playerNames: [], previewNames: names,
        localTime: time => time, list: false,
      });
    } catch (error) {
      requests.delete(size);
      if (section.isConnected && size === requestedSize) {
        output.replaceChildren(element('p', error.message, { role: 'alert' }),
          button('Retry preview', () => {
            requestedSize = undefined;
            count.dispatchEvent(new Event('change'));
          }));
      }
    }
  };
}
