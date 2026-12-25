// SPDX-License-Identifier: MIT
// What must never get through, and what must always work. Run with: node --test press desk
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkJob, copy, strangers } from './gate.mjs';
import { figures } from './numbers.mjs';
import { early, isFresh, line } from './slot.mjs';
import { today } from './kit.mjs';
import { recount, holds, text } from './source.mjs';
import { counts, remember } from '../desk/count.mjs';

// A small true story, so the test does not depend on any real page.
const line1 = 'Of the 200 orders, 46 arrived with a wrong item, or about 23%.';
const base = () => ({
  slug: 'pack-the-boxes', job: 'pack the boxes', release: 'fresh', prop: 'parcel', table: 'denim', per: 100, of: 200,
  counts: { good: 77, bad: 23 }, tally: { good: '200 - 46', bad: '46' }, key: { good: 'packed right', bad: 'wrong item inside' },
  look: 'Here are 100 boxes packed by AI.', short: '23 in 100 had the wrong item.', finding: 'About 23 in every 100 boxes had the wrong item inside.',
  do: 'Weigh the box before it leaves.', scale: '1 parcel is 1 box in every 100', story: 'A shop let AI pack 200 orders. 46 arrived with a wrong item.', catch: 'One shop, one week.', size: '200 orders.',
  counted: { by: 'The shop itself.', short: 'the shop', sells: 'It sells what is in the boxes.', on: '2026-12-01', models: 'One model.' },
  facts: [{ source: 0, line: line1, show: true, main: true }], sources: [{ who: 'The shop', title: 'Our week', url: 'https://example.com/week', on: '2026-12-01' }], checked: '2026-12-02',
});
const stops = (change, rule) => { const j = base(); change(j); const bad = checkJob(j, { now: '2026-12-24' }); assert.ok(bad.length, 'it went through'); if (rule) assert.ok(bad.some((b) => b.rule === rule), `stopped, but by ${bad.map((b) => b.rule).join(', ')}`); };

test('a true story goes through', () => assert.deepEqual(checkJob(base(), { now: '2026-12-24' }), []));
for (const [name, change, rule] of [
  ['a number nobody wrote', (j) => { j.finding = 'About 29 in every 100 boxes had the wrong item inside.'; }, 'figure'],
  ['a picture that shows another number', (j) => { j.counts = { good: 71, bad: 29 }; }, 'count'],
  ['good and bad swapped in the picture', (j) => { j.counts = { good: 23, bad: 77 }; }, 'count'],
  ['a true number made round', (j) => { j.story = 'A shop let AI pack 200 orders. 50 arrived with a wrong item.'; }, 'figure'],
  ['a percentage that is really a count', (j) => { j.story = 'A shop let AI pack 200 orders. 46% arrived with a wrong item.'; }, 'figure'],
  ['a number hidden in a word', (j) => { j.catch = 'Three shops, one week.'; }, 'figure'],
  ['a number slipped into the advice', (j) => { j.do = 'Weigh the 50 heaviest boxes before they leave.'; }, 'figure'],
  ['a sum that does not add up', (j) => { j.sums = [{ says: '150', is: '200 - 46' }]; }, 'sum'],
  ['a sum built on a number from nowhere', (j) => { j.sums = [{ says: '30', is: '76 - 46' }]; }, 'sum'],
  ['a tally built on a number from nowhere', (j) => { j.tally = { good: '200 - 47', bad: '47' }; }, 'count'],
  ['"of 100" when 200 were counted', (j) => { j.finding = 'About 23 of 100 boxes had the wrong item inside.'; }, 'scale'],
  ['the word "about" dropped', (j) => { j.finding = '23 in every 100 boxes had the wrong item inside.'; }, 'hedge'],
  ['a date that has not come', (j) => { j.counted.on = '2027-01-05'; }, 'date'],
  ['speaking as James', (j) => { j.story = 'I let AI pack 200 orders. 46 arrived with a wrong item.'; }, 'words'],
  ['a worn-out word', (j) => { j.story = 'A shop let AI unlock 200 orders. 46 arrived with a wrong item.'; }, 'words'],
  ['a word that is wrong by the time the post goes out', (j) => { j.story = 'A shop let AI pack 200 orders this week. 46 arrived with a wrong item.'; }, 'stale'],
  ['a long dash', (j) => { j.catch = 'One shop \u2014 one week.'; }, 'words'],
  ['a subject we leave alone', (j) => { j.story = 'A crypto shop let AI pack 200 orders. 46 arrived with a wrong item.'; }, 'fence'],
  ['a company we leave alone', (j) => { j.catch = 'One shop, one week, as at ' + ['Byte', 'Dance'].join('') + '.'; }, 'fence'],
  ['an AI company named, and no word on who made this page', (j) => { j.counted.models = 'Gemini.'; }, 'claude'],
  ['nobody named as the one who counted', (j) => { delete j.counted.by; }, 'shape'],
  ['no source', (j) => { j.sources = []; }, 'source'],
  ['a link in a LinkedIn post', (j) => { j.post = { linkedin: 'About 23 in every 100 boxes had the wrong item.\n' + 'A shop let AI pack 200 orders and wrote down what went wrong. '.repeat(5) + 'https://example.com' }; }, 'post'],
]) test('stops ' + name, () => stops(change, rule));

