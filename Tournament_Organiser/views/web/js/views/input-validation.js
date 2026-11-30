const guidance = new WeakMap();
let sequence = 0;

export const USERNAME_GUIDE = '3–32 characters. Use English letters (A–Z, a–z), digits or underscores, for example lin_2026.';
export const PASSWORD_GUIDE = '8–128 characters. Passwords are case-sensitive. Spaces count as characters.';

export function accountErrors(username, password) {
  const errors = {};
  if (!/^[A-Za-z0-9_]{3,32}$/.test(username.trim())) {
    errors.username = 'Enter 3–32 English letters, digits or underscores, for example lin_2026.';
  }
  if (password.length < 8 || password.length > 128) {
    errors.password = 'Enter a password with 8–128 characters. Keep the exact capitalisation and spaces.';
  }
  return errors;
}

function defaultHint(control) {
  if (control.type === 'number') return 'Enter a whole number from 0 to 9999, including 0.';
  if (control.type === 'datetime-local') return 'Choose a date and time in your device’s local time zone.';
  if (control.maxLength > 0) return `${control.required ? 'Required. ' : 'Optional. '}Up to ${control.maxLength} characters.`;
  return '';
}

export function guideField(control, { hint = defaultHint(control), errorElement } = {}) {
  const previous = guidance.get(control);
  if (previous) {
    previous.hint.textContent = hint;
    previous.hint.hidden = !hint || Boolean(previous.error.textContent);
    return;
  }
  const id = ++sequence;
  const help = document.createElement('span');
  help.id = `input-help-${id}`;
  help.className = 'input-help';
  help.textContent = hint;
  help.hidden = !hint;
  const error = errorElement ?? document.createElement('span');
  if (!error.id) error.id = `input-error-${id}`;
  error.classList.add('field-error');
  error.setAttribute('aria-live', 'polite');
  control.insertAdjacentElement('afterend', help);
  if (!errorElement) help.insertAdjacentElement('afterend', error);
  const described = new Set((control.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean));
  described.add(help.id);
  described.add(error.id);
  control.setAttribute('aria-describedby', [...described].join(' '));
  guidance.set(control, { hint: help, error });
  if (control.type === 'file') return;
  control.addEventListener('blur', () => validateControl(control));
  control.addEventListener('input', () => {
    if (control.getAttribute('aria-invalid') === 'true') validateControl(control);
  });
  control.addEventListener('change', () => {
    if (control.getAttribute('aria-invalid') === 'true') validateControl(control);
  });
}

export function fieldError(control, message = '') {
  const entry = guidance.get(control);
  if (entry) {
    entry.error.textContent = message;
    entry.hint.hidden = Boolean(message) || !entry.hint.textContent;
  }
  if (message) control.setAttribute('aria-invalid', 'true');
  else control.removeAttribute('aria-invalid');
}

export function controlError(control) {
  if (control.disabled) return '';
  const value = control.value;
  const label = control.getAttribute('aria-label') || 'this field';
  if (control.validity.badInput) return control.type === 'number'
    ? 'Enter a whole number from 0 to 9999, for example 0 or 11.'
    : 'Choose a valid date and time.';
  if (control.required && !(control.type === 'password' ? value : value.trim())) return control.tagName === 'SELECT'
    ? 'Choose an option from the list.' : `Enter ${label.toLowerCase()}.`;
  if (control.name === 'username') return accountErrors(value, '12345678').username || '';
  if (control.type === 'password') return accountErrors('valid_user', value).password || '';
  if (control.maxLength > 0 && value.length > control.maxLength) return `Use no more than ${control.maxLength} characters.`;
  if (!value) return '';
  if (control.type === 'number') {
    if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) > 9999) {
      return 'Enter a whole number from 0 to 9999, for example 0 or 11.';
    }
  }
  if (control.type === 'datetime-local' && !Number.isFinite(Date.parse(value))) return 'Choose a valid date and time.';
  if (control.validity.patternMismatch) return 'Follow the format shown below this field.';
  return '';
}

export function validateControl(control) {
  const error = controlError(control);
  fieldError(control, error);
  return !error;
}

export function validateForm(form) {
  let first;
  for (const control of form.querySelectorAll('input, textarea, select')) {
    if (control.disabled || control.type === 'checkbox' || control.type === 'file' || control.type === 'radio') continue;
    if (!validateControl(control) && !first) first = control;
  }
  if (first) focusField(first);
  return !first;
}

export function rejectField(control, error) {
  fieldError(control, error);
  focusField(control);
}

export function validateUniqueNames(inputs, noun = 'Name') {
  const seen = new Map();
  let first;
  for (const input of inputs) {
    const name = input.value.trim().toLocaleLowerCase();
    if (seen.has(name)) {
      const message = `${noun}s must be unique. Change one of the repeated names.`;
      const previous = seen.get(name);
      fieldError(previous, message);
      fieldError(input, message);
      first ??= previous;
    }
    seen.set(name, input);
  }
  if (first) focusField(first);
  return !first;
}

function focusField(control) {
  requestAnimationFrame(() => {
    if (control.isConnected && !control.disabled) control.focus();
  });
}
