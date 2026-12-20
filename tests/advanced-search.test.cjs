const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildIndex, search } = require('../project-search.js');

const index = buildIndex([
  { proj: '1001', pm: 'CS/TL', strataplan: 'LMS123', projectName: 'Oak Court' },
  { proj: '1002', pm: 'CS',    strataplan: 'LMS123', projectName: 'Oak Court' },
  { proj: '1003', pm: 'CS/TL', strataplan: 'EPS456', projectName: 'Oak Court' },
  { proj: '1004', pm: 'CCS',   strataplan: 'LMS123', projectName: 'Elm Court' },
  { proj: '1005', pm: 'TL',    strataplan: 'LMS123', projectName: 'Oak Court' }
], [
  { proj: '1001', fa: 'Alex/Terry' },
  { proj: '1002', fa: 'Alex' },
  { proj: '1003', fa: 'Alex' },
  { proj: '1004', fa: 'Terry/Alex' },
  { proj: '2001', fa: 'Drew' },
  { proj: '2002', fa: 'Alex' }
], ['1001', '2001', '2003'], [
  { Name: 'Remy', Portfolio: '1001-1005', Exclude: '1002' },
  { Name: 'Kit', Portfolio: '2001+', Include: '1002' }
], [
  { Name: 'Pat Lee/Jules Kim (FA)', Include: '1001' },
  { Name: 'Sky', Portfolio: '1002+' }
]);

function numbers(criteria) {
  const { results, nlmProjects } = search(index, criteria);
  return [results.map(row => row.proj), nlmProjects];
}

test('empty roles are ignored and operator choices alone never run a search', () => {
  const empty = { pm: [], fa: [], ap: [], ar: [], across: 'or', within: { pm: 'and' } };
  assert.deepEqual(numbers(empty), [[], []]);
  assert.deepEqual(numbers({ ...empty, pm: ['cs'] }), [['1001', '1002', '1003'], []]);
});

test('each role combines its own names before applying the cross-role operator', () => {
  const roles = { pm: ['CS', 'TL'], fa: ['Alex', 'Terry'] };
  assert.deepEqual(numbers(roles), [['1001', '1002', '1003'], []]);
  assert.deepEqual(numbers({ ...roles, within: { pm: 'and', fa: 'or' } }), [['1001', '1003'], []]);
  assert.deepEqual(numbers({ ...roles, within: { pm: 'or', fa: 'and' } }), [['1001'], []]);
  const shared = { ...roles, within: { pm: 'and', fa: 'and' } };
  assert.deepEqual(numbers(shared), [['1001'], []]);
  assert.deepEqual(numbers({ ...shared, across: 'or' }), [['1001', '1003', '1004'], []]);
});

test('portfolio filters follow card assignments and split shared AR names', () => {
  assert.deepEqual(numbers({ ap: 'Kit' }), [['1002', '2002'], ['2001']]);
  assert.deepEqual(numbers({ ap: 'Remy' }), [['1001', '1003', '1004', '1005'], []]);
  const ar = ['Pat Lee', 'Jules Kim'];
  for (const person of ar) assert.deepEqual(numbers({ ar: person }), [['1001'], []]);
  const roles = { pm: 'TL', fa: 'Alex', ap: ['Kit', 'Remy'], ar };
  assert.deepEqual(numbers({ ...roles, within: { ar: 'and' } }), [['1001'], []]);
  assert.deepEqual(numbers({ ...roles, within: { ap: 'and' } }), [[], []]);
  assert.equal(search(index, roles).results[0].ar, 'Pat Lee/Jules Kim (FA)');
});

test('an OR match respects NLM status and cannot invent assignments for bare NLM rows', () => {
  const roles = { pm: ['TL'], ap: ['Kit'], across: 'or' };
  assert.deepEqual(numbers({ ...roles, status: 'yes' }), [[], ['2001']]);
  assert.deepEqual(numbers({ ...roles, status: 'no' }), [['1001', '1002', '1003', '1005', '2002'], []]);
  assert.deepEqual(numbers({ fa: 'Drew', ap: 'Kit', ar: 'Sky' }), [[], ['2001']]);
});

test('numbers, plan and fuzzy project name restrict even an OR search', () => {
  const criteria = {
    mode: 'advanced', query: '1001-10, 1001，1002 1003, 1004, 2001', plan: 'lms 12', name: 'Oak Cuort',
    pm: ['TL'], fa: ['Terry'], across: 'or'
  };
  assert.deepEqual(numbers(criteria), [['1001'], []]);
  assert.deepEqual(numbers({ ...criteria, plan: 'EPS456' }), [['1003'], []]);
  assert.deepEqual(numbers({ ...criteria, plan: 'EPS999' }), [[], []]);
});
