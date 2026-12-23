// Project the game's public expedition records and the visible loan picker.
// Local identifiers are only used for joins and never copied to the output.
function readMines(s,time,roster,doc){
  const u=s.under, list=x=>Array.isArray(x)?x:[], num=x=>Number.isSafeInteger(x)&&x>=0?x:null;
  if(!u||typeof u!=='object')return null;
  const theme=x=>['flooded','volcanic','crystal','dark','ancient','galleries'].includes(x)?x:null;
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
  const active=new Set(),spent=new Set(),used=[],slots=[],seen=new Set();
  const identity=r=>Array.isArray(r)?{uid:r[0],id:r[1],level:r[2],...r[7]}:r;
  const row=o=>[o.id,num(o.level),num(o.rank)??0,+(o.shiny===true||o.shiny===1)];
  const pool=[...roster,...list(s.pension?.mons).map(x=>x?.mon),...list(s.link?.stash?.mons)];
  const byUid=new Map(pool.map(identity).filter(x=>x&&x.uid!=null).map(x=>[x.uid,x]));
  if(!reset)for(const [uid,flag] of Object.entries(u.used||{}))if(flag)spent.add(uid);
  for(let i=0;i<bays;i++){
    const job=jobs.find((x,j)=>(num(x.bay)??j)===i),next=theme(u.next?.[i]);
    const end=num(job?.end),team=[];
    if(job){
      for(const id of list(job.team))active.add(id);
      for(const raw of (list(job.mons).length?job.mons:list(job.team).map(uid=>byUid.get(uid))).slice(0,3)){
        const o=identity(raw);if(!num(o?.id))continue;
        if(o.uid!=null){active.add(o.uid);byUid.set(o.uid,o);}
        team.push(row(o));
      }
    }
    slots.push({index:i+1,theme:job?theme(job.theme):next,next:job?next:null,
      status:!job?'idle':end!=null&&end<=time?'ready':'active',end,team});
  }
  for(const o of byUid.values()){
    if(o.lent||String(o.uid).startsWith('f:')||!num(o.id)||seen.has(o.uid))continue;
    if(spent.has(String(o.uid))||active.has(o.uid)){used.push(row(o));seen.add(o.uid);}
  }
  const result={remaining,limit,resetAt:hi,slots,used,friends:null,partial:false};
  const picker=doc?.querySelector?.('#evt-pick.open');
  const root=picker?.querySelector?.('#evt-lend');
  if(!root||root.hidden||!picker.querySelector('#evt-seg [data-tab="lend"].on'))return result;
  const normal=t=>String(t||'').normalize('NFKC').replace(/[\s·・•.。'’★☆﹣-]/g,'').toLowerCase();
  const names=new Map(Object.entries(PC_LABELS).map(([i,x])=>[normal(x),Number(i)]).filter(([k])=>k));
  const friends=[],numbers=new Map(),keys=new Set(),fl=different(s.fl?.day)?{}:s.fl?.used||{};
  const selected=list(Object.values(s.eventTeams||{})).flat().filter(id=>typeof id==='string'&&id.startsWith('f:'));
  const cells=root.querySelectorAll('.evt-lend-grid .pc-cell[data-uid]');
  const total=Number(picker.querySelector('#evt-seg [data-tab="lend"] em')?.textContent??NaN);
  if(!cells.length&&!root.querySelector('.pg-empty'))return result;
  if(!cells.length&&/登录|登入|sign in|connecte-toi/i.test(root.textContent))return result;
  const group=key=>{if(!numbers.has(key))numbers.set(key,numbers.size+1);return numbers.get(key);};
  for(const cell of cells){
    const uid=cell.dataset.uid||'';
    if(!uid.startsWith('f:')||keys.has(uid))continue;
    keys.add(uid);
    const title=(cell.title||'').split(/\s+·\s+/)[0];
    const label=title.match(/^(.+?)\s*(?:Lv\.?|Nv\.?|等级|等級|レベル|L[vV])\s*(\d{1,3})\s*$/iu);
    const img=Array.from(cell.querySelectorAll('img, [data-id]')).find(x=>!x.closest('.evt-lend-face'));
    const sprite=img?.getAttribute('src')?.match(/\/(?:sprites|pokemon|mons|art)\/(?:shiny\/)?(?:shiny-)?(\d{1,6})(?:-shiny)?\.(?:webp|png|gif)(?:$|\?)/i);
    let id=names.get(normal(label?.[1]));
    if(!id&&sprite&&PC_LABELS[+sprite[1]])id=+sprite[1];
    if(!id){result.partial=true;continue;}
    const head=cell.closest('.evt-lend-grid')?.previousElementSibling;
    const bonus=head?.querySelector('em')?.textContent?.match(/(\d+)\s*%/);
    const hearts=Number(head?.querySelector('.fg-hb span')?.textContent??NaN);
    const rn=cell.querySelector('.rk-n')?.textContent.trim().normalize('NFKC')||'';
    const rank=['','I','II','III','IV','V'].indexOf(rn);
    const level=Number(label?.[2]||cell.querySelector('.lvl:not(.evt-cd)')?.textContent.match(/\d{1,3}/)?.[0]);
    const state=active.has(uid)?'busy':spent.has(uid)||fl[uid]?'used':cell.classList.contains('evt-lock')?
      (/今天已借|今日已借|已派出|emprunté|borrowed today/i.test(cell.title)?'used':'locked'):'ready';
    const shiny=!!cell.querySelector('.shiny-ico,.shiny-mk,.mon-sh,[data-shiny="1"]')||/shiny/i.test(img?.getAttribute('src')||'');
    friends.push({no:group(uid.slice(2,uid.lastIndexOf(':'))),id,level:level>=1&&level<=100?level:null,
      rank:rank>=0?rank:/^[0-5]$/.test(rn)?+rn:null,shiny:+shiny,
      bonus:bonus?+bonus[1]:[0,3,6,10,15][hearts]??null,state});
  }
  result.partial ||= !!picker.querySelector('#evt-search')?.value?.trim()||
    (Number.isFinite(total)&&friends.filter(m=>m.state==='ready').length<total)||
    !!picker.querySelector('#evt-team .slot.lent')||selected.some(id=>!keys.has(id)&&active.has(id));
  result.friends=friends;
  return result;
}
