const query = new URLSearchParams(window.location.search);

export const config = Object.freeze({
  mode: query.get('mode') === 'local' ? 'local' : 'api',
  endpoint: '/api/tournaments',
  timeoutMs: 15000,
});
