const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const context = {};
vm.runInNewContext(readFileSync(join(__dirname, '../src/sched.js'), 'utf8'), context);
const { schedule } = context;
const start = Date.parse('2026-12-20T00:00:00+08:00');
const hour = 3600000;
const today = Array.from(schedule(start, 24));

test('one global function, integer hours, 48-hour rolling window including the current hour', () => {
  assert.deepEqual(Object.keys(context), ['schedule']);
  const rows = schedule(start + hour - 1);
  assert.equal(rows[0].time, start);
  assert.ok(rows.every((row, i) => row.time % hour === 0 && row.time < start + 48 * hour &&
    (i === 0 || row.time >= rows[i - 1].time)));
  assert.equal(JSON.stringify(rows), JSON.stringify([...today, ...schedule(start + 24 * hour, 24)]));
  assert.equal(schedule(start, 0).length, 0);
});

test('all chapter raids on 2026-12-20 in Beijing, retaining simultaneous raids', () => {
  const raids = today.filter(e => e.type === '团战').map(e => [(e.time - start) / hour, e.key]);
  assert.deepEqual(raids, [
    [1, 'slowbronite'], [1, 'altarianite'], [1, 'absolite'], [2, 'pidgeotite'], [2, 'sharpedonite'],
    [4, 'slowbronite'], [4, 'absolite'], [5, 'abomasite'], [5, 'lucarionite'], [6, 'sharpedonite'],
    [7, 'slowbronite'], [9, 'slowbronite'], [9, 'manectite'], [10, 'sharpedonite'], [11, 'abomasite'],
    [13, 'glalitite'], [13, 'abomasite'], [14, 'sharpedonite'], [15, 'slowbronite'], [15, 'sharpedonite'],
    [17, 'slowbronite'], [18, 'sharpedonite'], [18, 'abomasite'], [19, 'altarianite'], [19, 'glalitite'],
    [21, 'slowbronite'], [21, 'sharpedonite'], [22, 'abomasite'], [23, 'sharpedonite']
  ]);
});

test('0.6.35 rain and snow trigger raids, merged with independent rolls', () => {
  const occurrences = (d, h, key) => schedule(start + ((d - 20) * 24 + h) * hour, 1)
    .filter(e => e.key === key).length;
  // The first three windows require only the local weather. In the last three both triggers fire.
  for (const [d, h, key] of [
    [20, 1, 'slowbronite'], [20, 2, 'sharpedonite'], [23, 16, 'glalitite'],
    [23, 7, 'slowbronite'], [24, 4, 'sharpedonite'], [30, 5, 'glalitite']
  ]) assert.equal(occurrences(d, h, key), 1);
});

test('local weather translation and raid overrides affect only the matching route', () => {
  const at = (d, h) => schedule(start + ((d - 20) * 24 + h) * hour, 1);
  assert.ok(at(23, 0).some(e => e.route === '关都 02' && e.key === 'blastoisinite'));
  const snow = at(23, 13), gale = at(28, 14);
  assert.ok(snow.some(e => e.key === 'glalitite'));
  assert.ok(!snow.some(e => e.key === 'medichamite'));
  assert.ok(gale.some(e => e.key === 'pidgeotite'));
  assert.ok(!gale.some(e => e.route === '关都 01' && e.key === 'blastoisinite'));
});

test('natural weather windows and the Beijing day/night boundary', () => {
  const weather = today.filter(e => e.type === '天气');
  const hours = route => weather.filter(e => e.route === route).map(e => (e.time - start) / hour);
  assert.deepEqual(hours('丰缘 04'), [11, 17]);
  assert.deepEqual(hours('丰缘 08'), [14]);
  assert.deepEqual(hours('合众 04'), [11, 13, 15, 18]);
  assert.deepEqual(hours('关都 02'), [0, 4, 7, 21]);
  assert.deepEqual(hours('丰缘 01'), [2, 4, 8, 10, 21, 23]);
  assert.match(weather.find(e => e.time === start + 8 * hour && e.route === '丰缘 01').condition, /蜥蜴王/);
  assert.match(weather.find(e => e.time === start + 21 * hour && e.route === '丰缘 01').condition, /火焰鸡/);
});
