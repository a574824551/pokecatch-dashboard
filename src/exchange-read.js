// Exchange and nursery gates differ. Send only allow-listed species and
// anonymous positions in out.mons; never keep raw keys, names or full IVs.
const PC_EX_QUEST={
  442:'spiritomb',479:'rotom-tv',47901:'rotom-heat',47902:'rotom-wash',
  47903:'rotom-frost',47904:'rotom-fan',47905:'rotom-mow',
  610:'axew-nest',611:'axew-nest',612:'axew-nest',636:'egg:636',637:'egg:636'
};
function readExchange(s,out,rosterIndex){
  const list=x=>Array.isArray(x)?x:[],yes=x=>x===true||x===1;
  const tr={iv:{},fav:[],noEgg:[],blocked:{},split:!!s.link,quest:[],solo:[],eggQuest:[]};
  const gifts=s.adv?.gifts||{};
  for(const [key,gift] of Object.entries(PC_EX_QUEST)){
    const id=+key,d=s.dex?.[key],one=(Array.isArray(d)?d[4]:d?.n)===1;
    if(one)tr.solo.push(id);
    if(one||gifts[gift])tr.quest.push(id);
    if(gifts[gift]&&(id===442||(id===479||id>=47901)&&gifts['rotom-tv']))tr.eggQuest.push(id);
  }
  const rows=list(s.fmt===2?s.mz?.m:s.mons),team=list(s.team);
  const road=list(s.road),active=road.length?road:out.special?[]:team;
  const live=[],flags=new Set();
  let cursor=0;
  function visit(row,box=false){
    if(!row)return;
    const o=Array.isArray(row)?{uid:row[0],id:row[1],...row[7]}:row;
    if(o.lent||String(o.uid).startsWith('f:')||!Number.isSafeInteger(o.id)||o.id<=0)return;
    if(o.uid!=null&&rosterIndex.get(String(o.uid))!==cursor)return;
    const i=cursor++,id=o.id;
    if(yes(o.fav))tr.fav.push(i);
    if(yes(o.noEgg)||(id===442||id===479||id>=47901&&id<=47905)&&!tr.eggQuest.includes(id))tr.noEgg.push(i);
    const iv=o.ivs;
    if(iv&&typeof iv==='object'){
      const stats=Array.isArray(iv)?iv:['hp','atk','def','spa','spd','spe'].map(k=>iv[k]);
      if(stats.length===6&&stats.every(x=>Number.isInteger(x)&&x>=0&&x<=31))tr.iv[i]=stats.reduce((a,b)=>a+b,0);
    }
    if(Object.hasOwn(PC_EX_QUEST,id)&&!(yes(o.shiny)?tr.quest:tr.solo).includes(id))tr.blocked[i]='quest';
    if(!box||o.uid==null)return;
    if(team.length===1&&team[0]===o.uid)tr.blocked[i]='last';
    if(active.includes(o.uid)){
      flags.add(o.uid);
      if(o.hp==null||o.hp>0)live.push(i);
    }
  }
  for(const row of rows)visit(row,true);
  for(const x of list(s.pension?.mons))visit(x?.mon);
  for(const slot of list(s.under?.slots))for(const x of list(slot?.mons))visit(x);
  for(const x of list(s.link?.stash?.mons))visit(x);
  if(live.length===1&&flags.size===active.length&&!s.adv?.tower)tr.blocked[live[0]]='last';
  out.trade=cursor===out.mons.length?tr:null;
}

function validExchange(raw,mons){
  if(!raw||typeof raw!=='object'||Array.isArray(raw)||!Array.isArray(mons))return null;
  const clean=(xs,ok)=>Array.isArray(xs)?[...new Set(xs.filter(x=>Number.isInteger(x)&&ok(x)))]:[];
  const index=i=>i>=0&&i<mons.length,quest=id=>Object.hasOwn(PC_EX_QUEST,id);
  const tr={iv:{},fav:clean(raw.fav,index),noEgg:clean(raw.noEgg,index),blocked:{},split:raw.split===true,
    quest:clean(raw.quest,quest),solo:clean(raw.solo,quest),
    eggQuest:clean(raw.eggQuest,id=>id===442||id===479||id>=47901&&id<=47905)};
  for(let i=0;i<mons.length;i++){
    const n=raw.iv?.[i],why=raw.blocked?.[i];
    if(Number.isInteger(n)&&n>=0&&n<=186)tr.iv[i]=n;
    if(why==='last'||why==='quest')tr.blocked[i]=why;
  }
  return tr;
}
