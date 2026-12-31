// v0.6.40. One attempt is one eligible capture throw, never a challenge start.
const HUNT_HOUR=3600000,HUNT_LIMIT=8*HUNT_HOUR;
const HUNT_ROAM=[243,244,245,380,381,481,641,642];
const HUNT_IDS=[...Object.keys(PC_ELITE_TYPES).map(Number),...Object.keys(PC_ELITE_MEGA).map(Number),38601,38602,38603,64901,64902,64903,64904,493];
const HUNT_LABEL={normal:'普通定点',shiny:'闪光捕获',mega:'传说 Mega / 原始首次',world:'世界首领',roam:'野外游走',elite:'精英闯关',riddle:'解谜',custom:'自定义'};
function huntPrimary(id){
  return id===493?'world':HUNT_ROAM.includes(id)?'roam':Object.hasOwn(PC_ELITE_MEGA,id)?'mega':'normal';
}
function validHunts(raw){
  if(!raw||!Array.isArray(raw.rows))return null;
  const count=(n,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=max?n:null;
  const stamp=n=>count(n,8500000000000000)||null;
  const ok=x=>!!x&&HUNT_IDS.includes(x.id)&&(x.kind===huntPrimary(x.id)||x.kind==='shiny'&&(x.id!==493||!!raw.world));
  const rows=[],seen=new Set();
  for(const r of raw.rows.slice(0,2*HUNT_IDS.length)){
    if(!ok(r)||seen.has(r.kind+r.id))continue;
    seen.add(r.kind+r.id);
    rows.push({id:r.id,kind:r.kind,tries:count(r.tries,1e8),caught:r.caught===true});
  }
  const a=raw.active;
  let active=null;
  if(ok(a)||a&&HUNT_IDS.includes(a.id)&&['elite','riddle'].includes(a.kind)){
    const valid=r=>Array.isArray(r)&&r.length===4&&count(r[0],999999)>0&&count(r[1],100)>0&&
      count(r[2],5)!=null&&count(r[3],1)!=null;
    const team=Array.isArray(a.team)&&a.team.length>0&&a.team.length<=6&&a.team.every(valid)?a.team.map(r=>r.slice()):null;
    active={id:a.id,kind:a.kind,tier:count(a.tier,5)??0,paused:a.paused===true,won:a.won===true,team};
  }
  const boost=[1.25,1.5].includes(raw.boost)&&stamp(raw.boostUntil)?raw.boost:1;
  return {rows,active,raid:raidRecord(raw.raid),world:worldRecord(raw.world),speed:[1,4].includes(raw.speed)?raw.speed:null,playMs:count(raw.playMs),awayMs:count(raw.awayMs),
    lastTick:stamp(raw.lastTick),boost,boostUntil:boost>1?raw.boostUntil:null};
}
function huntRow(s,kind,id){return s?.hunts?.rows.find(r=>r.kind===kind&&r.id===id)}
function huntBoost(h,at){return h?.boostUntil>at?h.boost:1}
function normalThrow(misses,mult=1){return Math.min(.6,3/255+Math.max(0,misses-249)*.001)*mult}
function huntMega(kind,id){return kind==='mega'||kind==='shiny'&&Object.hasOwn(PC_ELITE_MEGA,id)}
function megaThrow(f){return Math.min(1,.01+Math.max(0,f-249)*.001)}
function huntPity(f,mega=false){
  if(f==null)return '未记录有效球数，暂不能判定加成';
  if(mega&&megaThrow(f)>=1)return '下一球必定捕获';
  if(!mega&&normalThrow(f)>=.6)return '已达到基础概率上限 60%';
  return f>=250?'已加成 '+((f-249)/10).toFixed(1)+' 个百分点':'再空 '+(250-f)+' 球，随后每空一球加 0.1 个百分点';
}
function huntPercent(p){return p===1?'100%':p>=.99995?'超过 99.99%':(100*p).toFixed(2)+'%'}
function huntTime(hours){
  if(hours==null||!Number.isFinite(hours))return '待测速';
  if(hours<=0)return '0 分钟';
  if(hours>9999)return '超过 9,999 小时';
  const m=Math.ceil(hours*60-1e-9);
  return (m>=60?Math.floor(m/60)+' 小时':'')+(m%60?(m>=60?' ':'')+m%60+' 分钟':'');
}
// Conditional on the account not having caught the target yet. The first future
// throw has exactly f prior misses. The histogram is evaluated in log space.
function huntPlan({kind,id=0,misses=0,rate=1,n=100,perHour=0,boost=1,boostMs=0}){
  const normal=kind==='normal',mega=huntMega(kind,id),odds=mega?megaThrow:normalThrow;
  if(!Number.isFinite(perHour)||perHour<0||perHour>1e6||!Number.isSafeInteger(n)||n<1||n>1e6)return null;
  if(!normal&&!mega){
    const pct=kind==='custom'?rate:kind==='roam'?4:1;
    const p=catchPlan(pct,n,perHour);
    if(!p)return null;
    const chance=k=>k===0?0:pct===100?1:-Math.expm1(k*Math.log1p(-pct/100));
    return {...p,next:pct/100,chance};
  }
  if(!Number.isSafeInteger(misses)||misses<0||misses>1e8||![1,1.25,1.5].includes(boost))return null;
  // No pace means no supported projection of future berry coverage.
  const boosted=normal&&perHour&&boost>1?Math.max(0,Math.ceil(boostMs*perHour/HUNT_HOUR)-1):0;
  const log=[0],targets=[],levels=[50,90,95];let mean=0;
  for(let k=1;k<=1240;k++){
    mean+=Math.exp(log[k-1]);
    log[k]=log[k-1]+Math.log1p(-odds(misses+k-1,k<=boosted?boost:1));
    while(levels.length&&log[k]<=Math.log1p(-levels[0]/100)+1e-13){
      targets.push([levels.shift(),k,perHour?k/perHour:null]);
    }
    if(log[k]<-42)break;
  }
  const chance=k=>k===0?0:k>=log.length?1:-Math.expm1(log[k]);
  return {next:odds(misses,boostMs>0?boost:1),probability:chance(n),mean,targets,chance,boosted};
}
// Cohort input is the average duration of ALL fights, including defeats and
// restart overhead. A measured throws/hour already accounts for lost fights.
function huntPace(win,seconds){
  if(!Number.isFinite(win)||win<=0||win>100||!Number.isFinite(seconds)||seconds<1||seconds>86400)return null;
  return win*36/seconds;
}
function huntCompare(a,b){
  const x=a?.hunts?.active,y=b?.hunts?.active;
  if(!x||!y||x.kind!==y.kind||x.id!==y.id||!['normal','shiny','mega','world'].includes(x.kind))return null;
  if(x.id===493&&(!a.hunts.world?.edition||a.hunts.world.edition!==b.hunts.world?.edition))return null;
  if(x.won||y.won||x.paused||y.paused||x.tier!==y.tier||a.hunts.speed!==b.hunts.speed||!x.team||!y.team||
    JSON.stringify(x.team)!==JSON.stringify(y.team))return null;
  const p=huntRow(a,x.kind,x.id),q=huntRow(b,y.kind,y.id);
  if(!p||!q||p.caught||q.caught||p.tries==null||q.tries==null||q.tries<p.tries)return null;
  const delta=(key)=>a.hunts[key]!=null&&b.hunts[key]!=null?b.hunts[key]-a.hunts[key]:null;
  const away=delta('awayMs'),play=delta('playMs'),dt=b.at-a.at;
  if(dt<=0||dt>HUNT_LIMIT+60000||away<0||play<0||delta('lastTick')<0||
    a.battles!=null&&b.battles!=null&&b.battles<a.battles)return null;
  if(play!=null&&away!=null&&Math.abs(dt-away-play)>Math.max(60000,dt*.2))return null;
  const throws=q.tries-p.tries;
  if(throws&&delta('lastTick')===0||throws>Math.ceil(dt/1000)+1)return null;
  // Reject a lone quick win. Samples ending after a capture are censored.
  return {id:x.id,kind:x.kind,throws,dt,perHour:dt>=60000&&throws>=3?throws*HUNT_HOUR/dt:null,
    source:away==null?'未知':away>=dt*.9?'离线':away>0?'混合':'在线'};
}
// Times are UTC milliseconds, rendered in Beijing time like the rest of the dashboard.
// Public game day file, frozen on Dec 31. Never extrapolate the rotation from the
// order of the posters. A recorded pick for the requested week takes precedence.
function huntSchedule(now,h=null){
  const day=dailyClock(now).day;
  const date=new Date(day),offset=(2-date.getUTCDay()+7)%7;
  date.setUTCDate(date.getUTCDate()+offset);
  const week=date.toISOString().slice(0,10);
  const id=h?.raid?.week===week?h.raid.boss:({'2026-12-29':73831,'2027-01-05':71502})[week];
  return {week,bosses:huntRaidGroup(id),active:offset===0};
}
function huntWindow(kind,id,now,requestedHours,hunts=null){
  if(!Number.isFinite(requestedHours)||requestedHours<=0||requestedHours>168)return null;
  let end=now+HUNT_LIMIT,restriction='',closed=false;
  const gate=eliteWindow(id),local=new Date(now+8*HUNT_HOUR),h=local.getUTCHours();
  const midnight=Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate())-8*HUNT_HOUR;
  if(gate==='白天'||gate==='夜间'){
    const day=gate==='白天';
    closed=day?h<8||h>=20:h>=8&&h<20;
    const to=midnight+(day?20:h<8?8:32)*HUNT_HOUR;
    end=closed?now:Math.min(end,to);
    restriction=closed?gate+'限定，当前未开放':gate+'开放至 '+stamp(to);
  }else if(gate==='轮换团战'){
    const calendar=dailyClock(now);
    const raid=huntSchedule(now,hunts);
    closed=!raid.active||!!(raid.bosses.length&&id&&!raid.bosses.includes(id));
    end=closed?now:Math.min(end,calendar.resetAt);
    restriction=!raid.active?'非巴黎时间周二，轮换未开放':closed?'本周轮换组没有该首领':
      (raid.bosses.length?'本期至 ':'请先核对本周首领，时段至 ')+stamp(calendar.resetAt);
  }else if(gate)restriction=gate+'限定，请在游戏里确认实际开放时间';
  if(id===493){
    const w=hunts?.world,until=w?.fallAt?w.fallAt+(w.second?48:24)*HUNT_HOUR:null;
    restriction='开放时长以游戏内破盾进度为准';
    if(until){
      closed=until<=now||now<w.fallAt||kind==='shiny'&&w.tier<5;
      end=closed?now:Math.min(end,until);
      restriction=until<=now?'上次记录的窗口已过，请核对最新破盾状态':closed?'尚未确认本期破盾与精英Ⅴ进度':
        '按上次破盾记录估至 '+stamp(until)+(w.second?'':'，二盾击破可再延长 24 小时');
    }else if(kind==='shiny'&&w&&w.tier<5){closed=true;end=now;restriction='尚未确认本期精英Ⅴ通关'}
  }
  const cap=(end-now)/HUNT_HOUR;
  return {closed,restriction,cap,hours:Math.min(cap,requestedHours),end};
}
function huntLines(s,previous){
  const h=s?.hunts;
  if(!h)return ['神兽捕获 · 旧摘要无投球记录，请用 2.1 版重新提取'];
  const a=h.active,rows=h.rows.filter(x=>!x.caught&&x.tries!=null&&x.kind!=='roam');
  const lines=['神兽捕获 · '+(a?cn(a.id)+' '+HUNT_LABEL[a.kind]+(a.paused?'（暂停）':''):'未在捕获战')];
  if(a?.team)lines.push('首领队伍 '+a.team.map(([id,lv,r,sh])=>(sh?'★':'')+cn(id)+' '+lv+'级 '+r+'阶').join('、'));
  for(const r of rows){
    const mega=huntMega(r.kind,r.id),p=mega?megaThrow(r.tries):r.kind==='normal'?normalThrow(r.tries,huntBoost(h,s.at)):.01;
    lines.push(cn(r.id)+' '+HUNT_LABEL[r.kind]+' · '+r.tries+' 球未中 · 读取时下一球 '+huntPercent(p)+
      (r.kind==='normal'||mega?' · '+huntPity(r.tries,mega):' · 无累加'));
  }
  const raid=huntSchedule(s.at,h);
  if(raid.bosses.length)lines.push('巴黎周二 '+raid.week+' · '+raid.bosses.map(id=>cn(id)).join('、')+' · 各形态普通与闪光分开累积，跨周保留');
  lines.push(...huntWorldLines(s));
  const m=huntCompare(previous,s);
  if(m?.perHour)lines.push('同目标两次读取 · '+m.source+'样本 · 每小时约 '+m.perHour.toFixed(1)+' 球');
  return lines;
}
// Public species IDs from the 0.6.40 elite and weekly raid suggestions.
const PC_HUNT_TIPS={
  144:[72481,306,462,369,476,500,689,699,565,141,409,534],
  145:[242,64602,697,409,71811,464,248,47903,699,124,72481,338],
  146:[697,71811,567,644,346,476,89,691,47901,306,409,500],
  150:[589,72001,442,687,72821,103,73021,242,437,435,55501,124],
  151:[589,442,71301,687,623,103,48701,487,720,49313,73021,72001],
  243:[103,72081,464,553,383,530,465,248,635,445,475,389],
  244:[186,74451,369,484,697,464,248,72481,73341,70801,409,565],
  245:[74601,47902,598,171,272,103,484,64602,226,3,644,181],
  249:[462,72481,644,306,181,476,409,369,135,697,466,171],
  250:[338,697,369,689,464,72481,565,409,526,141,186,337],
  251:[589,72121,717,598,437,103,632,212,229,435,635,452],
  377:[70031,465,647,103,389,232,534,395,537,286,260,423],
  378:[72571,136,475,62,500,437,494,376,555,59,55501,250],
  379:[72601,250,609,55501,655,500,47901,467,643,257,62,244],
  380:[282,589,73031,437,248,625,124,73341,445,376,131,212],
  381:[72821,589,625,437,671,242,248,212,49317,72001,716,468],
  382:[103,74601,644,3,598,154,591,407,71102,251,465,706],
  383:[103,72541,465,64602,673,549,154,468,275,332,192,272],
  384:[471,699,64602,306,72081,476,72481,365,47903,64601,462,411],
  385:[250,70062,462,55501,47901,637,485,655,136,72601,157,467],
  386:[72481,442,687,625,589,197,49315,435,491,717,675,518],
  480:[72481,589,437,625,442,717,49315,385,103,687,648,72001],
  481:[248,73021,442,589,437,72001,49315,717,625,687,124,675],
  482:[72481,589,437,442,625,103,49315,282,376,717,49311,49313],
  483:[71501,62,55501,530,475,448,72601,72571,143,538,72141,437],
  484:[73341,483,184,3,589,89,437,547,103,62,67101,67102],
  485:[74451,62,382,260,537,423,186,484,42301,475,73831,445],
  486:[72141,534,652,62,286,465,464,639,68,74481,71501,638],
  487:[72481,64602,131,365,635,471,675,553,197,74601,687,442],
  488:[589,437,72121,250,376,55501,462,485,655,637,609,598],
  491:[72141,675,560,64801,700,435,538,716,67101,671,67102,67103],
  492:[70062,3,250,589,637,591,485,45,416,49,691,643],
  493:[250,72141,475,589,448,89,143,376,709,534,560,643],
  494:[70801,382,248,338,186,199,260,484,409,134,593,59301],
  638:[609,55501,70062,637,655,3,324,576,146,250,518,103],
  639:[74751,623,534,465,103,518,150,71102,71103,591,70801,475],
  640:[71271,384,334,609,149,469,373,85,249,717,250,130],
  641:[71811,644,47904,462,369,697,464,604,526,405,409,171],
  642:[64601,697,464,282,74451,518,73341,71811,76,72081,334,72481],
  643:[73341,409,719,248,282,62,89,260,518,526,34,338],
  644:[73341,530,464,716,208,471,465,437,462,103,518,450],
  645:[64602,74601,471,365,131,465,103,91,713,478,186,584],
  646:[73761,437,475,476,49316,184,62,395,589,74481,143,385],
  647:[103,72821,3,45,199,226,591,381,334,72001,373,71103],
  648:[589,73021,442,212,338,687,437,248,598,47,649,64902],
  649:[73231,609,643,637,55501,655,462,47901,136,467,623,38],
  716:[70031,49307,89,376,591,45,407,637,317,589,530,437],
  717:[71811,462,644,409,171,604,618,47902,697,47903,47904,47901],
  718:[74601,64602,468,471,365,465,103,91,131,713,584,362],
  719:[437,72081,376,49316,530,306,462,476,598,103,3,385],
  720:[72481,437,717,197,553,435,491,675,452,461,625,630],
  721:[71811,484,691,171,47902,706,230,382,635,407,135,644],
  38601:[72481,589,625,442,491,687,282,435,49315,103,197,212],
  38602:[72481,442,103,625,589,49315,437,491,717,687,282,462],
  38603:[72481,589,687,625,442,197,491,282,435,49315,437,103],
  48701:[72481,64602,131,471,365,635,675,699,197,149,687,483],
  49201:[64602,70062,3,691,169,334,637,89,149,407,55501,715],
  49301:[382,74451,199,134,350,130,226,593,195,80,260,97],
  49302:[182,251,74601,103,154,673,709,598,272,192,706,254],
  49303:[250,70062,589,637,628,416,227,468,149,655,373,630],
  49304:[74451,383,154,389,260,450,473,623,195,553,182,706],
  49305:[250,637,70062,589,475,655,136,212,467,609,675,560],
  49306:[250,97,72821,579,518,199,606,196,671,700,103,326],
  49307:[250,74451,579,518,260,199,655,606,344,196,450,473],
  49308:[250,74601,103,182,673,130,154,226,134,709,350,272],
  49309:[250,71421,567,471,131,365,409,706,584,614,248,348],
  49310:[250,589,72121,709,637,675,477,630,635,430,442,553],
  49311:[250,70062,637,226,628,416,227,468,149,655,373,142],
  49312:[382,74751,182,445,598,134,389,350,260,154,675,199],
  49313:[250,71301,675,630,635,430,289,553,706,560,248,182],
  49314:[72821,716,671,700,468,97,89,683,589,182,36,471],
  49315:[250,74751,671,700,589,468,675,637,683,560,282,36],
  49316:[250,70062,637,475,260,655,136,445,389,609,467,675],
  49317:[250,72121,589,89,598,637,182,376,289,407,227,395],
  64101:[71811,644,697,464,47904,369,604,526,405,171,409,466],
  64201:[697,64601,464,282,71811,591,3,334,73341,409,518,89],
  64501:[64602,471,74601,365,131,91,713,103,584,465,62,350],
  64601:[73761,306,49316,437,476,462,55501,62,74481,385,248,589],
  64602:[72141,306,62,475,376,184,282,89,716,67101,67102,67103],
  64801:[72821,68101,716,55501,561,334,250,149,384,62,73841,282],
  71501:[72821,442,103,249,55501,518,97,579,302,720,250,623],
  71502:[435,72001,442,589,687,71301,73021,103,437,73761,72821,124],
  72001:[589,72121,675,452,560,435,716,598,416,649,64901,64902],
  73801:[72821,589,483,97,437,376,518,706,445,671,67101,67102],
  73811:[72821,483,589,124,706,437,625,248,518,376,477,435],
  73821:[644,74601,103,154,3,598,73,62,71103,591,182,652],
  73831:[382,70801,226,131,103,465,272,182,154,130,279,715],
  73841:[483,306,72481,476,699,462,411,409,464,47903,526,73031],
  77191:[72081,437,530,31,598,376,49316,383,389,306,103,465]
};
function huntTips(id){return Object.hasOwn(PC_HUNT_TIPS,id)?PC_HUNT_TIPS[id].slice():[]}
function huntWorldLines(s){
  const w=s?.hunts?.world;
  if(!w)return ['阿尔宙斯 · 旧摘要缺少本期进度，请用 2.1 版重读。'];
  const names=a=>a.map(k=>typeof TYPES==='object'?TYPES[k]:k).join(' / ');
  const lines=[],caught=huntRow(s,'world',493)?.caught,shiny=huntRow(s,'shiny',493)?.caught;
  const label=w.edition?'最后记录第 '+w.edition+' 期':'未记录期次';
  const stage=shiny?'已抓闪光':w.tier===5?'精英Ⅴ已过，可核对闪光窗口':!caught&&!w.full?'未确认本期普通捕获':
    !w.second?'待确认第二道盾是否击破':'精英 '+w.tier+'/5';
  lines.push('阿尔宙斯 · '+label+' · '+(w.full?'普通 18 形态齐全 · ':caught?'本期普通已抓 · ':'')+stage);
  if(w.types.length)lines.push('已记录的三属性 · '+names(w.types));
  for(const p of w.picks)lines.push('待选至尊宝石 · 第 '+p.ed+' 期 '+['','Ⅰ','Ⅱ','Ⅲ','Ⅳ'][p.t]+' · '+names(p.of));
  return lines;
}
// World shield power is based on the larger attacking stat, without tastes
// or moves. Rank and shiny multipliers apply before the type bonus.
function huntShieldRows(mons,type){
  if(!PC_ARCEUS_TYPES.includes(type))return [];
  const out=[];
  for(const row of mons||[]){
    const [id,lv,rank,sh,where]=row,data=PC_FACTS.species[id];
    if(!data||id===493||id>=49301&&id<=49317||where<0||!lv||lv>100||!eliteTier(rank))continue;
    const [types,stats]=data,mul=types.some(k=>PC_FACTS.chart[k]?.[type]>1)?1.5:1;
    const power=Math.floor((Math.floor(2*Math.max(stats[1],stats[3])*lv/100)+5)*(sh?1.1:1)*1.15**rank);
    out.push({row,mul,power,score:power*mul});
  }
  return out.sort((a,b)=>b.score-a.score||b.power-a.power);
}
