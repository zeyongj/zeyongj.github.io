// Start in light mode. Only a manual switch saves a browser preference.
(() => {
  const key = 'rancho.theme';
  const root = document.documentElement;

  function storedTheme() {
    try { return localStorage.getItem(key); } catch { return root.dataset.theme; }
  }

  function apply(value) {
    const dark = value === 'dark';
    root.dataset.theme = dark ? 'dark' : 'light';
    document.getElementById('themeToggle')?.setAttribute('aria-pressed', String(dark));
  }

  // Pick the palette before the first paint, including when navigating to Admin.
  apply(storedTheme());
  document.addEventListener('DOMContentLoaded', () => {
    apply(root.dataset.theme);
    document.getElementById('themeToggle').addEventListener('click', () => {
      apply(root.dataset.theme === 'dark' ? 'light' : 'dark');
      try { localStorage.setItem(key, root.dataset.theme); } catch { /* In-memory use is still available. */ }
    });
  });
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) apply(event.newValue);
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) apply(storedTheme());
  });
})();
