// PokeCatch 0.6.354. A normal prize is fixed when it enters the table.
// The path, coin rain, and whether an item reaches a paying bin are separate.
const PC_PUSH_STONES='fire-stone water-stone thunder-stone leaf-stone moon-stone sun-stone shiny-stone dusk-stone dawn-stone ice-stone'.split(' ');
const PC_PUSH_EVO='kings-rock metal-coat dragon-scale prism-scale deep-sea-tooth deep-sea-scale'.split(' ');
const PC_PUSH_TYPES='normal fire water grass electric ice fighting poison ground flying psychic bug rock ghost dragon dark steel fairy'.split(' ');
const PC_PUSH_LOOKAHEAD=200;

function readPusher(s,out,roll=null){
  const record=x=>x&&typeof x==='object'&&!Array.isArray(x);
  const nat=x=>Number.isSafeInteger(x)&&x>=0;
  const casino=s?.casino,p=casino?.push,tb=p?.tb;
  out.pusher=null;
  if(!record(s)||[casino,p,tb].some(x=>x!=null&&!record(x)))return null;
  // Each table packs its own gauge. Lifetime/session stats may be out of sync.
  const k=p?.k??0,gauge=tb?.gg??0,megaCount=p?.mc??0;
  if(!nat(k)||k>Number.MAX_SAFE_INTEGER-PC_PUSH_LOOKAHEAD||!nat(gauge)||gauge>=50||!nat(megaCount)||megaCount>=3300)return null;
  const unpack=(items,air)=>{
    if(items==null)return [];
    if(!Array.isArray(items)||items.length>(air?256:2048))return null;
    const rows=[];
    for(const a of items){
      if(!Array.isArray(a)||a.length<(air?2:3)||a.length>(air?3:4)||!nat(a[0])||!nat(a[1]))return null;
      const [x,y,tag=0,z=0]=a;
      let item='c',g=null;
      if(tag!==0){
        if(typeof tag!=='string'||tag.length>32||!tag.startsWith('it:'))return null;
        const parts=tag.split(':');
        if(parts.length>3)return null;
        item=parts[1];g=parts[2]??null;
        // One of the initial prizes may have an attribute without a tier.
        if(item==='gem'&&PC_PUSH_TYPES.includes(g))g+='.0';
      }
      rows.push([x/10,y/10,item,g,z]);
    }
    return rows;
  };
  const held=key=>{
    const pool=s.mega?.[key],pair=pool?.alakazite;
    if(pool!=null&&!record(pool))return null;
    if(pair==null)return false;
    if(!Array.isArray(pair)||!nat(pair[0]??0)||!nat(pair[1]??0))return null;
    return pair[0]>0||pair[1]>0; // ready or consumed
  };
  const regular=held('g'),shiny=held('s');
  const megaState=!record(s.mega)||regular==null||shiny==null?null:regular?(shiny?'both':'normal'):(shiny?'shiny':'none');
  const coins=record(s.items)?s.items.coin??0:null;
  const result={gauge,k,megaCount,megaState,coins:nat(coins)?coins:null,next:[],
    board:unpack(tb?.c,false),air:unpack(tb?.a,true),tableTime:tb?.t??null};
  const unlocked=s.adv?.unlocked,travel=s.travel?.to??[];
  if(typeof roll==='function'&&nat(unlocked)&&Array.isArray(travel)&&Array.isArray(out.mons)){
    // Only already-open regions count, regardless of the map being farmed.
    const stones=PC_PUSH_STONES.slice(0,5);
    if(unlocked>=14&&travel.includes('johto'))stones.push(PC_PUSH_STONES[5]);
    if(unlocked>=48&&travel.includes('sinnoh'))stones.push(...PC_PUSH_STONES.slice(6));
    // All other types/tiers in this build have eligible species in the dex.
    const poison=out.mons.some(m=>m?.[0]===49307&&m[4]!==-3);
    const fallback=PC_PUSH_TYPES.filter(t=>t!=='poison');
    for(let i=k;i<k+PC_PUSH_LOOKAHEAD;i++){
      const draw=lane=>{
        const v=roll('pushsky',i,lane);
        if(!Number.isFinite(v)||v<0||v>=1)throw Error('抽取值无效');
        return v;
      };
      const pick=(list,lane)=>list[Math.floor(draw(lane)*list.length)];
      try{
        const r=draw(0)-.55;
        if(r>=0){
          result.next.push([pick(r<.30?stones:PC_PUSH_EVO,3),null]);
          continue;
        }
        const t=draw(1)-.6,tier=t<0?0:t<.28?1:t-.28<.1?2:3;
        let type=pick(PC_PUSH_TYPES,2);
        if(type==='poison'&&tier===3&&!poison)type=pick(fallback,4);
        result.next.push(['gem',type+'.'+tier]);
      }catch{
        result.next=[];
        break;
      }
    }
  }
  return out.pusher=validPusher(result);
}

// Rebuild tuples on import. No arbitrary item IDs, extra fields or unbounded lists.
function validPusher(raw){
  const nat=(n,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
  const {gauge,k,megaCount,megaState,coins,tableTime}=raw;
  if(!nat(gauge,49)||!nat(k,Number.MAX_SAFE_INTEGER-PC_PUSH_LOOKAHEAD)||!nat(megaCount,3299)||
    ![null,'both','normal','shiny','none'].includes(megaState)||coins!==null&&!nat(coins)||
    tableTime!==null&&!(Number.isFinite(tableTime)&&tableTime>=0&&tableTime<=Number.MAX_SAFE_INTEGER))return null;
  const prize=(item,g)=>{
    if(item!=='gem')return g===null&&(PC_PUSH_STONES.includes(item)||PC_PUSH_EVO.includes(item));
    return typeof g==='string'&&g.length<=10&&PC_PUSH_TYPES.includes(g.slice(0,-2))&&/^\.[0-3]$/.test(g.slice(-2));
  };
  if(!Array.isArray(raw.next)||![0,PC_PUSH_LOOKAHEAD].includes(raw.next.length))return null;
  const next=[];
  for(const row of raw.next){
    if(!Array.isArray(row)||row.length!==2||!prize(row[0],row[1]))return null;
    next.push([row[0],row[1]]);
  }
  const clean=(rows,air)=>{
    if(!Array.isArray(rows)||rows.length>(air?256:2048))return null;
    const list=[];
    for(const row of rows){
      if(!Array.isArray(row)||row.length!==5)return null;
      const [x,y,item,g,z]=row;
      if(!Number.isFinite(x)||!Number.isFinite(y)||!nat(x*10,2720)||!nat(y*10,2540)||!nat(z,air?0:3))return null;
      if(item==='c'?g!==null:item==='mega'?g!=='alakazite':!prize(item,g))return null;
      list.push([x,y,item,g,z]);
    }
    return list;
  };
  const board=clean(raw.board,false),air=clean(raw.air,true);
  return board&&air?{gauge,k,megaCount,megaState,coins,next,board,air,tableTime}:null;
}
