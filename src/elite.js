// Only fixed region/type keys, Pokémon species IDs and tier numbers are projected.
// Champion chapter indices are zero based. Unova has six fights but five distinct types.
const PC_ELITE_LEAGUES={
  kanto: [13,'Maître','关都',['ice','fighting','ghost','dragon','normal']],
  johto: [29,'Maître Johto','城都',['psychic','poison','fighting','dark','dragon']],
  hoenn: [47,'Maître Hoenn','丰缘',['dark','ghost','ice','dragon','steel']],
  sinnoh:[64,'Maître Sinnoh','神奥',['bug','ground','fire','psychic','dragon']],
  unova: [82,'Maître Unys','合众',['ghost','dark','psychic','fighting','dragon']],
  kalos: [100,'Maître Kalos','卡洛斯',['fire','water','steel','dragon','fairy']]
};
// The ordered types determine which gem is awarded. Ordinary story bosses,
// roaming bosses and eligible alternate forms share the same reward tiers.
// The four Deoxys forms share one entry. Arceus has a separate edition track. Genesect drives have none.
const PC_ELITE_TYPES={
  144:'ice flying',145:'electric flying',146:'fire flying',150:'psychic',151:'psychic',
  243:'electric',244:'fire',245:'water',249:'psychic flying',250:'fire flying',251:'psychic grass',
  377:'rock',378:'ice',379:'steel',380:'dragon psychic',381:'dragon psychic',382:'water',
  383:'ground',384:'dragon flying',385:'steel psychic',386:'psychic',
  480:'psychic',481:'psychic',482:'psychic',483:'steel dragon',484:'water dragon',
  485:'fire steel',486:'normal',487:'ghost dragon',488:'psychic',491:'dark',492:'grass',
  494:'psychic fire',638:'steel fighting',639:'rock fighting',640:'grass fighting',
  641:'flying',642:'electric flying',643:'dragon fire',644:'dragon electric',645:'ground flying',
  646:'dragon ice',647:'water fighting',648:'normal psychic',649:'bug steel',
  716:'fairy',717:'dark flying',718:'dragon ground',719:'rock fairy',720:'psychic ghost',
  721:'fire water',48701:'ghost dragon',49201:'grass flying',64101:'flying',64201:'electric flying',
  64501:'ground flying',64601:'dragon ice',64602:'dragon ice',64801:'normal fighting',72001:'psychic dark'
};
const PC_ELITE_MEGA={
  71501:'psychic fighting',71502:'psychic',73801:'dragon psychic',73811:'dragon psychic',
  73821:'water',73831:'ground fire',73841:'dragon flying',77191:'rock fairy'
};
const PC_ELITE_TIERS=[1,2,3,4,5];
function eliteLimits(){
  return {regular:Object.keys(PC_ELITE_TYPES).length,mega:Object.keys(PC_ELITE_MEGA).length};
}
function eliteLeagueTypes(region){
  return Object.hasOwn(PC_ELITE_LEAGUES,region)?PC_ELITE_LEAGUES[region][3].slice():[];
}
function eliteWindow(id){
  if(Object.hasOwn(PC_ELITE_MEGA,id))return '轮换团战';
  if([483,643,648,716,49201].includes(id))return '白天';
  if([484,644,717,492,64801].includes(id))return '夜间';
  return id===488?'满月夜':id===491?'新月夜':'';
}
function eliteTier(t){return Number.isInteger(t)&&t>=0&&t<=5}
function eliteKind(id,tier){
  if(Object.hasOwn(PC_ELITE_MEGA,id))return tier===3?'frame':'gem';
  if(tier===5)return 'frame';
  if(id===649||tier===1&&(id===487||id===720))return 'item';
  return 'gem';
}
function readElite(s){
  if(!s?.adv)return null;
  const list=a=>Array.isArray(a)?a:[];
  const badges=list(s.adv.badges),underground=badges.includes('Forêt');
  const leagues=[],bosses=[];
  for(const [region,[chapter,badge,,types]] of Object.entries(PC_ELITE_LEAGUES)){
    const rec=s.eliteLeague?.[region],tier=rec==null?0:rec.t;
    if(!eliteTier(tier))continue;
    const cleared=badges.includes(badge)||(Number.isInteger(s.adv.unlocked)&&s.adv.unlocked>chapter);
    const open=underground&&cleared;
    const pending=[],picked=[];
    for(let i=1;i<=tier;i++){
      const type=rec.gems?.[i];
      // Only a literal null is pending. Old records may have no entry at all.
      if(type===null)pending.push(i);
      else if(types.includes(type))picked.push([i,type]);
    }
    leagues.push({region,tier,open,pending,picked});
  }
  const owned=new Set();
  function add(row){
    if(!row)return;
    const [uid,id,extra]=Array.isArray(row)?[row[0],row[1],row[7]]:[row.uid,row.id,row];
    if(!extra?.lent&&!String(uid).startsWith('f:'))owned.add(id);
  }
  list(s.fmt===2?s.mz?.m:s.mons).forEach(add);
  for(const slot of list(s.pension?.mons))add(slot?.mon);
  for(const slot of list(s.under?.slots))list(slot?.mons).forEach(add);
  const ticket=s.items?.auroraticket>0||s.link?.stash?.items?.auroraticket>0;
  for(const k of [...Object.keys(PC_ELITE_TYPES),...Object.keys(PC_ELITE_MEGA)]){
    const id=Number(k),rec=s.elite?.[id],mega=Object.hasOwn(PC_ELITE_MEGA,id);
    const tier=rec?.r?rec.r.t:rec?.t??0;
    if(!eliteTier(tier))continue;
    const done=id===386?ticket&&[386,38601,38602,38603].every(n=>s.dex?.[n]):
      !!s.dex?.[id]&&owned.has(id);
    const eligible=underground&&!mega&&done;
    if(!eligible&&!rec)continue;
    // The current run can be reset while old rewards remain marked "got".
    // A changed reward kind can be won again, except for a replacement frame.
    const claimed=PC_ELITE_TIERS.filter(i=>{
      const got=rec?.got?.[i],kind=eliteKind(id,i);
      return got===kind||kind==='frame'&&!!got;
    });
    if(eligible||tier>0||claimed.length||rec?.mc?.caught)
      bosses.push({id,tier,claimed,mega,eligible});
  }
  return {leagues,bosses};
}
function validElite(raw){
  if(!Array.isArray(raw?.leagues)||!Array.isArray(raw?.bosses))return null;
  const list=(v,n)=>Array.isArray(v)?v.slice(0,n):[];
  const leagues=[],bosses=[],seen=new Set();
  for(const row of list(raw.leagues,Object.keys(PC_ELITE_LEAGUES).length)){
    const region=row?.region,tier=row?.tier;
    if(typeof region!=='string'||!Object.hasOwn(PC_ELITE_LEAGUES,region)||seen.has(region)||!eliteTier(tier))continue;
    seen.add(region);
    const types=eliteLeagueTypes(region),pending=[],picked=[];
    for(let i=1;i<=tier;i++){
      const item=list(row.picked,5).find(x=>Array.isArray(x)&&x[0]===i&&types.includes(x[1]));
      if(item)picked.push([i,item[1]]);
      else if(list(row.pending,5).includes(i))pending.push(i);
    }
    leagues.push({region,tier,open:row.open===true,pending,picked});
  }
  const {regular,mega:rotating}=eliteLimits();
  for(const row of list(raw.bosses,regular+rotating)){
    const id=row?.id,tier=row?.tier;
    if(!Number.isSafeInteger(id)||seen.has(id)||!eliteTier(tier))continue;
    const mega=Object.hasOwn(PC_ELITE_MEGA,id);
    if(!mega&&!Object.hasOwn(PC_ELITE_TYPES,id))continue;
    seen.add(id);
    const claimed=PC_ELITE_TIERS.filter(i=>list(row.claimed,5).includes(i));
    bosses.push({id,tier,claimed,mega,eligible:!mega&&row.eligible===true});
  }
  return {leagues,bosses};
}
function eliteRewards(boss){
  const id=boss?.id,mega=Object.hasOwn(PC_ELITE_MEGA,id);
  if(!Number.isSafeInteger(id)||!eliteTier(boss?.tier)||!mega&&!Object.hasOwn(PC_ELITE_TYPES,id))return [];
  const [main,secondary]=(mega?PC_ELITE_MEGA:PC_ELITE_TYPES)[id].split(' ');
  return PC_ELITE_TIERS.slice(boss.tier).map(tier=>{
    const kind=boss.claimed?.includes(tier)?'repeat':eliteKind(id,tier);
    const type=kind==='gem'?((tier===3||mega&&tier===5)&&secondary||main):null;
    return {tier,kind,type,grade:kind==='gem'?(mega?4:3):null};
  });
}
// League options compete for the same pending choice. Never add up different
// type filters as if each were a separate gem. "next" describes tier order only.
function eliteSources(e,type){
  const pending=[],leagues=[],bosses=[];
  for(const row of e?.leagues||[]){
    if(!eliteLeagueTypes(row.region).includes(type))continue;
    for(const tier of row.pending)pending.push({region:row.region,tier});
    if(row.open)for(let tier=row.tier+1;tier<=5;tier++)leagues.push({region:row.region,tier});
  }
  for(const row of e?.bosses||[]){
    if(!row.eligible||row.mega)continue;
    for(const reward of eliteRewards(row)){
      if(reward.type===type&&reward.grade===3)
        bosses.push({id:row.id,tier:reward.tier,next:reward.tier===row.tier+1});
    }
  }
  return {pending,leagues,bosses:bosses.sort((a,b)=>+b.next-+a.next||a.tier-b.tier||a.id-b.id)};
}
function eliteLines(e){
  if(!e)return ['精英奖励 · 这份摘要未读取'];
  const rn=['—','Ⅰ','Ⅱ','Ⅲ','Ⅳ','Ⅴ'];
  const name=region=>PC_ELITE_LEAGUES[region][2];
  const lines=['精英联盟 '+(e.leagues.map(l=>name(l.region)+(l.open?l.tier+'/5':'未开放')+
    (l.pending.length?' 待选'+l.pending.map(i=>rn[i]).join('、'):'')).join(' / ')||'未读取')];
  for(const [type,label] of [['water','水'],['ice','冰'],['dragon','龙']]){
    const {pending,leagues,bosses}=eliteSources(e,type);
    const group=a=>e.leagues.map(l=>{
      const tiers=a.filter(x=>x.region===l.region).map(x=>rn[x.tier]);
      return tiers.length?name(l.region)+tiers.join('、'):'';
    }).filter(Boolean).join(' / ')||'无';
    const next=bosses.filter(x=>x.next).map(x=>(typeof cn==='function'?cn(x.id):'#'+x.id)+rn[x.tier]+
      (eliteWindow(x.id)?'（'+eliteWindow(x.id)+'）':'')).join('、')||'无';
    lines.push('传说'+label+' · 待选 '+group(pending)+' · 联盟待首通 '+group(leagues)+' · 首领下一档 '+next);
  }
  lines.push('同一联盟档位只能选一颗。首领限时和轮换以游戏为准。');
  return lines;
}

