const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../src/core.js');
const fixture = require('./source-fixture.json');
const fresh = () => JSON.parse(JSON.stringify(fixture));
const model = () => Core.normalize(fresh());
const search = (m, options = {}) => Core.findAvailability(m, { people: ['예시 참여자 01'], duration: 60, start: 480, end: 1500, ...options });
const book = (m, overrides = {}) => ({ type: 'book', songId: '5', dayId: 'w0d0', start: 1200, end: 1320, room: 'L101', expectedVersion: m.version, ...overrides });

test('source roster links 예시 참여자 01 to all three fixture songs and splits two vocalists', () => {
  const m = model();
  assert.deepEqual(m.songs.filter(s => s.members.some(p => p.name === '예시 참여자 01')).map(s => s.id).sort(), ['5', 'D', '예시 합주']);
  assert.equal(m.songs.length, 8);
  assert.equal(m.people.length, 7);
  assert.deepEqual(m.songs.find(s => s.id === '예시 듀엣').members.filter(p => p.role === '보컬').map(p => p.name), ['예시 보컬 01', '예시 보컬 02']);
});

test('merged source cell is a two-hour practice, not a one-hour practice plus a free hour', () => {
  const m = model();
  const event = m.events.find(e => e.a1 === 'C6:C7');
  assert.equal(event.start, 600);
  assert.equal(event.end, 720);
  assert.equal(event.songId, '1');
  assert(!search(m, { people: ['예시 참여자 03'], dayIds: ['w0d0'] }).some(r => r.start === 660));
});

test('Sunday reverses room order and excludes missing room-header hour', () => {
  const m = model();
  assert.deepEqual(m.events.find(e => e.a1 === 'O10:O11').rooms, ['L201']);
  assert(!m.slots.some(s => s.a1 === 'O9' || s.a1 === 'P9'));
  const result = search(m, { dayIds: ['w0d6'] }).find(r => r.start === 840);
  assert.deepEqual(result.rooms, ['L101']);
  assert(!search(m, { dayIds: ['w0d6'] }).some(r => r.start < 840));
});

test('shifted third Wednesday date/header supports 08:00; Monday starts 09:00', () => {
  const m = model();
  assert.equal(m.days.find(d => d.id === 'w2d2').label, '13일 수');
  assert.equal(m.events.find(e => e.a1 === 'G42').start, 480);
  assert.equal(m.days.find(d => d.id === 'w2d0').start, 540);
  assert(!m.slots.some(s => s.a1 === 'C42'));
  assert.equal(m.days.find(d => d.id === 'w2d2').end, 1500);
});

test('people are busy in every room, even if a different room is empty', () => {
  const raw = fresh();
  raw.values[15][2] = '5'; // Monday 20:00 L101; L201 is empty.
  const m = Core.normalize(raw);
  assert(!search(m, { dayIds: ['w0d0'] }).some(r => r.start === 1200));
  assert(search(m, { people: ['예시 참여자 02'], dayIds: ['w0d0'] }).some(r => r.start === 1200 && r.rooms.includes('L201')));
});

test('selected-member intersection checks every selected person, not just the first', () => {
  const raw = fresh();
  raw.values[15][2] = '2'; // 예시 참여자 02, not 예시 참여자 01.
  const m = Core.normalize(raw);
  assert(search(m, { dayIds: ['w0d0'] }).some(r => r.start === 1200));
  assert(!search(m, { people: ['예시 참여자 01', '예시 참여자 02'], dayIds: ['w0d0'] }).some(r => r.start === 1200));
});

test('unknown occupied label blocks all members conservatively', () => {
  const raw = fresh();
  raw.values[15][2] = '새로 생긴 전체 일정';
  const m = Core.normalize(raw);
  assert(m.events.find(e => e.a1 === 'C16').blockAll);
  assert(!search(m, { people: ['예시 참여자 02'], dayIds: ['w0d0'] }).some(r => r.start === 1200));
  assert(m.warnings.some(w => w.includes('새로 생긴 전체 일정')));
});

test('full-day and unspecified merged regions never become free bookings', () => {
  const m = model();
  assert.equal(search(m, { dayIds: ['w0d4', 'w0d5', 'w1d5', 'w1d6', 'w2d4', 'w2d5'] }).length, 0);
  assert.throws(() => Core.planMutation(m, book(m, { dayId: 'w0d4' })), /BUSY:/);
});

