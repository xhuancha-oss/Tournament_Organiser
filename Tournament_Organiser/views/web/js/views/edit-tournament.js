import { localTimeIssue, toLocalInput } from '../models/local-time.js';
import { datesLocked } from '../models/workspace-service.js';
import { actions, element, field, formWithSubmit, link } from './components.js';
import { fieldError, rejectField } from './input-validation.js';

export function editTournament(tournament, workspace, save) {
  const locked = datesLocked(workspace);
  const { form, submit } = formWithSubmit('Save details', async () => {
    if (submit.disabled) return;
    notice.hidden = true;
    const changes = {};
    for (const key of ['name', 'description']) {
      const value = fields[key].value.trim();
      if (value !== tournament[key]) changes[key] = value;
    }
    if (!locked) {
      for (const key of ['start_time', 'end_time']) {
        if (fields[key].value !== toLocalInput(tournament[key])) {
          const problem = localTimeIssue(fields[key].value);
          if (problem) {
            rejectField(fields[key], problem);
            return;
          }
          changes[key] = new Date(fields[key].value).toISOString();
        }
      }
      if (Date.parse(changes.end_time ?? tournament.end_time) <= Date.parse(changes.start_time ?? tournament.start_time)) {
        rejectField(fields.end_time, 'End time must be later than start time.');
        return;
      }
    }
    const editable = Object.values(fields).filter(control => !control.disabled);
    for (const control of editable) control.disabled = true;
    submit.disabled = true;
    try {
      await save(changes);
    } catch (error) {
      for (const control of editable) control.disabled = false;
      notice.textContent = error.message;
      notice.hidden = false;
      let first;
      for (const [key, control] of Object.entries(fields)) {
        if (error.fieldErrors?.[key] && !control.disabled) {
          fieldError(control, error.fieldErrors[key]);
          first ??= control;
        }
      }
      first?.focus();
      submit.disabled = false;
    }
  });
  const fields = {
    name: field(form, 'Tournament name', element('input', '', { type: 'text', required: '', maxlength: '80' })),
    description: field(form, 'Description', element('textarea', '', { rows: '4', maxlength: '1000' })),
  };
  for (const key of ['name', 'description']) fields[key].value = tournament[key] ?? '';
  const dates = element('div', '', { class: 'field-row' });
  for (const [key, label] of [['start_time', 'Start time'], ['end_time', 'End time']]) {
    const input = element('input', '', { type: 'datetime-local', required: '' });
    input.value = toLocalInput(tournament[key]);
    input.disabled = locked;
    fields[key] = field(dates, label, input, locked ? '' : undefined);
  }
  form.append(dates, element('p', locked
    ? 'Tournament dates are locked because matches are scheduled. You can still edit the name and description.'
    : 'You can change the start and end times until matches are scheduled.', { class: 'hint' }));
  const notice = element('p', '', { role: 'alert', class: 'form-message', hidden: '' });
  form.append(notice);
  const cancel = link('Cancel', 'tournaments');
  cancel.classList.add('btn-ghost');
  actions(form, submit, cancel);
}
