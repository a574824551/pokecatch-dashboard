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
    [1, 'altarianite'], [1, 'absolite'], [2, 'pidgeotite'], [4, 'absolite'],
    [5, 'abomasite'], [5, 'lucarionite'], [9, 'manectite'], [11, 'abomasite'],
    [13, 'glalitite'], [13, 'abomasite'], [14, 'sharpedonite'], [18, 'abomasite'],
    [19, 'altarianite'], [19, 'glalitite'], [22, 'abomasite']
  ]);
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
