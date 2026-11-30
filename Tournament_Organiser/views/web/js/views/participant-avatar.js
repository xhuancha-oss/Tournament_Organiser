import { setLogoBadge } from './branding.js';

export function participantAvatar(player, seed, logo) {
  const avatar = document.createElement('span');
  avatar.className = 'board-avatar';
  avatar.setAttribute('aria-hidden', 'true');
  const first = Array.from(player || '')[0]?.toUpperCase();
  const suffix = player?.match(/\d+$/)?.[0];
  avatar.textContent = first ? first + (suffix?.slice(-2) ?? '') : '–';
  avatar.style.setProperty('--player-hue', (seed ?? 0) * 47 + 215);
  if (logo) setLogoBadge(avatar, player, logo);
  return avatar;
}
