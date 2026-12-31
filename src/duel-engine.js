// Local Monte Carlo model for one legendary encounter. Preparation contains
// immutable matchup coefficients. HP, turn effects and random state belong to
// the simulation, so search candidates can share prepared members.
const PC_DUEL_KEYS=Object.keys(PC_FACTS.moves);
const PC_DUEL_STATS=['hp','atk','def','spa','spd','spe'];
const PC_DUEL_STAGES=['normal','1','2','3','4','5','chroma','capture'];
const PC_DUEL_ENCOUNTERS=new Map();
const PC_DUEL_VARIABLE=new Set(['brine','hex','venoshock','facade','wake-up-slap','smelling-salts','eruption','water-spout','flail','reversal','crush-grip']);
function duelBody(id,level,rank,bonus,taste){
  const [types,base]=PC_FACTS.species[id];
  const scale=1.15**rank*(1+bonus);
  const stats=base.map((v,i)=>{
    const key=PC_DUEL_STATS[i],t=Math.min(1,Math.max(0,Number(taste?.up?.[key])||0)/25);
    const mod=i===0?1:taste?.h===key ? .8 : 1+.2*t*(1.6-.6*t);
    const raw=Math.floor(2*v*level/100)+(i===0?10+level:5);
    return Math.floor(raw*scale*mod);
  });
  const immune=new Set();
  for(const [effect,blocked] of Object.entries(PC_DUEL_DATA.statusImmunity||{})){
    if(types.some(type=>blocked.includes(type)))immune.add(effect);
  }
  return {id,types,level,stats,immune,hp:stats[0]*(1+.015*level),speed:stats[5],
    selfHit:Math.max(1,Math.floor((2+.4*level)*.8*stats[1]/stats[2]+2))};
}
function duelEncounter(id,stage){
  const zone=PC_DUEL_DATA.bosses[id],params=zone?.stages?.[PC_DUEL_STAGES[stage]];
  if(!params||!PC_FACTS.species[id])return null;
  const key=id*10+stage;
  if(PC_DUEL_ENCOUNTERS.has(key))return PC_DUEL_ENCOUNTERS.get(key);
  const rank=params.rank||0,level=stage===0?zone.level:100;
  const foe=duelBody(id,level,rank,(params.shiny||0)/100,null);
  const scene={id,stage,rank,level,zone,foe,hp:foe.hp*4.5*params.hp,power:params.power,
    resistance:1-.08*rank,dotDivisor:rank?40+4*rank:60};
  PC_DUEL_ENCOUNTERS.set(key,scene);
  return scene;
}
function duelEffect(type,types){
  let total=1;
  for(const d of types)total*=PC_FACTS.chart[type]?.[d]??1;
  return total;
}
function duelMove(ix,from,to,scene,neutral=false){
  const key=PC_DUEL_KEYS[ix],row=PC_FACTS.moves[key],spec=PC_PITS.moves[ix];
  if(!spec?.[0]||!row)return null;
  const type=row[1],physical=!!row[2],power=spec[0],multi=PC_DUEL_DATA.multi?.[ix];
  const perHit=multi==='2-5'?power/3.1:typeof multi==='number'?power/multi:power;
  const effectiveness=neutral?1:duelEffect(type,to.types);
  const field=neutral?1:effectiveness*(from.types.includes(type)?1.5:1)*(scene.zone.weatherDamage?.[type]??1);
  const slope=(2+.4*from.level)*from.stats[physical?1:3]/(50*to.stats[physical?2:4]);
  const gap=1.06**(from.level-to.level),fx=PC_DUEL_DATA.effects?.[ix]||spec.slice(2);
  return {ix,key,type,physical,power,multi,perHit,hit:spec[1],effectiveness,fx:fx[0],chance:fx[1]||0,
    variable:PC_DUEL_VARIABLE.has(key),factor:field*gap,raw:power*slope,low:multi==='2-5'?2*perHit*slope:power*slope};
}
// Resolve the natural attack pool before applying bans. The game falls back to
// the learned set if the filter would leave no damaging move at this level.
function duelKit(from,to,scene,ban){
  const learn=PC_FACTS.species[from.id][2],pool=[];
  for(let j=0;j<learn.length;j+=2)if(learn[j]<=from.level){
    const action=duelMove(learn[j+1],from,to,scene);
    if(action)pool.push(action);
  }
  const banned=new Set(ban||[]);
  if(!pool.some(a=>!banned.has(a.key)))banned.clear();
  const moves=pool.filter(a=>!banned.has(a.key));
  const usable=moves.filter(a=>a.effectiveness>0);
  const status=[];
  for(const [level,ix,effect,chance] of PC_DUEL_DATA.status[from.id]||[]){
    const key=PC_DUEL_KEYS[ix],type=PC_FACTS.moves[key]?.[1];
    if(level<=from.level&&!banned.has(key)&&!to.immune.has(effect)&&duelEffect(type,to.types)>0)
      status.push({key,ix,type,effect,chance});
  }
  const struggle=duelMove(PC_DUEL_KEYS.indexOf('struggle'),from,to,scene,true);
  const kit={moves,usable,status,struggle,regular:null};
  // Most turns have no modifier. Save the best and the threshold at which a
  // more accurate finishing move could become available.
  kit.static=!usable.some(m=>m.variable);
  kit.threshold=0;
  let top=0;
  for(const m of usable){
    kit.threshold=Math.max(kit.threshold,(m.low+2)*m.factor);
    const damage=(m.raw+2)*m.factor*m.hit;
    if(damage>top){top=damage;kit.regular=m}
  }
  return kit;
}
function duelReady(body,hp){
  return {body,max:hp,hp,ail:'',duration:0,confused:0,cooldown:0,locks:0,miss:false};
}
function duelReset(state){
  state.hp=state.max;
  state.ail='';
  state.duration=state.confused=state.cooldown=state.locks=0;
  state.miss=false;
}
function duelPower(move,user,target,select){
  const self=user.ail,other=target.ail;
  if(move.variable){
    switch(move.key){
      case 'eruption':case 'water-spout':return Math.max(1/move.power,user.hp/user.max);
      case 'crush-grip':return Math.max(1/move.power,target.hp/target.max);
      case 'reversal':case 'flail':{
        const p=Math.floor(user.hp*48/user.max);
        return (p<=1?200:p<=4?150:p<=9?100:p<=16?80:p<=32?40:20)/move.power;
      }
      case 'brine':return target.hp*2<=target.max?2:1;
      case 'hex':return other?2:1;
      case 'venoshock':return other==='poison'?2:1;
      case 'facade':return self==='burn'?2/.75:self==='poison'||self==='paralysis'?2:1;
      case 'wake-up-slap':return !select&&other==='sleep'?2:1;
      case 'smelling-salts':return !select&&other==='paralysis'?2:1;
    }
  }
  return 1;
}
function duelModifier(move,user,target,select){
  let mod=move.variable?duelPower(move,user,target,select):1;
  if(user.ail===(move.physical?'burn':'poison'))mod*=.75;
  if(target.ail===(move.physical?'sleep':'freeze'))mod/=.75;
  return mod;
}
// For a guaranteed KO the game favors accuracy. Otherwise the decision uses
// expected damage against this individual opponent, updated for both HP bars.
function duelChoose(kit,user,target,scale,finish=true){
  if(!kit.usable.length)return kit.struggle;
  if(kit.static&&!user.ail&&!target.ail&&(!finish||target.hp>kit.threshold*scale+1))return kit.regular;
  let best=null,expected=-1,finisher=null;
  for(const m of kit.usable){
    if(finish&&(!finisher||m.hit>finisher.hit||m.hit===finisher.hit&&m.power>finisher.power)){
      const low=Math.floor((2+m.low*duelModifier(m,user,target,false))*m.factor*.85);
      if(Math.round(Math.max(1,low)*scale)>=target.hp)finisher=m;
    }
    if(finisher)continue;
    const w=(2+m.raw*duelModifier(m,user,target,true))*m.factor*m.hit;
    if(w>expected){best=m;expected=w}
  }
  return finisher||best;
}
function duelReactions(kit,scene,player,enemy){
  const zone=scene.zone;
  const make=ix=>ix==null?null:duelMove(ix,scene.foe,player.body,scene);
  kit.burst=make(zone.burst);
  let counter=make(zone.counter);
  const sorted=kit.usable.slice().sort((a,b)=>a.power-b.power);
  if(!counter){
    const same=sorted.filter(m=>scene.foe.types.includes(m.type));
    if(same.length)counter=same[Math.floor((same.length-1)/2)];
  }
  if(!counter?.effectiveness){
    const main=duelChoose(kit,enemy,player,1,false);
    const rest=sorted.filter(m=>m!==main);
    counter=rest.find(m=>!scene.foe.types.includes(m.type))||rest[0]||main;
  }
  kit.counter=counter;
}
function duelPrepare(mon,bossId,stage){
  const id=Number(mon?.id),scene=duelEncounter(+bossId,+stage);
  if(!scene||!PC_FACTS.species[id]||!(mon.level>0))return null;
  const level=Math.min(100,scene.level,mon.level),rank=Math.max(0,Math.min(5,mon.rank||0));
  const scaled=scene.rank&&rank>scene.rank?scene.rank+.1*(rank-scene.rank):rank;
  const boost=(1+(mon.shiny?mon.bonus||0:0))*(1+(mon.formBonus||0))-1;
  const body=duelBody(id,level,scaled,boost,mon.taste);
  // Ditto copies the opponent's offensive species. Its own HP, speed, defense
  // and available status actions remain those of Ditto.
  const source=id===132?duelBody(scene.id,level,scaled,boost,mon.taste):body;
  const outgoing=duelKit(source,scene.foe,scene,mon.ban),incoming=duelKit(scene.foe,body,scene);
  if(id===132)outgoing.status=[];
  const hp=Math.floor(body.hp),bossHp=Math.floor(scene.hp);
  const player=duelReady(body,hp),enemy=duelReady(scene.foe,bossHp);
  duelReactions(incoming,scene,player,enemy);
  const main=duelChoose(outgoing,player,enemy,1,false);
  const response=duelChoose(incoming,enemy,player,scene.power,false);
  const burst=incoming.burst?.effectiveness?incoming.burst:response;
  const mean=(m,who,foe)=>(2+m.raw*duelModifier(m,who,foe,true))*m.factor*m.hit*.925;
  const cost=(mean(response,enemy,player)/6+mean(incoming.counter,enemy,player)*.30+
    mean(burst,enemy,player)*.75)*scene.power;
  const control=outgoing.status.reduce((best,m)=>Math.max(best,m.chance),0);
  const utility=1+Math.min(.5,control*scene.resistance*.66)+(main.fx?main.chance*.25:0);
  const aura=mon.shiny?1:Math.max(1,level/100*1.15**rank);
  const difficulty=scene.stage===0?((5+aura)/6)**3:1;
  const score=mean(main,player,enemy)*Math.min(35,hp/Math.max(1,cost))*utility/(bossHp*difficulty);
  return {id,level,rank,shiny:!!mon.shiny,mon,scene,body,hp,bossHp,outgoing,incoming,
    moves:outgoing.moves,status:outgoing.status,bestMove:main.key,score,
    aura};
}
// Confusion has its own timer. Other statuses share a slot. Sleep, paralysis
// and freezing build a common resistance on the target for this encounter.
function duelCanApply(target,effect){
  if(effect==='confusion')return !target.confused;
  return !target.ail&&!target.body.immune.has(effect)&&
    !(target.cooldown&&(effect==='sleep'||effect==='freeze'));
}
function duelApply(target,effect,chance,asBoss,scene,random){
  if(!duelCanApply(target,effect))return;
  const control=effect==='sleep'||effect==='freeze'||effect==='paralysis';
  const rate=chance*(asBoss?scene.resistance:1)*(control?Math.max(.25,.6**target.locks):1);
  if(random()>=rate)return;
  if(effect==='confusion'){target.confused=2+Math.floor(4*random());return}
  target.ail=effect;
  if(control){
    const repeat=target.locks++;
    if(effect==='paralysis')target.duration=asBoss?Math.max(1,3-repeat):3;
    else if(effect==='sleep')target.duration=1+Math.floor(random()*(asBoss?(repeat?1:2):3));
    else target.duration=asBoss?(repeat?1:2):Infinity;
  }else target.duration=asBoss?4:5;
}
function duelCanAct(actor,asBoss,random){
  if(actor.ail==='sleep'||actor.ail==='freeze'){
    const held=actor.duration>0&&(actor.ail==='sleep'||random()>=.2);
    if(held){actor.duration--;return false}
    actor.ail='';
    if(asBoss)actor.cooldown=3;
  }else if(actor.ail==='paralysis'&&random()<.25)return false;
  if(actor.confused&&--actor.confused>0&&random()<.33){
    actor.hp-=actor.body.selfHit;
    return false;
  }
  return true;
}
function duelTick(actor,asBoss,scene){
  if(actor.ail==='burn'||actor.ail==='poison'){
    actor.hp-=Math.max(1,Math.floor(actor.max/(asBoss?scene.dotDivisor:8)));
  }else if(actor.ail!=='paralysis')return;
  if(--actor.duration<=0)actor.ail='';
}
// Only primary attacks may inflict a secondary effect. A missed damaging
// attack guarantees the attacker's next damaging hit, including a reaction.
function duelStrike(m,user,target,power,primary,targetBoss,scene,random){
  if(!user.miss&&random()>=m.hit){user.miss=true;return 0}
  user.miss=false;
  if(!m.effectiveness)return 0;
  const value=m.raw*duelModifier(m,user,target,false);
  let n=1;
  if(m.multi){
    if(m.multi==='2-5'){
      const r=random();
      n=r<.35?2:r<.70?3:r<.85?4:5;
    }else n=typeof m.multi==='number'?m.multi:m.multi.length;
  }
  let damage=0;
  for(let i=0;i<n;i++){
    const raw=m.multi?value*(Array.isArray(m.multi)?m.multi[i]:m.perHit)/m.power:value;
    const variance=(random()<1/24?1.5:1)*(.85+.15*random());
    const hit=Math.max(1,Math.floor((raw+2)*m.factor*variance));
    damage+=Math.max(1,Math.round(hit*power));
  }
  target.hp-=damage;
  const cure=m.key==='smelling-salts'&&target.ail==='paralysis'||
    m.key==='wake-up-slap'&&target.ail==='sleep'||
    primary&&m.type==='fire'&&target.ail==='freeze';
  if(cure){
    if(targetBoss&&target.ail!=='paralysis')target.cooldown=3;
    target.ail='';
  }
  if(primary&&target.hp>0&&m.fx){
    const effect=m.fx==='tri'?(random()<1/3?'burn':random()<.5?'paralysis':'freeze'):m.fx;
    duelApply(target,effect,m.chance,targetBoss,scene,random);
  }
  return damage;
}
function duelAction(kit,user,target,power,targetBoss,scene,random){
  const m=duelChoose(kit,user,target,power);
  if(kit.status.length){
    const low=Math.max(1,Math.floor((2+m.low*duelModifier(m,user,target,false))*m.factor*.85));
    if(m===kit.struggle||Math.round(low*power)<target.hp){
      for(let k=kit.status.length-1;k>=0;k--){
        const s=kit.status[k];
        if(!duelCanApply(target,s.effect))continue;
        if(m===kit.struggle||random()<.3){
          duelApply(target,s.effect,s.chance,targetBoss,scene,random);
          return 0;
        }
        break;
      }
    }
  }
  return duelStrike(m,user,target,power,true,targetBoss,scene,random);
}
// When the opponent has no signature burst it chooses one move for the entire
// party. Sum the matchups without excluding party members immune to that move.
function duelSpread(party,foe){
  const moves=party[0].prepared.incoming.moves;
  let best=-1,value=0;
  for(let j=0;j<moves.length;j++){
    let total=0;
    for(const unit of party)if(unit.hp>0){
      const m=unit.prepared.incoming.moves[j];
      total+=(2+m.raw*duelModifier(m,foe,unit,true))*m.factor*m.hit;
    }
    if(total>value){value=total;best=j}
  }
  return best;
}
function duelRandomLiving(party,alive,random){
  let nth=Math.floor(random()*alive);
  for(let i=0;i<party.length;i++)if(party[i].hp>0&&nth--===0)return party[i];
}
function duelSimulate(preparedArray,bossId,stage,runs,seed){
  const scene=duelEncounter(+bossId,+stage);
  runs=Math.max(0,Math.floor(Number(runs)||0));
  if(!scene||!runs||!Number.isSafeInteger(runs)||!Array.isArray(preparedArray)||!preparedArray.length||preparedArray.length>6||
    preparedArray.some(p=>p?.scene!==scene))return {wins:0,runs:0,turns:0};
  // Only regular captures inherit an aura from the party. Non-shiny ranks
  // increase the opponent's HP and power even when no party member is hurt.
  const aura=scene.stage===0?preparedArray.reduce((n,p)=>n+p.aura,0)/preparedArray.length:1;
  const power=scene.power*aura*aura,boss=duelReady(scene.foe,Math.floor(scene.hp*aura));
  const party=preparedArray.map(p=>({...duelReady(p.body,p.hp),prepared:p}));
  const order=party.concat(boss);
  const hasBurst=scene.zone.burst!=null;
  let state=(Number(seed)>>>0)||0x31415927;
  function random(){
    state^=state<<13;state^=state>>>17;state^=state<<5;
    return (state>>>0)/4294967296;
  }
  let wins=0,turns=0,remainingHp=0;
  for(let trial=0;trial<runs;trial++){
    duelReset(boss);
    for(const unit of party)duelReset(unit);
    let living=party.length,gauge=0,quiet=0;
    battle:for(let round=0;round<200;round++){
      if(boss.cooldown)boss.cooldown--;
      if(++quiet>8)break;
      // Small fixed-size insertion sort. Reuse the queue, recomputing order
      // each round because paralysis can appear or expire mid-round.
      let count=0;
      for(let j=0;j<=party.length;j++){
        const unit=j===party.length?boss:party[j];
        if(unit.hp<=0)continue;
        unit.initiative=unit.body.speed*(unit.ail==='paralysis' ? .25 : 1)+random()*.2;
        let k=count++;
        while(k&&order[k-1].initiative<unit.initiative){order[k]=order[k-1];k--}
        order[k]=unit;
      }
      for(let j=0;j<count;j++){
        const actor=order[j];
        if(actor.hp<=0)continue;
        const enemyTurn=actor===boss;
        turns++;
        const before=actor.hp;
        let dealt=0;
        if(duelCanAct(actor,enemyTurn,random)){
          if(enemyTurn){
            const target=duelRandomLiving(party,living,random);
            dealt=duelAction(target.prepared.incoming,boss,target,power,false,scene,random);
            if(target.hp<=0)living--;
          }else dealt=duelAction(actor.prepared.outgoing,actor,boss,1,true,scene,random);
        }
        if(actor.hp>0)duelTick(actor,enemyTurn,scene);
        if(dealt||actor.hp<before)quiet=0;
        if(!enemyTurn&&actor.hp<=0)living--;
        if(!living||boss.hp<=0)break battle;
        if(enemyTurn||!dealt||boss.ail==='sleep'||boss.ail==='freeze'||
          boss.ail==='paralysis'&&random()<.2)continue;
        gauge+=6/living;
        if(gauge<8-1e-9){
          const target=duelRandomLiving(party,living,random);
          duelStrike(target.prepared.incoming.counter,boss,target,power*.3,false,false,scene,random);
          if(target.hp<=0)living--;
        }else{
          gauge=0;
          const common=hasBurst?-1:duelSpread(party,boss);
          for(const target of party)if(target.hp>0){
            const kit=target.prepared.incoming;
            const m=hasBurst?(kit.burst?.effectiveness?kit.burst:duelChoose(kit,boss,target,power,false)):
              common>=0?kit.moves[common]:kit.struggle;
            duelStrike(m,boss,target,power,false,false,scene,random);
            if(target.hp<=0)living--;
          }
        }
        if(!living)break battle;
      }
    }
    remainingHp+=Math.max(0,boss.hp)/boss.max;
    if(boss.hp<=0)wins++;
    else if(living&&scene.stage===0){
      // Only a regular capture can win on remaining HP at the round limit.
      const remaining=party.reduce((sum,p)=>sum+Math.max(0,p.hp),0);
      const capacity=party.reduce((sum,p)=>sum+p.max,0);
      if(remaining/capacity>boss.hp/boss.max)wins++;
    }
  }
  return {wins,runs,turns,left:remainingHp/runs};
}
