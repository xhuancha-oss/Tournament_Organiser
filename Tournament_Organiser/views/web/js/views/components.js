import { address, rememberSignInReturn } from '../controllers/navigation.js';
import { guideField, validateForm } from './input-validation.js';

export const $ = id => document.getElementById(id);
export const content = $('workspace-content');

export function element(tag, text = '', attributes = {}) {
  const node = document.createElement(tag);
  node.textContent = text;
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
}

export function button(text, action, style = 'btn-ghost') {
  const node = element('button', text, { type: 'button', class: `btn ${style}`.trim() });
  node.addEventListener('click', action);
  return node;
}

export function link(text, view, id = '') {
  return element('a', text, { class: 'btn', href: address(view, id) });
}

export function signInLink(returnTo = location.hash || '#create') {
  const entry = link('Sign in', 'mine');
  entry.addEventListener('click', () => { rememberSignInReturn(returnTo); });
  return entry;
}

export function signInPrompt(parent, text) {
  const panel = element('div', '', { class: 'access-prompt' });
  panel.append(element('p', text), signInLink());
  parent.append(panel);
}

export function message(id, text) {
  $(id).textContent = text;
  $(id).hidden = !text;
}

export function field(parent, label, control, hint) {
  const row = element('label', '', { class: 'field' });
  row.append(element('span', label), control);
  parent.append(row);
  control.setAttribute('aria-label', label);
  if (control.type !== 'checkbox') guideField(control, hint === undefined ? {} : { hint });
  return control;
}

export function table(headers, rows, parent = content) {
  const wrapper = element('div', '', { class: 'workspace-table' });
  const grid = element('table', '', { role: 'table' });
  const head = grid.createTHead().insertRow();
  head.parentElement.setAttribute('role', 'rowgroup');
  head.setAttribute('role', 'row');
  headers.forEach(text => head.append(element('th', text, { scope: 'col', role: 'columnheader' })));
  const body = grid.createTBody();
  body.setAttribute('role', 'rowgroup');
  for (const row of rows) {
    const line = body.insertRow();
    line.setAttribute('role', 'row');
    if (row.matchIndex !== undefined) line.dataset.matchIndex = row.matchIndex;
    for (const [index, cell] of row.entries()) {
      const td = line.insertCell();
      td.setAttribute('role', 'cell');
      td.dataset.label = headers[index];
      td.append(cell);
    }
  }
  wrapper.append(grid);
  parent.append(wrapper);
}

export function actions(parent, ...nodes) {
  const row = element('div', '', { class: 'workspace-actions' });
  row.append(...nodes);
  parent.append(row);
}

export function formWithSubmit(text, onSubmit, parent = content) {
  const form = element('form', '', { class: 'workspace-form', novalidate: '' });
  const submit = element('button', text, { class: 'btn', type: 'submit' });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (validateForm(form)) onSubmit(event);
  });
  parent.append(form);
  return { form, submit };
}
