// Shared by the search page and the Node regression tests.
const ProjectSearch = (() => {
  function splitPeople(value) {
    // The PM column can contain co-managers on separate lines and Admin notes.
    return value.replace(/\((?:Senior|Junior) PM\)/gi, '')
      .replace(/\([^()]*\badmin\b[^()]*\)/gi, '')
      .replace(/\(([\p{L} .'-]+?)(?: is PM)?\)/giu, '/$1/')
      .split(/[\/\r\n]+/)
      .map(part => part.trim())
      .filter(part => part && !/\badmin\b/i.test(part));
  }

  function buildIndex(pmRows, faRows, nlmNumbers) {
    const projects = new Map();
    for (const row of pmRows) {
      const { proj, pm, strataplan, projectName } = row;
      const fullPM = row.raw?.PM || pm;
      if (!projects.has(proj)) {
        projects.set(proj, {
          proj, pm, strataplan, projectName, fa: '',
          pmNames: [], faNames: [], projectNames: []
        });
      }
      const record = projects.get(proj);
      record.pm ||= pm;
      record.strataplan ||= strataplan;
      record.projectName ||= projectName;
      if (projectName) {
        // A second line can distinguish buildings with the same name. Ignore
        // street addresses and city/postal information below the title.
        const lines = row.raw?.['PROJECT NAME']?.split('\n') || [];
        const subtitle = lines.length > 2 ? lines[1].trim() : '';
        const isSection = /^(?:\(|(?:joint|th|apt|rental)\b)/i.test(subtitle) && !/\d{3}/.test(subtitle);
        record.projectNames.push(isSection ? projectName + ' ' + subtitle : projectName);
      }
      record.pmNames.push(...splitPeople(fullPM));
      if (/\(Junior PM\)/i.test(fullPM)) record.pm = fullPM.replace(/\s+/g, ' ').trim();
    }

    for (const { proj, fa } of faRows) {
      const record = projects.get(proj);
      if (!record) continue;
      record.fa = fa;
      record.faNames.push(...splitPeople(fa).map(name => name[0].toUpperCase() + name.slice(1)));
    }

    // An NLM row may describe a different project with the same number.
    // Exclude collisions before filtering, so no search mode can revive them.
    const nlm = new Set(nlmNumbers.filter(proj => !projects.has(proj)));
    const records = [...projects.values()];
    const options = key => [...new Set(records.flatMap(r => r[key]))]
      .sort((a, b) => a.localeCompare(b));
    return { projects, nlm, pmOptions: options('pmNames'), faOptions: options('faNames') };
  }

  function personFilter(value, options) {
    if (!value) return () => true;
    const query = value.trim().toLowerCase();
    if (query.includes('/')) return names => names.join('/').toLowerCase().includes(query);
    // A complete choice such as CS must not also match CCS.
    const exact = options.some(name => name.toLowerCase() === query);
    return names => names.some(name => exact
      ? name.toLowerCase() === query
      : name.toLowerCase().includes(query));
  }

  function normalize(text) {
    return text.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '')
      .replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  }

  // Bounded edit distance, including adjacent transpositions. Keep short
  // fragments and numbers literal to avoid changing a tower or section number.
  function closeWord(term, word) {
    const limit = term.length >= 8 ? 2 : 1;
    if (term.length < 4 || /\d/.test(term + word) || Math.abs(term.length - word.length) > limit) return false;
    let previous = Array.from({ length: word.length + 1 }, (_, i) => i);
    let before;
    for (let i = 1; i <= term.length; i++) {
      const current = [i];
      for (let j = 1; j <= word.length; j++) {
        current[j] = Math.min(current[j - 1] + 1, previous[j] + 1,
          previous[j - 1] + (term[i - 1] === word[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && term[i - 1] === word[j - 2] && term[i - 2] === word[j - 1]) {
          current[j] = Math.min(current[j], before[j - 2] + 1);
        }
      }
      if (Math.min(...current) > limit) return false;
      before = previous;
      previous = current;
    }
    return previous[word.length] <= limit;
  }

  function nameScore(name, query) {
    const title = normalize(name);
    if (title === query) return 0;
    const words = title.split(' ');
    const terms = query.split(' ');
    if (terms.some(term => /^\d+$/.test(term) && !words.includes(term))) return Infinity;
    if (title.includes(query) || title.replaceAll(' ', '').includes(query.replaceAll(' ', ''))) return 1;
    let score = 2;
    for (const term of terms) {
      if (title.includes(term)) continue;
      if (!words.some(word => closeWord(term, word))) return Infinity;
      score = 3;
    }
    return score;
  }

  function search(index, { mode = 'simple', query = '', pm = '', fa = '', name = '', status = '' }) {
    const { projects, nlm, pmOptions, faOptions } = index;
    const hasDetails = Boolean(pm || fa || name);
    const nlmProjects = [];
    let candidates = [];
    if (query && mode !== 'strata') {
      const numbers = mode === 'multi' ? query.split(',') : [query];
      for (const number of numbers) {
        const key = number.trim().slice(0, 4);
        if (projects.has(key)) candidates.push(projects.get(key));
        else if (nlm.has(key) && status !== 'no' && !hasDetails) nlmProjects.push(key);
      }
    } else if (query) {
      const plan = query.toUpperCase().replace(/\s+/g, '');
      candidates = [...projects.values()].filter(r => r.strataplan.toUpperCase().replace(/\s+/g, '').includes(plan));
    } else if (status === 'yes' && !hasDetails) {
      nlmProjects.push(...nlm);
    } else if (hasDetails || status === 'no') {
      candidates = [...projects.values()];
    }

    if (status === 'yes') return { results: [], nlmProjects };
    if (!hasDetails) return { results: candidates, nlmProjects };
    const matchPM = personFilter(pm, pmOptions);
    const matchFA = personFilter(fa, faOptions);
    const filtered = candidates.filter(r => matchPM(r.pmNames) && matchFA(r.faNames));
    if (!name) return { results: filtered, nlmProjects };

    const term = normalize(name);
    const matches = [];
    if (term) {
      for (const record of filtered) {
        // Some numbers have multiple names. Show the best matching row once.
        let best = Infinity;
        let projectName;
        for (const title of record.projectNames) {
          const score = nameScore(title, term);
          if (score < best) { best = score; projectName = title; }
        }
        if (projectName) matches.push({ ...record, projectName, score: best });
      }
    }
    matches.sort((a, b) => a.score - b.score);
    return { results: matches, nlmProjects };
  }

  return { buildIndex, search };
})();

if (typeof module !== 'undefined') module.exports = ProjectSearch;
