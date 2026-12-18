import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  parseServiceLogLine,
  latestAfkMode,
  createServicesLogBridge
} = require('../src/main/services/log-bridge.js');

const line = (message) => `2026/12/15 19:51:41 210516656 3ef23181 [INFO Client 28968] : ${message}`;

test('Client.txt AFK on/off lines become presence events', () => {
  const on = parseServiceLogLine(
    '2026/12/15 14:40:59 191874984 3ef23181 [INFO Client 28968] : AFK mode is now ON. Autoreply "This player is AFK."'
  );
  assert.equal(on.length, 1);
  assert.equal(on[0].type, 'afk');
  assert.equal(on[0].afk, true);
  assert.equal(on[0].autoreply, 'This player is AFK.');

  const off = parseServiceLogLine(line('AFK mode is now OFF.'));
  assert.equal(off.length, 1);
  assert.equal(off[0].type, 'afk');
  assert.equal(off[0].afk, false);
  assert.equal(off[0].autoreply, '');
});

test('a game window regaining focus clears a stale AFK-on state', () => {
  const focus = '2026/12/15 19:51:41 210516656 3ef23181 [INFO Client 28968] [WINDOW] Gained focus';
  const event = parseServiceLogLine(focus);
  assert.equal(event.length, 1);
  assert.equal(event[0].type, 'afk');
  assert.equal(event[0].afk, false);
  assert.equal(event[0].focus, true);
  assert.deepEqual(
    latestAfkMode([line('AFK mode is now ON. Autoreply "away"'), focus]),
    { afk: false, autoreply: '' }
  );
  assert.deepEqual(
    latestAfkMode([focus, line('AFK mode is now ON. Autoreply "away"')]),
    { afk: true, autoreply: 'away' }
  );
});

test('area and party join/leave lines become party signals, not chat events', () => {
  const joined = parseServiceLogLine(
    '2026/12/05 13:05:15 4518500 cffb06be [INFO Client 9260] : Hazardvar has joined the area.'
  );
  assert.deepEqual(
    joined.map(({ type, action, player }) => ({ type, action, player })),
    [{ type: 'area', action: 'join', player: 'Hazardvar' }]
  );

  const left = parseServiceLogLine(line('Astra has left the area.'));
  assert.equal(left[0].type, 'area');
  assert.equal(left[0].action, 'leave');
  assert.equal(left[0].player, 'Astra');

  const partyJoin = parseServiceLogLine(line('Astra has joined the party.'));
  assert.equal(partyJoin[0].type, 'party');
  assert.equal(partyJoin[0].action, 'join');
  assert.equal(partyJoin[0].player, 'Astra');

  const partyLeave = parseServiceLogLine(line('<TAG> Astra has left the party.'));
  assert.equal(partyLeave[0].type, 'party');
  assert.equal(partyLeave[0].action, 'leave');
  assert.equal(partyLeave[0].player, 'Astra');

  const offline = parseServiceLogLine(line('Astra has gone offline.'));
  assert.equal(offline[0].type, 'party');
  assert.equal(offline[0].action, 'offline');
  assert.equal(offline[0].player, 'Astra');

  const self = parseServiceLogLine(line('You have left the party.'));
  assert.deepEqual(self.map(({ type, action }) => ({ type, action })), [{ type: 'self', action: 'leave' }]);
});

test('chat, global, trade and unrelated system lines are ignored', () => {
  const ignored = [
    '2026/12/15 17:29:09 201964609 3ef23181 [INFO Client 28968] $Gentleinthewater: WTS 4th Trial carry (1-8 points at once),3 div pay after->LINK THE CURRENCY FOR JOIN PARTY(CTRL+ALT+LMB)<-Without an invitation, it\'s already full',
    '2026/12/15 17:30:00 1 3ef23181 [INFO Client 28968] #Global: Astra has joined the area.',
    '2026/12/15 17:32:00 1 3ef23181 [DEBUG Client 28968] Joined guild named Astra with 3 members',
    line('Astra has been slain.'),
    line('Astra: hello there'),
    'not a client log line',
    ''
  ];
  for (const entry of ignored) {
    assert.deepEqual(parseServiceLogLine(entry), [], `should ignore: ${entry}`);
  }
});

