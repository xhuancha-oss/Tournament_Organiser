export function toLocalInput(time) {
  if (!time.endsWith('Z')) return time;
  const date = new Date(time);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
