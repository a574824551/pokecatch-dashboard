const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const api = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/pusher.js'), 'utf8') +
  '\nthis.plan={pushMegaGap,pushAim,pushQueue};', api);
const {pushMegaGap, pushAim, pushQueue} = api.plan;

// Ordinary sky drops consume a coin, but do not advance the Mega counter.
function countByDropping(gauge, count) {
  let spent = 0;
  while (count < 3300) {
    spent++;
    if (++gauge === 50) gauge = 0;
    else count++;
  }
  return spent;
}

test('Mega countdown counts coins, including intervening ordinary prizes', () => {
  assert.equal(pushMegaGap(0, 0), 3367);
  assert.equal(pushMegaGap(48, 3299), 1);
  assert.equal(pushMegaGap(49, 3299), 2);
  for (let g = 0; g < 50; g++) {
    for (const count of [0, 1, 48, 49, 50, 3201, 3202, 3203, 3250, 3251, 3252, 3298, 3299]) {
      assert.equal(pushMegaGap(g, count), countByDropping(g, count), 'gauge=' + g + ', count=' + count);
    }
  }
});

test('manual aim is centered inside the 23-unit band and pushes from outside it', () => {
  const cases = [
    [8, 'left', 9], [40, 'left', 22], [41, 'left', 41], [64, 'left', 64],
    [87, 'left', 87], [88, 'left', 106], [120, 'left', 138],
    [152, 'right', 134], [184, 'right', 166], [185, 'right', 185],
    [208, 'right', 208], [231, 'right', 231], [232, 'right', 250], [264, 'right', 263]
  ];
  for (const [x, slot, aim] of cases) {
    const a = pushAim(x, 120);
    assert.deepEqual([a.slot, a.aim, a.percent, a.fromLeft, a.fromRight],
      [slot, aim, Math.round(100 * (aim - 9) / 254),
        Math.round(1600 * (aim - 9) / 254), Math.round(1600 * (263 - aim) / 254)], 'x=' + x);
  }
});

test('the fence starts at 204 and scoring intervals are left-inclusive', () => {
  for (const [x, slot] of [[10, 'lost'], [23.9, 'lost'], [24, 'left'], [103.9, 'left'],
    [104, 'lost'], [136, 'lost'], [167.9, 'lost'], [168, 'right'], [247.9, 'right'],
    [248, 'lost'], [260, 'lost']]) {
    assert.notEqual(pushAim(x, 203.9).slot, 'lost');
    for (const y of [204, 253]) {
      const a = pushAim(x, y);
      assert.equal(a.slot, slot, 'x=' + x + ', y=' + y);
      if (slot === 'lost') assert.deepEqual([a.aim, a.percent, a.fromLeft, a.fromRight],
        [null, null, null, null]);
    }
  }
});

const snapshot = (extra = {}) => ({
  k: 3, gauge: 49, megaCount: 3299, megaState: 'none',
  board: [[61, 92, 'c', null, 0], [128, 121, 'gem', 'water.2', 1]],
  air: [[80, 10, 'c', null, 0], [112, 8, 'prism-scale', null, 0]],
  next: [['gem', 'ice.3'], ['sun-stone', null]],
  ...extra
});

test('queue interleaves on-table items, airborne items, ordinary drops and Mega', () => {
  const s = snapshot(), before = JSON.stringify(s);
  const q = Array.from(pushQueue(s));
  assert.deepEqual(q.map(v => v.gap), [0, 0, 1, 2, 51]);
  assert.deepEqual(q.slice(0, 2).map(v => v.source).sort(), ['air', 'board']);
  assert.equal(q.find(v => v.source === 'board').g, 'water.2');
  assert.equal(q.find(v => v.source === 'air').item, 'prism-scale');
  assert.deepEqual(q.slice(2).map(v => [v.source, v.item]),
    [['future', 'gem'], ['mega', 'mega'], ['future', 'sun-stone']]);
  assert.equal(q[2].g, 'ice.3');
  assert.equal(q[3].x, 136);
  assert.equal(JSON.stringify(s), before);
});

test('ordinary prize positions cycle across four slots and never use the Mega slot', () => {
  for (const k of [0, 1, 2, 3, 4, 101]) {
    const q = Array.from(pushQueue(snapshot({k, gauge: 0, board: [], air: [], megaState: 'both'})));
    assert.deepEqual(q.map(v => v.gap), [50, 100]);
    q.forEach((v, i) => {
      assert.equal(v.source, 'future');
      assert.ok(Math.abs(v.x - 272 * [.3, .4, .6, .7][(k + i) % 4]) < 1e-8);
    });
  }
});

test('an outstanding Mega, both colours or unknown ownership suppress a new Mega countdown', () => {
  for (const megaState of ['none', 'normal', 'shiny', 'both', null]) {
    const s = snapshot({megaState, board: [], air: [], next: []});
    const pending = megaState !== 'both' && megaState !== null;
    assert.equal(pushQueue(s).length, pending ? 1 : 0);
    for (const source of ['board', 'air']) {
      const row = [136, source === 'board' ? 140 : 8, 'mega', 'alakazite', 0];
      const q = Array.from(pushQueue({...s, [source]: [row]}));
      assert.deepEqual(q.map(v => [v.source, v.item, v.gap]), [[source, 'mega', 0]]);
    }
  }
});
