const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM}=require('jsdom');
const text=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8'),api={};
vm.runInNewContext(['daily','elite','catalog','facts','model','hunt'].map(k=>text('src/'+k+'.js')).join('\n'),api);
const plain=o=>JSON.parse(JSON.stringify(o)),now=Date.parse('2026-12-29T10:00:00Z');
const save=(n=30,t=0)=>({
 fmt:2,trainer:{id:'synthetic-test-id',since:1234},mz:{m:[['secret-1',272,100,0,0,0,0,{rank:5,shiny:true}],['secret-2',462,100,0,0,0,0,{rank:5}],['secret-3',150,100,0,0,0,0,{tries:13}]]},
 dex:{},road:['secret-1','secret-2'],adv:{chapter:1,zone:{id:245,elite:5,chroma:2,tries:555},speed:4},
 lastTick:now+t,legTries:{643:300,380:2,999:554,493:32},elite:{245:{t:5,cx:{tries:n}},386:{cxf:{38601:{tries:7}}},73831:{mc:{tries:14},cx:{tries:2}}},
 stats:{playMs:60000+t,awayMs:0,battles:n+2},buffs:{capture:{key:'golden-razz-berry',until:now+600000}}
});
const read=new vm.Script(text('Chrome扩展/read.js'));
const extract=(o,at=now)=>plain(read.runInNewContext({location:{origin:'https://pokecatch-online.app'},Date:class extends Date{static now(){return at}},localStorage:{getItem:()=>JSON.stringify(o)}}).result);
test('神兽投球分开保存普通、游走、轮换、异色和形态，不导出识别信息',()=>{
 const a=extract(save()),h=a.hunts;
 assert.equal(a.extractVersion,17);assert.equal(h.boost,1.5);
 assert.deepEqual(h.active.team,[[272,100,5,1],[462,100,5,0]]);
 assert.equal(h.active.kind,'shiny');assert.equal(api.huntRow(a,'shiny',245).tries,30);
 assert.equal(api.huntRow(a,'normal',643).tries,300);assert.equal(api.huntRow(a,'roam',380).tries,2);
 assert.equal(api.huntRow(a,'mega',73831).tries,14);assert.equal(api.huntRow(a,'shiny',73831).tries,2);
 assert.equal(api.huntRow(a,'shiny',38601).tries,7);assert.equal(api.huntRow(a,'world',493).tries,32);
 assert.deepEqual(api.huntRow(a,'normal',150),{id:150,kind:'normal',tries:13,caught:true});
 assert.doesNotMatch(JSON.stringify(h),/secret|synthetic|trainer|555|554/);
 assert.deepEqual(plain(api.validHunts(api.validHunts(h))),h);
 h.rows.push({id:20,kind:'shiny'}, {id:243,kind:'normal',tries:300},{id:150,kind:'<img>'});
 h.active.team[0][0]='<script>';h.active.uuid='secret';h.boost=99;
 const b=api.validHunts(h);assert.equal(b.active.team,null);assert.equal(b.boost,1);assert.doesNotMatch(JSON.stringify(b),/img|script|secret|243/);
 const old=save();delete old.elite[245].cx;old.adv.zone.tries=1000;
 assert.equal(api.huntRow(extract(old),'shiny',245).tries,null);
 old.adv.zone={id:643,elite:4};assert.equal(extract(old).hunts.active.kind,'elite');
 old.adv.zone={id:73831,mcap:true,elite:1};assert.equal(extract(old).hunts.active.kind,'mega');
});
test('250 个普通有效球失败后才加成，逐球累乘，限时果按到期时间截断',()=>{
 const p=3/255;
 assert.equal(api.normalThrow(249),p);assert.equal(api.normalThrow(250),p+.001);
 assert.ok(Math.abs(api.normalThrow(300)-.06276470588235294)<1e-12);assert.equal(api.normalThrow(5000),.6);
 let r=api.huntPlan({kind:'normal',misses:249,n:3});
 assert.ok(Math.abs(r.probability-(1-(1-p)*(1-p-.001)*(1-p-.002)))<1e-12);
 const x=api.huntPlan({kind:'normal',misses:249,n:3,perHour:6,boost:1.5,boostMs:1200000});
 assert.equal(x.boosted,1);assert.ok(Math.abs(x.probability-(1-(1-1.5*p)*(1-p-.001)*(1-p-.002)))<1e-12);
 for(const [q,n] of x.targets){assert.ok(x.chance(n)>=q/100);assert.ok(x.chance(n-1)<q/100)}
 assert.equal(api.huntPlan({kind:'normal',misses:-1}),null);
 assert.equal(api.huntPlan({kind:'normal',misses:.2}),null);
});
test('闪光永远按每胜一球 1% 计算，99 次失败不抵扣未来胜场',()=>{
 const r=api.huntPlan({kind:'shiny',n:100,misses:300,boost:1.5,boostMs:99999999,perHour:20});
 assert.equal(r.next,.01);assert.deepEqual(plain(r.targets.map(x=>x[1])),[69,230,299]);assert.equal(r.targets[0][2],3.45);
 assert.equal(api.huntPace(90,135),24);assert.equal(api.huntPace(0,1),null);
 assert.equal(api.huntPercent(r.probability),'63.40%');assert.equal(r.chance(0),0);
 assert.equal(api.huntPlan({kind:'mega',misses:1000}).next,.01);
});
test('同档测速排除计数退回、目标更换、阵容改变、已结束和异常速度',()=>{
 let a=extract(save()),b=extract(save(36,900000),now+900000);
 assert.equal(api.huntCompare(a,b).perHour,24);
 assert.equal(api.huntCompare(b,a),null);
 let c=structuredClone(b);c.hunts.active.team.reverse();assert.equal(api.huntCompare(a,c),null);
 c=structuredClone(b);c.hunts.active.id=643;assert.equal(api.huntCompare(a,c),null);
 c=structuredClone(b);c.hunts.active.won=true;assert.equal(api.huntCompare(a,c),null);
 c=structuredClone(b);c.hunts.active.team=null;assert.equal(api.huntCompare(a,c),null);
 c=structuredClone(b);c.hunts.awayMs=900000;c.hunts.playMs=a.hunts.playMs;assert.equal(api.huntCompare(a,c).source,'离线');
 assert.equal(api.huntCompare(a,extract(save(31,60000),now+60000)).perHour,null);
});
test('补算受八小时、白天、夜间和巴黎周二限制，午夜不截断夜间',()=>{
 assert.equal(api.huntWindow('shiny',643,now,8).hours,2);
 assert.equal(api.huntWindow('shiny',644,now,8).hours,0);
 assert.equal(api.huntWindow('shiny',484,now+6*3600000,12).hours,8);
 assert.equal(api.huntWindow('shiny',245,now,24).hours,8);
 assert.equal(api.huntWindow('mega',73831,Date.parse('2026-12-29T21:30:00Z'),5).hours,1.5);
 assert.equal(api.huntWindow('mega',73831,Date.parse('2026-12-30T00:30:00Z'),5).hours,0);
});
test('离线 HTML 可用两份读取测速、切换首领、手动估时、清除旧档计数',()=>{
 const w=new JSDOM(text('挂机看板.html'),{url:'file:///summary.html',runScripts:'dangerously'}).window;
 const el=k=>w.document.getElementById(k),change=(k,v)=>{el(k).value=v;el(k).dispatchEvent(new w.Event('change'))};
 try{
   w.Date.now=()=>now+900000;
   w.accept(extract(save()));w.accept(extract(save(36,900000),now+900000));w.show('boss');
   assert.equal(el('bossType').value,'shiny');assert.equal(el('huntTarget').value,'245');
   assert.equal(el('perhour').value,'24');assert.match(el('huntTimeline').textContent,/192 球/);
   assert.match(el('bossOutput').textContent,/230 球/);assert.match(el('huntLog').textContent,/莱希拉姆/);
   change('bossType','normal');change('huntTarget','643');
   assert.equal(el('huntMiss').value,'300');assert.equal(el('ratePct').value,'6.2765');
   assert.match(el('huntInfo').textContent,/5.1 个百分点/);
   change('bossType','shiny');change('huntMethod','fight');el('huntWin').value='90';el('huntSec').value='135';w.renderBoss();
   assert.match(el('huntTimeline').textContent,/85.48%/);
   w.accept(extract(save(38,1000000),now+1000000));
   assert.equal(el('huntMethod').value,'fight');assert.equal(el('huntWin').value,'90');
   const old=extract(save());delete old.hunts;delete old.extractVersion;w.accept(old);
   assert.match(el('huntSource').textContent,/1\.7/);w.show('home');assert.equal(el('huntStrip').hidden,true);
 }finally{w.close()}
});
