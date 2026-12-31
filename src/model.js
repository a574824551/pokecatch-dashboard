const REG=['关都','城都','丰缘','神奥','合众','卡洛斯'], END=[151,251,386,493,649,721], OFFSET=[0,14,31,48,66,84];
const TYPES={normal:'一般',fire:'火',water:'水',grass:'草',electric:'电',ice:'冰',fighting:'格斗',poison:'毒',ground:'地面',flying:'飞行',psychic:'超能',bug:'虫',rock:'岩石',ghost:'幽灵',dragon:'龙',dark:'恶',steel:'钢',fairy:'妖精'};
const GRADES=['普通','少见','稀有','传说','至尊'];
const kind={chapter_raid:'团战',wild:'野外',spot:'地点',milestone:'成就',casino:'推币',geode:'晶洞'};
const cn=id=>DB.mon[id]?.[0]||'#'+id, nfmt=n=>n==null?'—':n.toLocaleString('zh-CN'), pad=n=>String(n).padStart(2,'0');
const stamp=ms=>{const d=new Date(ms+28800000);return pad(d.getUTCMonth()+1)+'/'+pad(d.getUTCDate())+' '+pad(d.getUTCHours())+':'+pad(d.getUTCMinutes())};
const region=i=>i==null||i<0||i>=102?-1:OFFSET.filter(n=>n<=i).length-1;
const route=i=>region(i)<0?'未知章节':REG[region(i)]+' '+pad(i+1-OFFSET[region(i)]);
const locationInfo=id=>(DB.where[id]||'暂无位置记录').replace(/Ch\.([0-9]+) /g,(_,n)=>route(Number(n)-1)+' ');
const MINE_NAMES={galleries:'普通坑道',flooded:'水淹',volcanic:'火山',crystal:'水晶',dark:'幽暗',ancient:'远古',
  lush:'繁茂',industrial:'工业',frozen:'冰封',ossuary:'骸骨',hideout:'巢穴',meteor:'陨石'};
