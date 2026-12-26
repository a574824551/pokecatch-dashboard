// Work only on the in-memory save. Project slots and outcomes, never raw draws.
function readNursery(s,out,roll){
  const p=s.pension||{},adv=s.adv;
  const nat=n=>Number.isSafeInteger(n)&&n>=0?n:null;
  const flag=v=>v===1||v===true, list=v=>Array.isArray(v)?v:[];
  const parents=list(p.mons).map(x=>x?.mon).filter(x=>nat(x?.id)>0);
  out.parents=parents.map(x=>[x.id,+flag(x.shiny)]);
  for(const egg of list(p.eggs)){
    if(!nat(egg?.id))continue;
    const saved=egg.so===0||egg.so===1?!!egg.so:
      [true,false,0,1].includes(egg.shiny)?!!egg.shiny:null;
    const chance=(Number(egg.sp)===2?1/16:egg.sp?1/10:1/512)*(egg.bx?2:1);
    const color=saved??(roll&&nat(egg.k)!=null?roll('egg',egg.k)<chance:null);
    out.eggs.push([egg.id,color,saved!==null]);
  }

  const queued=p.bx==null?0:nat(Number(p.bx));
  const stock=s.items?nat(s.items['belue-berry']??0):null;
  const waiting=list(p.wait).length;
  // The game allocates a counter for a gift when it enters the incubator.
  const laid=p.laid==null?(nat(s.stats?.hatched)??0)+list(p.eggs).length:nat(p.laid);
  const plan=out.eggPlan={laid,waiting,queued,stock,reason:null,natural:null,boosted:null,rows:[]};
  out.eggNext=null;
  if(!parents.some(x=>x.id===132)){plan.reason='ditto';return}
  const gifts=adv.gifts||{};
  const kalos=adv.unlocked>100||list(adv.badges).includes('Maître Kalos');
  function eligible({id,noEgg,shiny}){
    if(id===132||noEgg||PC_NO_EGG.has(id))return false;
    if(id===442)return !!gifts.spiritomb;
    if(id===479)return !!gifts['rotom-tv'];
    if(id>=47901&&id<=47905)return !!gifts['rotom-tv']&&!!gifts['rotom-'+['heat','wash','frost','fan','mow'][id-47901]];
    // Audino may be waiting for its matching stone while other parents are present.
    if((id===531||id===75311)&&kalos&&parents.some(x=>x.id!==132&&x.id!==id)){
      const item=s.mega?.[flag(shiny)?'s':'g']?.audinite;
      if(!item?.[0]&&!item?.[1])return false;
    }
    return true;
  }
  const pool=parents.map((mon,slot)=>({mon,slot})).filter(x=>eligible(x.mon));
  if(!pool.length){plan.reason='parent';return}
  if(!roll||laid==null||laid>Number.MAX_SAFE_INTEGER-waiting-6000||queued==null||queued>4){
    plan.reason='counter';return;
  }
  // For each new parent egg, compare BOTH thresholds against the same draw.
  // 0 = no hit, 1 = needs a berry, 2 = natural. Slot indexes refer to out.parents.
  for(let i=0;i<6000&&(i<100||!plan.natural);i++){
    const k=laid+waiting+i,{mon,slot}=pool[Math.floor(pool.length*roll('egg',k,1))];
    const v=roll('egg',k),rate=flag(mon.shiny)?1/16:1/512;
    const mode=v<rate?2:v<2*rate?1:0;
    if(i<100){
      let baby=PC_ROOTS[mon.id]??mon.id;
      if((mon.id===25||mon.id===26)&&baby===172&&roll('egg',k,2)<.01)baby=17201;
      plan.rows.push([slot,baby,mode]);
    }
    if(mode===2)plan.natural??=[i+1,mon.id];
    if(mode)plan.boosted??=[i+1,mon.id];
    if(mode===2||mode===1&&i<queued)out.eggNext??=[i+1,mon.id];
  }
}
