const { test } = require('node:test');
const assert = require('node:assert/strict');
const { FILES, latest, file, load } = require('../data-source.js');

const names = ['pm.csv', 'nlm.csv', 'fa.csv', 'rm.csv', 'gst.csv', 'ap.json', 'ar.json'];
const raw = sha => 'https://raw.githubusercontent.com/zeyongj/zeyongj.github.io/' + sha + '/data/';
const prepare = files => files;

function setup(t) {
  const store = new Map();
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
    removeItem: key => store.delete(key)
  } });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  });
  t.mock.method(console, 'warn', () => {});
  const state = { store, sha: 'a'.repeat(40), checks: [], reads: [] };
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.startsWith('https://api.github.com/')) {
      state.checks.push({ url: new URL(url), cache: options.cache });
      if (state.offline) return new Response(null, { status: 429 });
      const commit = { committer: { date: '2026-01-01T00:00:00Z' } };
      return Response.json([{ sha: state.sha, commit }]);
    }
    state.reads.push(url);
    if (state.missing && url.endsWith(state.missing)) return new Response(null, { status: 404 });
    return new Response(state.bytes ?? url);
  });
  return state;
}

test('one check pins all files, then reloads and manual checks reuse the same revision', async t => {
  const state = setup(t);
  const first = await load(null, prepare);
  assert.equal(state.checks.length, 1);
  const [{ url, cache }] = state.checks;
  assert.equal(cache, 'no-store');
  assert.equal(url.searchParams.get('sha'), 'main');
  assert.equal(url.searchParams.get('path'), 'data');
  assert.equal(url.searchParams.get('per_page'), '1');
  assert.equal(first.version.sha, state.sha);
  assert.deepEqual(FILES, names);
  assert.deepEqual(first.data, Object.fromEntries(names.map(name => [name, raw(state.sha) + name])));
  assert.deepEqual((await load(null, prepare)).data, first.data);
  assert.equal((await load(first.version, prepare)).data, undefined);
  assert.equal(state.checks.length, 3);
  assert.deepEqual(state.reads.slice().sort(), names.map(name => raw(state.sha) + name).sort());
});

test('a failed download or parse leaves the previous complete snapshot intact', async t => {
  const state = setup(t);
  const first = await load(null, prepare);
  const before = [...state.store];
  state.sha = 'b'.repeat(40);
  state.missing = 'gst.csv';
  const failed = await load(first.version, prepare);
  assert.ok(failed.warning);
  assert.deepEqual(failed.version, first.version);
  assert.equal(failed.data, undefined);
  state.missing = null;
  assert.ok((await load(first.version, () => { throw Error('Invalid CSV'); })).warning);
  assert.deepEqual([...state.store], before);
  state.offline = true;
  const restored = await load(null, prepare);
  assert.ok(restored.warning);
  assert.deepEqual(restored.data, first.data);
  state.offline = false;
  assert.equal((await load(first.version, prepare)).version.sha, state.sha);
});

test('cold startup can use Pages while a version check is unavailable', async t => {
  const state = setup(t);
  state.offline = true;
  const result = await load(null, prepare);
  assert.ok(result.warning);
  assert.ok(!result.version.sha);
  assert.deepEqual(result.data, Object.fromEntries(names.map(name => [name, 'data/' + name])));
});

test('corrupt local storage does not block a fresh snapshot', async t => {
  const state = setup(t);
  const first = await load(null, prepare);
  for (const key of state.store.keys()) state.store.set(key, '{broken');
  assert.deepEqual((await load(null, prepare)).data, first.data);
  assert.equal(state.reads.length, 14);
});

test('an admin download preserves original bytes including BOM and line endings', async t => {
  const state = setup(t);
  state.bytes = Uint8Array.from([239, 187, 191, 65, 44, 66, 13, 10]);
  assert.deepEqual(await file('pm.csv', await latest()), state.bytes);
  assert.deepEqual(state.reads, [raw(state.sha) + 'pm.csv']);
});
