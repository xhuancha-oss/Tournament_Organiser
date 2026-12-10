import { localTimeIssue, toLocalInput } from './local-time.js';

export const deviceTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const keys = ['start_time', 'end_time'];

export function restoredDraftTimes(draft) {
  const times = {};
  for (const key of keys) {
    const instant = draft?.[key === 'start_time' ? 'start_instant' : 'end_instant'];
    if (typeof instant === 'string' && Number.isFinite(Date.parse(instant))) {
      const utc = new Date(instant).toISOString();
      times[key] = { local: toLocalInput(utc), utc };
    }
  }
  return times;
}

export function captureDraftTimes(values, restored) {
  function instant(key) {
    const value = values[key];
    if (value === restored[key]?.local) return restored[key].utc;
    return value && !localTimeIssue(value) && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : '';
  }
  return { ...values, time_zone: deviceTimeZone, start_instant: instant('start_time'), end_instant: instant('end_time') };
}
