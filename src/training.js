// Index into the sanitized roster only. Never carry game UIDs, nicknames or arbitrary move strings.
const PC_STATS=['atk','def','spa','spd','spe'];
function cleanTraining(raw){
  const down=PC_STATS.includes(raw?.down)?raw.down:null,up={};
  if(down)for(const key of PC_STATS){
    const points=raw?.up?.[key];
    if(key!==down&&Number.isFinite(points)&&points>0&&points<=25&&Object.keys(up).length<2)up[key]=points;
  }
  const off=Array.isArray(raw?.off)?[...new Set(raw.off.filter(k=>PC_MOVE_KEYS.has(k)))].slice(0,80):[];
  return {down,up,off,...(raw?.untyped===true?{untyped:true}:{}),factory:raw?.factory===true};
}
function collectTraining(out,mon,busy){
  const row=cleanTraining({down:mon.taste?.h,up:mon.taste?.up,off:mon.ban,untyped:(mon.id===493||mon.id>=49301&&mon.id<=49317)&&Array.isArray(mon.wbt)&&mon.wbt.length>0,factory:busy.has(mon.uid)});
  if(row.untyped||row.down||row.off.length||row.factory)out.training[out.mons.length-1]=row;
}
function validTraining(raw,mons){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
  const out={};
  for(let i=0;i<mons.length;i++){
    if(!Object.hasOwn(raw,i))continue;
    const row=cleanTraining(raw[i]);
    if(row.untyped||row.down||row.off.length||row.factory)out[i]=row;
  }
  return out;
}
