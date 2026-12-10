export function toLocalInput(time) {
  if (!time.endsWith('Z')) return time;
  const date = new Date(time);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function localTimeIssue(value = '') {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value)) return '';
  const instant = new Date(value);
  if (!Number.isFinite(instant.getTime()) || toLocalInput(instant.toISOString()) !== value) {
    return 'Choose a valid local time. This time may be skipped when the clocks move forward.';
  }
  const tomorrow = new Date(instant.getTime() + 24 * 60 * 60 * 1000);
  const overlap = tomorrow.getTimezoneOffset() - instant.getTimezoneOffset();
  if (overlap > 0) {
    const later = new Date(instant.getTime() + overlap * 60 * 1000);
    if (toLocalInput(later.toISOString()) === value) {
      return 'This local time occurs twice when the clocks go back. Choose a time outside the clock change.';
    }
  }
  return '';
}
