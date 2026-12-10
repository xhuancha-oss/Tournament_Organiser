import { config } from '../config.js';
import { accountRequest, browserDraft, importBrowserDraft, profile, sidebarColors } from '../models/account.js';
import { FORMATS } from '../models/tournament-model.js';
import { address, signInReturn } from '../controllers/navigation.js';
import { refreshAccount } from '../controllers/account.js';
import { flushDraft, restoreEditor } from '../controllers/create-tournament.js';
import { fieldError, validateForm, USERNAME_GUIDE, PASSWORD_GUIDE } from './input-validation.js';
import { applySettings } from './account-theme.js';
import { $, actions, button, content, element, field, link, message, table } from './components.js';

function accountForm() {
  let register = false;
  const panel = element('div', '', { class: 'account-sign-in' });
  const brand = element('div', '', { class: 'sign-in-brand' });
  const mark = document.querySelector('.sidebar .brand-mark').cloneNode(true);
  brand.append(mark, element('strong', 'Tournament Organiser'));

  const heading = element('h2', 'Sign in');
  const switcher = element('div', '', { class: 'sign-in-switch', role: 'group', 'aria-label': 'Account access' });
  const form = element('form', '', { class: 'workspace-form sign-in-form', novalidate: '', 'aria-labelledby': 'sign-in-heading' });
  heading.id = 'sign-in-heading';
  const formError = element('p', '', { class: 'form-message', role: 'alert', hidden: '' });
  const username = field(form, 'Username', element('input', '', {
    type: 'text', name: 'username', autocomplete: 'username', autocapitalize: 'none',
    required: '', minlength: '3', maxlength: '32', pattern: '[A-Za-z0-9_]{3,32}', placeholder: 'e.g. lin_2026',
  }), USERNAME_GUIDE);
  const password = field(form, 'Password', element('input', '', {
    type: 'password', name: 'password', autocomplete: 'current-password', required: '', minlength: '8', maxlength: '128',
  }), PASSWORD_GUIDE);
  const submit = element('button', 'Sign in', { class: 'btn sign-in-submit', type: 'submit' });
  const loginTab = button('Sign in', () => setMode(false), 'sign-in-tab');
  const registerTab = button('Create account', () => setMode(true), 'sign-in-tab');
  switcher.append(loginTab, registerTab);
  function setMode(create) {
    register = create;
    loginTab.setAttribute('aria-pressed', String(!create));
    registerTab.setAttribute('aria-pressed', String(create));
    heading.textContent = create ? 'Create your account' : 'Welcome back';
    submit.textContent = create ? 'Create account' : 'Sign in';
    password.autocomplete = create ? 'new-password' : 'current-password';
    password.value = '';
    formError.hidden = true;
    fieldError(username);
    fieldError(password);
  }
  setMode(false);
  form.append(formError, submit);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    formError.hidden = true;
    if (!validateForm(form)) return;
    const credentials = { username: username.value.trim(), password: password.value };
    for (const control of [username, password, submit, loginTab, registerTab]) control.disabled = true;
    formError.hidden = true;
    try {
      await accountRequest(register ? '/register' : '/login', 'POST', credentials);
      if (signInReturn) history.replaceState(null, '', signInReturn);
      location.reload();
    } catch (error) {
      formError.textContent = error.message;
      formError.hidden = false;
      for (const control of [username, password, submit, loginTab, registerTab]) control.disabled = false;
      let first;
      for (const [key, control] of [['username', username], ['password', password]]) {
        if (error.fieldErrors?.[key]) {
          fieldError(control, error.fieldErrors[key]);
          first ??= control;
        }
      }
      if (error.status === 401) {
        fieldError(password, 'Check your password, including capitalisation and spaces. If you are new, select Create account.');
        first ??= password;
      }
      first?.focus();
    }
  });
  form.addEventListener('input', () => { formError.hidden = true; });
  panel.append(brand, switcher, heading, form);
  content.append(panel);
}

