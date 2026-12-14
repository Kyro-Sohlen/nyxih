'use strict';

/**
 * Stopwatch auto-start policy.
 *
 * Auto-start is only allowed for an area positively identified as a map from
 * the client's Generating area ID + data/area-index. The unknown fallback, a
 * missing ID, or a name match is never enough. It also requires the Stopwatch
 * panel to be on, auto-start to be enabled, no active timer, and no run auto-
 * started for the current map.
 */

function isConfirmedMapArea(campaignState, gameRunning) {
  return Boolean(
    gameRunning &&
      campaignState?.ok &&
      campaignState.primed !== false &&
      campaignState.areaId &&
      campaignState.areaClass === 'map' &&
      campaignState.isMap
  );
}

function canAutoStartMapRun({ campaignState, gameRunning, miniState, mapTimerRun = false }) {
  if (!isConfirmedMapArea(campaignState, gameRunning)) return false;
  if (!miniState) return false;
  if (!miniState.timerOn || !miniState.mapTimerAutoStart) return false;
  if (miniState.status !== 'idle') return false;
  if (mapTimerRun) return false;
  return true;
}

module.exports = { isConfirmedMapArea, canAutoStartMapRun };
