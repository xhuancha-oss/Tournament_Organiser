import {STATUS} from '../models/store.js';

export function statusClass(status) {
  if (status === STATUS.done) return 'pill pill-ok';
  if (status === STATUS.live) return 'pill pill-live';
  return 'pill';
}

export function escapeHtml(value) {
  return String(value)
    .replace(/&/g,'&amp;')
    .replace(/</g,'&lt;')
    .replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;');
}

export function formatDate(iso) {
  return new Date(iso).toLocaleDateString('en-GB', {day:'2-digit', month:'short', year:'numeric'});
}

export function alertInto(node, message, ok = true) {
  node.textContent = message;
  node.className = ok ? 'alert alert-ok' : 'alert alert-error';
  node.hidden = false;
}
