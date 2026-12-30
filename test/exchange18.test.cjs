const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = ['catalog', 'breeding', 'exchange-data', 'exchange', 'facts', 'model', 'planner']
  .map(name => fs.readFileSync(path.join(__dirname, '..', 'src', name + '.js'), 'utf8'))
  .join('\n');
const {
  exAllowed, exScore, exKalos, exRating, exGrade, exTarget, exGeneralEggs, exParents
} = vm.runInNewContext(source + '\n;({exAllowed,exScore,exKalos,exRating,exGrade,exTarget,exGeneralEggs,exParents})');

// Synthetic roster entries follow the same index-based format as the imported summary.
const mon = (id, level = 5, rank = 0, star = 1, place = 0) => [id, level, rank, star, place];
const box = (...mons) => ({mons, spark: [], dex: []});
const at = Date.UTC(2026, 11, 30);
const day = 86_400_000;
const close = (got, expected) => assert.ok(Math.abs(got - expected) < 1e-8, got + ' vs ' + expected);
const ids = rows => Array.from(rows, r => r.id);

test('交换评分按颜色分表，只给卡洛斯异色应用按整日衰减的加成', () => {
  const start = Date.UTC(2026, 11, 7);
  close(exKalos(start - day), 3);
  close(exKalos(start), 3);
  close(exKalos(start + 18*day - 1), 1 + 2*Math.pow(.5, 17/18));
  close(exKalos(start + 18*day), 2);
  close(exKalos(start + 36*day), 1.5);
  close(exScore(656, true, at), 3.0136227959145154);
  close(exScore(656, true, start + 18*day)/exScore(656, true, start), 2/3);
  close(exScore(656, false, start), 1.908954729688476);
  close(exScore(656, false, at), exScore(656, false, start));
  close(exScore(530, true, at), .7228235320981192);
  close(exScore(530, true, start), exScore(530, true, at));
  close(exScore(530, false, at), 8.728427557630297);
  assert.ok(exScore(656, true, at) > exScore(658, true, at));
  assert.ok(exScore(656, false, at) < exScore(658, false, at));
});

test('个体值只调整送出评分，缺失、无效和零值不混用', () => {
  const base = exScore(1, true, at);
  for (const [sum, weight] of [[0, .9], [93, 1], [186, 1.1], [null, 1], [-1, 1], [187, 1]]) {
    close(exScore(1, true, at, sum), base * weight);
  }
  const s = box(mon(1, 9), mon(1, 91));
  s.trade = {iv: {0: 0, 1: 186}};
  const res = exTarget(s, 530, true, at, 'score');
  close(res.price, exScore(530, true, at));
  assert.equal(res.offers[0].unit.ix, 1);
  close(res.offers[0].score, base * 1.1);
  close(res.eggs[0].score, base);
});

test('异色阈值使用原始值，普通色按基础等待分档', () => {
  for (const [score, rank] of [[.44999,0],[.45,1],[.79999,1],[.8,2],[2.49999,2],[2.5,3]]) {
    assert.equal(exRating(score, 1, true), rank);
  }
  for (const [minutes, rank] of [[60.1,0],[59.9,1],[20.1,1],[19.9,2],[5.1,2],[4.9,3]]) {
    assert.equal(exRating(1, (minutes/8)**.4, false), rank);
  }
  assert.equal(exRating(0, 2, true), 0);
  assert.equal(exRating(1, 0, false), 0);
});

test('按目标同档选出直接交换、一步和两步进化，已升阶个体不走进化路线', () => {
  const s = box(mon(656), mon(446), mon(304), mon(304, 100, 1), mon(530),
    mon(656, 12, 0, 0), mon(132), mon(150), mon(74481));
  const before = JSON.stringify(s);
  const result = exTarget(s, 530, true, at);
  assert.deepEqual(ids(result.offers).sort((a,b) => a-b), [143,306,656]);
  assert.equal(result.offers.find(r => r.id === 656).path.length, 0);
  assert.equal(result.offers.find(r => r.id === 143).path[0][3], 'soothe-bell');
  const chain = result.offers.find(r => r.id === 306);
  assert.equal(chain.unit.ix, 2);
  assert.deepEqual(Array.from(chain.path, e => e[0]), [305,306]);
  assert.equal(chain.prior, null);
  assert.ok(result.offers.every(r => exGrade(r.id) === result.grade));
  assert.equal(result.have, 1);
  assert.ok(result.warnings.some(x => x.includes('经验')));
  assert.equal(JSON.stringify(s), before);
  const normal = exTarget(s, 530, false, at);
  assert.ok(normal.offers.length && normal.offers.every(r => r.unit.ix === 5));
});

