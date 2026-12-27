import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const shares = require('../src/main/trade/shares.js');

const ID = 'ts_0123456789abcdef01234567';
const TOKEN = 'a'.repeat(64);
const LINK = `https://services.nyxih.com/s/${ID}`;
const SNAPSHOT = {
  kind: 'nyxih.trade.folder',
  version: 1,
  folder: { name: 'Build gear', note: 'folder note' },
  categories: [{ name: 'Gear', note: 'category note' }],
  searches: [{ name: 'Wand', category: 'Gear', note: 'search note', state: { game: 'poe2' } }]
};

test('only Nyxih Cloudflare share links are accepted', () => {
  assert.equal(shares.shareIdFromLink(LINK), ID);
  assert.equal(shares.shareIdFromLink(`https://services.nyxih.com/trade-shares/${ID}`), ID);
  assert.equal(shares.shareIdFromLink(`https://nyxih-services.kyro-sohlen.workers.dev/s/${ID}`), ID);
  assert.equal(shares.shareIdFromLink(ID), ID);
  assert.equal(shares.shareIdFromLink(`https://evil.example/s/${ID}`), '');
  assert.equal(shares.shareIdFromLink(`https://services.nyxih.com/s/${ID}/extra`), '');
  assert.equal(shares.shareIdFromLink('https://services.nyxih.com/s/not-an-id'), '');
  assert.equal(shares.shareIdFromLink(''), '');
});

test('creating a shared folder posts its snapshot and returns the public link plus edit key', async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    return new Response(
      JSON.stringify({ ok: true, id: ID, url: LINK, editToken: TOKEN, updatedAt: '2026-12-27T16:00:00.000Z' }),
      { status: 201, headers: { 'content-type': 'application/json' } }
    );
  };
  const result = await shares.createShare(SNAPSHOT, { fetchImpl, baseUrlValue: 'https://services.nyxih.com' });
  assert.equal(result.ok, true);
  assert.equal(result.url, LINK);
  assert.equal(result.editToken, TOKEN);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://services.nyxih.com/trade-shares');
  assert.equal(calls[0].options.method, 'POST');
  assert.deepEqual(JSON.parse(calls[0].options.body), { payload: SNAPSHOT });
});

test('fetching a share downloads its snapshot without any authorization', async () => {
  let called = null;
  const fetchImpl = async (url, options) => {
    called = { url, options };
    return new Response(
      JSON.stringify({ ok: true, id: ID, payload: SNAPSHOT, updatedAt: '2026-12-27T16:00:00.000Z' }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
  };
  const result = await shares.fetchShare(LINK, { fetchImpl });
  assert.equal(result.ok, true);
  assert.equal(result.id, ID);
  assert.deepEqual(result.payload, SNAPSHOT);
  assert.equal(called.url, LINK);
  assert.equal(called.options.method, 'GET');
  assert.equal(Object.keys(called.options.headers).some((key) => key.toLowerCase() === 'authorization'), false);
  await assert.rejects(() => shares.fetchShare('https://evil.example/s/' + ID, { fetchImpl }), /valid Nyxih saved-folder link/i);
});

test('sharing update sends the edit token and payload to the same share id', async () => {
  let called = null;
  const fetchImpl = async (url, options) => {
    called = { url, options };
    return new Response(
      JSON.stringify({ ok: true, id: ID, url: LINK, updatedAt: '2026-12-27T16:05:00.000Z' }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
  };
  const result = await shares.updateShare({ link: LINK, editToken: TOKEN, payload: SNAPSHOT }, { fetchImpl });
  assert.equal(result.ok, true);
  assert.equal(result.updatedAt, '2026-12-27T16:05:00.000Z');
  assert.equal(called.url, `https://services.nyxih.com/trade-shares/${ID}`);
  assert.equal(called.options.method, 'PUT');
  assert.deepEqual(JSON.parse(called.options.body), { editToken: TOKEN, payload: SNAPSHOT });
  await assert.rejects(
    () => shares.updateShare({ link: LINK, editToken: '', payload: SNAPSHOT }, { fetchImpl }),
    /no creator update key/i
  );
});

test('Cloudflare errors become readable failures without crashing the renderer call', async () => {
  const fetchImpl = async () =>
    new Response(JSON.stringify({ ok: false, error: { code: 'not_found', message: 'Shared folder was not found.' } }), {
      status: 404,
      headers: { 'content-type': 'application/json' }
    });
  await assert.rejects(() => shares.fetchShare(LINK, { fetchImpl }), /Shared folder was not found/);
});
