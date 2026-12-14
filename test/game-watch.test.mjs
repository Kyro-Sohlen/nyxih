import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { gameForProcess, captureForProcess, classifyWatchStatus } = require('../src/main/game-watch.js');

test('shared executable names are never guessed as PoE1', () => {
  assert.equal(gameForProcess('PathOfExile2'), 'poe2');
  assert.equal(gameForProcess('PathOfExile2Steam'), 'poe2');
  // Steam PoE1/PoE2 both use PathOfExileSteam.exe; standalone PoE2 uses
  // PathOfExile.exe too. Without path/title they are ambiguous, not PoE1.
  assert.equal(gameForProcess('PathOfExile'), '');
  assert.equal(gameForProcess('PathOfExileSteam'), '');
  assert.equal(gameForProcess('PathOfExile_x64'), '');
  assert.equal(gameForProcess('PathOfExileLauncher'), '');
  assert.equal(gameForProcess('PathOfExile2Launcher'), '');
  assert.equal(gameForProcess('notepad'), '');
});

test('path, command line and title separate PoE1 from Steam/standalone PoE2', () => {
  assert.equal(
    gameForProcess('PathOfExileSteam', {
      path: 'C:\\Program Files (x86)\\Steam\\steamapps\\common\\Path of Exile 2\\PathOfExileSteam.exe',
      title: 'Path of Exile 2'
    }),
    'poe2'
  );
  assert.equal(
    gameForProcess('PathOfExile', {
      path: 'C:\\Program Files (x86)\\Grinding Gear Games\\Path of Exile 2\\PathOfExile.exe',
      title: 'Path of Exile 2'
    }),
    'poe2'
  );
  // Standalone PoE2 can be moved out of a folder literally named Path of Exile 2.
  assert.equal(
    gameForProcess('PathOfExile', { path: 'D:\\Games\\PoE2\\PathOfExile.exe', title: 'Path of Exile 2' }),
    'poe2'
  );
  assert.equal(gameForProcess('PathOfExileSteam', { title: 'Path of Exile 2' }), 'poe2');
  assert.equal(gameForProcess('PathOfExile', { title: 'Path of Exile 2' }), 'poe2');
  assert.equal(
    gameForProcess('PathOfExile', { commandLine: '"D:\\Games\\Path of Exile 2\\PathOfExile.exe" --foo' }),
    'poe2'
  );

  assert.equal(
    gameForProcess('PathOfExileSteam', {
      path: 'C:\\Program Files (x86)\\Steam\\steamapps\\common\\Path of Exile\\PathOfExileSteam.exe',
      title: 'Path of Exile'
    }),
    'poe1'
  );
  assert.equal(
    gameForProcess('PathOfExile', {
      path: 'C:\\Program Files (x86)\\Grinding Gear Games\\Path of Exile\\PathOfExile.exe',
      title: 'Path of Exile'
    }),
    'poe1'
  );
  assert.equal(gameForProcess('PathOfExileSteam', { title: 'Path of Exile' }), 'poe1');

  // A browser tab that merely mentions the game/trade site must not match.
  assert.equal(
    gameForProcess('chrome', {
      path: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      title: 'Path of Exile 2 Trade - Path of Exile'
    }),
    ''
  );
});

test('classifyWatchStatus handles focus, no focus, ambiguity and capture', () => {
  const poe2Candidate = {
    pid: 100,
    name: 'PathOfExileSteam',
    path: 'C:\\Program Files (x86)\\Steam\\steamapps\\common\\Path of Exile 2\\PathOfExileSteam.exe',
    title: 'Path of Exile 2',
    hwnd: '500'
  };
  const focused = classifyWatchStatus({
    running: true,
    focusPid: 100,
    focusName: 'PathOfExileSteam',
    focusTitle: 'Path of Exile 2',
    focusHwnd: '500',
    processes: [poe2Candidate]
  });
  assert.equal(focused.running, true);
  assert.equal(focused.focused, true);
  assert.equal(focused.game, 'poe2');
  assert.equal(focused.hwnd, '500');
  assert.equal(focused.gamePath, poe2Candidate.path);
  assert.equal(focused.capture, false);

  const nyxihFocused = classifyWatchStatus({
    running: true,
    focusPid: 7,
    focusName: 'Nyxih',
    focusTitle: 'Nyxih — Settings',
    processes: [poe2Candidate]
  });
  assert.equal(nyxihFocused.focused, false);
  assert.equal(nyxihFocused.game, 'poe2');
  assert.equal(nyxihFocused.hwnd, '500');

  // Shared exe, no path/title: running but game unknown; focus still counts as
  // a game window for ownership, but no game is guessed.
  const ambiguous = classifyWatchStatus({
    running: true,
    focusPid: 101,
    focusName: 'PathOfExileSteam',
    focusTitle: '',
    focusHwnd: '501',
    processes: [{ pid: 101, name: 'PathOfExileSteam', path: '', commandLine: '', title: '', hwnd: '501' }]
  });
  assert.equal(ambiguous.running, true);
  assert.equal(ambiguous.focused, true);
  assert.equal(ambiguous.game, '');
  assert.equal(ambiguous.hwnd, '501');

  const browserFocused = classifyWatchStatus({
    running: true,
    focusPid: 9,
    focusName: 'chrome',
    focusTitle: 'Path of Exile 2 Trade - Path of Exile',
    processes: [poe2Candidate]
  });
  assert.equal(browserFocused.focused, false);
  assert.equal(browserFocused.game, 'poe2');

  const snipping = classifyWatchStatus({
    running: true,
    focusPid: 11,
    focusName: 'SnippingTool',
    focusTitle: 'Snipping Tool',
    processes: [poe2Candidate]
  });
  assert.equal(snipping.capture, true);
  assert.equal(snipping.focused, false);
});

test('Windows snip front ends are treated as capture', () => {
  assert.equal(captureForProcess('SnippingTool', ''), true);
  assert.equal(captureForProcess('ScreenClippingHost', ''), true);
  assert.equal(captureForProcess('ScreenSketch', ''), true);
  assert.equal(captureForProcess('PathOfExile2', 'Path of Exile 2'), false);
});
