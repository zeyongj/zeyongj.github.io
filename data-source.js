// The search page and the admin export resolve one data commit per operation.
const ProjectData = (() => {
  const REPO = 'zeyongj/zeyongj.github.io';
  const FILES = Object.freeze(['pm.csv', 'nlm.csv', 'fa.csv', 'rm.csv', 'gst.csv', 'ap.json', 'ar.json']);
  const CACHE_KEY = 'rancho_snapshot_v1';

  class RateLimitError extends Error {}

  async function read(url, timeout, signal, parse) {
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (signal?.aborted) abort();
    signal?.addEventListener('abort', abort, { once: true });
    const timer = setTimeout(abort, timeout);
    try {
      const response = await fetch(url, { cache: 'no-store', signal: controller.signal });
      if (response.status === 429 || (response.status === 403 && response.headers.get('x-ratelimit-remaining') === '0')) {
        throw new RateLimitError('GitHub rate limit reached.');
      }
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await parse(response);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    }
  }

  function validVersion(version) {
    return /^[0-9a-f]{40}$/.test(version?.sha) && Number.isFinite(Date.parse(version.date));
  }

  async function latest(signal) {
    const url = `https://api.github.com/repos/${REPO}/commits?sha=main&path=data&per_page=1&_=${Date.now()}`;
    const rows = await read(url, 6000, signal, response => response.json());
    const version = { sha: rows[0]?.sha, date: rows[0]?.commit?.committer?.date };
    if (!validVersion(version)) throw new Error('Invalid data revision');
    return version;
  }

  async function file(name, version, signal) {
    const base = version ? `https://raw.githubusercontent.com/${REPO}/${version.sha}/data/` : 'data/';
    try {
      return await read(base + name, 15000, signal, async response => {
        if (response.headers.get('content-type')?.includes('text/html')) throw new Error('Unexpected HTML');
        const bytes = new Uint8Array(await response.arrayBuffer());
        if (!bytes.length) throw new Error('Empty file');
        return bytes;
      });
    } catch (error) {
      if (signal?.aborted) throw error;
      throw new Error(`Could not download ${name}. Please try again.`, { cause: error });
    }
  }

  async function readFiles(version) {
    const decoder = new TextDecoder();
    const entries = await Promise.all(FILES.map(async name => {
      try {
        return [name, decoder.decode(await file(name, version))];
      } catch (error) {
        // Only a first visit with no saved snapshot can use a partial Pages copy.
        if (!version && ['gst.csv', 'rm.csv'].includes(name)) return [name, null];
        throw error;
      }
    }));
    return Object.fromEntries(entries);
  }

  function saved() {
    try {
      const snapshot = JSON.parse(localStorage.getItem(CACHE_KEY));
      if (validVersion(snapshot?.version) && FILES.every(name => typeof snapshot.files[name] === 'string')) {
        return snapshot;
      }
    } catch (error) { console.warn('Could not read saved data:', error); }
    return null;
  }

  function save(version, files) {
    try {
      // One write keeps the revision and all seven source files together.
      localStorage.setItem(CACHE_KEY, JSON.stringify({ version, files }));
      localStorage.removeItem('rancho_data_cache');
      localStorage.removeItem('rancho_cache_time');
    } catch (error) { console.warn('Could not save data:', error); }
  }

  // prepare() parses and builds every index before any visible data can change.
  async function load(current, prepare) {
    const cached = saved();
    let version;
    try {
      version = await latest();
      if (current?.sha === version.sha) return { version };
      if (cached?.version.sha === version.sha) {
        try { return { version, data: prepare(cached.files) }; }
        catch (error) { console.warn('Invalid saved data. Retrying from GitHub.', error); }
      }
      const files = await readFiles(version);
      const data = prepare(files);
      save(version, files);
      return { version, data };
    } catch (error) {
      console.warn('Data refresh failed:', error);
      const warning = version ? 'Data refresh failed.' :
        error instanceof RateLimitError ? error.message : 'Could not verify the latest data.';
      if (current) return { version: current, warning };
      if (cached) {
        try { return { version: cached.version, data: prepare(cached.files), warning }; }
        catch (cacheError) { console.warn('Saved data unavailable:', cacheError); }
      }
      const files = await readFiles(null);
      return { version: {}, data: prepare(files, true), warning };
    }
  }

  return { FILES, latest, file, load };
})();

if (typeof module !== 'undefined') module.exports = ProjectData;
