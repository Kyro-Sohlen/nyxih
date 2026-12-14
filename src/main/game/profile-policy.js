'use strict';

/**
 * When may the watcher change the game profile?
 *
 * Auto-detection should adopt on game start or when the detected game changes.
 * It must not re-adopt the same wrong guess on every focus change, and a manual
 * Settings choice wins for the rest of that game session. The manual override
 * clears when the game exits, so the next launch auto-detects again.
 */

function shouldAdoptDetectedGame({
  detectedGame = '',
  lastDetectedGame = '',
  wasRunning = false,
  manualProfile = null
} = {}) {
  if (detectedGame !== 'poe1' && detectedGame !== 'poe2') return false;
  if (manualProfile === 'poe1' || manualProfile === 'poe2') return false;
  return detectedGame !== lastDetectedGame || !wasRunning;
}

/**
 * Which manual override applies right now?
 *  - Persistent manual mode (Settings: PoE 1/PoE 2, gameProfileAuto=false)
 *    always wins, across launches.
 *  - A session override is also possible for a profile patch made without
 *    switching auto mode; it lasts until the game exits.
 */
function manualProfileForSession({
  gameProfileAuto = true,
  gameProfile = '',
  sessionManual = null
} = {}) {
  if (gameProfileAuto === false && (gameProfile === 'poe1' || gameProfile === 'poe2')) {
    return gameProfile;
  }
  if (sessionManual === 'poe1' || sessionManual === 'poe2') return sessionManual;
  return null;
}

function nextProfileTracking({
  running = false,
  detectedGame = '',
  lastDetectedGame = '',
  wasRunning = false,
  manualProfile = null
} = {}) {
  if (!running) {
    return { lastDetectedGame: '', wasRunning: false, manualProfile: null, adopt: false };
  }
  return {
    lastDetectedGame: detectedGame,
    wasRunning: true,
    manualProfile,
    adopt: shouldAdoptDetectedGame({ detectedGame, lastDetectedGame, wasRunning, manualProfile })
  };
}

module.exports = { shouldAdoptDetectedGame, manualProfileForSession, nextProfileTracking };
