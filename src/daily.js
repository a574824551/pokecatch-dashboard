// The game switches days at midnight in Paris, including the 23/25-hour DST days.
// Project only current counters. Daily boss calendars never come from another account or a request.
const DAILY_GHOSTS=[92,93,94,200,429,302,353,354,355,356,477,292,425,426,478,479];
const DAILY_REGIONS={kanto:'关都',johto:'城都',hoenn:'丰缘',sinnoh:'神奥',unova:'合众',kalos:'卡洛斯'};
const DAILY_TASTES={atk:'辣',def:'酸',spa:'涩',spd:'苦',spe:'甜',rainbow:'彩虹'};
const DAILY_GEM=/^(normal|fire|water|grass|electric|ice|fighting|poison|ground|flying|psychic|bug|rock|ghost|dragon|dark|steel|fairy):[0-3]$/;
const dailyCount=(x,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=0&&x<=max?x:null;
const dailyDate=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const dailyList=a=>Array.isArray(a)?a:[];
function dailyClock(time){
  const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'});
  const key=t=>{
    const v=Object.fromEntries(fmt.formatToParts(t).map(p=>[p.type,p.value]));
    return v.year+'-'+v.month+'-'+v.day+'/'+Math.floor(+v.hour/3);
  };
  const slot=key(time),day=slot.split('/')[0];
  function end(check){
    let lo=time,hi=lo+26*3600000;
    while(hi-lo>1){const m=Math.floor((lo+hi)/2);if(check(key(m)))lo=m;else hi=m;}
    return hi;
  }
  return {day,slot,resetAt:end(v=>v.startsWith(day+'/')),shopEnd:()=>end(v=>v===slot)};
}
function readDaily(s,time=Date.now()){
  if(!s||!dailyCount(time,8500000000000000))return null;
  const {day,slot,resetAt,shopEnd}=dailyClock(time);
  const {adv={},dex={},under:u,candy,bloc,raids:r={}}=s;
  const item=(bag,key)=>bag&&typeof bag==='object'?dailyCount(bag[key]??0):null;
  const amount=key=>item(s.items,key);
  // Unlike Souls, Zygarde Cells count both wallets. The two required legends must be owned.
  const held=amount('zygarde-cell'),stored=s.link?.stash?.items?item(s.link.stash.items,'zygarde-cell'):0;
  const own=new Set();
  const see=m=>{
    const o=Array.isArray(m)?{id:m[1],lent:m[7]?.lent}:m;
    if(o&&!o.lent)own.add(o.id);
  };
  dailyList(s.fmt===2?s.mz?.m:s.mons).forEach(see);
  dailyList(s.pension?.mons).forEach(x=>see(x?.mon));
  for(const job of dailyList(u?.slots))dailyList(job?.mons).forEach(see);
  const badges=adv?.badges;
  const unlocked=(badge,last)=>{
    if(dailyList(badges).includes(badge)||last!=null&&adv?.unlocked>last)return true;
    return Array.isArray(badges)?false:null;
  };
  const kalos=unlocked('Maître Kalos',100);
  const limit=kalos==null?null:1+Number(kalos);
  function runs(record,open){
    const prev=record?.played;
    const used=prev===day?dailyCount(record.runs??1,2):
      prev==null||dailyDate(prev)&&prev<day?0:null;
    return {open:record?.ignoreLock===true?true:open,used,limit};
  }
  const today=bloc?.last?.day===day?bloc.last:null;
  const event=adv?.event?.raid&&adv.event.date===day?adv.event:null;
  const raids=[];
  for(const region of Object.keys(DAILY_REGIONS)){
    const key=region+'|'+day,done=!!r?.done?.[key],tries=dailyCount(r?.tried?.[key]??0);
    const pity=r?.pity?.[region],misses=pity?.date===day?dailyCount(pity.n,149):0;
    const active=event?.reg===region;
    if(done||tries||misses||active)raids.push({region,done,tries,misses,boss:done?r.doneBoss?.[key]:active?event.id:null});
  }
  const offer=u?.offer;
  return validDaily({
    day,resetAt,raids,
    souls:amount('soul'),spiritDone:!!(dex?.[442]||adv?.gifts?.spiritomb),
    ghostMissing:DAILY_GHOSTS.filter(id=>!dex?.[id]),
    cells:held==null||stored==null?null:held+stored,zygardeDone:!!dex?.[718],
    cellMissing:[716,717].filter(id=>!own.has(id)),
    blocks:{atk:amount('taste-spicy'),def:amount('taste-sour'),spa:amount('taste-dry'),
      spd:amount('taste-bitter'),spe:amount('taste-sweet'),rainbow:amount('mystery-candy')},
    candy:{...runs(candy,unlocked('Maître Hoenn')),active:!!candy?.run},
    bloc:{...runs(bloc,unlocked('Maître Unys',82)),boss:today?.boss,taste:today?.taste},
    geodes:u&&typeof u==='object'?Array.from({length:5},(_,i)=>u.geodes?.[i]??0):null,
    shop:offer?.at===slot&&Array.isArray(offer.ids)?{ends:shopEnd(),ids:offer.ids}:null
  });
}
function validDaily(d){
  if(!dailyDate(d?.day)||!dailyCount(d.resetAt,8500000000000000))return null;
  const day=d.day,weekend=[0,6].includes(new Date(day).getUTCDay());
  const boss=id=>dailyCount(id,999999)||null;
  const missed=(rows,list)=>list.filter(id=>dailyList(rows).includes(id));
  function runs(r){
    const open=typeof r?.open==='boolean'?r.open:null;
    const limit=[1,2].includes(r?.limit)?r.limit:null,used=dailyCount(r?.used,2);
    const left=open&&limit!=null&&used!=null?Math.max(0,limit-used):null;
    return {open,used,limit,left};
  }
  const raids=[];
  for(const region of Object.keys(DAILY_REGIONS)){
    const row=dailyList(d.raids).slice(0,6).find(x=>x?.region===region);
    if(row)raids.push({region,done:row.done===true,boss:boss(row.boss),tries:dailyCount(row.tries),misses:dailyCount(row.misses,149)});
  }
  const ids=[...new Set(dailyList(d.shop?.ids).slice(0,8).filter(k=>typeof k==='string'&&DAILY_GEM.test(k)))];
  const ends=dailyCount(d.shop?.ends,d.resetAt);
  const shop=ends&&ends>d.resetAt-26*3600000&&ids.length?{ends,ids}:null;
  return {day,weekend,resetAt:d.resetAt,raids,shop,
    souls:dailyCount(d.souls,108),spiritDone:d.spiritDone===true,ghostMissing:missed(d.ghostMissing,DAILY_GHOSTS),
    cells:dailyCount(d.cells,100),zygardeDone:d.zygardeDone===true,cellMissing:missed(d.cellMissing,[716,717]),
    blocks:Object.fromEntries(Object.keys(DAILY_TASTES).map(k=>[k,dailyCount(d.blocks?.[k])])),
    candy:{...runs(d.candy),active:d.candy?.active===true},
    bloc:{...runs(d.bloc),boss:boss(d.bloc?.boss),taste:['all','atk','def','spa','spd','spe'].includes(d.bloc?.taste)?d.bloc.taste:null},
    geodes:dailyList(d.geodes).length===5?d.geodes.map(x=>dailyCount(x)):null};
}
function dailyLines(d){
  if(!d)return ['旧摘要没有每日进度，请用新版重新提取。'];
  const name=id=>typeof cn==='function'?cn(id):'#'+id;
  const count=n=>n??'—';
  const runs=r=>r.open===false?'未解锁':r.left==null?'次数未知':'剩 '+r.left+'/'+r.limit+' 次';
  const souls=d.spiritDone?'已登记':d.ghostMissing.length?'缺 '+d.ghostMissing.map(name).join('、'):
    d.souls===108?'已集齐，夜间去神奥 04 灵魂之塔':'神奥 02 刷幽灵';
  const cells=d.zygardeDone?'已登记':d.cellMissing.length?'需持有 '+d.cellMissing.map(name).join('、'):
    d.cells===100?'已集齐，去终结洞窟':'卡洛斯普通野战';
  const lines=['巴黎日 '+d.day+' · 糖果工厂'+runs(d.candy)+(d.candy.active?'（进行中）':'')+
    ' · 宝可方块'+(d.weekend?'（多彩周末）':'')+runs(d.bloc)+(d.bloc.boss?' · '+name(d.bloc.boss):''),
    '方块库存 '+Object.entries(DAILY_TASTES).map(([k,v])=>v+' '+count(d.blocks[k])).join('、'),
    '花岩怪灵魂 '+count(d.souls)+'/108 · '+souls+'　基格尔德细胞 '+count(d.cells)+'/100 · '+cells];
  for(const r of d.raids)lines.push('异色团战 '+DAILY_REGIONS[r.region]+(r.boss?' '+name(r.boss):'')+
    (r.done?' · 已捕获':' · 挑战 '+count(r.tries)+' 次 · 连空 '+count(r.misses)+(r.misses===149?' · 下次捕获判定保底':'')));
  if(d.geodes)lines.push('晶洞（普通至至尊） '+d.geodes.map(count).join(' / '));
  if(d.shop)lines.push('读取时商店 '+d.shop.ids.map(k=>{
    const [type,tier]=k.split(':');
    return (typeof TYPES==='object'?TYPES[type]:type)+'·'+['普通','少见','稀有','传说'][tier];
  }).join('、')+(typeof stamp==='function'?' · '+stamp(d.shop.ends)+' 换货':''));
  return lines;
}
