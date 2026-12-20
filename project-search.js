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

  const roles = ['pm', 'fa', 'ap', 'ar'];

  // Follow the same rule order for result cards and searchable names.
  function portfolioAssignment(rules) {
    const numbers = field => new Set((field || '').split(',').map(s => s.trim()).filter(Boolean));
    const portfolios = rules.map(rule => {
      const range = (rule.Portfolio || '').trim();
      const [start, end] = range.endsWith('+') ? [parseInt(range, 10), Infinity]
        : range.includes('-') ? range.split('-').map(Number) : [];
      return { name: rule.Name, start, end, include: numbers(rule.Include), exclude: numbers(rule.Exclude) };
    });
    return key => {
      const num = parseInt(key, 10);
      return portfolios.find(p => p.include.has(key) ||
        (num >= p.start && num <= p.end && !p.exclude.has(key)))?.name;
    };
  }

  function portfolioNames(value) {
    // Keep the original display label on the card, including any "(FA)" suffix.
    return value.replace(/\(FA\)/gi, '').split(/[\/\r\n]+/).map(s => s.trim())
      .filter(s => s && s !== '-' && s !== '—');
  }

  function buildIndex(pmRows, faRows, nlmNumbers, apRules = [], arRules = []) {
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

    // Keep assignments without a PM row separate so an FA record never
    // establishes active status or suppresses a valid NLM label.
    const faOnly = new Map();
    for (const { proj, fa } of faRows) {
      if (!projects.has(proj) && !faOnly.has(proj)) {
        faOnly.set(proj, { proj, pmNames: [], faNames: [], projectNames: [] });
      }
      const record = projects.get(proj) || faOnly.get(proj);
      record.fa = fa;
      record.faNames.push(...splitPeople(fa).map(name => name[0].toUpperCase() + name.slice(1)));
    }

    // An NLM row may describe a different project with the same number.
    // Exclude collisions before filtering, so no search mode can revive them.
    const nlm = new Set(nlmNumbers.filter(proj => !projects.has(proj)));
    const records = [...projects.values(), ...faOnly.values()];
    const findAP = portfolioAssignment(apRules);
    const findAR = portfolioAssignment(arRules);
    for (const record of records) {
      const missing = projects.has(record.proj) ? '—' : '-';
      record.ap = findAP(record.proj) || missing;
      record.ar = findAR(record.proj) || missing;
      record.apNames = portfolioNames(record.ap);
      record.arNames = portfolioNames(record.ar);
    }
    const index = { projects, faOnly, nlm };
    for (const role of roles) {
      index[role + 'Options'] = [...new Set(records.flatMap(r => r[role + 'Names']))]
        .sort((a, b) => a.localeCompare(b));
    }
    return index;
  }

  function personFilter(value, options) {
    const query = value.trim().toLowerCase();
    if (!query) return () => false;
    if (query.includes('/')) return names => names.join('/').toLowerCase().includes(query);
    // A complete choice such as CS must not also match CCS.
    const exact = options.some(name => name.toLowerCase() === query);
    return names => names.some(name => exact
      ? name.toLowerCase() === query
      : name.toLowerCase().includes(query));
  }

  // Ignore empty roles even for OR. Project constraints never participate in this union.
  function roleFilters(index, criteria) {
    const filters = [];
    for (const role of roles) {
      const value = criteria[role];
      const names = (Array.isArray(value) ? value : [value]).filter(s => s?.trim());
      if (!names.length) continue;
      const tests = names.map(name => personFilter(
        role === 'ap' || role === 'ar' ? name.replace(/\(FA\)/gi, '') : name,
        index[role + 'Options']
      ));
      const all = criteria.within?.[role] === 'and';
      filters.push(record => {
        const assigned = record[role + 'Names'];
        return all ? tests.every(test => test(assigned)) : tests.some(test => test(assigned));
      });
    }
    return filters;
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

  function search(index, criteria) {
    const { projects, faOnly, nlm } = index;
    const { mode = 'simple', query = '', name = '', status = '', across = 'and' } = criteria;
    const filters = roleFilters(index, criteria);
    const plan = (mode === 'strata' ? query : criteria.plan || '').toUpperCase().replace(/\s+/g, '');
    let keys = [];
    if (query && mode === 'advanced') {
      // Multiple entries may refer to the same project (e.g. 5228 and 5228-10).
      keys = new Set(query.split(/[,，;；\s]+/).map(number => number.slice(0, 4)));
    } else if (query && mode !== 'strata') {
      const numbers = mode === 'multi' ? query.split(',') : [query];
      keys = numbers.map(number => number.trim().slice(0, 4));
    } else if (status === 'yes') {
      keys = nlm;
    } else if (plan || filters.length || name || status === 'no') {
      keys = [...projects.keys(), ...faOnly.keys()];
    }

    const filtered = [];
    const nlmProjects = [];
    for (const key of keys) {
      const record = projects.get(key) || faOnly.get(key);
      const historical = nlm.has(key);
      if (!record && !historical) continue;
      if ((status === 'yes' && !historical) || (status === 'no' && historical)) continue;
      if (plan && !record?.strataplan?.toUpperCase().replace(/\s+/g, '').includes(plan)) continue;
      if (filters.length) {
        if (!record) continue;
        const matches = test => test(record);
        if (across === 'or' ? !filters.some(matches) : !filters.every(matches)) continue;
      }
      // A historical card can carry FA/AP/AR details, but has no project name.
      if (historical) {
        if (!name) nlmProjects.push(key);
      } else {
        filtered.push(record);
      }
    }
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

  return { roles, buildIndex, search };
})();

if (typeof module !== 'undefined') module.exports = ProjectSearch;