test('whisper lines become passive whisper events and never presence/party events', () => {
  const raw = (message) => `2026/12/15 17:31:00 1 3ef23181 [INFO Client 28968] ${message}`;
  const incoming = parseServiceLogLine(
    '2026/12/15 17:31:00 1 3ef23181 [INFO Client 28968] @From Astra: requests: Boss carry — The Arbiter & Xesht (T15+) — 2 divine'
  );
  assert.equal(incoming.length, 1);
  assert.equal(incoming[0].type, 'whisper');
  assert.equal(incoming[0].outgoing, false);
  assert.equal(incoming[0].from, 'Astra');
  assert.match(incoming[0].message, /^requests: Boss carry/);
  assert.equal(typeof incoming[0].at, 'number');

  const outgoing = parseServiceLogLine(
    raw('@To VaalQueen: requests: Map carry — T16 Waystones (5 runs) — 30 chaos')
  );
  assert.equal(outgoing.length, 1);
  assert.equal(outgoing[0].type, 'whisper');
  assert.equal(outgoing[0].outgoing, true);
  assert.equal(outgoing[0].from, 'VaalQueen');

  // A guild tag is stripped from the whisper sender.
  const guilded = parseServiceLogLine(raw('@From <TAG> Astra: Nyxih #NX-7K3F2AB accepted — invite coming'));
  assert.equal(guilded[0].type, 'whisper');
  assert.equal(guilded[0].from, 'Astra');
  assert.match(guilded[0].message, /^Nyxih #NX-7K3F2AB accepted/);

  // A party-looking sentence inside a whisper is still a whisper, not a party signal.
  const chatty = parseServiceLogLine(raw('@From Astra: Astra has joined the party.'));
  assert.deepEqual(
    chatty.map((event) => ({ type: event.type, outgoing: event.outgoing })),
    [{ type: 'whisper', outgoing: false }]
  );
  assert.equal(chatty.some((event) => event.type === 'party'), false);
});

test('latest AFK mode comes from the last AFK line in the primed tail', () => {
  const lines = [
    line('AFK mode is now ON. Autoreply "away"'),
    line('Astra has joined the area.'),
    line('AFK mode is now OFF.')
  ];
  assert.deepEqual(latestAfkMode(lines), { afk: false, autoreply: '' });
  assert.deepEqual(latestAfkMode([line('AFK mode is now ON. Autoreply "brb"')]), {
    afk: true,
    autoreply: 'brb'
  });
  assert.equal(latestAfkMode([line('Astra has joined the area.')]), null);
  assert.equal(latestAfkMode([]), null);
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(check, timeoutMs = 3000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (check()) return true;
    await sleep(40);
  }
  return false;
}

test('log bridge emits live AFK and party signals from a real Client.txt-style file', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-services-log-'));
  const file = path.join(dir, 'Client.txt');
  fs.writeFileSync(
    file,
    [
      '2026/12/15 19:51:41 210516656 3ef23181 [INFO Client 28968] : AFK mode is now ON. Autoreply "This player is AFK."',
      ''
    ].join('\n'),
    'utf8'
  );
  const events = [];
  const bridge = createServicesLogBridge({
    getPath: () => file,
    onEvent: (event) => events.push(event),
    pollMs: 80
  });
  try {
    bridge.start();
    assert.equal(await waitFor(() => events.some((entry) => entry.type === 'afk' && entry.initial)), true);
    assert.equal(events.find((entry) => entry.type === 'afk').afk, true);
    assert.equal(bridge.status().afk, true);
    assert.equal(bridge.status().watching, true);

    fs.appendFileSync(
      file,
      [
        line('AFK mode is now OFF.'),
        line('Astra has joined the area.'),
        line('Astra has left the area.'),
        ''
      ].join('\n'),
      'utf8'
    );
    assert.equal(await waitFor(() => events.some((entry) => entry.type === 'area' && entry.action === 'leave')), true);
    const off = events.find((entry) => entry.type === 'afk' && entry.initial === undefined);
    assert.equal(off.afk, false);
    const sequence = events.filter((entry) => entry.type === 'area').map((entry) => `${entry.action}:${entry.player}`);
    assert.deepEqual(sequence, ['join:Astra', 'leave:Astra']);
    assert.equal(bridge.status().afk, false);
  } finally {
    bridge.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('stale AFK state from an old session is not restored on prime', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyxih-services-log-stale-'));
  const file = path.join(dir, 'Client.txt');
  fs.writeFileSync(file, `${line('AFK mode is now ON. Autoreply "away"')}\n`, 'utf8');
  const old = new Date(Date.now() - 2 * 60 * 60 * 1000);
  fs.utimesSync(file, old, old);
  const events = [];
  const bridge = createServicesLogBridge({
    getPath: () => file,
    onEvent: (event) => events.push(event),
    pollMs: 60
  });
  try {
    bridge.start();
    await waitFor(() => bridge.status().watching || events.length > 0, 1500);
    await sleep(250);
    assert.equal(events.some((entry) => entry.type === 'afk'), false);
    assert.equal(bridge.status().afk, false);
  } finally {
    bridge.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('disabled bridge reports not watching and emits nothing', () => {
  const events = [];
  const bridge = createServicesLogBridge({
    getPath: () => 'C:/does-not-exist/Client.txt',
    enabled: false,
    onEvent: (event) => events.push(event)
  });
  bridge.start();
  assert.equal(bridge.status().watching, false);
  assert.equal(bridge.status().afk, false);
  assert.deepEqual(events, []);
  bridge.stop();
});
