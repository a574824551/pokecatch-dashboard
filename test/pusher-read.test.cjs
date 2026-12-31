const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=name=>fs.readFileSync(path.join(__dirname,'../src',name+'.js'),'utf8');
const clean=v=>JSON.parse(JSON.stringify(v));
const {readPusher,validPusher}=vm.runInNewContext(source('pusher-read')+'\n;({readPusher,validPusher})');
const fixture=()=>({
  trainer:{id:'pusher-fixture',since:1357},mons:[],dex:{},adv:{unlocked:48,chapter:1},
  travel:{to:['johto','hoenn','sinnoh']},mega:{g:{alakazite:[0,1]},s:{}},items:{coin:97},
  casino:{n:{push:{coins:8001}},sess:{push:{balls:27}},push:{k:7,mc:3299,tb:{
    t:2.47,gg:49,seed:'PRIVATE-SEED',
    c:[[1502,1203,0],[2000,1001,'it:gem:water.3',2],[122,92,'it:fire-stone',3],[955,1277,'it:gem:dark']],
    a:[[1844,89],[1234,82,'it:mega:alakazite']]}}}
});
const project=(s,roll,mons=[])=>clean(readPusher(s,{mons},roll));

test('读取的是保存的台面和进度，跳过历史投币、种子及训练家信息',()=>{
  const s=fixture(),before=JSON.stringify(s),out={mons:[]};
  const raw=readPusher(s,out);
  assert.equal(out.pusher,raw);
  assert.equal(JSON.stringify(s),before);
  assert.deepEqual(clean(raw),{
    gauge:49,k:7,megaCount:3299,megaState:'normal',coins:97,next:[],tableTime:2.47,
    board:[[150.2,120.3,'c',null,0],[200,100.1,'gem','water.3',2],[12.2,9.2,'fire-stone',null,3],[95.5,127.7,'gem','dark.0',0]],
    air:[[184.4,8.9,'c',null,0],[123.4,8.2,'mega','alakazite',0]]
  });
  assert.deepEqual(clean(validPusher({...raw,seed:'PRIVATE',unknown:s})),clean(raw));
});

test('普通奖从 k 开始，未来 200 个，商店池同时受地区和进度限制',()=>{
  const s=fixture(),indices=[];
  const lastStone=(type,index,lane)=>{
    assert.equal(type,'pushsky');
    if(lane===0){indices.push(index);return .55;}
    assert.equal(lane,3);
    return .999;
  };
  const p=project(s,lastStone);
  assert.deepEqual(indices,Array.from({length:200},(_,i)=>i+7));
  assert.deepEqual(p.next,Array(200).fill(['ice-stone',null]));
  s.adv.unlocked=47;
  assert.equal(project(s,lastStone).next[0][0],'sun-stone');
  s.adv.unlocked=13;
  assert.equal(project(s,lastStone).next[0][0],'moon-stone');
  s.adv.unlocked=14;
  assert.equal(project(s,lastStone).next[0][0],'sun-stone');
  s.travel.to=[];
  s.adv.unlocked=100;
  assert.equal(project(s,lastStone).next[0][0],'moon-stone');
  assert.equal(project(s,(_,i,l)=>l===0?.9:.99).next[0][0],'deep-sea-scale');
});

test('宝石分档和传说毒的重选只按当前自有宝可梦计算',()=>{
  const s=fixture();
  const roll=(_,i,l)=>[.4,[.599,.6,.89,.99][(i-7)%4],7.5/18,0,.999][l];
  assert.deepEqual(project(s,roll).next.slice(0,4),[
    ['gem','poison.0'],['gem','poison.1'],['gem','poison.2'],['gem','fairy.3']
  ]);
  for(const place of [0,1,-1,-2,-3]){
    const rows=[[49307,100,3,1,place]];
    assert.equal(project(s,roll,rows).next[3][1],place===-3?'fairy.3':'poison.3');
  }
});

test('胡地石普通、异色已用均算持有。缺失字段不推算未确定的奖励',()=>{
  const s=fixture();
  for(const [g,h,state] of [[0,0,'none'],[1,0,'normal'],[0,1,'shiny'],[1,1,'both']]){
    s.mega={g:{alakazite:[g,0]},s:{alakazite:[0,h]}};
    assert.equal(project(s).megaState,state);
  }
  assert.deepEqual(project({},()=>0),{gauge:0,k:0,megaCount:0,megaState:null,coins:null,next:[],board:[],air:[],tableTime:null});
  assert.deepEqual(project(s,(_,i)=>i>14?NaN:.99).next,[]);
  assert.deepEqual(project(s,()=>{throw Error('unavailable');}).next,[]);
  assert.deepEqual(project({...s,adv:{}},()=>0).next,[]);
});

test('导入拒绝越界、伪造物品、额外元组字段与过大的数组',()=>{
  const p=project(fixture(),()=>0);
  for(const delta of [
    {k:Number.MAX_SAFE_INTEGER},{k:-1},{gauge:50},{megaCount:3300},{megaState:'unknown'},
    {coins:3.1},{tableTime:Infinity},{next:p.next.slice(1)},{next:new Array(200)},
    {next:Array(200).fill(['mega','alakazite'])},{next:Array(200).fill(['gem','ice.4'])},
    {next:Array(200).fill(['gem','ice.2','PRIVATE'])},{next:Array(200).fill(['<x>',null])},
    {board:[[1,2,'mega','PRIVATE',0]]},{board:[[1,2,'c',null,4]]},{board:[[1,255,'c',null,0]]},
    {board:[[273,2,'c',null,0]]},{board:[[1.23,2,'c',null,0]]},{air:[[1,1,'c',null,1]]},
    {board:Array(2049).fill([1,2,'c',null,0])},{air:Array(257).fill([1,2,'c',null,0])}
  ])assert.equal(validPusher({...p,...delta}),null);
  const s=fixture();
  s.casino.push.tb.c.push([1,2,'it:gem:fire.1:PRIVATE']);
  assert.equal(project(s),null);
});

test('合成存档通过现有抽取器计算的首尾奖品与 0.6.354 客户端样本一致',()=>{
  // Feed the same local counter draw in isolation, without loading any user files.
  const extract=vm.runInNewContext(source('pusher-read')+'\n'+source('capture')+`
    function readNursery(){}
    function readDaily(){} function readElite(){} function readMines(){} function readHunts(){}
    extractPC`);
  const s=fixture();s.casino.push.k=0;
  const p=clean(extract(s).pusher);
  assert.deepEqual(p.next.slice(0,9),[
    ['thunder-stone',null],['gem','electric.0'],['water-stone',null],['gem','normal.0'],
    ['gem','water.1'],['ice-stone',null],['gem','electric.0'],['gem','psychic.2'],['prism-scale',null]
  ]);
  assert.deepEqual(p.next.slice(-4),[['deep-sea-tooth',null],['dusk-stone',null],['gem','water.1'],['gem','poison.1']]);
  assert.doesNotMatch(JSON.stringify(p),/pusher-fixture|PRIVATE/);
  delete s.trainer;
  assert.deepEqual(clean(extract(s).pusher.next),[]);
});