const mineName=k=>Object.hasOwn(MINE_NAMES,k)?MINE_NAMES[k]:'未知坑位';
function validMines(m,mons){
  if(!m||typeof m!=='object'||!Array.isArray(m.slots))return null;
  const safe=(n,max,min=0)=>Number.isSafeInteger(n)&&n>=min&&n<=max?n:null;
  const pit=v=>typeof v==='string'&&Object.hasOwn(MINE_NAMES,v)?v:null;
  const list=(a,n)=>Array.isArray(a)?a.slice(0,n):[];
  const sanitize=(v,n)=>list(v,n).filter(x=>Array.isArray(x)&&safe(x[0],999999,1))
    .map(x=>[x[0],safe(x[1],100,1),safe(x[2],5),+(x[3]===1||x[3]===true)]);
  const slots=list(m.slots,4).filter((x,i,all)=>safe(x?.index,4,1)&&all.findIndex(y=>y?.index===x.index)===i).map(x=>({
    index:x.index,theme:pit(x.theme),next:pit(x.next),status:['idle','active','ready'].includes(x.status)?x.status:null,
    end:safe(x.end,8500000000000000,1),team:sanitize(x.team,3)
  }));
  const friends=!Array.isArray(m.friends)?null:list(m.friends,2000).filter(x=>safe(x?.id,999999,1)).map(x=>{
    const shiny=+(x.shiny===1||x.shiny===true);
    const taste=x.taste?cleanTraining({down:x.taste.h,up:x.taste.up}):null;
    return {no:safe(x.no,2000,1),left:safe(x.left,3),id:x.id,level:safe(x.level,100,1),rank:safe(x.rank,5),shiny,
      bonus:safe(x.bonus,100),state:x.left===0&&x.state==='ready'?'used':
        ['ready','used','busy','locked'].includes(x.state)?x.state:'unknown',
      sb:shiny?safe(x.sb,20):null,taste:taste?.down?{h:taste.down,up:taste.up}:null};
  });
  const limit=safe(m.limit,100),used=sanitize(m.used,60);
  // Fall back to the older counted member rows if an index no longer matches the roster.
  const indices=m.usedIndices;
  const usedIndices=Array.isArray(indices)&&indices.length===used.length&&Array.isArray(mons)&&
    new Set(indices).size===indices.length&&indices.every((ix,i)=>safe(ix,mons.length-1)!=null&&
      used[i].every((v,k)=>mons[ix]?.[k]===v))?indices.slice():null;
  const records={};
  for(const key of Object.keys(MINE_NAMES)){
    const r=m.records?.[key];
    if(!safe(r?.runs,Number.MAX_SAFE_INTEGER,1)||!safe(r.best,1000,1)||![1,25,50,75,100,150].includes(r.from))continue;
    if(!Array.isArray(r.team)||r.team.length!==3||!r.team.every(row=>Array.isArray(row)&&
      safe(row[0],999999,1)&&safe(row[1],1)!=null&&safe(row[2],1)!=null))continue;
    records[key]={runs:r.runs,best:r.best,from:r.from,team:r.team.map(row=>row.slice(0,3))};
  }
  return {remaining:safe(m.remaining,limit??100),limit,resetAt:safe(m.resetAt,8500000000000000,1),
    slots,used,usedIndices,friends,partial:m.partial===true,records,deepest:safe(m.deepest,1000),
    progressDex:END.includes(m.progressDex)?m.progressDex:null};
}
function mineLines(m){
  if(!m)return ['矿坑和好友 · 旧摘要或未读取'];
  const status={idle:'空闲',active:'探险中',ready:'待领取'};
  const lines=['地下剩余 '+(m.remaining??'—')+'/'+(m.limit??'—')+' 趟'+(m.resetAt?' · '+stamp(m.resetAt)+' 刷新':'')];
  for(const slot of m.slots)lines.push(slot.index+'号 '+mineName(slot.theme)+' '+(status[slot.status]||'未知')+(slot.end?' '+stamp(slot.end):'')+(slot.next?' → '+mineName(slot.next):'')+(slot.team.length?' · '+slot.team.map(tagMon).join('、'):''));
  const records=Object.entries(m.records||{});
  if(records.length)lines.push('历史最佳层数 · '+records.map(([key,r])=>mineName(key)+' '+r.best).join('、'));
  if(m.used.length)lines.push('今日已派或在外 '+m.used.map(tagMon).join('、'));
  const f=m.friends;
  if(!f)return [...lines,'未读取借宠。打开地下通道或神兽选队的「好友借出的」再提取。'];
  const ready=f.filter(x=>x.state==='ready').sort((x,y)=>y.rank-x.rank||y.level-x.level);
  lines.push('可借 '+ready.length+'/'+f.length+(m.partial?' · 名单可能不全':'')+' · '+ready.map(x=>'#'+x.no+' '+tagMon([x.id,x.level,x.rank,x.shiny])+(x.bonus==null?'':' +'+x.bonus+'%')).join(' / '));
  return lines;
}
function eggPair(v){
  return Array.isArray(v)&&v.length===2&&Number.isSafeInteger(v[0])&&v[0]>0&&v[0]<=6000&&
    Number.isSafeInteger(v[1])&&v[1]>0&&v[1]<=999999?[v[0],v[1]]:null;
}
// All offsets are one-based NEW parent eggs. Never import game identifiers or raw draws.
const pikaParent=id=>id===25||id===26;
function validSpiky(sp,p,parents){
  if(!sp||typeof sp.active!=='boolean'||!Array.isArray(sp.windows)||sp.windows.length>3||
    p.laid==null||p.waiting==null||p.laid>Number.MAX_SAFE_INTEGER-p.waiting-6000)return null;
  const enabled=parents.some(([id])=>id===132)&&!['ditto','parent'].includes(p.reason);
  if(sp.active&&(!enabled||!parents.some(([id])=>pikaParent(id))))return null;
  const pair=a=>{
    if(!Array.isArray(a)||a.length!==2)return false;
    const [n,slot]=a;
    if(!Number.isSafeInteger(n)||n<1||n>6000)return false;
    if(!enabled)return slot===null;
    return Number.isSafeInteger(slot)&&slot>=0&&slot<parents.length&&(parents[slot][0]!==132||parents.filter(m=>m[0]===132).length>1);
  };
  const windows=[];
  for(const a of sp.windows){
    if(!pair(a)||windows.length&&a[0]<=windows.at(-1)[0])return null;
    windows.push(a.slice());
  }
  const hit=sp.current,match=windows.find(([,i])=>pikaParent(parents[i]?.[0]));
  if(hit!==null&&(!sp.active||!pair(hit)||!pikaParent(parents[hit[1]][0])))return null;
  if(match?hit?.[0]!==match[0]||hit?.[1]!==match[1]:hit&&(windows.length<3||hit[0]<=windows[2][0]))return null;
  return {active:sp.active,windows,current:hit?.slice()??null};
}
function spikyAdvice(s){
  if(!s||s.history)return null;
  const p=s.eggPlan,sp=p?.spiky,parents=s.parents||[],eggs=s.eggs||[];
  const incubating=eggs.filter(([id])=>id===17201).length;
  const owned=s.mons?.some(([id])=>id===17201);
  const status=[incubating?'孵化器里已有 '+incubating+' 颗刺刺耳皮丘蛋，等孵化即可。':'',
    owned?'已持有刺刺耳皮丘，重复孵出同色个体可能转成家族经验。':''].filter(Boolean).join('');
  const first=sp?.windows[0],active=sp?.current;
  const known=p?.rows?.findIndex(([,baby])=>baby===17201)??-1;
  const noParent=!parents.some(([id],i)=>pikaParent(id)&&!s.nursery?.supports.some(x=>x.slot===i));
  const current=active?'维持现阵容预计'+eggLabel(active[0])+'出，由'+cn(parents[active[1]][0])+'产蛋。':
    known>=0?'现阵容前 100 颗中，预计'+eggLabel(known+1)+'出。':
    p?.reason==='ditto'?'先在辅助位放入百变怪才能产蛋。':
    noParent||sp?.active===false?'目前没有可产蛋的皮卡丘或雷丘，原阵容不会出。':
    sp?'现阵容未来 6,000 颗内未命中。':'旧摘要没有记录换亲本后的机会。';
  let title,action='';
  if(!sp){
    title=known>=0?'现阵容预计'+eggLabel(known+1):'需要重新提取';
    action=p?.reason==='counter'?'产蛋计数不完整，等游戏保存后再读取。':'用 2.1 版书签或扩展重新读取，不用提前换亲本。';
  }else if(!first){
    title='未来 6,000 颗未命中';
  }else{
    const [n,slot]=first;
    title='最早'+eggLabel(n)+'新蛋 · 累计 #'+(p.laid+p.waiting+n);
    const before=n===1?'下一颗产出前':'先产 '+(n-1)+' 颗新亲本蛋，再';
    if(active?.[0]===n)action='维持亲本和顺序即可，目标蛋产出后可以换回练级队。';
    else if(slot!=null)action=before+'把第 '+guestNumber(s,slot)+' 个寄放位的'+cn(parents[slot][0])+'换成皮卡丘或雷丘，保留百变怪和其余顺序。';
    else action='产出目标蛋前在辅助位留百变怪，寄放位只放皮卡丘或雷丘。';
  }
  if(incubating&&sp)action='这颗蛋的形态已经确定，无需为它换亲本。';
  const later=sp?.windows.slice(1).map(([n])=>n).join('、');
  const note=!incubating&&first&&active?.[0]!==first[0]?'换好后重读确认。想避免选错亲本，目标蛋产出前让百变怪当辅助，只寄放皮卡丘或雷丘。':'';
  return {title,status,current,action,note,later:later?'后续机会为第 '+later+' 颗。':''};
}
function spikyLines(s){
  const x=spikyAdvice(s);
  return x?['刺刺耳皮丘 · '+x.title,...[x.status,x.current,x.action,x.note,x.later].filter(Boolean)]:[];
}
function validEggPlan(p,parents){
  if(!p||!Array.isArray(p.rows))return null;
  const safe=(n,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=max?n:null;
  const queued=safe(p.queued,4),stock=safe(p.stock),waiting=safe(p.waiting,100000),laid=safe(p.laid);
  const reason=['ditto','parent','counter'].includes(p.reason)?p.reason:null;
  const plan={queued,stock,waiting,laid,reason,natural:null,boosted:null,rows:[]};
  const spiky=validSpiky(p.spiky,plan,parents);
  if(spiky)plan.spiky=spiky;
  if(reason)return plan;
  if([queued,waiting,laid].includes(null)||laid>Number.MAX_SAFE_INTEGER-waiting-6000||p.rows.length!==100)return null;
  for(const row of p.rows){
    if(!Array.isArray(row))return null;
    const slot=safe(row[0],parents.length-1),baby=safe(row[1],999999),mode=safe(row[2],2);
    if(slot==null||!baby||mode==null||parents[slot][0]===132&&parents.filter(m=>m[0]===132).length<2)return null;
    plan.rows.push([slot,baby,mode]);
  }
  // Ignore conflicting imported projections without discarding ordinary egg rows.
  if(plan.spiky){
    const sp=plan.spiky,first=plan.rows.findIndex(r=>r[1]===17201);
    const projected=sp.current?.[0]??Infinity;
    if(sp.windows.some(([n,slot])=>n<=100&&(plan.rows[n-1][0]!==slot||
       (plan.rows[n-1][1]===17201)!==pikaParent(parents[slot]?.[0])))||
       (first>=0?first+1!==projected:projected<=100))delete plan.spiky;
  }
  // Derive the in-window summaries from the rows, including after a saved re-import.
  for(const [key,min] of [['natural',2],['boosted',1]]){
    const i=plan.rows.findIndex(r=>r[2]>=min);
    const distant=eggPair(p[key]);
    plan[key]=i>=0?[i+1,parents[plan.rows[i][0]][0]]:distant?.[0]>100?distant:null;
  }
  return plan;
}
const eggLabel=n=>'第 '+n+' 颗';
const eggReasons={ditto:'在辅助位放入百变怪后再读取。',parent:'未找到可产蛋的亲本，请核对培育屋和任务解锁状态。',counter:'缺少有效的产蛋计数或预测信息，请等游戏保存后重新提取。'};
function guestNumber(s,i){
  return 1+i-(s.nursery?.supports||[]).filter(h=>h.slot<i).length;
}
function denLabel(p){
  return (p*100).toFixed(4).replace(/0+$/,'').replace(/\.$/,'')+'%';
}
function nurserySummary(s){
  const n=s.nursery;if(!n)return [];
  const a=n.supports.map(h=>(s.parents[h.slot][1]?'★':'')+cn(s.parents[h.slot][0])+' '+h.rank+'阶'+(h.until>s.at?' 锁至 '+stamp(h.until):''));
  const d=n.dittoPlan,point=(v,pair)=>v?'第 '+v+' 颗'+(pair?'（双蛋第二颗）':''):'6,000 颗内未命中';
  return ['培育屋 Lv.'+n.level+' · 寄放 '+(s.parents.length-a.length)+' / '+n.slots+' · 辅助 '+(a.join(' / ')||'无'),
    '每窝孵化 '+n.hatchMinutes+' 分钟 · 双蛋 '+n.twinPct+'% · 闪光倍率 ×'+n.shinyMult+(n.autoBerry?' · 谢米可能自动喂靛莓，暂停手动投喂建议':''),
    ...(d?.eligible&&s.eggPlan?.reason!=='counter'?['只寄放普通百变怪的独立试算 · 自然 '+point(d.natural,d.naturalTwin)+' · 喂果最早 '+point(d.boosted,d.boostedTwin)]:[])];
}
function eggAdvice(s,limit=75){
  const p=s?.eggPlan;
  if(!p||p.reason)return null;
  const twins=new Set(s.nursery?.twins||[]);
  const rows=p.rows.slice(0,limit).map(([slot,baby,mode],i)=>{
    const [id,shiny]=s.parents[slot];
    const no=i+1,covered=no<=p.queued,second=twins.has(no),twin=second||twins.has(no+1);
    return {no,total:p.laid+p.waiting+no,parent:(shiny?'★':'')+cn(id),baby:cn(baby),mode,covered,second,twin,
      need:mode===1&&!covered};
  });
  const feed=rows.filter(r=>r.need),first=feed[0];
  const nests=typeof nurseryFeed==='function'?nurseryFeed(s,limit):feed.map(r=>({no:r.no,count:1,targets:[r.no]}));
  const total=nests.reduce((t,r)=>t+r.count,0);
  for(const row of rows)row.task=nests.find(n=>n.targets.includes(row.no)||n.no===row.no);
  let action='前 '+limit+' 颗不用补喂。';
  if(first){
    const nest=nests[0],prefix=nest.no>1?'先等 '+(nest.no-1)+' 颗亲本蛋产出，再喂 ':'下一窝产出前喂 ';
    action=eggLabel(first.no)+' · '+first.parent+' → '+first.baby+'。'+prefix+nest.count+' 颗靛莓果。'+
      (first.second?'这颗是双蛋的第二颗，必须在同窝生成前安排好。':'');
  }
  const auto=!!s.nursery?.autoBerry;
  if(auto)action='谢米可以自动喂靛莓果。下面只比较自然和喂果两种结果，先核对实际排队，不要按表重复喂。';
  return {rows,feed,action,nests,total,auto,shortage:p.stock!=null?Math.max(0,total-p.stock):0};
}
function eggLines(s){
  const p=s.eggPlan,plan=eggAdvice(s,100);
  const info=nurserySummary(s);
  if(!plan)return [...info,p?eggReasons[p.reason]:'旧摘要没有逐蛋记录或缺少辅助信息，请用 2.1 版书签或扩展重新提取。'];
  const point=x=>x?eggLabel(x[0])+'（'+cn(x[1])+'）':'6000 颗内未命中';
  const names=rows=>rows.map(x=>x.no+' '+x.parent+'→'+x.baby).join('、')||'无';
  return [...info,'闪蛋估算 · 自然 '+point(p.natural)+' · 逐颗喂果最早 '+point(p.boosted),
    '靛莓果库存 '+nfmt(p.stock)+' · 已喂剩余 '+p.queued+' 颗 · 排队赠蛋 '+p.waiting+' 颗 · 以下只数新产亲本蛋',
    ...(!plan.auto?['前 75 颗建议补喂 · '+names(plan.feed.filter(x=>x.no<=75)),
    '第 76–100 颗建议补喂 · '+names(plan.feed.filter(x=>x.no>75)),
    '每窝补喂（生成前） · '+(plan.nests.map(r=>'第 '+r.no+' 颗前 ×'+r.count).join('、')||'无')]:[]),
    '已有果效且需要果子 · '+names(plan.rows.filter(r=>r.covered&&r.mode===1)),
    '自然闪无需喂 · '+names(plan.rows.filter(r=>r.mode===2))];
}
function validCopy(raw){
  if(raw?.schema!=='pc-view-1')throw Error('请选择“PokeCatch-”开头的进度摘要。');
  const list=x=>Array.isArray(x)?x:[], pos=x=>Number.isSafeInteger(x)&&x>=0?x:null, ids=x=>list(x).filter(n=>pos(n)>0);
  if(!pos(raw.at)||raw.at>8500000000000000||!Array.isArray(raw.mons)||!Array.isArray(raw.dex))throw Error('摘要缺少必填信息。');
  const out={schema:'pc-view-1',special:!!raw.special,mons:[],gems:null,mega:null,eggs:[],parents:[],hits:null,eggNext:null};
  for(const k of ['at','chapter','zone','money','bp','shards','underBest','tower','battles','fruit','berryEnd','wild'])out[k]=pos(raw[k]);
  if([14,15,16,17,18,19,20,21].includes(raw.extractVersion))out.extractVersion=raw.extractVersion;
  out.routeSeconds=Number.isFinite(raw.routeSeconds)&&raw.routeSeconds>0&&raw.routeSeconds<3600?raw.routeSeconds:null;
  out.dex=ids(raw.dex);out.spark=ids(raw.spark);
  for(const m of raw.mons)if(Array.isArray(m)&&pos(m[0]))out.mons.push([m[0],pos(m[1]),pos(m[2])||0,+!!m[3],Number.isInteger(m[4])&&m[4]>=-3&&m[4]<=6?m[4]:0]);
  out.mines=validMines(raw.mines,out.mons.length===raw.mons.length?out.mons:null);
  out.daily=validDaily(raw.daily);
  out.elite=validElite(raw.elite);
  out.hunts=validHunts(raw.hunts);
  if([19,20,21].includes(raw.extractVersion)&&typeof validPusher==='function')out.pusher=validPusher(raw.pusher);
  if([18,19,20,21].includes(raw.extractVersion)&&out.mons.length===raw.mons.length&&typeof validExchange==='function')out.trade=validExchange(raw.trade,out.mons);
  if([17,18,19,20,21].includes(raw.extractVersion)&&typeof validSlots==='function')out.slots=validSlots(raw.slots);
  out.training=out.mons.length===raw.mons.length?validTraining(raw.training,out.mons):null;
  out.extra=[pos(raw.extra?.[0]),pos(raw.extra?.[1])];
  if(list(raw.hits).length===3)out.hits=raw.hits.map(h=>ids(h).slice(0,5));
  out.eggNext=null;
  for(const a of list(raw.eggs))if(pos(a?.[0]))out.eggs.push([a[0],typeof a[1]==='boolean'?a[1]:null,!!a[2]]);
  for(const a of list(raw.parents))if(pos(a?.[0]))out.parents.push([a[0],+!!a[1]]);
  // Old summaries do not distinguish helpers from breeding slots. Never turn them into feeding instructions.
  out.eggPlan=[20,21].includes(out.extractVersion)?validEggPlan(raw.eggPlan,out.parents):null;
  if([20,21].includes(out.extractVersion)&&typeof validNursery==='function'){
    out.nursery=validNursery(raw.nursery,out.parents,out.eggs,out.eggPlan);
    const helper=new Set(out.nursery?.supports.map(x=>x.slot));
    if(!out.nursery||out.eggPlan?.rows.some(row=>helper.has(row[0]))||
        out.eggPlan?.spiky?.windows.some(w=>helper.has(w[1])))out.eggPlan=null;
  }
  if(![20,21].includes(out.extractVersion))out.eggs=out.eggs.map(([id,sh,k])=>[id,k?sh:null,k]);
  if(out.eggPlan){
    const p=out.eggPlan;
    const i=p.rows.findIndex((r,index)=>r[2]===2||r[2]===1&&index<p.queued);
    out.eggNext=i<0?p.natural:[i+1,out.parents[p.rows[i][0]][0]];
  }
  if(raw.gems&&typeof raw.gems==='object'){
    out.gems={};
    for(const [k,v] of Object.entries(raw.gems)){
      const [type,grade,extra]=k.split(':');
      if(extra===undefined&&Object.hasOwn(TYPES,type)&&/^(?:[0-4]|common|uncommon|rare|legendary|supreme)$/.test(grade)&&pos(v)!=null)out.gems[k]=v;
    }
  }
  if(raw.mega&&typeof raw.mega==='object'){
    const m=out.mega={};
    for(const name of ['stoneDry','geodes','opened'])m[name]=pos(raw.mega[name]);
    for(const name of ['g','s','n','nd','q','qd','qb','wait','dry','r']){
      m[name]={};
      for(const key of new Set(DB.stones.flatMap(x=>[x.k,x.tag]))){
        const v=raw.mega[name]?.[key];
        if(v==null)continue;
        if(name==='g'||name==='s'){if(Array.isArray(v))m[name][key]=[pos(v[0])||0,pos(v[1])||0];}
        else if(name==='dry')m[name][key]={n:pos(v.n),s:pos(v.s)};
        else if(pos(v)!=null)m[name][key]=v;
      }
    }
  }
  return out;
}
function getDex(s){
  const owned=new Set(s.mons.map(m=>DB.mon[m[0]]?.[1]).filter(n=>n>0&&n<=721));
  const dex=new Set(s.dex.map(id=>DB.mon[id]?.[1]??id)),miss=[],rs=END.map((end,i)=>{
    const start=(END[i-1]||0)+1;
    let num=0;
    for(let id=start;id<=end;id++)if(dex.has(id))num++;else miss.push(id);
    return {num,total:end-start+1,shiny:new Set(s.spark.map(id=>DB.mon[id]?.[1]??id).filter(n=>n>=start&&n<=end)).size};
  });
  return {owned,miss,rs};
}
function stones(s){
  const m=s?.mega;
  const status=(x,col)=>{
    const counts=m?.[col]?.[x.k]||[0,0];
    if(counts[0])return '库存 '+counts[0];
    if(counts[1])return '已用';
    if(s?.mons.some(row=>row[0]===x.mid&&row[3]===+(col==='s')))return '已进化';
    return m?'缺':'—';
  };
  const all=DB.stones.map(x=>{
    const a=status(x,'g'),b=status(x,'s'),has=z=>z!=='缺'&&z!=='—';
    return {...x,a,b,A:has(a),B:has(b),tip:'',rateNow:null};
  });
  if(!m)return all;
  for(const x of all){
    const {k,tag,type,A,B}=x;
    let best=0;
    function chance(d,unit,base=x.rate,boost=x.threshold,step=x.step,cap=x.limit){
      if(d==null||!boost||!step||!cap)return '计数未知';
      const rate=Math.min(1,base+Math.max(0,d+2-boost)*step);
      best=Math.max(best,rate);
      return '连空 '+d+' · 下次 '+(Math.round(rate*10000)/100)+'% · 最多再 '+Math.max(1,cap-d)+unit;
    }
    if(A&&B){x.tip='已集齐';continue;}
    if(type==='wild'){
      const own=all.some(y=>y.tag===tag&&(y.A||y.B));
      x.tip=chance(m.nd[tag]??(own?0:m.n[tag]??0),' 次击败')+(tag==='charizardite'?' · X/Y 共用':'');
    }
    if(type==='spot'){
      const need=m.qb[k]!=null&&s.battles!=null?Math.max(0,15-s.battles+m.qb[k]):0;
      x.tip=m.wait[k]!=null?('待领取 · '+(m.wait[k]?'异色':'普通')):chance(m.qd[k]??(A||B?0:m.q[k]??0),' 次判定')+(need?' · 至少再战 '+need+' 次':'');
    }
    if(type==='geode'){
      const own=all.some(y=>y.type===type&&(y.A||y.B));
      x.tip=chance(m.stoneDry??(own?0:m.opened??0),' 个至尊晶洞')+' · 三种共用';
    }
    if(type==='chapter_raid'){
      if(k==='lucarionite'){x.tip=B?'普通石看剧情':'异色团战胜利必得';continue;}
      const win=m.r[k]??0;
      const lines=[];
      if(!A)lines.push('普 '+chance(m.dry[k]?.n??win,' 胜',.03,30,.005,223));
      if(!B)lines.push('闪 '+chance(m.dry[k]?.s??Math.floor(win/10),' 胜',.03,10,.01,106));
      x.tip=lines.join(' / ')+(!m.dry[k]&&win?'（旧计数估算）':'');
    }
    if(k==='metagrossite'&&s.tower!=null)x.tip='对战塔最高 '+s.tower+' 层';
    x.rateNow=best||null;
  }
  return all;
}
function forecast(s,previous,manual,choice='auto'){
  if(!s||s.special||!s.hits||s.wild==null||region(s.chapter)<0)return null;
  const r=region(s.chapter),p=getDex(s).rs[r];
  const first=(END[r-1]||0)+1;
  const primary=new Set(s.dex.filter(id=>id>=first&&id<=END[r]));
  const full=choice==='auto'?primary.size===p.total:choice==='yes';
  const [natural,berry]=s.hits.slice(+full,+full+2);
  let speed=null,how='缺少速度';
  const dt=s.at-previous?.at,dn=s.wild-previous?.wild;
  if(Number.isFinite(manual)&&manual>0&&manual<=200){speed=manual;how='手动速度'}
  else if(previous?.chapter===s.chapter&&!previous.special&&previous.wild!=null&&dt>=30000&&dt<=1800000&&dn>=2&&dn*60000/dt<100){speed=dn*60000/dt;how='两次读取实测'}
  else if(s.routeSeconds>0){speed=60/s.routeSeconds;how='按路线估算'}
  const eta=n=>speed&&n?Math.round(s.at+60000*n/speed):null;
  const nt=natural[0],bt=berry[0],until=s.berryEnd>s.at?s.berryEnd:null,live=until&&eta(bt)&&eta(bt)<=until?bt:nt;
  return {full,natural,berry,nt,bt,extra:s.extra?.[+full],eta,how,speed,until,live,region:REG[r]};
}
const tagMon=([id,lv,rank,sh])=>(sh?'★':'')+cn(id)+' Lv.'+(lv??'?')+' '+rank+'阶';
const team=s=>s.mons.filter(x=>x[4]>0).sort((a,b)=>a[4]-b[4]);
const gemText=([k,v])=>{const [t,rar]=k.split(':');const index=Number.isInteger(+rar)?+rar:['common','uncommon','rare','legendary','supreme'].indexOf(rar);return TYPES[t]+'·'+GRADES[index]+' ×'+v;};
function report(s,previous,manual=0,choice='auto',now=Date.now()){
  const ss=stones(s),f=forecast(s,previous,manual,choice),d=getDex(s);
  const show=n=>n?n+' 次'+(f.eta(n)?'（约 '+stamp(f.eta(n))+'）':''):'无结果';
  const gems=Object.entries(s.gems||{}).filter(x=>x[1]).map(gemText);
  const owned=col=>ss.filter(x=>x[col]).map(x=>x.name).join('、')||(s.mega?'无':'未知');
  const list=['PokeCatch · 北京时间 '+stamp(s.at)+' 读取 · '+route(s.chapter)+(s.special?'（特殊场景）':''),
   '已登记物种（同编号合并） '+(721-d.miss.length)+'/721 · 持有 '+d.owned.size+' 种 · 地下 '+nfmt(s.underBest)+' · 塔 '+nfmt(s.tower)+' · 金币 '+nfmt(s.money)+' · 碎片 '+nfmt(s.shards)+(s.bp==null?'':' · 对战点数 '+nfmt(s.bp)),
   '队伍 '+(team(s).map(tagMon).join(' / ')||'未读到'),
   '普通石 '+owned('A'),'异色石 '+owned('B'),
   '野生计数 '+nfmt(s.wild)+(f?' · 自然闪 '+show(f.nt)+' · 星桃果覆盖 '+show(f.bt)+' · '+f.how+'（社区模型，当前版本未核验）':' · 暂无法估算'),
   '培育屋 '+(s.parents.filter((_,i)=>!s.nursery?.supports.some(h=>h.slot===i)).map(([id,sh])=>(sh?'★':'')+cn(id)).join('、')||'—')+' · '+(s.eggNext?'按模型第 '+s.eggNext[0]+' 颗新蛋可能异色':'暂无推算'),
   ...spikyLines(s),...eggLines(s),...huntLines(s,previous),
   ...(typeof pusherLines==='function'?pusherLines(s):[]),
   ...(typeof slotLines==='function'?slotLines(s,previous):[]),
   '宝石 '+(gems.join('、')||'—'),
   '近期时段 '+schedule(now).filter(e=>{let x=ss.find(y=>y.k===e.key);return !x||!(x.A&&x.B)}).slice(0,6).map(e=>stamp(e.time)+' '+e.route+' '+e.name).join(' / ')];
  list.push(...dailyLines(s.daily),...eliteLines(s.elite),...rankNotes(s),...trainingLines(s),...mineLines(s.mines));
  const diff=changes(previous,s);if(diff)list.push(diff);
  return list.join('\n');
}
function changes(before,after){
  if(!before||!after||before.at>=after.at)return '';
  const result=[],limit=arr=>arr.slice(0,10).join('、')+(arr.length>10?' 等 '+arr.length+' 项':'');
  const newer=(a,b)=>{const set=new Set(a);return [...new Set(b)].filter(n=>!set.has(n)).map(cn)};
  const base=ids=>ids.map(id=>DB.mon[id]?.[1]??id);
  const dex=newer(base(before.dex),base(after.dex)),shiny=newer(base(before.spark),base(after.spark));
  if(dex.length)result.push('新登记 '+limit(dex));
  if(shiny.length)result.push('异色新登记 '+limit(shiny));
  if(before.mega&&after.mega){
    const old=stones(before),now=stones(after),added=[];
    now.forEach((x,i)=>{if(!old[i].A&&x.A)added.push(x.name+'普通石');if(!old[i].B&&x.B)added.push(x.name+'异色石')});
    if(added.length)result.push('新增 '+limit(added));
  }
  if(after.wild!=null&&before.wild!=null&&after.wild>=before.wild)result.push('野生遭遇 +'+nfmt(after.wild-before.wild));
  if(before.money!=null&&after.money!=null&&before.money!==after.money)result.push('金币 '+(after.money>before.money?'+':'')+nfmt(after.money-before.money));
  return '与 '+stamp(before.at)+' 比较　'+(result.join('　·　')||'暂未发现新登记或新石头');
}
// Fixed chance conditional on a qualifying victory. This isn't a game counter.
function catchPlan(ratePct,n,perHour=0){
  const p=ratePct/100;
  if(!(p>0&&p<=1)||!Number.isSafeInteger(n)||n<1||n>1000000||!Number.isFinite(perHour)||perHour<0||1/p>1e12)return null;
  const q=Math.log1p(-p);
  return {mean:1/p,probability:-Math.expm1(n*q),targets:[50,90,95].map(t=>{
    const w=p===1?1:Math.max(1,Math.ceil(Math.log1p(-t/100)/q-1e-12));
    return [t,w,perHour>0?w/perHour:null];
  })};
}