function accountSettings() {
  const panel = element('section', '', { class: 'account-section' });
  panel.append(element('h2', 'Settings'));
  const form = element('form', '', { class: 'workspace-form account-settings' });
  const color = field(form, 'Sidebar colour', element('select'));
  for (const [value, label] of Object.entries(sidebarColors)) color.append(element('option', label, { value }));
  color.value = profile.settings.sidebar_color;
  const night = field(form, 'Night mode', element('input', '', { type: 'checkbox' }));
  night.checked = profile.settings.night_mode;
  const save = element('button', 'Save settings', { class: 'btn', type: 'submit' });
  const logout = button('Sign out', async () => {
    save.disabled = logout.disabled = true;
    message('workspace-error', '');
    try {
      if (!await flushDraft()) throw new Error('Could not save your draft. Try signing out again.');
      await accountRequest('/logout', 'POST');
      location.reload();
    } catch (error) {
      message('workspace-error', error.message);
      save.disabled = logout.disabled = false;
    }
  });
  actions(form, save, logout);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    save.disabled = logout.disabled = true;
    message('workspace-error', '');
    message('workspace-notice', '');
    try {
      profile.settings = await accountRequest('/settings', 'PUT', {
        sidebar_color: color.value, night_mode: night.checked, account_id: profile.account.id,
      });
      applySettings(profile.settings);
      message('workspace-notice', 'Settings saved.');
    } catch (error) {
      message('workspace-error', error.message);
    } finally {
      save.disabled = logout.disabled = false;
    }
  });
  panel.append(form);
  content.append(panel);
}

export async function myAccount(isCurrent, error) {
  if (config.mode === 'local') {
    content.append(element('p', 'Accounts are available on the tournament server.'));
    return;
  }
  if (error) throw error;
  if (signInReturn && profile.account) await refreshAccount();
  const draftSaved = await flushDraft();
  if (!isCurrent()) return;
  message('workspace-notice', '');
  if (!profile.account) {
    document.querySelector('.page').classList.add('sign-in-page');
    accountForm();
    return;
  }
  $('management-summary').textContent = profile.account.username;
  if (!draftSaved) message('workspace-error', 'Your latest draft could not be saved. Reopen it to retry.');

  const draftPanel = element('section', '', { class: 'account-section' });
  draftPanel.append(element('h2', 'Unfinished draft'));
  if (profile.draft) {
    draftPanel.append(element('p', profile.draft.name.trim() || 'Untitled tournament'));
    actions(draftPanel, link('Continue draft', 'create'));
  } else {
    draftPanel.append(element('p', 'No unfinished draft.'));
    const existing = browserDraft();
    if (existing && draftSaved) {
      const adopt = button('Import this browser’s draft', async () => {
        adopt.disabled = true;
        try {
          await importBrowserDraft(existing);
          restoreEditor(profile.draft);
          location.hash = address('create');
        } catch (error) {
          message('workspace-error', error.message);
          adopt.disabled = false;
        }
      });
      actions(draftPanel, adopt);
    } else {
      actions(draftPanel, link('Create tournament', 'create'));
    }
  }
  content.append(draftPanel);

  const events = element('section', '', { class: 'account-section' });
  events.append(element('h2', 'My tournaments'));
  content.append(events);
  accountSettings();
  try {
    const { tournaments, shared } = await accountRequest('/tournaments');
    if (!isCurrent()) return;
    const renderEvents = (items, panel) => table(['Tournament', 'Format', 'Status', 'Actions'], items.map(event =>
      [event.name, FORMATS[event.format], event.archived ? 'Archived' : event.status.replace(/_/g, ' '),
        link('Open tournament', items === shared ? 'public' : 'overview', event.id)]), panel);
    if (tournaments.length) renderEvents(tournaments, events);
    else events.append(element('p', 'No tournaments created with this account yet.'));
    if (shared.length) {
      const legacy = element('details', '', { class: 'account-shared' });
      legacy.append(element('summary', 'Published historical tournaments (read-only)'));
      renderEvents(shared, legacy);
      events.append(legacy);
    }
  } catch (error) {
    if (isCurrent()) events.append(element('p', error.message, { role: 'alert' }));
  }
}
