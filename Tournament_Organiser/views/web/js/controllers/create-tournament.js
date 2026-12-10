import { displayTime, renderCreationPreview } from '../views/creation-preview.js';
import { guideField, fieldError } from '../views/input-validation.js';
import { readLogo, setLogoBadge } from '../views/branding.js';
import { accountReady } from './account.js';
import { accountRequest, browserDraft, browserDraftKey, profile } from '../models/account.js';
import { config } from '../config.js';
import { FORMATS, validateTournament, toPayload } from '../models/tournament-model.js';
import { createTournament } from '../models/tournament-service.js';
import { captureDraftTimes, deviceTimeZone, restoredDraftTimes } from '../models/draft-times.js';
import { offerBrowserDraft } from '../views/browser-draft-choice.js';

const $ = (id) => document.getElementById(id);
const form = $('tournament-form');
const controls = { name: $('name'), start_time: $('start-time'), end_time: $('end-time'), description: $('description') };
const errorIds = { name: 'name-error', start_time: 'start-time-error', end_time: 'end-time-error', format: 'format-error', description: 'description-error', entry_type: 'entry-type-error', logo: 'logo-error' };
let submitting = false;
let logo = '';
let logoPending = false;
let logoSelection = 0;
const logoInput = $('tournament-logo');
const removeLogo = $('remove-tournament-logo');
let validationStarted = false;
let draftTimer;
let pendingDraft = Promise.resolve(true);
let unsavedDraft = false;
let restoredTimes = {};
let creationKey;

function values() {
  return captureDraftTimes({
    ...Object.fromEntries(Object.entries(controls).map(([key, input]) => [key, input.value])),
    entry_type: $('entry-type').value,
    logo, creation_key: creationKey,
    format: form.querySelector('[name="format"]:checked')?.value ?? '',
  }, restoredTimes);
}

function displayErrors(errors) {
  for (const [field, id] of Object.entries(errorIds)) {
    if (field === 'logo' && !Object.hasOwn(errors, field)) continue;
    $(id).textContent = typeof errors[field] === 'string' ? errors[field] : '';
    const targets = field === 'format' ? form.querySelectorAll('[name="format"]') : [controls[field] ?? (field === 'entry_type' ? $('entry-type') : logoInput)];
    for (const input of targets) {
      fieldError(input, typeof errors[field] === 'string' ? errors[field] : '');
    }
  }
}

function updatePreview() {
  const data = values();
  renderCreationPreview(data);
  if (validationStarted) displayErrors(validateTournament(data));
}

function persistDraft(draft) {
  const accountId = profile.account?.id;
  if (!accountId) {
    try {
      if (draft) localStorage.setItem(browserDraftKey, JSON.stringify(draft));
      else localStorage.removeItem(browserDraftKey);
      return Promise.resolve(true);
    } catch {
      return Promise.resolve(false);
    }
  }
  profile.draft = draft;
  pendingDraft = pendingDraft.then(async () => {
    try {
      await accountRequest('/draft', 'PUT', { draft, account_id: accountId });
      return true;
    } catch {
      return false;
    }
  });
  return pendingDraft;
}

export async function flushDraft() {
  if (!draftTimer && !unsavedDraft) return pendingDraft;
  clearTimeout(draftTimer);
  draftTimer = null;
  unsavedDraft = false;
  const saved = await persistDraft(values());
  if (!draftTimer) {
    unsavedDraft = !saved;
    $('draft-status').textContent = saved
      ? (profile.account ? 'Draft saved to your account' : 'Draft saved in this browser')
      : 'Draft save failed. Keep this page open and try again.';
  }
  return saved;
}

async function clearDraft() {
  clearTimeout(draftTimer);
  draftTimer = null;
  unsavedDraft = false;
  return persistDraft(null);
}

async function resetEditor() {
  setBusy(true);
  try {
    if (await clearDraft()) restoreEditor(null);
    else $('draft-status').textContent = 'Could not remove the saved draft. Try again.';
  } finally {
    setBusy(false);
  }
}

export function restoreEditor(draft) {
  $('creation-draft-choice')?.remove();
  creationKey = draft?.creation_key || crypto.randomUUID();
  restoredTimes = restoredDraftTimes(draft);
  logoSelection++;
  logoPending = false;
  logo = draft?.logo ?? '';
  form.reset();
  $('entry-type').value = draft?.entry_type === 'team' ? 'team' : 'individual';
  validationStarted = false;
  displayErrors({ logo: '' });
  for (const control of Object.values(controls)) fieldError(control);
  $('form-message').hidden = true;
  $('success-panel').hidden = true;
  $('editor').hidden = false;
  for (const [key, input] of Object.entries(controls)) {
    if (typeof draft?.[key] === 'string') input.value = restoredTimes[key]?.local ?? draft[key];
  }
  const radio = [...form.querySelectorAll('[name="format"]')].find(input => input.value === draft?.format);
  if (radio) radio.checked = true;
  $('draft-status').textContent = draft ? 'Restored your last unsubmitted draft'
    : profile.account ? 'Drafts save to your account' : 'Drafts save in this browser';
  updatePreview();
}

function focusError(errors) {
  const first = Object.keys(errorIds).find(key => errors[key]);
  const extra = { entry_type: $('entry-type'), logo: logoInput };
  if (first) requestAnimationFrame(() => {
    (controls[first] || extra[first] || form.querySelector('[name="format"]')).focus();
  });
}

