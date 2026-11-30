// Shared state helpers for the tournament pages.
import {loadState, saveState, champion} from './tournament.js';

export const STATUS = {
  idle:'Not started',
  live:'In progress',
  done:'Finished',
};

export function readState() {
  try {
    return loadState(localStorage);
  } catch (error) {
    return {version:1, activeId:null, tournaments:[], error:error.message};
  }
}

export function writeState(state) {
  saveState(localStorage, {version:1, activeId:state.activeId, tournaments:state.tournaments});
}

export function statusOf(tournament) {
  if (!tournament.rounds) return STATUS.idle;
  return champion(tournament) ? STATUS.done : STATUS.live;
}
