const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');

const source = readFileSync(require.resolve('../theme.js'), 'utf8');
const key = 'rancho.theme';

function openPage(storage) {
  const window = new EventTarget();
  const document = new EventTarget();
  const button = new EventTarget();
  const attributes = new Map();
  button.setAttribute = (name, value) => attributes.set(name, value);
  document.documentElement = { dataset: {} };
  document.getElementById = () => null;
  runInNewContext(source, { window, document, localStorage: storage });
  const theme = () => document.documentElement.dataset.theme;
  const initial = theme();
  document.getElementById = id => id === 'themeToggle' ? button : null;
  document.dispatchEvent(new Event('DOMContentLoaded'));
  const pressed = () => attributes.get('aria-pressed');
  return { initial, theme, pressed, click: () => button.dispatchEvent(new Event('click')) };
}

test('only a manual switch stores a preference, and both choices survive navigation', () => {
  const values = new Map();
  const storage = { getItem: k => values.get(k), setItem: (k, v) => values.set(k, v) };
  const first = openPage(storage);
  assert.equal(first.initial, 'light');
  assert.equal(first.pressed(), 'false');
  assert.equal(values.size, 0);
  first.click();
  assert.equal(first.pressed(), 'true');
  assert.equal(values.get(key), 'dark');
  const next = openPage(storage);
  assert.equal(next.initial, 'dark');
  assert.equal(next.pressed(), 'true');
  next.click();
  assert.equal(next.pressed(), 'false');
  assert.equal(values.get(key), 'light');
  assert.equal(openPage(storage).initial, 'light');
});

test('a missing or unusable preference defaults to light and still allows switching', () => {
  const denied = () => { throw new Error('Storage unavailable'); };
  for (const getItem of [() => null, () => 'unknown', denied]) {
    const page = openPage({ getItem, setItem: denied });
    assert.equal(page.initial, 'light');
    page.click();
    assert.equal(page.theme(), 'dark');
    page.click();
    assert.equal(page.theme(), 'light');
  }
});
