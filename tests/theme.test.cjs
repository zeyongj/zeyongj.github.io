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
  const label = {};
  button.querySelector = () => label;
  button.setAttribute = () => {};
  document.documentElement = { dataset: {} };
  document.getElementById = () => null;
  runInNewContext(source, { window, document, localStorage: storage });
  const theme = () => document.documentElement.dataset.theme;
  const initial = theme();
  document.getElementById = id => id === 'themeToggle' ? button : null;
  document.dispatchEvent(new Event('DOMContentLoaded'));
  return { initial, theme, label, click: () => button.dispatchEvent(new Event('click')) };
}

test('only a manual switch stores a preference, and both choices survive navigation', () => {
  const values = new Map();
  const storage = { getItem: k => values.get(k), setItem: (k, v) => values.set(k, v) };
  const first = openPage(storage);
  assert.equal(first.initial, 'light');
  assert.equal(first.label.textContent, 'Dark mode');
  assert.equal(values.size, 0);
  first.click();
  assert.equal(values.get(key), 'dark');
  const next = openPage(storage);
  assert.equal(next.initial, 'dark');
  assert.equal(next.label.textContent, 'Light mode');
  next.click();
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
