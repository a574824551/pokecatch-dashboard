const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = ['catalog', 'breeding', 'exchange-data', 'exchange', 'facts', 'model', 'planner',
  'exchange-parent', 'exchange-scores']
  .map(name => fs.readFileSync(path.join(__dirname, '..', 'src', name + '.js'), 'utf8'))
  .join('\n');
const {DB, exScoreRows, exScore, exRating, exAllowed, exGrade, exRoot, exQuest} =
  vm.runInNewContext(source + '\n;({DB,exScoreRows,exScore,exRating,exAllowed,exGrade,exRoot,exQuest})');

const now = Date.UTC(2026, 11, 30);
const day = 86400000;
const all = Object.keys(DB.mon).map(Number);
const index = (s, shiny) => new Map(exScoreRows(s, shiny, now).map(r => [r.id, r]));
const mon = (id, color) => [id, 35, 0, color, 0];

test('无摘要仍能浏览两色全部可指定形态，缺少的个人覆盖信息不能当作零', () => {
  for (const shiny of [false, true]) {
    const rows = exScoreRows(null, shiny, now);
    assert.deepEqual(Array.from(rows, r => r.id).sort((a,b) => a-b),
      all.filter(id => exAllowed(id, shiny, true)).sort((a,b) => a-b));
    for (const r of rows) {
      assert.equal(r.grade, exGrade(r.id));
      assert.equal(r.root, exRoot(r.id));
      assert.equal(r.owned, 0);
      assert.equal(r.registered, false);
      assert.equal(r.high, null);
    }
  }
});

test('四期分数采用中性估值，卡洛斯加成只随异色时间变化', () => {
  const s = {mons:[mon(656,1),mon(656,0)], spark:[], dex:[], trade:{iv:{0:186,1:0}}};
  for (const shiny of [true, false]) {
    const rows = index(s, shiny);
    for (const id of [656, 530]) {
      const scores = rows.get(id).scores;
      assert.equal(scores.length, 4);
      for (const [k, offset] of [0,18,36,36500].entries()) {
        assert.ok(Math.abs(scores[k] - exScore(id, shiny, now + offset*day)) < 1e-8);
      }
      assert.equal(scores[0] > scores[3], shiny && id === 656);
    }
  }
});

test('同色同形态按个体计数，历史登记、同家族和另一颜色各自独立', () => {
  const s = {mons:[mon(658,1),mon(658,1),mon(658,0),mon(20,0)], spark:[4], dex:[7]};
  const before = JSON.stringify(s);
  const star = index(s, true), normal = index(s, false);
  assert.equal(star.get(658).owned, 2);
  assert.equal(normal.get(658).owned, 1);
  assert.equal(star.get(658).registered, true);
  assert.equal(star.get(656).registered, false);
  assert.equal(star.get(4).registered, true);
  assert.equal(star.get(4).owned, 0);
  assert.equal(normal.get(4).registered, false);
  assert.equal(star.get(20).registered, false);
  assert.equal(normal.get(7).registered, true);
  assert.equal(star.get(7).registered, false);
  assert.equal(JSON.stringify(s), before);
});

test('高需求只统计未登记且未持有的可指定同档目标，旧摘要不计未知任务', () => {
  const missing = new Set([4,20,132,150,530,636,704]);
  const s = {mons:[mon(530,1),mon(4,0)], spark:all.filter(id => !missing.has(id)), dex:[143,246]};
  // #704 can cover #004 and #636, but #636 needs quest confirmation.
  // #530 is already held even though it is absent from the registration list.
  assert.equal(index(s, true).get(704).high, 1);
  s.trade = {quest:[636], solo:[]};
  assert.equal(index(s, true).get(704).high, 2);
  const rows = index(s, false);
  const targets = all.filter(id => exAllowed(id, false, true) && !exQuest(s, id, false) &&
    !s.dex.includes(id) && id !== 4);
  for (const id of [19, 369, 530]) {
    const high = targets.filter(t => exGrade(t) === exGrade(id) && DB.mon[t][1] !== DB.mon[id][1] &&
      exRating(exScore(id, false, now), exScore(t, false, now), false) === 3);
    assert.equal(rows.get(id).high, high.length);
  }
  const complete = index({...s, spark:all}, true);
  assert.equal(complete.get(704).high, 0);
});