test('unknown Friday room labels are excluded until the source headers are supplied', () => {
  let raw = fresh();
  let m = Core.normalize(raw);
  assert.equal(search(m, { dayIds: ['w1d4'] }).length, 0);
  assert(m.events.filter(e => e.dayId === 'w1d4').every(e => !e.editable));
  raw.values[21][10] = 'L101'; raw.values[21][11] = 'L201';
  m = Core.normalize(raw);
  assert(search(m, { dayIds: ['w1d4'] }).length > 0);
  assert(!m.days.find(d => d.id === 'w1d4').roomInferred);
});

test('duration must be continuous and fit complete original merged cells', () => {
  const raw = fresh();
  raw.values[5][2] = ''; // Clear existing 10–12 two-row merge.
  raw.values[5][3] = ''; // Other room same span.
  const m = Core.normalize(raw);
  assert(!search(m, { dayIds: ['w0d0'], start: 600, end: 720, duration: 60 }).length);
  assert(search(m, { dayIds: ['w0d0'], start: 600, end: 720, duration: 120 }).length);
  assert.throws(() => Core.planMutation(m, book(m, { start: 600, end: 660 })), /BUSY:/);
});

test('touching boundaries do not overlap and crossing midnight does', () => {
  const m = model();
  // Synthetic next-day early slot tests midnight arithmetic independently of
  // the current source's absence of early-morning next-day rows.
  m.slots.push({ id: 'test-early', dayId: 'w2d1', rooms: ['L101'], start: 0, end: 60, editable: true, value: '' });
  m.days.find(d => d.id === 'w2d1').start = 0;
  m.events.push({ id: 'test-late', dayId: 'w2d0', rooms: ['L201'], start: 1440, end: 1500, members: ['예시 참여자 01'], blockAll: false });
  assert(!search(m, { dayIds: ['w2d1'], start: 0, end: 60 }).length);
  m.events.find(e => e.id === 'test-late').end = 1440;
  assert(search(m, { dayIds: ['w2d1'], start: 0, end: 60 }).length);
});

test('stale client snapshots are rejected before producing any write plan', () => {
  const m = model();
  assert.throws(() => Core.planMutation(m, book(m, { expectedVersion: 'v1-old' })), /CONFLICT:/);
  assert.throws(() => Core.planMutation(m, { type: 'delete', eventId: 'w0d0:C6:C7' }), /CONFLICT:/);
});

test('booking validates all song members even when client selects only one person', () => {
  const raw = fresh();
  raw.values[15][3] = '4'; // 예시 참여자 05 busy in L201 at 20:00.
  const m = Core.normalize(raw);
  assert(search(m, { dayIds: ['w0d0'] }).some(r => r.start === 1200 && r.rooms.includes('L101')));
  assert.throws(() => Core.planMutation(m, book(m, { people: ['예시 참여자 01'], end: 1260 })), /BUSY:/);
});

test('two-hour booking touches only the selected blank anchors and preserves source merges/roster', () => {
  const raw = fresh(), m = Core.normalize(raw);
  const plan = Core.planMutation(m, book(m));
  assert.deepEqual(plan.writes.map(w => w.a1), ['C16', 'C17']);
  const updated = Core.applyPlan(raw, plan);
  assert.equal(updated.values[15][2], '5');
  assert.equal(updated.values[16][2], '5');
  assert.equal(raw.values[15][2], '');
  assert.deepEqual(updated.merges, raw.merges);
  for (let row = 0; row < raw.values.length; row++) for (let col = 0; col < raw.values[row].length; col++) {
    if (col === 2 && [15, 16].includes(row)) continue;
    assert.equal(updated.values[row][col], raw.values[row][col]);
  }
  assert.notEqual(Core.normalize(updated).version, m.version);
});

test('moving a merged practice clears its original anchor and books the entire new window', () => {
  const raw = fresh(), m = Core.normalize(raw);
  const plan = Core.planMutation(m, { type: 'move', eventId: 'w0d1:E7:E8', songId: '5', dayId: 'w0d0', start: 1200, end: 1320, room: 'L101', expectedVersion: m.version });
  assert.deepEqual(plan.writes.map(w => [w.a1, w.value]), [['E7:E8', ''], ['C16', '5'], ['C17', '5']]);
  const updated = Core.applyPlan(raw, plan);
  assert.equal(updated.values[6][4], '');
  assert.deepEqual(updated.merges, raw.merges);
});