test('a figure is read the way a person reads it', () => {
  assert.deepEqual(figures('GPT-6.3 got 48.8% of 1,500 right in three tries').map((f) => f.v), [48.8, 1500, 3]);
  assert.deepEqual(figures('once or twice, at half past nine').map((f) => f.v).filter((v) => v === 1 || v === 2), []);
});
test('a line must be on the page, word for word', () => {
  const page = text('<p>Of the <b>200</b> orders, 46 arrived with a wrong&nbsp;item, or about 23%.</p>');
  assert.ok(holds(page, line1)); assert.ok(!holds(page, line1.replace('46', '64')));
});
test('maths on a page is read once, not twice', () => assert.equal(text('in <math alttext="64"><semantics><mn>64</mn><annotation encoding="application/x-tex">64</annotation></semantics></math> of the <math alttext="122"><semantics><mn>122</mn><annotation encoding="application/x-tex">122</annotation></semantics></math> episodes'), 'in 64 of the 122 episodes'));

test('a page is counted again from its own data', () => {
  const raw = '{"a":{"ok":3,"bad":4},"b":{"ok":5,"bad":6}}';
  assert.equal(recount({ raw }, { add: '"bad":(\\d+)' }), 10); assert.equal(recount({ raw }, { inside: '"b":\\{[^}]*\\}', add: '":(\\d+)' }), 11); assert.equal(recount({ raw }, { count: '"ok"' }), 2);
});
test('a model nobody on the page has heard of is caught, and one in the page\'s own data is not', () => {
  const j = { ...base(), finding: 'GPT-9.9 Zed packed 23 in every 100 wrong.' }, page = { ok: true, text: line1, raw: line1 + '{"name":"GPT-9.9 Zed","wrong":46}' };
  assert.deepEqual(strangers(j, [page]), ['gpt 9.9'], 'the number was read from the words, so the name must be in the words');
  assert.deepEqual(strangers({ ...j, facts: [...j.facts, { source: 0, line: '"name":"GPT-9.9 Zed","wrong":46' }] }, [page]), []);
  assert.deepEqual(strangers(j, [{ ok: false }]), [], 'a page that will not open is told elsewhere');
});
test('the desk finds a count and leaves a date alone', () => {
  const got = counts('In our test the agent failed 46 of 200 orders it was given to pack. The paper was updated on 24 December 2026. See page 3 of 12 for the full table of results.');
  assert.equal(got.length, 1); assert.deepEqual([got[0].a, got[0].b], [46, 200]);
});

