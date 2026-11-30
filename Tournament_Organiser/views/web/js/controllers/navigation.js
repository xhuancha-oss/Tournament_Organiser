export let signInReturn = '';

export function rememberSignInReturn(destination) {
  signInReturn = destination;
}

export function address(view, id) {
  return id ? `#${view}/${encodeURIComponent(id)}` : `#${view}`;
}

export function fixtureRoute(index, tournamentId, origin) {
  return `${address('scores', tournamentId)}/${index}/${origin}`;
}
