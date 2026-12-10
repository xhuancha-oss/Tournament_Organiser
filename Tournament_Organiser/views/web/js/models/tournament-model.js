import { localTimeIssue } from './local-time.js';

export const FORMATS = Object.freeze({
  single_elimination: 'Single Elimination',
  double_elimination: 'Double Elimination',
  round_robin: 'Round Robin',
  match_series: 'Match Series',
});

export const TOURNAMENT_STATUSES = Object.freeze({
  upcoming: 'Setup', scheduled: 'Scheduled', in_progress: 'In progress', completed: 'Completed',
});

export function validateTournament(values) {
  const errors = {};
  if (!values.name?.trim()) errors.name = 'Enter a tournament name.';
  else if (values.name.trim().length > 80) errors.name = 'Tournament name cannot exceed 80 characters.';
  const start = new Date(values.start_instant || values.start_time).getTime();
  const end = new Date(values.end_instant || values.end_time).getTime();
  const startIssue = values.start_instant ? '' : localTimeIssue(values.start_time);
  const endIssue = values.end_instant ? '' : localTimeIssue(values.end_time);
  if (startIssue) errors.start_time = startIssue;
  else if (!values.start_time || !Number.isFinite(start)) errors.start_time = 'Choose a valid start time.';
  if (endIssue) errors.end_time = endIssue;
  else if (!values.end_time || !Number.isFinite(end)) errors.end_time = 'Choose a valid end time.';
  else if (Number.isFinite(start) && end <= start) errors.end_time = 'End time must be later than start time.';
  if (!Object.hasOwn(FORMATS, values.format)) errors.format = 'Choose a valid tournament format.';
  if ((values.description || '').length > 1000) errors.description = 'Tournament description cannot exceed 1000 characters.';
  return errors;
}

export function toPayload(values) {
  const errors = validateTournament(values);
  if (Object.keys(errors).length) throw new Error('Tournament information is incomplete or invalid.');
  return {
    name: values.name.trim(),
    start_time: new Date(values.start_instant || values.start_time).toISOString(),
    end_time: new Date(values.end_instant || values.end_time).toISOString(),
    format: values.format,
    description: (values.description || '').trim(),
  };
}
