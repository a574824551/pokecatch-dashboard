const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = ['catalog', 'breeding', 'exchange-data', 'exchange', 'facts', 'model', 'planner', 'exchange-parent']
  .map(name => fs.readFileSync(path.join(__dirname, '..', 'src', name + '.js'), 'utf8'))
  .join('\n');
const {DB, exParentPlan, exGrade, exRoot, exScore, exRating, exAllowed, exQuest} =
  vm.runInNewContext(source + '\n;({DB,exParentPlan,exGrade,exRoot,exScore,exRating,exAllowed,exQuest})');

const day = 86400000;
const now = Date.UTC(2026, 11, 30);
const horizons = [now, now + 18*day, now + 36*day, now + 36500*day];
const mon = (id, rank = 0, star = 1, pos = 0) => [id, 35, rank, star, pos];
const fixture = (mons = [], spark = []) => ({mons, spark, dex: [], training: {}});
const byRoot = (plan, id) => {
  const row = plan.rows.find(r => r.root === id);
  assert.ok(row, '缺少可换入的亲本家族 #' + id);
  return row;
};

// Recompute the covered set from individual targets. A union prevents two
// existing families from subtracting the same missing target twice.
function checkCoverage(plan, row, existingRoots) {
  const pool = plan.pools[row.grade];
  assert.equal(row.stats.length, horizons.length);
  for (const [index, at] of horizons.entries()) {
    const covers = (egg, target) =>
      exGrade(egg) === row.grade && DB.mon[egg][1] !== DB.mon[target][1] &&
      exRating(exScore(egg, true, at), exScore(target, true, at), true) === 3;
    const covered = pool.filter(id => covers(row.root, id));
    const extra = covered.filter(id => !existingRoots.some(root => covers(root, id)));
    const stat = row.stats[index];
    const label = '家族 ' + row.root + '，时期 ' + index;
    assert.ok(Math.abs(stat.score - exScore(row.root, true, at)) < 1e-8, label);
    assert.equal(stat.total, pool.length, label);
    assert.equal(stat.high, covered.length, label);
    assert.equal(stat.gain, extra.length, label);
  }
}

test('推荐亲本按当前异色家族去重，普通个体和历史登记不等于仍持有', () => {
  const s = fixture([mon(72481, 5), mon(658, 0, 0), mon(3), mon(3, 1), mon(709)],
    [72481, 248, 1, 3, 709, 408, 409]);
  const before = JSON.stringify(s);
  const plan = exParentPlan(s, now);
  const roots = Array.from(plan.rows, r => r.root);
  assert.equal(new Set(roots).size, roots.length);
  for (const id of [246, 1, 708, 132, 137, 150]) assert.ok(!roots.includes(id), '不应推荐 #' + id);
  byRoot(plan, 656);
  byRoot(plan, 408);
  for (const row of plan.rows) {
    assert.equal(exRoot(row.parent), row.root);
    assert.equal(exGrade(row.root), row.grade);
    assert.ok(exAllowed(row.parent, true, true));
  }
  assert.equal(JSON.stringify(s), before);
});

test('目标池只含尚未登记且可指定的同档异色，旧摘要不推断任务资格', () => {
  const s = fixture([], [4, 20, 708]);
  const plan = exParentPlan(s, now);
  assert.equal(plan.pools.length, 3);
  for (const [grade, pool] of plan.pools.entries()) {
    assert.equal(new Set(pool).size, pool.length);
    for (const id of pool) {
      assert.equal(exGrade(id), grade);
      assert.ok(exAllowed(id, true, true));
      assert.ok(!s.spark.includes(id));
      assert.ok(!exQuest(s, id, true));
    }
  }
  const ids = new Set(plan.pools.flat());
  for (const id of [4, 20, 708, 132, 150, 17201, 66604, 72481, 442, 610, 636]) {
    assert.ok(!ids.has(id), '不可列入目标池 #' + id);
  }
  for (const id of [19, 369, 530]) assert.ok(plan.pools[exGrade(id)].includes(id));
  const unlocked = exParentPlan({...s, trade:{quest:[442], eggQuest:[442]}}, now);
  assert.ok(unlocked.pools[2].includes(442));
  assert.ok(!unlocked.pools[2].includes(610));
});

