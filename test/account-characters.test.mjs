import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  POE1_CHARACTERS_URL,
  POE1_PROFILE_URL,
  POE2_CHARACTERS_URL,
  fetchAccountCharacters,
  fetchPoe1Characters,
  fetchPoe2Characters,
  mapPoe1Characters,
  mapPoe2Characters,
  mapSiteCacheCharacters,
  selectCurrentLeagueCharacters
} = require('../src/main/trade/account-characters.js');

function response(status, body) {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  return {
    status,
    ok: status >= 200 && status < 300,
    text: async () => text,
    json: async () => (typeof body === 'string' ? JSON.parse(body) : body)
  };
}

test('PoE1 characters load through the session profile and character-window endpoint', async () => {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    if (url === POE1_PROFILE_URL) return response(200, { uuid: 'u', name: 'Ichih#2082', locale: 'en' });
    if (url.startsWith(POE1_CHARACTERS_URL)) {
      return response(200, [
        { name: 'Kyhro_Kinefus', realm: 'pc', class: 'Warden', league: 'Covens', level: 50, lastLoginTime: 100 },
        { name: 'Kyro_IG', realm: 'pc', class: 'Elementalist', league: 'Covens', level: 75, lastLoginTime: 200 },
        { name: 'Bad!Name', class: 'Witch', level: 10 },
        { name: 'NoLevel', class: 'Witch', level: 0 }
      ]);
    }
    throw new Error('unexpected ' + url);
  };
  const result = await fetchPoe1Characters({ fetchImpl });
  assert.equal(result.game, 'poe1');
  assert.equal(result.loggedIn, true);
  assert.equal(result.loginRequired, false);
  assert.equal(result.account, 'Ichih#2082');
  assert.equal(calls.length, 2);
  assert.ok(calls[1].includes(`accountName=${encodeURIComponent('Ichih#2082')}`), 'account discriminator is URL-encoded');
  assert.ok(calls[1].includes('realm=pc'));
  assert.deepEqual(result.characters, [
    {
      id: 'kyhro_kinefus:poe1',
      name: 'Kyhro_Kinefus',
      level: 50,
      className: 'Warden',
      league: 'Covens',
      game: 'poe1',
      realm: 'pc',
      latest: false,
      account: 'Ichih#2082'
    },
    {
      id: 'kyro_ig:poe1',
      name: 'Kyro_IG',
      level: 75,
      className: 'Elementalist',
      league: 'Covens',
      game: 'poe1',
      realm: 'pc',
      latest: true,
      account: 'Ichih#2082'
    }
  ]);
});

test('PoE1 logged-out or rejected sessions report loginRequired without throwing', async () => {
  const loggedOut = await fetchPoe1Characters({
    fetchImpl: async (url) =>
      url === POE1_PROFILE_URL ? response(401, { error: { code: 8, message: 'Unauthorized' } }) : response(200, [])
  });
  assert.equal(loggedOut.loginRequired, true);
  assert.equal(loggedOut.loggedIn, false);
  assert.deepEqual(loggedOut.characters, []);

  let charactersCalled = false;
  const rejected = await fetchPoe1Characters({
    fetchImpl: async (url) => {
      if (url === POE1_PROFILE_URL) return response(200, { name: 'Ichih#2082' });
      charactersCalled = true;
      return response(403, '<html>Just a moment...</html>');
    }
  });
  assert.equal(charactersCalled, true);
  assert.equal(rejected.loginRequired, true);
  assert.equal(rejected.account, 'Ichih#2082');

  const failed = await fetchPoe1Characters({
    fetchImpl: async (url) =>
      url === POE1_PROFILE_URL ? response(200, { name: 'Ichih#2082' }) : response(500, 'oops')
  });
  assert.equal(failed.loggedIn, true);
  assert.equal(failed.error, 'characters-http-500');
});

test('PoE2 characters load from the pathofexile2.com account API with latestCharacterId', async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    return response(200, {
      data: [
        { id: 'c1', name: 'Kyro_SP', level: 39, class: 'Assassin', league: 'Covenants' },
        { id: 'c2', name: 'Kyro_S', level: 41, className: 'Acolyte of Chayula', league: 'Covenants' },
        { id: 'c3', name: '<bad>', level: 90, class: 'Witch' }
      ],
      meta: { latestCharacterId: 'c2' }
    });
  };
  const result = await fetchPoe2Characters({ fetchImpl });
  assert.equal(result.game, 'poe2');
  assert.equal(result.loggedIn, true);
  assert.equal(result.loginRequired, false);
  assert.equal(calls[0].url, POE2_CHARACTERS_URL);
  assert.equal(calls[0].options.headers.Referer, 'https://pathofexile2.com/');
  assert.deepEqual(result.characters, [
    { id: 'c1', name: 'Kyro_SP', level: 39, className: 'Assassin', league: 'Covenants', game: 'poe2', realm: 'poe2', latest: false },
    { id: 'c2', name: 'Kyro_S', level: 41, className: 'Acolyte of Chayula', league: 'Covenants', game: 'poe2', realm: 'poe2', latest: true }
  ]);
});

