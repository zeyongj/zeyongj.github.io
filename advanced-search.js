// Keep the editable form independent of the last submitted search.
function createAdvancedSearch(onEdit, onApply) {
  const get = id => document.getElementById(id);
  const roles = ProjectSearch.roles;
  const fields = {
    query: [get('advancedQuery'), 'Number'], plan: [get('filterPlan'), 'Plan'],
    name: [get('filterName'), 'Project'], status: [get('filterNLM'), 'Status']
  };
  const pickers = {};
  const applied = get('appliedFilters');
  const operator = group => group.querySelector(':checked').value;
  const reset = get('resetFilters');

  function close() {
    for (const picker of Object.values(pickers)) picker.close();
  }

  // A single typed name (including partial text) can be submitted immediately.
  // Picking names or separating them with commas adds removable selections.
  function createPicker(role) {
    const label = role.toUpperCase();
    const group = document.createElement('div');
    group.className = 'person-field';
    group.innerHTML = `
      <div class="person-heading">
        <label for="filter${label}">${label} Name</label>
        <div id="within${label}" class="match-logic" role="radiogroup" aria-label="Combine ${label} names" hidden>
          <label><input type="radio" name="within${label}" value="and"><span>AND</span></label>
          <label><input type="radio" name="within${label}" value="or" checked><span>OR</span></label>
        </div>
      </div>
      <div class="person-picker">
        <div class="person-entry">
          <input type="text" id="filter${label}" role="combobox" autocomplete="off" spellcheck="false"
            aria-autocomplete="list" aria-controls="${role}Options" aria-expanded="false">
          <button type="button" class="list-toggle" tabindex="-1" aria-controls="${role}Options"
            aria-expanded="false" aria-label="Show ${label} names"></button>
        </div>
        <div class="person-options" id="${role}Options" role="listbox"
          aria-label="${label} names" aria-multiselectable="true" hidden></div>
      </div>`;
    get('peopleFilters').append(group);
    const logic = get('within' + label);
    const input = get('filter' + label);
    const entry = input.parentElement;
    const toggle = entry.querySelector('.list-toggle');
    const list = get(role + 'Options');
    let options = [];
    let selected = [];
    let active = -1;

    function contains(name) {
      return selected.some(item => item.toLowerCase() === name.toLowerCase());
    }

    function values() {
      const pending = input.value.trim();
      return pending && !contains(pending) ? [...selected, pending] : [...selected];
    }

    function highlight(index) {
      active = index;
      list.querySelector('.highlighted')?.classList.remove('highlighted');
      const item = list.children[index];
      if (!item) return input.removeAttribute('aria-activedescendant');
      item.classList.add('highlighted');
      input.setAttribute('aria-activedescendant', item.id);
      item.scrollIntoView({ block: 'nearest' });
    }

    function expand(open) {
      list.hidden = !open;
      input.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', (open ? 'Close ' : 'Show ') + label + ' names');
      toggle.textContent = open ? 'Done' : '';
      if (!open) highlight(-1);
    }

    function hide() { expand(false); }

    function positionList() {
      // Account for the sticky header and the space taken by a phone keyboard.
      const view = window.visualViewport;
      const rect = entry.getBoundingClientRect();
      const visibleTop = view?.offsetTop || 0;
      const above = rect.top - visibleTop - 76;
      const below = visibleTop + (view?.height || window.innerHeight) - rect.bottom - 10;
      const openUp = above >= 222 || above > below;
      list.classList.toggle('above', openUp);
      list.style.maxHeight = Math.max(90, Math.min(222, openUp ? above : below)) + 'px';
    }

    function show() {
      const term = input.value.trim().toLowerCase();
      const matches = options.filter(name => name.toLowerCase().includes(term));
      if (!matches.length) return hide();
      list.replaceChildren(...matches.map((name, i) => {
        const item = document.createElement('div');
        item.id = role + 'Option' + i;
        item.setAttribute('role', 'option');
        item.setAttribute('aria-selected', String(contains(name)));
        item.textContent = name;
        return item;
      }));
      highlight(-1);
      const opening = list.hidden;
      expand(true);
      if (opening || term) list.scrollTop = 0;
      positionList();
    }

    function render() {
      entry.querySelectorAll('.filter-chip').forEach(tag => tag.remove());
      for (const name of selected) {
        const tag = document.createElement('button');
        tag.type = 'button';
        tag.className = 'filter-chip';
        tag.setAttribute('aria-label', 'Remove ' + label + ' ' + name);
        tag.textContent = name + ' ×';
        tag.addEventListener('click', () => {
          remove(name);
          input.focus({ preventScroll: true });
          onEdit();
        });
        entry.insertBefore(tag, input);
      }
      input.placeholder = selected.length ? 'Add name' : 'Type or select names';
      logic.hidden = values().length < 2;
    }

    function remove(name) {
      selected = selected.filter(item => item.toLowerCase() !== name.toLowerCase());
      if (input.value.trim().toLowerCase() === name.toLowerCase()) input.value = '';
      hide();
      render();
    }

    function choose(item) {
      const name = item.textContent;
      if (contains(name)) selected = selected.filter(value => value.toLowerCase() !== name.toLowerCase());
      else selected.push(name);
      input.value = '';
      render();
      show();
      onEdit();
    }

    entry.addEventListener('click', event => {
      if (event.target.closest('button')) return;
      input.focus({ preventScroll: true });
      if (list.hidden) show();
      else hide();
    });
    // The arrow lets touch users open the list without bringing up the keyboard.
    toggle.addEventListener('mousedown', event => event.preventDefault());
    toggle.addEventListener('click', () => {
      toggle.focus({ preventScroll: true });
      if (list.hidden) show();
      else hide();
    });
    toggle.addEventListener('keydown', event => {
      if (event.key === 'Escape') hide();
    });
    window.visualViewport?.addEventListener('resize', () => {
      if (!list.hidden) positionList();
    });
    list.addEventListener('mousedown', event => event.preventDefault());
    list.addEventListener('click', event => {
      const item = event.target.closest('[role="option"]');
      if (item) choose(item);
    });
    entry.addEventListener('focusout', event => {
      if (!entry.contains(event.relatedTarget)) hide();
    });
    input.addEventListener('input', event => {
      if (event.isComposing) return;
      const parts = input.value.split(/[,，;；]+/);
      if (parts.length > 1) {
        input.value = parts.pop().trimStart();
        for (const name of parts.map(part => part.trim())) {
          if (name && !contains(name)) selected.push(name);
        }
        render();
      }
      logic.hidden = values().length < 2;
      show();
    });
    input.addEventListener('keydown', event => {
      if (event.isComposing) return;
      if (event.key === 'Escape') hide();
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        if (list.hidden) show();
        const count = list.children.length;
        if (list.hidden) return;
        if (event.key === 'ArrowDown') highlight((active + 1) % count);
        else highlight(active <= 0 ? count - 1 : active - 1);
      } else if (event.key === 'Enter' && active >= 0) {
        event.preventDefault();
        choose(list.children[active]);
      } else if (event.key === 'Backspace' && !input.value && selected.length) {
        remove(selected.at(-1));
        onEdit();
      }
    });
    render();
    return {
      values, remove, close: hide, operator: () => operator(logic),
      setOptions(names) { options = names; if (!list.hidden) show(); },
      reset() { selected = []; input.value = ''; hide(); render(); }
    };
  }

  for (const role of roles) pickers[role] = createPicker(role);
  get('advancedSearch').addEventListener('input', onEdit);
  reset.addEventListener('click', () => {
    for (const [input] of Object.values(fields)) input.value = '';
    for (const radio of get('advancedSearch').querySelectorAll('input[type=radio]')) radio.checked = radio.defaultChecked;
    for (const picker of Object.values(pickers)) picker.reset();
    onEdit();
    onApply(null);
  });

  function hasFilters(criteria) {
    return Object.keys(fields).some(key => criteria[key]) || roles.some(role => criteria[role].length);
  }

  function criteria() {
    const values = { mode: 'advanced', across: operator(get('acrossRoles')), within: {} };
    for (const [key, [input]] of Object.entries(fields)) values[key] = input.value.trim();
    for (const role of roles) {
      values[role] = pickers[role].values();
      values.within[role] = pickers[role].operator();
    }
    return hasFilters(values) ? values : null;
  }

  function renderApplied(submitted) {
    applied.replaceChildren();
    function chip(parent, text, remove) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'filter-chip';
      button.textContent = text + ' ×';
      button.setAttribute('aria-label', 'Remove ' + text);
      button.addEventListener('click', () => {
        // Rerun the original search. Keep any unsent changes in the form.
        const next = { ...submitted };
        remove(next);
        onEdit();
        onApply(hasFilters(next) ? next : null);
        (applied.querySelector('button') || reset).focus();
      });
      parent.append(button);
    }

    for (const [key, [input, label]] of Object.entries(fields)) {
      const value = submitted[key];
      if (!value) continue;
      const text = key === 'status'
        ? Array.from(input.options).find(option => option.value === value).textContent
        : label + ' · ' + value;
      chip(applied, text, next => {
        next[key] = '';
        if (input.value.trim() === value) input.value = '';
      });
    }
    const people = document.createElement('div');
    people.className = 'applied-people';
    for (const role of roles) {
      const names = submitted[role];
      if (!names.length) continue;
      if (people.children.length) people.append(submitted.across.toUpperCase());
      const group = document.createElement('div');
      group.className = 'applied-role';
      for (const name of names) {
        if (group.children.length) group.append(submitted.within[role].toUpperCase());
        chip(group, role.toUpperCase() + ' · ' + name, next => {
          next[role] = names.filter(item => item !== name);
          pickers[role].remove(name);
        });
      }
      people.append(group);
    }
    if (people.children.length) applied.append(people);
  }

  return {
    close, criteria, renderApplied,
    setOptions(index) {
      for (const role of roles) pickers[role].setOptions(index[role + 'Options']);
    }
  };
}