function setBusy(busy) {
  submitting = busy;
  for (const element of form.elements) element.disabled = busy;
  form.setAttribute('aria-busy', String(busy));
  $('submit-button').textContent = busy ? 'Creating…' : 'Create tournament';
  $('submit-button').disabled = busy || logoPending || (config.mode === 'api' && !profile.account);
}

const hints = {
  name: 'Required. Up to 80 characters, for example Campus Badminton Cup.',
  description: 'Optional. Up to 1000 characters. Add entry requirements, venue or other event details.',
  start_time: 'Required. Choose a date and time in your device’s local time zone.',
  end_time: 'Required. Choose a local date and time later than the start time. Multi-day events are supported.',
};
for (const [key, input] of Object.entries(controls)) {
  input.setAttribute('aria-label', input.labels[0].textContent.trim().replace(/\s+/g, ' '));
  guideField(input, { hint: hints[key], errorElement: $(errorIds[key]) });
}
guideField(logoInput, {
  hint: 'Optional. PNG, JPEG or WebP up to 10 MB. Images are resized automatically.',
  errorElement: $('logo-error'),
});

$('mode-badge').textContent = config.mode === 'api' ? 'API mode' : 'Local demo mode';
$('timezone').textContent = deviceTimeZone;
setBusy(true);
accountReady.then(() => {
  setBusy(false);
  restoreEditor(profile.account ? profile.draft : browserDraft());
  offerBrowserDraft($('editor'), restoreEditor);
});

for (const [key, input] of Object.entries(controls)) {
  input.addEventListener('blur', () => {
    const error = validateTournament(values())[key];
    fieldError(input, error || '');
  });
}

function queueDraft() {
  updatePreview();
  clearTimeout(draftTimer);
  $('draft-status').textContent = 'Saving draft…';
  draftTimer = setTimeout(flushDraft, 350);
}

form.addEventListener('input', event => {
  if (event.target !== logoInput) queueDraft();
});
logoInput.addEventListener('change', async () => {
  const file = logoInput.files[0];
  if (!file) return;
  const selection = ++logoSelection;
  logoPending = true;
  $('submit-button').disabled = true;
  fieldError(logoInput);
  try {
    const chosen = await readLogo(file);
    if (selection === logoSelection) {
      logo = chosen;
      queueDraft();
    }
  } catch (error) {
    if (selection === logoSelection) fieldError(logoInput, error.message);
  } finally {
    if (selection === logoSelection) {
      logoInput.value = '';
      logoPending = false;
      $('submit-button').disabled = submitting || (config.mode === 'api' && !profile.account);
    }
  }
});
removeLogo.addEventListener('click', () => {
  logoSelection++;
  logoPending = false;
  logo = '';
  logoInput.value = '';
  fieldError(logoInput);
  $('submit-button').disabled = submitting || (config.mode === 'api' && !profile.account);
  queueDraft();
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (submitting || logoPending || (config.mode === 'api' && !profile.account)) return;
  validationStarted = true;
  const data = values();
  const errors = validateTournament(data);
  displayErrors(errors);
  $('form-message').hidden = true;
  if (Object.keys(errors).length) {
    $('form-message').textContent = 'Please check the highlighted fields and submit again.';
    $('form-message').hidden = false;
    focusError(errors);
    return;
  }
  unsavedDraft = true;
  const savingDraft = flushDraft();
  const payload = { ...toPayload(data), entry_type: data.entry_type, logo: data.logo };
  setBusy(true);
  try {
    await savingDraft;
    const record = await createTournament(profile.account ? { ...payload, account_id: profile.account.id } : payload, config,
      { requestKey: creationKey });
    const cleared = await clearDraft();
    setLogoBadge($('created-event-logo'), record.name, record.logo);
    $('success-title').textContent = config.mode === 'local' ? 'Tournament created locally' : 'Tournament created';
    $('success-message').textContent = `"${payload.name}" · ${FORMATS[payload.format]} · ${displayTime(data.start_time)}`;
    $('success-detail').textContent = (config.mode === 'local'
      ? 'Saved in this browser, not yet sent to the server. Refreshing the page will not lose this tournament.'
      : `The server saved the tournament with ID ${record.id}.`) + (cleared ? '' : ' Note: the old draft could not be cleared.');
    $('configure-tournament').href = `#players/${encodeURIComponent(record.id)}`;
    $('editor').hidden = true;
    $('success-panel').hidden = false;
    $('success-panel').focus();
    // Other modules can listen for this event or read the record returned by the service.
    document.dispatchEvent(new CustomEvent('tournament:created', { detail: record }));
  } catch (error) {
    $('form-message').textContent = error.message || 'Creation failed. Please try again.';
    $('form-message').hidden = false;
    displayErrors(error.fieldErrors || {});
    setBusy(false);
    focusError(error.fieldErrors || {});
    $('form-message').scrollIntoView({ block: 'nearest' });
  } finally {
    setBusy(false);
  }
});

$('reset-button').addEventListener('click', () => $('reset-dialog').showModal());
$('cancel-reset').addEventListener('click', () => $('reset-dialog').close());
$('confirm-reset').addEventListener('click', async () => {
  $('reset-dialog').close();
  await resetEditor();
  controls.name.focus();
});
$('create-another').addEventListener('click', () => {
  restoreEditor(null);
  controls.name.focus();
});
window.addEventListener('beforeunload', () => {
  if ((!draftTimer && !unsavedDraft) || submitting || $('editor').hidden) return;
  if (profile.account) {
    const data = JSON.stringify({ draft: values(), account_id: profile.account.id });
    fetch('/api/account/draft', { method: 'PUT', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: data }).catch(() => {});
  } else {
    void flushDraft();
  }
});