test('同一个体只占一行，保留备选，异色初始形态可能更好换', () => {
  const target = exTarget(box(mon(656, 40)), 530, true, at);
  const [direct] = target.offers;
  assert.equal(target.offers.length, 1);
  assert.equal(direct.id, 656);
  assert.equal(direct.demand, 3);
  assert.ok(direct.other.some(o => o.id === 658 && o.score < direct.score));
  const mid = exTarget(box(mon(19, 21), mon(48, 33)), 369, true, at);
  assert.deepEqual(ids(mid.offers), [20,49]);
  assert.deepEqual(Array.from(mid.offers, r => r.demand), [2,1]);
});

test('收藏、已培养、在队和派出个体不占安全推荐，缺同行精灵时提示', () => {
  const s = box(mon(656), mon(1, 80, 2), mon(374, 80, 0, 1, 4),
    mon(408, 77, 0, 1, -2), mon(143), mon(701), mon(127));
  s.trade = {fav:[0], blocked:{5:'last'}};
  s.training = {4:{down:'atk', off:[]}};
  const result = exTarget(s, 530, true, at, 'score');
  assert.equal(result.offers[0].unit.ix, 6);
  assert.ok(result.offers.slice(1).every(r => r.locked && r.issues.length));
  const needs = box(mon(588));
  const first = exTarget(needs, 369, true, at).offers[0];
  assert.equal(first.id, 589);
  assert.ok(first.locked && first.issues.some(txt => txt.includes('同行')));
  needs.mons.push(mon(616, 5, 0, 0));
  assert.equal(exTarget(needs, 369, true, at).offers[0].locked, false);
});

test('排除不可指定的目标，处理任务、分区和连接线提示', () => {
  for (const id of [0,132,150,17201,72481,66604,999999]) {
    assert.equal(exTarget(box(), id, true, at), null);
  }
  assert.equal(exAllowed(132, false, true), true);
  const s = box(mon(656),mon(709));
  assert.equal(exTarget(s, 442, true, at).lockTarget, true);
  s.trade = {quest:[442], solo:[], split:true};
  assert.equal(exTarget(s, 442, true, at).lockTarget, false);
  assert.equal(exTarget(s, 442, false, at).lockTarget, true);
  const r = exTarget(s, 708, true, at);
  assert.ok(r.warnings.some(t => t.includes('未联通')));
  assert.ok(r.warnings.some(t => t.includes('朽木妖')));
  assert.ok(r.warnings.some(t => t.includes('经验')));
});

test('亲本按孵出的初始形态分档和去重，排除不能生蛋的个体', () => {
  const s = box(mon(658), mon(657, 72, 3, 1, -1), mon(3), mon(409), mon(709),
    mon(537), mon(74481), mon(704), mon(132), mon(137), mon(150), mon(445, 30, 1, 1, -3));
  s.trade = {noEgg:[7]};
  const groups = exGeneralEggs(s, true, at);
  assert.deepEqual(Array.from(groups, group => Array.from(group, r => r.unit.root)),
    [[708], [535,447], [656,1,408]]);
  assert.equal(groups[2][0].unit.ix, 1);
  assert.equal(groups[2][0].unit.eggDup, false);
  assert.equal(groups[1][1].unit.id, 74481);
  close(groups[2][0].score, exScore(656, true, at));
  assert.equal(exParents(box(mon(656)), true)[0].eggDup, true);
});

test('目标可自孵时单列，其他亲本按子代的可交换路线排序', () => {
  const s = box(mon(658), mon(3), mon(530), mon(74481), mon(143), mon(137), mon(4));
  const r = exTarget(s, 530, true, at);
  assert.equal(r.self.length, 1);
  assert.equal(r.self[0].start, 529);
  assert.equal(r.self[0].path[0][0], 530);
  assert.equal(r.eggs[0].start, 656);
  assert.equal(r.eggs[0].demand, 3);
  assert.ok(r.eggs.every(x => x.egg && x.id !== 530 && x.unit.id !== 530 && x.demand > 0));
  assert.ok(r.eggs.some(x => x.unit.id === 74481 && x.start === 447 && x.id === 448));
  const direct = exTarget(s, 656, true, at);
  assert.equal(direct.self[0].path.length, 0);
});