// Shared by both projections. Weekly bosses are chosen as a group; capture
// histories remain separate for every form and for each colour.
const PC_RAID_GROUPS=[[71501,71502],[77191],[73801,73811],[73821,73831,73841]];
function huntRaidGroup(id){return PC_RAID_GROUPS.find(ids=>ids.includes(id))?.slice()||[]}
const PC_ARCEUS_TYPES=['normal','fire','water','grass','electric','ice','fighting','poison','ground','flying','psychic','bug','rock','ghost','dragon','dark','steel','fairy'];
function worldRecord(raw){
  if(!raw||typeof raw!=='object')return null;
  const ed=n=>Number.isInteger(n)&&n>0&&n<=100000?n:null;
  const trio=x=>Array.isArray(x)&&x.length===3&&x.every(k=>PC_ARCEUS_TYPES.includes(k))&&new Set(x).size===3?x.slice():[];
  const picks=[],seen=new Set();
  for(const p of (Array.isArray(raw.picks)?raw.picks:[]).slice(0,208)){
    const of=trio(p?.of);
    if(!ed(p?.ed)||![1,2,3,4].includes(p?.t)||!of.length||seen.has(p.ed+'/'+p.t))continue;
    seen.add(p.ed+'/'+p.t);picks.push({ed:p.ed,t:p.t,of});
  }
  const edition=ed(raw.edition),tier=edition&&eliteTier(raw.tier)?raw.tier:0;
  const fallAt=edition&&Number.isSafeInteger(raw.fallAt)&&raw.fallAt>0&&raw.fallAt<8500000000000000?raw.fallAt:null;
  const second=!!edition&&(raw.second===true||tier>0);
  return {edition,fallAt,second,types:second?trio(raw.types):[],tier,picks,full:raw.full===true};
}
function raidRecord(raw){
  const week=raw?.week,boss=raw?.boss;
  if(!huntRaidGroup(boss).length||typeof week!=='string'||!/^\d{4}-\d\d-\d\d$/.test(week))return null;
  const date=new Date(week);
  return date.getUTCDay()===2&&date.toISOString().slice(0,10)===week?{week,boss}:null;
}
