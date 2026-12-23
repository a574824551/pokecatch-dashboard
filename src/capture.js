// Pure projection of community SaveWire v2 and its earlier plain-JSON layout.
// All game-specific work is local. Nothing outside the returned whitelist leaves this function.
function extractPC(s, time=Date.now(), doc=null){
  const count=n=>Number.isSafeInteger(n)&&n>=0?n:null, a=x=>Array.isArray(x)?x:[], is=x=>x===true||x===1;
  if(!s || typeof s!=='object'||(s.fmt!=null&&s.fmt!==2))throw Error('暂不支持这个存档版本，请保留原文件。');
  const m=s.fmt===2?s.mz?.m:s.mons;
  if(!Array.isArray(m)||!s.dex||!s.adv)throw Error('没有识别到队伍、图鉴和冒险记录。请选择游戏进度文件。');
  const u=s.under||{},p=s.pension||{},adv=s.adv,mega=s.mega,group=a(s.team);
  const out={schema:'pc-view-1',at:time,chapter:count(adv.chapter),zone:count(adv.zone?.id??adv.zone),special:!!(adv.event||adv.zone||adv.tower||adv.league||adv.elite),money:count(s.money),shards:count(u.shards??s.shards??s.items?.['event-shard']),underBest:count(u.best??u.record),tower:count(s.tower?.best?.floor),battles:count(s.stats?.battles),fruit:count(s.items?.['starf-berry']),berryEnd:s.buffs?.shiny?.key==='starf-berry'&&!(s.buffs.shiny.side==='from'&&s.link?.side==='to')?count(s.buffs.shiny.until):null,mons:[],dex:[],spark:[],gems:null,mega:null,eggs:[],parents:[]};
  const seen=new Set();
  function mon(row,source){
    if(!row)return;
    const o=Array.isArray(row)?{uid:row[0],id:row[1],level:row[2],...row[7]}:row;
    if(o.lent||String(o.uid).startsWith('f:')||!count(o.id)||o.uid!=null&&seen.has(o.uid))return;
    if(o.uid!=null)seen.add(o.uid);
    const ix=o.uid==null?-1:group.indexOf(o.uid);
    out.mons.push([o.id,count(o.level),count(o.rank)||0,+is(o.shiny),ix<0?source:ix+1]);
  }
  m.forEach(r=>mon(r,0));
  a(p.mons).forEach(r=>mon(r?.mon,-1));
  for(const r of a(u.slots))a(r?.mons).forEach(x=>mon(x,-2));
  a(s.link?.stash?.mons).forEach(r=>mon(r,-3));
  for(const [k,v] of Object.entries(s.dex)){
    if(!count(+k)||!v)continue;
    out.dex.push(+k);
    if(Array.isArray(v)?v[3]:v.shiny)out.spark.push(+k);
  }
  // Keep game quantities only. Never export unknown keys, names, free text, identifiers or the game seed.
  if(u.gems&&typeof u.gems==='object'){
    const entries=Object.entries(u.gems).filter(([k,v])=>/^(normal|fire|water|grass|electric|ice|fighting|poison|ground|flying|psychic|bug|rock|ghost|dragon|dark|steel|fairy):([0-4]|common|uncommon|rare|legendary|supreme)$/.test(k)&&count(v)!=null);
    if(entries.length||!Object.keys(u.gems).length)out.gems=Object.fromEntries(entries);
  }
  if(mega&&typeof mega==='object'&&['g','s','nd','dry','n','q'].some(k=>mega[k])){
    const mm=out.mega={stoneDry:count(u.stoneDry),opened:count(u.opened?.[4]),geodes:count(u.geodes?.[4])};
    for(const name of ['g','s','n','nd','q','qd','qb','wait','dry','r']){
      const obj=mm[name]={};
      for(const [k,v] of Object.entries(mega[name]||{})){
        if(!/^(?:[a-z]+(?:ite|ine|it|ite-x|ite-y))$/.test(k))continue;
        if(name==='g'||name==='s'){if(Array.isArray(v))obj[k]=[count(v[0])||0,count(v[1])||0];}
        else if(name==='dry'&&v)obj[k]={n:count(v.n),s:count(v.s)};
        else if(count(v)!=null)obj[k]=v;
      }
    }
  }
  const who=s.trainer, valid=v=>typeof v==='string'&&v.length>0&&v.length<150||Number.isFinite(v);
  const start=valid(who?.since)&&valid(who?.id)?String(who.since)+':'+who.id+'|':null;
  // Independent implementation of the public game's non-cryptographic counter draw.
  function roll(type,index,lane=0){
    const t=start+type+'|'+index+'|'+lane;
    let x=1779033703^(24348<<16|41597),y=3144134277^(15337<<16|49222);
    for(let i=0;i<t.length;i++){
      const c=t.charCodeAt(i);x=Math.imul(x^c,0x9e3779b1);y=Math.imul(y^c,0x5f356495);
    }
    const mix=(l,r)=>Math.imul(l^l>>>16,0x85ebca6b)^Math.imul(r^r>>>13,0xc2b2ae35);
    x=mix(x,y);y=mix(y,x);
    return ((y&0x1fffff)+(x>>>0)/4294967296)/2097152;
  }
  const n=out.wild=count(s.wildN);
  out.hits=null;out.extra=[null,null];
  if(start&&n!=null&&n<Number.MAX_SAFE_INTEGER-30000){
    const hits=out.hits=[[],[],[]];
    for(let i=0;i<30000&&(hits.some(h=>h.length<5)||out.extra.includes(null));i++){
      const r=roll('wild',n+i);
      if(r>=1/2048&&r<1/1024)out.extra[0]??=i+1;
      if(r>=1/1024&&r<1/512)out.extra[1]??=i+1;
      if(r<1/512)hits.forEach((bucket,j)=>{if(bucket.length<5&&r<(1<<j)/2048)bucket.push(i+1);});
    }
  }
  out.routeSeconds=null;
  const nodes=a(adv.nodes);
  if(!out.special&&nodes.length&&[1,4].includes(adv.speed)){
    const wild=nodes.filter(x=>x?.type==='wild'&&!x.roamer).length;
    let steps=nodes.length+1;
    for(const e of nodes){
      if(e?.type==='wild'||e?.type==='static')steps++;
      if(['gym','trainer'].includes(e?.type))steps+=a(e.team).length||count(e.size)||2;
    }
    if(wild)out.routeSeconds=2.8*steps/wild/(adv.speed===1?1:2.5);
  }
  for(const r of a(p.mons))if(count(r?.mon?.id))out.parents.push([r.mon.id,+is(r.mon.shiny)]);
  for(const egg of a(p.eggs)){
    if(!count(egg?.id))continue;
    const known=[true,false,0,1].includes(egg.shiny);
    const chance=(Number(egg.sp)===2?1/16:egg.sp?1/10:1/512)*(egg.bx?2:1);
    const predicted=start&&count(egg.k)!=null?roll('egg',egg.k)<chance:null;
    out.eggs.push([egg.id,known?!!egg.shiny:predicted,known]);
  }
  const pool=a(p.mons).map(r=>r?.mon).filter(o=>count(o?.id)&&!o.noEgg&&![132,137,442,479,556,47901,47902,47903,47904,47905].includes(o.id));
  out.eggNext=null;
  if(start&&out.parents.some(([i])=>i===132)&&pool.length&&count(p.laid)!=null){
    for(let i=0;i<6000;i++){
      const index=p.laid+i,parent=pool[Math.floor(pool.length*roll('egg',index,1))];
      if(roll('egg',index)<(is(parent.shiny)?1/16:1/512)*(i<Number(p.bx||0)?2:1)){
        out.eggNext=[i+1,parent.id];break;
      }
    }
  }
  out.mines=readMines(s,time,m,doc);
  return out;
}
function captureTab(){
  if(location.origin!=='https://pokecatch-online.app')return {error:'请先选中 pokecatch-online.app 的游戏标签页。'};
  try {
    const raw=localStorage.getItem('gachamon-save-v1');
    if(!raw)return {error:'这里没有找到本地进度。请在平时玩的 Chrome 中打开游戏，等存档完成后重试。'};
    return {result:extractPC(JSON.parse(raw),Date.now(),typeof document==='undefined'?null:document)};
  } catch(e){return {error:'无法读取这版存档。没有改动游戏，也没有导出原文件。'};}
}
