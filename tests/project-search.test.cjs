const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildIndex, search } = require('../project-search.js');

const index = buildIndex([
  { proj: '1001', projectName: 'Harbour Plaza', strataplan: 'LMS1234', pm: 'CS/TL\n(Lee is Admin)' },
  { proj: '1002', projectName: 'Harbor Plaza', strataplan: 'LMS1234', pm: 'CCS' },
  { proj: '1003', projectName: 'Elm Court', strataplan: '', pm: 'Sam (Senior PM)',
    raw: { PM: 'Sam (Senior PM)\r\nJo Smith\r\n(Junior PM)' } },
  { proj: '1003', projectName: 'Oak Court', strataplan: 'EPS123', pm: 'Sam' },
  { proj: '1004', projectName: 'West Tower 2', strataplan: 'EPS124', pm: 'TL' }
], [
  { proj: '1001', fa: 'Alex/terry' },
  { proj: '1002', fa: 'Alex' },
  { proj: '2001', fa: 'Alex' },
  { proj: '2002', fa: 'Drew' }
], ['1001', '1004', '2001', '2001']);

function numbers(filters) {
  const { results, nlmProjects } = search(index, filters);
  return [results.map(row => row.proj), nlmProjects];
}

test('a PM match wins even with a suffix or an NLM collision', () => {
  assert.deepEqual(numbers({ query: '1001-10' }), [['1001'], []]);
  assert.deepEqual(numbers({ query: '1001', status: 'yes' }), [[], []]);
  assert.deepEqual(numbers({ query: '1001', pm: 'CCS' }), [[], []]);
  assert.deepEqual(numbers({ query: '2001' }), [[], ['2001']]);
  assert.deepEqual(numbers({ query: '9999' }), [[], []]);
});

test('batch and strata searches respect the same authority and filters', () => {
  const multi = { mode: 'multi', query: '1001, 2001, 1002-10, 9999' };
  assert.deepEqual(numbers(multi), [['1001', '1002'], ['2001']]);
  assert.deepEqual(numbers({ ...multi, status: 'yes' }), [[], ['2001']]);
  assert.deepEqual(numbers({ ...multi, status: 'no' }), [['1001', '1002'], []]);
  assert.deepEqual(numbers({ ...multi, fa: 'Alex' }), [['1001', '1002'], ['2001']]);
  assert.deepEqual(numbers({ status: 'yes' }), [[], ['2001']]);
  assert.deepEqual(numbers({ mode: 'strata', query: 'lms 1234', pm: 'CS' }), [['1001'], []]);
});

test('owner choices separate initials, co-owners, PM roles and Admin notes', () => {
  assert.deepEqual(index.faOptions, ['Alex', 'Drew', 'Terry']);
  assert.ok(index.pmOptions.includes('Jo Smith'));
  assert.ok(!index.pmOptions.some(x => /admin|lee/i.test(x)));
  assert.deepEqual(numbers({ pm: 'cs' }), [['1001'], []]);
  assert.deepEqual(numbers({ pm: 'TL' }), [['1001', '1004'], []]);
  assert.deepEqual(numbers({ fa: 'ter' }), [['1001'], []]);
  assert.deepEqual(numbers({ pm: 'Jo Smith' }), [['1003'], []]);
  assert.deepEqual(numbers({ pm: 'TL', fa: 'Alex', name: 'Plaza' }), [['1001'], []]);
});

test('project names rank exact matches first and tolerate fragments, punctuation and typos', () => {
  assert.deepEqual(numbers({ name: 'HARBOR-PLAZA' }), [['1002', '1001'], []]);
  assert.deepEqual(numbers({ name: 'Plza harb' }), [['1001', '1002'], []]);
  assert.deepEqual(numbers({ name: 'habrour' }), [['1001'], []]);
  assert.deepEqual(numbers({ name: 'West Tower 3' }), [[], []]);
  assert.deepEqual(numbers({ name: '...' }), [[], []]);
});

test('duplicate PM rows are searchable by either name without changing direct lookup', () => {
  assert.deepEqual(numbers({ name: 'Court' }), [['1003'], []]);
  assert.equal(search(index, { name: 'oak' }).results[0].projectName, 'Oak Court');
  assert.equal(search(index, { query: '1003' }).results[0].projectName, 'Elm Court');
});

test('active status is independent of FA coverage, including on a PM/NLM collision', () => {
  assert.deepEqual(numbers({ query: '1004' }), [['1004'], []]);
  assert.deepEqual(numbers({ query: '1004', status: 'yes' }), [[], []]);
  assert.deepEqual(numbers({ query: '1004', fa: 'Alex' }), [[], []]);
  assert.equal(index.projects.get('1004').fa, '');
  assert.equal(index.projects.size, 4);
  assert.deepEqual([...index.nlm], ['2001']);
});

test('FA rows without a PM match remain searchable with their original NLM status', () => {
  assert.equal(index.faOnly.get('2001').fa, 'Alex');
  assert.deepEqual(numbers({ query: '2002-10' }), [['2002'], []]);
  assert.deepEqual(numbers({ fa: 'drew' }), [['2002'], []]);
  assert.deepEqual(numbers({ fa: 'Alex' }), [['1001', '1002'], ['2001']]);
  assert.deepEqual(numbers({ fa: 'Alex', status: 'yes' }), [[], ['2001']]);
  assert.deepEqual(numbers({ fa: 'Alex', status: 'no' }), [['1001', '1002'], []]);
  assert.deepEqual(numbers({ fa: 'Drew', status: 'yes' }), [[], []]);
  assert.deepEqual(numbers({ fa: 'Drew', pm: 'TL' }), [[], []]);
  assert.deepEqual(numbers({ fa: 'Drew', name: 'Oak' }), [[], []]);
  assert.deepEqual(numbers({ mode: 'multi', query: '1004,2001,2002' }), [['1004', '2002'], ['2001']]);
});
