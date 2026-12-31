// Read only the game's recorded throws. Zone loop numbers include defeats and
// cannot substitute for throws. The game keeps its own separate counter per form.
function readHunts(s,time=Date.now()){
  if(!s?.adv)return null;
  const adv=s.adv, stats=s.stats, list=v=>Array.isArray(v)?v:[];
  const count=v=>Number.isSafeInteger(v)&&v>=0?v:null;
  const stamp=v=>count(v)>0&&v<=8500000000000000?v:null;
  const flag=v=>v===true||v===1;
  const forms=[386,38601,38602,38603],roam=[243,244,245,380,381,481,641,642];
  const mega=Object.keys(PC_ELITE_MEGA).map(Number);
  const ids=new Set([...Object.keys(PC_ELITE_TYPES).map(Number),...mega,...forms,64901,64902,64903,64904,493]);
  const primary=id=>mega.includes(id)?'mega':roam.includes(id)?'roam':id===493?'world':'normal';
  const roster=new Map(),owned=new Map(),plates=new Set();
  function mon(m,inBox=false,inStash=false){
    if(!m)return;
    const [uid,id,level,info]=Array.isArray(m)?[m[0],m[1],m[2],m[7]]:[m.uid,m.id,m.level,m];
    if(!count(id)||id>999999||info?.lent||String(uid).startsWith('f:'))return;
    const shiny=flag(info?.shiny),rank=info?.rank??0;
    // Only the species, level, rank and colour leave this function. Never
    // substitute the adventure party when a challenge has a different lineup.
    if(inBox&&uid!=null&&count(level)>0&&level<=100&&count(rank)!=null&&rank<=5)
      roster.set(uid,[id,level,rank,+shiny]);
    if(!shiny&&!inStash&&(id===493||id>=49301&&id<=49317))plates.add(id);
    if(!ids.has(id))return;
    const key=(shiny?'shiny':primary(id))+':'+id;
    // After a successful ordinary capture the game moves legTries to the
    // caught individual. An older save may lack that historical count.
    const tries=count(info?.tries);
    if(!owned.has(key)||tries>0)owned.set(key,tries||null);
  }
  for(const m of list(s.fmt===2?s.mz?.m:s.mons))mon(m,true);
  for(const x of list(s.pension?.mons))mon(x?.mon);
  for(const pos of list(s.under?.slots))for(const m of list(pos?.mons))mon(m);
  for(const m of list(s.link?.stash?.mons))mon(m,false,true);
  const lineup=()=>{
    const road=list(s.road);
    return road.length>0&&road.length<=6&&new Set(road).size===road.length&&road.every(uid=>roster.has(uid))
      ?road.map(uid=>roster.get(uid)):null;
  };
  let active=null;
  const z=adv.zone,zoneId=typeof z==='object'?z?.id:z;
  if(ids.has(zoneId)&&!z?.mch){
    const foe=z.foe??zoneId;
    if(foe===zoneId||zoneId===386&&forms.includes(foe)){
      const tier=count(z.elite)>0&&z.elite<=5?z.elite:0;
      const kind=z.riddle?'riddle':z.chroma===1||z.chroma===2||z.chroma===true?'shiny':
        flag(z.mcap)&&mega.includes(foe)?'mega':tier?'elite':primary(foe);
      active={id:foe,kind,tier,paused:flag(adv.paused),won:flag(z.won),team:lineup()};
    }
  }else if(!z&&adv.battle?.roam&&roam.includes(adv.battle.enemies?.[0]?.id)){
    active={id:adv.battle.enemies[0].id,kind:'roam',tier:0,paused:flag(adv.paused),won:false,team:lineup()};
  }
  // The local fight only knows the last recorded edition. Never project the
  // server state or carry a previous edition's cx/tries into this one.
  const wb=s.wb||{},fight=wb.fight||{},ar=s.elite?.[493]||{};
  const edition=Math.max(...[fight.n,wb.tryEd,wb.ed,wb.s2?.ed,wb.caught,ar.ed].map(x=>count(x)&&x<=100000?x:0))||null;
  const same=!!edition&&edition===fight.n,matched=!!edition&&ar.ed===edition;
  const world=worldRecord({edition,fallAt:same?fight.fallAt:null,second:same&&!!stamp(fight.s2),
    types:same?fight.types:null,tier:matched?(ar.r?.t??ar.t):0,picks:ar.picks,full:plates.size===18});
  if(!world.types.length&&world.second)world.types=world.picks.find(x=>x.ed===edition)?.of.slice()||[];
  const raid=raidRecord({week:s.megaRaid?.pick?.w,boss:s.megaRaid?.pick?.id});
  const rows=[];
  function add(id,kind,tries,caught,recorded){
    const here=active?.id===id&&active.kind===kind;
    const key=kind+':'+id,has=owned.has(key);
    if(!here&&!recorded&&!has&&!caught)return;
    const done=!!(caught||here&&active.won||has&&!here&&!recorded);
    const total=count(tries)??(done?owned.get(key)??null:null);
    rows.push({id,kind,tries:total,caught:done});
  }
  for(const id of ids){
    const kind=primary(id),rec=s.elite?.[forms.includes(id)?386:id];
    if(id===493){
      const caught=!!edition&&wb.caught===edition,used=!edition||wb.tryEd===edition;
      if(caught||used&&count(s.legTries?.[493])!=null||active?.id===493&&active.kind==='world')
        add(493,'world',used?s.legTries?.[493]:null,caught,true);
      const cx=matched&&(ar.cx?.ed==null||ar.cx.ed===edition)?ar.cx:null;
      if(cx||active?.id===493&&active.kind==='shiny')add(493,'shiny',cx?.tries,!!stamp(cx?.caught)||cx?.caught===true,true);
      continue;
    }
    if(kind==='mega'){
      const mc=rec?.mc;
      add(id,kind,mc?.tries,!!stamp(mc?.caught)||mc?.caught===true||rec?.got?.[1]==='capture',!!mc);
    }else{
      const tries=s.legTries?.[id];
      add(id,kind,tries,false,count(tries)!=null);
    }
    // SaveWire stores Deoxys by form under 386.cxf. A pre-migration cx
    // without a matching caught individual cannot be assigned to a form.
    const cx=forms.includes(id)?rec?.cxf?.[id]:rec?.cx;
    add(id,'shiny',cx?.tries,!!stamp(cx?.caught)||cx?.caught===true,!!cx);
  }
  const berry=s.buffs?.capture;
  const mult=berry?.key==='razz-berry'?1.25:berry?.key==='golden-razz-berry'?1.5:1;
  const enabled=mult>1&&stamp(berry?.until)>time&&!(berry.side==='from'&&s.link?.side==='to');
  return {rows,active,raid,world,speed:adv.speed===1?1:[2,4].includes(adv.speed)?4:null,
    playMs:count(stats?.playMs),awayMs:count(stats?.awayMs),lastTick:stamp(s.lastTick),
    boost:enabled?mult:1,boostUntil:enabled?berry.until:null};
}