test('四个时期按初始子代估值，覆盖率只新增已有亲本未覆盖的目标', () => {
  const s = fixture([mon(3, 5), mon(409), mon(74481, 4), mon(709), mon(658, 0, 0)],
    [1, 2, 3, 408, 409, 447, 448, 74481, 708, 709]);
  const plan = exParentPlan(s, now);
  const parents = [1, 408, 447, 708];
  for (const id of [704, 656, 535, 95]) checkCoverage(plan, byRoot(plan, id), parents);
  const kalos = byRoot(plan, 704).stats;
  assert.ok(kalos[0].score > kalos[1].score && kalos[1].score > kalos[2].score);
  assert.ok(kalos[2].score > kalos[3].score);
  assert.ok(kalos[0].gain > 0 && kalos[0].gain < kalos[0].high);
  const fixed = byRoot(plan, 535).stats;
  assert.equal(fixed[0].score, fixed[3].score);
});

test('卡洛斯子代与目标都随日期重估，换入前的分母和已有覆盖分别计算', () => {
  const missing = [4, 246, 530, 653, 656, 704];
  const registered = Object.keys(DB.mon).map(Number).filter(id => !missing.includes(id));
  const s = fixture([mon(3, 5)], registered);
  const plan = exParentPlan(s, now);
  assert.deepEqual(Array.from(plan.pools[2]).sort((a,b) => a-b), missing);
  const row = byRoot(plan, 704);
  checkCoverage(plan, row, [1]);
  // Current #704 adds #246 beyond #001's #004 and #530. After the Kalos
  // premium expires it no longer reaches high demand for #246.
  assert.equal(row.stats[0].gain, 1);
  assert.equal(row.stats[3].gain, 0);
  const empty = exParentPlan(fixture([], registered), now);
  checkCoverage(empty, byRoot(empty, 704), []);
});

test('已有个体与孵蛋换入分别计算，升级、收藏及矿坑成员不能作为无风险直换', () => {
  const s = fixture([mon(658, 5), mon(1), mon(374, 0, 1, -2), mon(408, 0, 0)],
    [1, 374, 656, 657, 658]);
  s.trade = {fav:[1]};
  const plan = exParentPlan(s, now);
  for (const row of plan.rows) {
    if (row.source) {
      assert.ok(row.source.locked, '仅有受保护的异色个体');
      assert.ok(!row.source.egg);
    }
    for (const offer of [row.source, row.altEgg].filter(Boolean)) {
      assert.equal(exGrade(offer.id), exGrade(row.parent));
      assert.notEqual(DB.mon[offer.id][1], DB.mon[row.parent][1]);
      assert.equal(offer.demand, exRating(offer.score, exScore(row.parent, true, now), true));
    }
  }
  const eggs = plan.rows.filter(r => r.altEgg);
  assert.ok(eggs.length > 0);
  for (const {altEgg: egg} of eggs) {
    assert.ok(egg.egg);
    assert.equal(egg.start, exRoot(egg.unit.id));
  }
});

test('编号合并排除已登记的其他花色，形态模式仍分别计算。换入亲本不能继续当新目标',()=>{
  const s=fixture([mon(658),mon(19)], [658,19,669]);
  const shapes=exParentPlan(s,now),dex=exParentPlan(s,now,true);
  assert.ok(shapes.pools.flat().includes(66901));
  assert.ok(!dex.pools.flat().includes(66901));
  for(const pool of dex.pools)assert.equal(new Set(pool.map(id=>DB.mon[id][1])).size,pool.length);
  for(const row of dex.rows)for(const stat of row.stats){
    assert.equal(stat.high,new Set(stat.targets.map(id=>DB.mon[id][1])).size);
    assert.ok(stat.after<=stat.high&&stat.gain<=stat.high&&stat.high<=stat.total);
  }
  const turtle=byRoot(shapes,7);
  assert.equal(turtle.parent,8);
  assert.equal(turtle.stats[0].after,turtle.stats[0].high-1);
  const sword=byRoot(shapes,679);
  assert.equal(sword.parent,680);assert.equal(sword.source.id,20);
  assert.equal(sword.source.unit.id,19);assert.equal(sword.source.path[0][1],'Lv.20');
});