test('a new two-hour session stays one event and edits or deletes both underlying hours', () => {
  let raw = fresh(), m = Core.normalize(raw);
  raw = Core.applyPlan(raw, Core.planMutation(m, book(m)));
  m = Core.normalize(raw);
  let event = m.events.find(e => e.id === 'w0d0:C16');
  assert.deepEqual(event.slotIds, ['w0d0:C16', 'w0d0:C17']);
  assert.equal(event.start, 1200);
  assert.equal(event.end, 1320);
  assert.equal(m.events.filter(e => e.slotIds.includes('w0d0:C17')).length, 1);
  assert(!m.events.some(e => e.id === 'w0d0:C17'));
  let plan = Core.planMutation(m, { type: 'save', eventId: event.id, songId: 'D', expectedVersion: m.version });
  assert.deepEqual(plan.writes.map(w => [w.a1, w.value]), [['C16', 'D'], ['C17', 'D']]);
  raw = Core.applyPlan(raw, plan);
  m = Core.normalize(raw);
  event = m.events.find(e => e.id === 'w0d0:C16');
  assert.equal(event.songId, 'D');
  assert.equal(event.end - event.start, 120);
  plan = Core.planMutation(m, { type: 'delete', eventId: event.id, expectedVersion: m.version });
  assert.equal(plan.writes.length, 2);
  raw = Core.applyPlan(raw, plan);
  assert.equal(raw.values[15][2], '');
  assert.equal(raw.values[16][2], '');
  assert(!Core.normalize(raw).events.some(e => e.slotIds.includes('w0d0:C16') || e.slotIds.includes('w0d0:C17')));
});

test('moving a newly grouped session leaves no orphan hour at the old location', () => {
  let raw = fresh(), m = Core.normalize(raw);
  raw = Core.applyPlan(raw, Core.planMutation(m, book(m)));
  m = Core.normalize(raw);
  const plan = Core.planMutation(m, { type: 'move', eventId: 'w0d0:C16', songId: '5', dayId: 'w0d1', start: 1260, end: 1380, room: 'L101', expectedVersion: m.version });
  assert.equal(plan.writes.length, 4);
  raw = Core.applyPlan(raw, plan);
  m = Core.normalize(raw);
  assert.equal(raw.values[15][2], '');
  assert.equal(raw.values[16][2], '');
  const moved = m.events.find(e => e.dayId === 'w0d1' && e.start === 1260 && e.songId === '5');
  assert.equal(moved.end, 1380);
  assert.equal(moved.slotIds.length, 2);
  assert(!m.events.some(e => e.id === 'w0d0:C16' || e.id === 'w0d0:C17'));
});

test('deleting a merged practice clears only its anchor; unknown and formula cells are immutable', () => {
  let raw = fresh(), m = Core.normalize(raw);
  let plan = Core.planMutation(m, { type: 'delete', eventId: 'w0d0:C6:C7', expectedVersion: m.version });
  assert.deepEqual(plan.writes.map(w => [w.row, w.col, w.value]), [[6, 3, '']]);
  assert.throws(() => Core.planMutation(m, { type: 'delete', eventId: 'w0d1:E13:F16', expectedVersion: m.version }), /READ_ONLY:/);
  raw.formulas[5][2] = '=1';
  m = Core.normalize(raw);
  assert.throws(() => Core.planMutation(m, { type: 'delete', eventId: 'w0d0:C6:C7', expectedVersion: m.version }), /READ_ONLY:/);
});

test('invalid participants, timings, arbitrary event IDs and unknown song codes are rejected', () => {
  const m = model();
  assert.throws(() => search(m, { people: [] }), /INVALID:/);
  assert.throws(() => search(m, { people: ['없는 사람'] }), /INVALID:/);
  assert.throws(() => search(m, { duration: 90 }), /INVALID:/);
  assert.throws(() => search(m, { rooms: ['L999'] }), /INVALID:/);
  assert.throws(() => Core.planMutation(m, book(m, { songId: '=IMPORTXML("bad")' })), /INVALID:/);
  assert.throws(() => Core.planMutation(m, { type: 'delete', eventId: 'R9:Y9', expectedVersion: m.version }), /READ_ONLY:/);
});

test('a changed source date header removes the affected day instead of guessing a date', () => {
  const raw = fresh(); raw.values[2][2] = '28일 화';
  const m = Core.normalize(raw);
  assert(!m.days.some(d => d.id === 'w0d0'));
  assert(m.warnings.some(w => w.includes('C3')));
});