const rule = { days: ['Mon', 'Wed', 'Fri'] }, job = (slug, more) => ({ ...base(), slug, ...more });
test('the day changes at midnight in Singapore, wherever the machine is', () => {
  assert.equal(today(new Date('2026-12-24T15:59:00Z')), '2026-12-24'); assert.equal(today(new Date('2026-12-24T16:01:00Z')), '2026-12-25'); assert.equal(today(new Date('2026-12-24T22:17:00Z')), '2026-12-25');
});
test('one job on our days, fresh before shelf, never two', () => {
  const now = new Date('2026-12-25T00:17:00Z'), young = { counted: { ...base().counted, on: '2026-12-22' }, checked: '2026-12-24' }, all = [job('old', { release: 'shelf' }), job('new', young), job('out')], ledger = [{ on: '2026-12-24', job: 'out' }];
  assert.deepEqual(line({ now, all, ledger, rule, shelf: true }).jobs.map((j) => j.slug), ['new', 'old']);
  assert.deepEqual(line({ now, all, ledger, rule }).jobs.map((j) => j.slug), ['new']);                                                       // a push never empties the shelf
  assert.deepEqual(line({ now, all, ledger: [...ledger, { on: '2026-12-25', job: 'new' }], rule, shelf: true }).jobs, []);                    // today is taken
  assert.deepEqual(line({ now: new Date('2026-12-26T00:17:00Z'), all, ledger, rule, shelf: true }).jobs, []);                                 // Saturday
  assert.deepEqual(line({ now, all, ledger, rule: { ...rule, on: false }, shelf: true }).jobs, []);                                           // switched off
});
test('two counts from the same day: the one checked last goes first', () => {
  const on = { counted: { ...base().counted, on: '2026-12-23' } }, all = [job('a', { ...on, checked: '2026-12-24' }), job('b', { ...on, checked: '2026-12-25' })];
  assert.deepEqual(line({ now: new Date('2026-12-24T21:49:00Z'), all, ledger: [], rule }).jobs.map((j) => j.slug), ['b', 'a']);
});
test('a shelf job checked again today goes out on a push, and only that one', () => {
  const now = new Date('2026-12-27T21:49:00Z'), all = [job('a', { release: 'shelf', checked: '2026-12-24' }), job('b', { release: 'shelf', checked: '2026-12-28' })];
  assert.deepEqual(line({ now, all, ledger: [], rule }).jobs.map((j) => j.slug), ['b']); assert.deepEqual(line({ now, all, ledger: [], rule, shelf: true }).jobs.map((j) => j.slug), ['b', 'a']);
});
test('before eight in Singapore the shelf waits for the writer', () => {
  assert.equal(early(new Date('2026-12-24T20:17:00Z')), true); assert.equal(early(new Date('2026-12-25T00:17:00Z')), false); assert.equal(early(new Date('2026-12-25T15:59:00Z')), false); assert.equal(early(new Date('2026-12-25T16:01:00Z')), true);
});
test('a link on a page without dates stays a lead for days, not for one reading', () => {
  const first = remember(undefined, ['a', 'b'], '2026-12-23'), thu = remember(first, ['a', 'b', 'c'], '2026-12-24'), fri = remember(thu, ['b', 'c', 'd'], '2026-12-25');
  assert.deepEqual(first, { a: '', b: '' }); assert.deepEqual([fri.b, fri.c, fri.d], ['', '2026-12-24', '2026-12-25']);
  assert.deepEqual(remember(['a'], ['a', 'b'], '2026-12-25'), { a: '', b: '2026-12-25' }, 'the old way of writing it down still reads');
});
test('a new version of an old paper does not make its count fresh', () => {
  const young = job('a', { counted: { ...base().counted, on: '2026-12-20' }, checked: '2026-12-24' }), old = job('b', { counted: { ...base().counted, on: '2026-08-30' }, checked: '2026-12-24' });
  assert.equal(isFresh(young, '2026-12-25'), true); assert.equal(isFresh(old, '2026-12-25'), false); assert.equal(isFresh(young, '2027-01-05'), false, 'and nothing stays fresh for ever');
});
test('the shelf does not put the same prop on the table twice running', () => {
  const now = new Date('2026-12-25T00:17:00Z'), all = [job('a', { release: 'shelf' }), job('b', { release: 'shelf', prop: 'egg', table: 'moss' }), job('out')];
  assert.equal(line({ now, all, ledger: [{ on: '2026-12-24', job: 'out' }], rule, shelf: true }).jobs[0].slug, 'b');
});
test('every sentence a reader sees is checked', () => { const c = copy({ ...base(), noted: 'x', history: [{ what: 'y' }], post: { x: 'z' } }); for (const k of ['noted', 'history.0', 'post.x', 'counted.models', 'key.bad']) assert.ok(c[k], k); });
