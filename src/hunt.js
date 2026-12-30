// v0.6.354. One attempt is one eligible capture throw, never a challenge start.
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
  const ok=x=>!!x&&HUNT_IDS.includes(x.id)&&(x.kind===huntPrimary(x.id)||x.kind==='shiny'&&x.id!==493);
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
  return {rows,active,speed:[1,4].includes(raw.speed)?raw.speed:null,playMs:count(raw.playMs),awayMs:count(raw.awayMs),
    lastTick:stamp(raw.lastTick),boost,boostUntil:boost>1?raw.boostUntil:null};
}
function huntRow(s,kind,id){return s?.hunts?.rows.find(r=>r.kind===kind&&r.id===id)}
function huntBoost(h,at){return h?.boostUntil>at?h.boost:1}
function normalThrow(misses,mult=1){return Math.min(.6,3/255+Math.max(0,misses-249)*.001)*mult}
function huntPity(f){
  if(f==null)return '未记录有效球数，暂不能判定加成';
  if(normalThrow(f)>=.6)return '已达到基础概率上限 60%';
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
function huntPlan({kind,misses=0,rate=1,n=100,perHour=0,boost=1,boostMs=0}){
  const normal=kind==='normal';
  if(!Number.isFinite(perHour)||perHour<0||perHour>1e6||!Number.isSafeInteger(n)||n<1||n>1e6)return null;
  if(!normal){
    const pct=kind==='custom'?rate:kind==='roam'?4:1;
    const p=catchPlan(pct,n,perHour);
    if(!p)return null;
    const chance=k=>k===0?0:pct===100?1:-Math.expm1(k*Math.log1p(-pct/100));
    return {...p,next:pct/100,chance};
  }
  if(!Number.isSafeInteger(misses)||misses<0||misses>1e8||![1,1.25,1.5].includes(boost))return null;
  // No pace means no supported projection of future berry coverage.
  const boosted=perHour&&boost>1?Math.max(0,Math.ceil(boostMs*perHour/HUNT_HOUR)-1):0;
  const log=[0],targets=[],levels=[50,90,95];let mean=0;
  for(let k=1;k<=1000;k++){
    mean+=Math.exp(log[k-1]);
    log[k]=log[k-1]+Math.log1p(-normalThrow(misses+k-1,k<=boosted?boost:1));
    while(levels.length&&log[k]<=Math.log1p(-levels[0]/100)+1e-13){
      targets.push([levels.shift(),k,perHour?k/perHour:null]);
    }
    if(log[k]<-42)break;
  }
  const chance=k=>k===0?0:k>=log.length?1:-Math.expm1(log[k]);
  return {next:normalThrow(misses,boostMs>0?boost:1),probability:chance(n),mean,targets,chance,boosted};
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
function huntWindow(kind,id,now,requestedHours){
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
    closed=new Date(calendar.day+'T00:00:00Z').getUTCDay()!==2;
    end=closed?now:Math.min(end,calendar.resetAt);
    restriction=closed?'非巴黎时间周二，轮换未开放':'仅轮到该首领时有效，本期至 '+stamp(calendar.resetAt);
  }else if(gate)restriction=gate+'限定，请在游戏里确认实际开放时间';
  if(kind==='world')restriction='请按破盾后的剩余开放时长计算';
  const cap=(end-now)/HUNT_HOUR;
  return {closed,restriction,cap,hours:Math.min(cap,requestedHours),end};
}
function huntLines(s,previous){
  const h=s?.hunts;
  if(!h)return ['神兽捕获 · 旧摘要无投球记录，请用 1.7 版重新提取'];
  const a=h.active,rows=h.rows.filter(x=>!x.caught&&x.tries!=null&&x.kind!=='roam');
  const lines=['神兽捕获 · '+(a?cn(a.id)+' '+HUNT_LABEL[a.kind]+(a.paused?'（暂停）':''):'未在捕获战')];
  if(a?.team)lines.push('首领队伍 '+a.team.map(([id,lv,r,sh])=>(sh?'★':'')+cn(id)+' '+lv+'级 '+r+'阶').join('、'));
  for(const r of rows){
    const p=r.kind==='normal'?normalThrow(r.tries,huntBoost(h,s.at)):.01;
    lines.push(cn(r.id)+' '+HUNT_LABEL[r.kind]+' · '+r.tries+' 球未中 · 读取时下一球 '+huntPercent(p)+
      (r.kind==='normal'?' · '+huntPity(r.tries):' · 无累加'));
  }
  const m=huntCompare(previous,s);
  if(m?.perHour)lines.push('同目标两次读取 · '+m.source+'样本 · 每小时约 '+m.perHour.toFixed(1)+' 球');
  return lines;
}
