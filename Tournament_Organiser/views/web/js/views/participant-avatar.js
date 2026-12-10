import { setLogoBadge } from './branding.js';
import { element } from './components.js';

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

export function sideAvatars(player, seed, lineup) {
  if (lineup?.logo) return participantAvatar(player, seed, lineup.logo);
  const portraits = lineup?.members.filter(member => member.logo) ?? [];
  if (!portraits.length) return participantAvatar(player, seed);
  const group = element('span', '', { class: 'side-portraits' });
  for (const { name, logo } of portraits) {
    const portrait = participantAvatar(name, seed, logo);
    portrait.title = name;
    group.append(portrait);
  }
  return group;
}
