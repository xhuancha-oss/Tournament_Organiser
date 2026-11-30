import { FORMATS } from '../models/tournament-model.js';
import { setLogoBadge } from './branding.js';
import { $ } from './components.js';

export function displayTime(value) {
  if (!value || !Number.isFinite(new Date(value).getTime())) return 'Not set';
  return new Intl.DateTimeFormat('en-GB', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(value));
}

export function renderCreationPreview(data) {
  $('preview-name').textContent = data.name.trim() || 'Your next great tournament';
  const badge = $('preview-logo');
  badge.classList.remove('has-logo');
  setLogoBadge(badge, data.name, data.logo);
  $('remove-tournament-logo').hidden = !data.logo;
  $('preview-entry-type').textContent = data.entry_type === 'team' ? 'Team' : 'Individual';
  $('preview-format').textContent = FORMATS[data.format] || 'Not selected';
  $('preview-start').textContent = displayTime(data.start_time);
  $('preview-end').textContent = displayTime(data.end_time);
  $('preview-description').textContent = data.description.trim();
  $('preview-description').hidden = !data.description.trim();
  $('name-count').textContent = `${data.name.length} / 80`;
  $('description-count').textContent = `${data.description.length} / 1000`;
}
