// Work on an in-memory read only. Project public species, relative positions,
// timings and outcomes. Never export identities, roll inputs or individual draws.
function readNursery(s,out,roll){
  const p=s.pension||{},adv=s.adv||{};
  const nat=n=>Number.isSafeInteger(n)&&n>=0?n:null;
  const stamp=n=>Number.isFinite(n)&&n>=1&&n<=8640000000000000?Math.floor(n):null;
  const flag=v=>v===1||v===true,list=v=>Array.isArray(v)?v:[];
  const entries=list(p.mons).filter(x=>nat(x?.mon?.id)>0),parents=entries.map(x=>x.mon);
  out.parents=parents.map(x=>[x.id,+flag(x.shiny)]);
  // Old saves had no dedicated supports. Migration selects a shiny Ditto
  // first and leaves all other species in guest positions, even Chansey.
  const legacy=!('supIn' in p||'pts' in p||'prep' in p||entries.some(x=>'sup' in x));
  const moved=legacy?(parents.find(m=>m.id===132&&flag(m.shiny))||parents.find(m=>m.id===132)):null;
  const supports=[],guests=[];
  for(const [slot,r] of entries.entries()){
    const mon=r.mon;
    if(!flag(r.sup)&&mon!==moved){guests.push({slot,mon});continue}
    const rank=Math.min(5,nat(mon.rank)??0);
    const start=stamp(r.at),hold=r.hold===86400000?86400000:21600000;
    // A ready wish can be released without using it. A freshly migrated
    // support can also leave immediately, with no lock timestamp.
    const until=start&&(mon.id!==385||stamp(p.prep?.wishAt))?stamp(start+hold):null;
    supports.push({slot,rank,until});
  }
  const ditto=supports.some(x=>parents[x.slot].id===132);
  const effects=nurseryEffects(out.parents,supports);
  const current=[];
  for(const egg of list(p.eggs)){
    if(!nat(egg?.id))continue;
    const pair=egg.two&&typeof egg.two==='object'&&!Array.isArray(egg.two)&&nat(egg.two.k)!=null;
    // Twin 2 inherits parent and shiny-Ditto modifiers, but NOT the first
    // berry flag or the first egg's individual result.
    for(const a of pair?[egg,egg.two]:[egg]){
      const saved=egg.id===490?flag(egg.shiny):a.so===0||a.so===1?!!a.so:
        [true,false,0,1].includes(a.shiny)?!!a.shiny:null;
      const mult=egg.sd==null?1:PC_PEN_DITTO.includes(egg.sd)?egg.sd:null;
      const chance=(Number(egg.sp)===2?1/16:egg.sp?1/10:1/512)*(a.bx?2:1)*mult;
      const color=saved??(roll&&mult!=null&&nat(a.k)!=null?roll('egg',a.k)<chance:null);
      current.push({slot:out.eggs.length,at:stamp(egg.hatchAt),twin:a!==egg,
        no:nat(a.k)!=null&&a.k<Number.MAX_SAFE_INTEGER?a.k+1:null,berry:flag(a.bx),bred:!!egg.pa});
      out.eggs.push([egg.id,color,saved!==null]);
    }
  }
  const pointsBase=nat(p.pts)??Math.min(Number.MAX_SAFE_INTEGER,(nat(s.stats?.hatched)??0)*500);
  const gates=[[0,3,5],[1,4,6],[2]];
  const oldPoints=Math.max(0,...['slots','eggs','support'].map((key,i)=>{
    const n=nat(p.open?.[key]);
    return n!=null&&n>1?PC_PEN_LEVELS[gates[i][n-2]]||0:0;
  }));
  const points=Math.max(pointsBase,oldPoints),level=1+PC_PEN_LEVELS.filter(n=>points>=n).length;
  const places=(key,i,max,occupied)=>Math.min(max,Math.max(nat(p.open?.[key])??1,occupied,
    1+gates[i].filter(j=>points>=PC_PEN_LEVELS[j]).length));
  const elapsed=Number.isFinite(p.egg)?Math.max(0,p.egg):0;
  const progressMs=Math.min(14400000,Math.floor(elapsed*(p.eggGoal>0?14400000/p.eggGoal:1)));
  const queued=p.bx==null?0:nat(Number(p.bx)),stock=s.items?nat(s.items['belue-berry']??0):null;
  const waiting=list(p.wait).length;
  const laid=p.laid==null?(nat(s.stats?.hatched)??0)+list(p.eggs).length:nat(p.laid);
  const plan=out.eggPlan={laid,waiting,queued,stock,reason:null,natural:null,boosted:null,rows:[]};
  out.eggNext=null;
  const gifts=adv.gifts||{},kalos=adv.unlocked>100||list(adv.badges).includes('Maître Kalos');
  function eligible({id,noEgg,shiny}){
    if(noEgg||PC_NO_EGG.has(id))return false;
    if(id===442)return !!gifts.spiritomb;
    if(id===479)return !!gifts['rotom-tv'];
    if(id>=47901&&id<=47905)return !!gifts['rotom-tv']&&!!gifts['rotom-'+['heat','wash','frost','fan','mow'][id-47901]];
    if((id===531||id===75311)&&kalos&&guests.length>1){
      const item=s.mega?.[flag(shiny)?'s':'g']?.audinite;
      if(!item?.[0]&&!item?.[1])return false;
    }
    return true;
  }
  const pool=guests.filter(x=>eligible(x.mon)),enabled=ditto&&pool.length>0;
  const available=list(s.fmt===2?s.mz?.m:s.mons).some(row=>{
    const [id,extra,uid]=Array.isArray(row)?[row[1],row[7],row[0]]:[row?.id,row,row?.uid];
    return id===132&&!extra?.noEgg&&!extra?.shiny&&!extra?.lent&&!String(uid).startsWith('f:')&&
      !list(s.candy?.run?.mons).some(m=>uid!=null&&m?.src===uid);
  });
  const hasGuest=pool.some(x=>x.mon.id===132&&!flag(x.mon.shiny));
  const dittoPlan={eligible:ditto&&(available||hasGuest),natural:null,naturalTwin:false,boosted:null,boostedTwin:false};
  const room=out.nursery={legacy,level,points,slots:places('slots',0,4,guests.length),
    nests:places('eggs',1,4,list(p.eggs).length),supportSlots:places('support',2,2,supports.length),
    progressMs,supports,eggs:current,...effects,twins:[],dittoPlan};
  const canCount=typeof roll==='function'&&laid!=null&&laid<=Number.MAX_SAFE_INTEGER-waiting-6000;
  if(!ditto)plan.reason='ditto';
  else if(!pool.length)plan.reason='parent';
  else if(!canCount||queued==null||queued>4)plan.reason='counter';
  if(!canCount)return;
  const pika=m=>(m.id===25||m.id===26)&&PC_ROOTS[m.id]===172;
  const active=enabled&&pool.some(x=>pika(x.mon));
  const spiky=plan.spiky={active,windows:[],current:null};
  // Offset 1 means the first new individual egg, after any waiting gifts.
  // Only the first of a pair selects a parent and makes a form check.
  const start=laid+waiting;
  const twin=k=>effects.twinPct>0&&roll('two',k)*100<effects.twinPct;
  const mode=(k,shiny)=>{
    const r=roll('egg',k),rate=effects.shinyMult*(shiny?1/16:1/512);
    return r<rate?2:r<rate*2?1:0;
  };
  for(let n=1;n<=6000;){
    const k=start+n-1,chosen=enabled?pool[Math.floor(pool.length*roll('egg',k,1))]:null;
    const chance=roll('egg',k,2)<.01,hit=chance&&chosen&&pika(chosen.mon);
    if(chance){
      const window=[n,chosen?.slot??null];
      if(spiky.windows.length<3)spiky.windows.push(window);
      if(hit)spiky.current??=window;
    }
    // With no viable guest, project just the Pichu option for a hypothetical
    // Pikachu or Raichu replacing the missing guest, keeping the hatch helper.
    const pair=!(chosen?hit:chance)&&twin(k);
    if(!plan.reason){
      const {mon,slot}=chosen,baby=hit?17201:PC_ROOTS[mon.id]??mon.id;
      if(pair&&n<=100)room.twins.push(n+1);
      for(let j=0;j<=(pair?1:0)&&n+j<=6000;j++){
        const m=mode(k+j,flag(mon.shiny)),i=n+j;
        if(i<=100)plan.rows.push([slot,baby,m]);
        if(m===2)plan.natural??=[i,mon.id];
        if(m)plan.boosted??=[i,mon.id];
        if(m===2||m===1&&i<=queued)out.eggNext??=[i,mon.id];
      }
    }
    n+=pair?2:1;
    if((plan.reason||n>100&&plan.natural)&&spiky.windows.length===3&&(!active||spiky.current))break;
  }
  // A second, ordinary Ditto can be a guest. Recompute pairs for this
  // alternative because it can never produce the single-only Pichu form.
  if(dittoPlan.eligible){
    for(let n=1;n<=6000&&!dittoPlan.natural;){
      const k=start+n-1,pair=twin(k);
      for(let j=0;j<=(pair?1:0)&&n+j<=6000;j++){
        const m=mode(k+j,false);
        if(m&&dittoPlan.boosted===null){dittoPlan.boosted=n+j;dittoPlan.boostedTwin=!!j}
        if(m===2&&dittoPlan.natural===null){dittoPlan.natural=n+j;dittoPlan.naturalTwin=!!j}
      }
      n+=pair?2:1;
    }
  }
}
