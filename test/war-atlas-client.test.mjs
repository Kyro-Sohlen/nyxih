import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createWarAtlasClient } = require('../src/main/war-atlas.js');

test('War Atlas client uses the public Services base URL without a bearer token', async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    return new Response(JSON.stringify({ ok: true, variants: [], snapshot: null, now: 1 }), {
      status: 200,
      headers: { 'content-type': 'application/json' }
    });
  };
  const client = createWarAtlasClient({
    fetchImpl,
    env: {},
    getSettings: () => ({}),
    primaryBaseUrl: 'https://services.test',
    fallbackBaseUrl: 'https://fallback.test'
  });

  const leagues = await client.leagues();
  assert.equal(leagues.ok, true);
  assert.equal(calls.at(-1).url, 'https://services.test/war-atlas');
  assert.equal(calls.at(-1).options.method, 'GET');
  assert.equal(calls.at(-1).options.headers.Authorization, undefined);

  await client.view('sc', { historyLimit: 12, eventsLimit: 3 });
  assert.equal(
    calls.at(-1).url,
    'https://services.test/war-atlas/sc?historyLimit=12&eventsLimit=3'
  );
  await client.snapshot('hc', { id: 7 });
  assert.equal(calls.at(-1).url, 'https://services.test/war-atlas/hc/snapshot?id=7');
  await client.history('ssf', { limit: 10, before: 90 });
  assert.equal(calls.at(-1).url, 'https://services.test/war-atlas/ssf/history?limit=10&before=90');
  await client.events('hc-ssf', { limit: 5, before: 44 });
  assert.equal(calls.at(-1).url, 'https://services.test/war-atlas/hc-ssf/events?limit=5&before=44');

  const before = calls.length;
  const invalid = await client.view('not-a-variant');
  assert.equal(invalid.ok, false);
  assert.equal(invalid.error.code, 'variant_not_found');
  assert.equal(calls.length, before);
});

test('War Atlas client keeps the public error shape when Services returns a 404', async () => {
  const client = createWarAtlasClient({
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          ok: false,
          error: { code: 'variant_not_found', message: 'Unknown War Atlas league variant.' }
        }),
        { status: 404, headers: { 'content-type': 'application/json' } }
      ),
    env: {},
    getSettings: () => ({}),
    primaryBaseUrl: 'https://services.test'
  });
  const result = await client.view('sc');
  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'variant_not_found');
  assert.match(result.message, /Unknown War Atlas/);
});