test('PoE2 expired sessions report loginRequired and combined fetch keeps both realms separate', async () => {
  const expired = await fetchPoe2Characters({
    fetchImpl: async () => response(401, { error: { code: 8, message: 'Unauthorized' } })
  });
  assert.equal(expired.loginRequired, true);
  assert.equal(expired.loggedIn, false);

  const combined = await fetchAccountCharacters({
    fetchImpl: async (url) => {
      if (url === POE1_PROFILE_URL) return response(200, { name: 'Ichih#2082' });
      if (url.startsWith(POE1_CHARACTERS_URL)) {
        return response(200, [{ name: 'Kyro_IG', class: 'Elementalist', level: 75, league: 'Covens', lastLoginTime: 5 }]);
      }
      if (url === POE2_CHARACTERS_URL) {
        return response(200, { data: [{ id: 'p1', name: 'Kyro_SP', level: 39, class: 'Assassin', league: 'Covenants' }], meta: { latestCharacterId: 'p1' } });
      }
      throw new Error('unexpected ' + url);
    }
  });
  assert.equal(combined.login.poe1.loggedIn, true);
  assert.equal(combined.login.poe2.loggedIn, true);
  assert.deepEqual(combined.characters.map((c) => `${c.game}:${c.name}`), ['poe1:Kyro_IG', 'poe2:Kyro_SP']);
  assert.equal(combined.characters.find((c) => c.game === 'poe2').latest, true);

  const half = await fetchAccountCharacters({
    fetchImpl: async (url) => {
      if (url === POE1_PROFILE_URL) return response(200, { name: 'Ichih#2082' });
      if (url.startsWith(POE1_CHARACTERS_URL)) return response(200, [{ name: 'Kyro_IG', class: 'Elementalist', level: 75 }]);
      return response(401, { error: { code: 8, message: 'Unauthorized' } });
    }
  });
  assert.equal(half.login.poe1.loggedIn, true);
  assert.equal(half.login.poe2.loginRequired, true);
  assert.deepEqual(half.characters.map((c) => c.name), ['Kyro_IG']);
});

test('character list mapping tolerates alternate class fields and ignores invalid rows', () => {
  assert.deepEqual(
    mapPoe1Characters([
      { name: 'A_One', class: 'Warden', level: 50 },
      { name: 'B Two', className: 'Titan', level: 20 }
    ], 'Acct#1').map((c) => [c.name, c.className, c.latest]),
    [['A_One', 'Warden', true], ['B Two', 'Titan', false]]
  );
  assert.deepEqual(mapPoe2Characters({ data: [{ id: 'x', name: 'Name', level: 2, class: 'Witch' }, { name: 'no-level' }] }).map((c) => c.name), ['Name']);
});

test('deleted/removed GGG characters are never listed', () => {
  assert.deepEqual(
    mapPoe1Characters([
      { name: 'GoneOne', class: 'Witch', level: 10, deleted: true },
      { name: 'GoneTwo', class: 'Witch', level: 12, deletedAt: '2026-12-01T00:00:00Z' },
      { name: 'AliveOne', class: 'Witch', level: 14 }
    ]).map((c) => c.name),
    ['AliveOne']
  );
  assert.deepEqual(
    mapPoe2Characters({
      data: [
        { id: 'a', name: 'AliveTwo', level: 20, class: 'Witch' },
        { id: 'b', name: 'GoneThree', level: 30, class: 'Witch', isDeleted: true },
        { id: 'c', name: 'GoneFour', level: 40, class: 'Witch', status: 'deleted' }
      ],
      meta: { latestCharacterId: 'c' }
    }).map((c) => c.name),
    ['AliveTwo']
  );
});

test('current-league selection keeps only the newest character league and falls back when league data is absent', () => {
  const chars = mapPoe2Characters({
    data: [
      { id: 'std', name: 'OldStandard', level: 90, class: 'Witch', league: 'Standard' },
      { id: 'a', name: 'CurrentOne', level: 40, class: 'Witch', league: 'Covens' },
      { id: 'b', name: 'CurrentTwo', level: 45, class: 'Witch', league: 'Covens' }
    ],
    meta: { latestCharacterId: 'b' }
  });
  assert.deepEqual(
    selectCurrentLeagueCharacters(chars).map((entry) => entry.name),
    ['CurrentOne', 'CurrentTwo']
  );

  const noLeague = mapPoe2Characters({
    data: [
      { id: 'x', name: 'NoLeagueOne', level: 20, class: 'Witch' },
      { id: 'y', name: 'NoLeagueTwo', level: 22, class: 'Witch' }
    ],
    meta: { latestCharacterId: 'y' }
  });
  assert.deepEqual(
    selectCurrentLeagueCharacters(noLeague).map((entry) => entry.name),
    ['NoLeagueOne', 'NoLeagueTwo']
  );
});

test('website character cache mapping keeps alive current-realm rows and marks the latest character', () => {
  const rows = mapSiteCacheCharacters({
    game: 'poe2',
    account: 'Tester#1234',
    latestId: 'c2',
    characters: [
      { id: 'c1', name: 'AliveOne', realm: 'poe2', class: 'Warden', league: 'Covens', level: 40, expired: false },
      { id: 'c2', name: 'AliveTwo', realm: 'poe2', class: 'Witch', league: 'Covens', level: 45, expired: false },
      { id: 'c3', name: 'Gone', realm: 'poe2', class: 'Witch', league: 'Covens', level: 50, expired: true },
      { id: 'c4', name: 'Console', realm: 'sony', class: 'Witch', league: 'Covens', level: 51, expired: false }
    ]
  });
  assert.deepEqual(rows.map((entry) => [entry.name, entry.game, entry.latest, entry.league]), [
    ['AliveOne', 'poe2', false, 'Covens'],
    ['AliveTwo', 'poe2', true, 'Covens']
  ]);
});
