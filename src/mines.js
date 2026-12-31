// Project the game's public expedition records and the visible loan picker.
// Local identifiers are only used for joins and never copied to the output.
function readMines(s,time,roster,doc,rosterIndex){
  const hasMine=s.under&&typeof s.under==='object'&&!Array.isArray(s.under);
  const u=hasMine?s.under:{}, list=x=>Array.isArray(x)?x:[], num=x=>Number.isSafeInteger(x)&&x>=0?x:null;
  const themes=['flooded','volcanic','crystal','dark','ancient','galleries',
    'lush','industrial','frozen','ossuary','hideout','meteor'];
  const theme=x=>themes.includes(x)?x:null;
  // The current record and the depth that unlocks starting floors can differ.
  const depths=[u.top,u.best??u.record].map(num).filter(n=>n!=null&&n<=1000);
  const deepest=depths.length?Math.max(...depths):null;
  const unlocked=num(s.adv?.unlocked),badges=s.adv?.badges;
  let progressDex=unlocked!=null||Array.isArray(badges)?151:null;
  for(const [key,end] of Object.entries({kanto:151,johto:251,hoenn:386,sinnoh:493,unova:649,kalos:721})){
    const [chapter,badge]=PC_ELITE_LEAGUES[key];
    if(unlocked>chapter||list(badges).includes(badge))progressDex=end;
  }
  // v0.6.401 stores up to four teams per theme. Drop timestamps and all raw identifiers.
  const records={};
  for(const key of themes){
    const log=u.log?.[key],runs=num(log?.n);
    if(!runs)continue;
    for(const entry of list(log.t).slice(0,4)){
      if(!Array.isArray(entry))continue;
      const [best,from,,members]=entry;
      if(!num(best)||best>1000||![1,25,50,75,100,150].includes(from)||best<=(records[key]?.best||0))continue;
      if(!Array.isArray(members)||members.length!==3||
        !members.every(m=>Array.isArray(m)&&num(m[1])&&m[1]<=999999&&[0,1].includes(m[2])))continue;
      const team=members.map(([uid,id,shiny])=>[id,shiny,+String(uid).startsWith('f:')]);
      records[key]={runs,best,from,team};
    }
  }
  const fmt=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'});
  const day=fmt.format(time);
  let lo=time,hi=time+26*3600000;
  while(hi-lo>1){const mid=Math.floor((lo+hi)/2);if(fmt.format(mid)===day)lo=mid;else hi=mid;}
  const different=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&d<day;
  const reset=different(u.day),sent=reset?0:num(u.sent);
  const jobs=list(u.slots).filter(x=>x&&typeof x==='object').slice(0,4);
  const bays=Math.min(4,Math.max(1+(num(u.extra)??0),jobs.length,...jobs.map(x=>(num(x.bay)??0)+1),
    ...Object.keys(u.next||{}).filter(k=>/^[0-3]$/.test(k)).map(k=>+k+1)));
  // One base bay, then three optional bays. Only the first two increase the daily cap.
  const limit=8+Math.min(2,bays-1),remaining=sent==null?null:Math.max(0,limit-sent);
  const active=new Set(),spent=new Set(),used=[],usedIndices=[],slots=[];
  const identity=r=>Array.isArray(r)?{uid:r[0],id:r[1],level:r[2],...r[7]}:r;
  const row=o=>[o.id,num(o.level),num(o.rank)??0,+(o.shiny===true||o.shiny===1)];
  // The new helper flag belongs to a pension row. Its Pokémon is still in row.mon.
  const pool=[...roster,...list(s.pension?.mons).map(x=>x?.mon),...list(s.link?.stash?.mons)];
  const byUid=new Map(pool.map(identity).filter(x=>x&&x.uid!=null).map(x=>[String(x.uid),x]));
  if(!reset)for(const [uid,flag] of Object.entries(u.used||{}))if(flag)spent.add(uid);
  for(let i=0;i<bays;i++){
    const job=jobs.find((x,j)=>(num(x.bay)??j)===i),next=theme(u.next?.[i]);
    const recalled=num(job?.recalled),end=recalled??num(job?.end),team=[];
    if(job){
      for(const id of list(job.team))active.add(String(id));
      for(const raw of (list(job.mons).length?job.mons:list(job.team).map(uid=>byUid.get(String(uid)))).slice(0,3)){
        const o=identity(raw);if(!num(o?.id))continue;
        if(o.uid!=null){
          const uid=String(o.uid);
          active.add(uid);
          if(!byUid.has(uid))byUid.set(uid,o);
        }
        team.push(row(o));
      }
    }
    slots.push({index:i+1,theme:job?theme(job.theme):next,next:job?next:null,
      status:!job?'idle':end!=null&&end<=time?'ready':'active',end,team});
  }
  for(const [uid,o] of byUid){
    if(o.lent||uid.startsWith('f:')||!num(o.id)||!spent.has(uid)&&!active.has(uid))continue;
    used.push(row(o));
    if(rosterIndex?.has(uid))usedIndices.push(rosterIndex.get(uid));
  }
  // A legendary picker may be visible before the first expedition is saved.
  const result={remaining,limit:hasMine?limit:null,resetAt:hi,slots:hasMine?slots:[],used,friends:null,partial:false,records,deepest,progressDex,
    usedIndices:usedIndices.length===used.length?usedIndices:null};
  // The underground and legendary team pickers share the same lend tab.
  // Offers only show a subset of stats. The game saves a keyed copy when a
  // loan is placed in a team. Names and portrait text are not reliable joins.
  const picker=doc?.querySelector?.('#evt-pick.open');
  const root=picker?.querySelector?.('#evt-lend');
  const hidden=e=>!e||e.hidden||e.closest?.('[hidden],[aria-hidden="true"]')||
    e.style?.display==='none'||e.style?.visibility==='hidden';
  const opened=!hidden(picker)&&!hidden(root)&&!!picker.querySelector('#evt-seg [data-tab="lend"].on');
  const keyOK=k=>typeof k==='string'&&/^f:[^:\s]+:[^:\s]+$/.test(k);
  const copies=s.fl?.copies;
  const selected=new Set([...list(s.road),...Object.values(s.eventTeams||{}).flatMap(list)].filter(keyOK));
  if(!opened&&(!selected.size||!copies))return hasMine?result:null;
  const cells=opened?Array.from(root.querySelectorAll('.evt-lend-grid .pc-cell[data-uid]')).filter(c=>!hidden(c)):[];
  const slotsShown=opened?Array.from(picker.querySelectorAll('#evt-team .slot.lent[data-uid]')).filter(c=>!hidden(c)):[];
  if(opened&&!cells.length&&!slotsShown.length&&(!root.querySelector('.pg-empty')||
    /登录|登入|sign in|connecte-toi/i.test(root.textContent)))return hasMine?result:null;
  const normal=t=>String(t||'').normalize('NFKC').replace(/[\s·・•.。'’★☆﹣-]/g,'').toLowerCase();
  const names=new Map(Object.entries(PC_LABELS).map(([i,x])=>[normal(x),Number(i)]).filter(([k])=>k));
  const friends=[],numbers=new Map(),keys=new Set(),fl=different(s.fl?.day)?{}:s.fl?.used||{};
  const loanDay=s.fl?.day===day||different(s.fl?.day),loans=new Map();
  const lender=uid=>uid.slice(2,uid.lastIndexOf(':'));
  // Three daily uses per lender, including offers no longer visible. An
  // expedition is already counted in fl.used. Do not deduct it a second time.
  if(loanDay)for(const key of Object.keys(fl)){
    if(!keyOK(key))continue;
    const owner=lender(key);
    loans.set(owner,(loans.get(owner)||0)+1);
  }
  const group=key=>{if(!numbers.has(key))numbers.set(key,numbers.size+1);return numbers.get(key);};
  function append(uid,cell=null,inTeam=false){
    if(!keyOK(uid)||keys.has(uid))return;
    if(friends.length>=2000){result.partial=true;return}
    const raw=copies&&Object.hasOwn(copies,uid)?copies[uid]:null;
    const copy=raw&&(!raw.uid||raw.uid===uid)&&num(raw.id)&&PC_LABELS[raw.id]?raw:null;
    if(!cell&&!copy)return;
    const title=inTeam?'':(cell?.title||'').split(/\s+·\s+/)[0];
    const label=title.match(/^(.+?)\s*(?:Lv\.?|Nv\.?|等级|等級|レベル|L[vV])\s*(\d{1,3})\s*$/iu);
    // Skip badges, stars and trainer portraits even if they precede the sprite.
    const image=cell&&Array.from(cell.querySelectorAll('img, [data-id]')).filter(x=>!x.closest('.evt-lend-face'))
      .map(x=>x.getAttribute('src')?.match(/(?:^|\/)(?:sprites|pokemon|mons|art)\/(?:shiny\/)?(?:shiny-)?(\d{1,6})(?:-shiny)?\.(?:webp|png|gif)(?:$|[?#])/i))
      .find(x=>x&&PC_LABELS[+x[1]]);
    const id=image?+image[1]:names.get(normal(label?.[1]||cell?.querySelector('.name')?.textContent))||copy?.id;
    if(!id){result.partial=true;return}
    const rn=cell?.querySelector('.rk-n')?.textContent.trim().normalize('NFKC')||'';
    const numeral=['','I','II','III','IV','V'].indexOf(rn);
    const savedRank=copy?.rank??0;
    const rank=rn?(numeral>=0?numeral:/^[0-5]$/.test(rn)?+rn:null):
      (!cell||inTeam)?num(savedRank)!=null&&savedRank<=5?savedRank:null:0;
    const shown=label?.[2]||cell?.querySelector('.lvl:not(.evt-cd),.lv')?.textContent.match(/\d{1,3}/)?.[0];
    const level=shown?Number(shown):num(copy?.level);
    const shiny=!!cell?.querySelector('.shiny-ico,.shiny-mk,.mon-sh,[data-shiny="1"]')||!!image&&/shiny/i.test(image[0])||
      (!cell||inTeam&&!image)&&(copy?.shiny===true||copy?.shiny===1);
    const consistent=copy&&copy.id===id&&copy.level===level&&(copy.rank??0)===rank&&
      (copy.shiny===true||copy.shiny===1)===shiny;
    // Keep a real zero separate from unknown. Friendship bonuses never
    // substitute for the lender's regional shiny bonus or taste values.
    const sb=consistent&&shiny&&num(copy.sb)!=null&&copy.sb<=20?copy.sb:null;
    const taste=consistent&&copy.taste?cleanTraining({down:copy.taste.h,up:copy.taste.up}):null;
    const head=cell?.closest('.evt-lend-grid')?.previousElementSibling;
    const bonus=head?.querySelector('em')?.textContent?.match(/(\d+)\s*%/);
    const hearts=Number(head?.querySelector('.fg-hb span')?.textContent??NaN);
    const owner=lender(uid),left=loanDay?Math.max(0,3-(loans.get(owner)||0)):null;
    const state=active.has(uid)?'busy':spent.has(uid)||fl[uid]||left===0?'used':
      !cell?'unknown':cell.classList.contains('evt-lock')?
      (/今天已借|今日已借|已派出|emprunté|borrowed today/i.test(cell.title)?'used':'locked'):'ready';
    keys.add(uid);
    friends.push({no:group(owner),left,id,level:level>=1&&level<=100?level:null,rank,shiny:+shiny,
      bonus:bonus&&+bonus[1]<=100?+bonus[1]:[0,3,6,10,15][hearts]??null,state,sb,
      taste:taste?.down?{h:taste.down,up:taste.up}:null});
  }
  for(const cell of cells)append(cell.dataset.uid,cell);
  // A chosen Pokémon disappears from the offer grid but remains in a slot.
  // In a closed picker only saved selections are observable. Never infer
  // availability from the mere presence of yesterday's cached team.
  for(const cell of slotsShown)append(cell.dataset.uid,cell,true);
  if(!opened){
    for(const uid of selected)append(uid);
    if(!friends.length)return hasMine?result:null;
    result.partial=true;
  }else{
    const total=Number(picker.querySelector('#evt-seg [data-tab="lend"] em')?.textContent??NaN);
    result.partial ||= !!picker.querySelector('#evt-search')?.value?.trim()||
      (Number.isFinite(total)&&friends.filter(m=>m.state==='ready').length<total)||
      !!picker.querySelector('#evt-team .slot.lent:not([data-uid])')||
      [...selected].some(id=>!keys.has(id)&&active.has(id));
  }
  result.friends=friends;
  return result;
}
