export let signInReturn = '';

export function rememberSignInReturn(destination) {
  signInReturn = destination;
}

export function address(view, id) {
  return id ? `#${view}/${encodeURIComponent(id)}` : `#${view}`;
}

export function fixtureRoute(matchKey, tournamentId, origin) {
  return `${address('scores', tournamentId)}/${encodeURIComponent(matchKey)}/${origin}`;
}
