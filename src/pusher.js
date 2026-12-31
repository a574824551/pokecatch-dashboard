// The counter counts actual launches. A regular release consumes one launch but
// skips that launch's Mega tick. There are 49 eligible launches per full cycle.
function pushMegaGap(gauge,megaCount){
  if(!Number.isInteger(gauge)||gauge<0||gauge>=50||!Number.isInteger(megaCount)||megaCount<0||megaCount>=3300)return null;
  const r=3300-megaCount;
  return r+Math.floor((gauge+r-1)/49);
}
function pushQueue(p){
  if(!p)return [];
  const rows=[];
  for(const source of ['board','air']){
    for(const [i,[x,y,item,g]] of (p[source]||[]).entries()){
      if(item!=='c')rows.push({id:source+i,source,x,y,item,g,gap:0});
    }
  }
  const mega=pushMegaGap(p.gauge,p.megaCount);
  if(mega!=null&&['none','normal','shiny'].includes(p.megaState)&&!rows.some(r=>r.item==='mega')){
    rows.push({id:'mega',source:'mega',item:'mega',g:'alakazite',gap:mega,x:136,y:12});
  }
  if(Number.isInteger(p.k)&&Number.isInteger(p.gauge)){
    for(const [i,[item,g]] of (p.next||[]).entries()){
      const n=p.k+i;
      rows.push({id:'f'+n,source:'future',ordinal:n,item,g,gap:50-p.gauge+i*50,x:272*[30,40,60,70][n%4]/100,y:12});
    }
  }
  return rows.sort((a,b)=>a.gap-b.gap);
}
// Single-coin guidance, never a prediction of a successful collection.
// Timing is relative to a reversal observed in game; no wall clock or saved phase.
function pushAim(x,y){
  if(!Number.isFinite(x)||!Number.isFinite(y))return null;
  const fixed=y>=204,left=x>=24&&x<104,right=x>=168&&x<248;
  if(fixed&&!left&&!right)return {slot:'lost',aim:null,percent:null,fromLeft:null,fromRight:null,fixed};
  const slot=x<=136?'left':'right',center=slot==='left'?64:208;
  const shift=fixed||Math.abs(x-center)<=23?0:Math.sign(x-center)*18;
  const aim=Math.min(263,Math.max(9,x+shift));
  return {slot,center,fixed,aim,percent:Math.round((aim-9)/254*100),
    fromLeft:Math.round((aim-9)/254*1600),fromRight:Math.round((263-aim)/254*1600),
    side:y>79&&y<141&&(x<40||x>232),post:Math.abs(x-136)<25&&y<177,
    move:shift===0?'直推':shift>0?'往左推':'往右推'};
}
const PUSH_ITEM_NAMES={
  'fire-stone':'火之石','water-stone':'水之石','thunder-stone':'雷之石','leaf-stone':'叶之石',
  'moon-stone':'月之石','sun-stone':'日之石','shiny-stone':'光之石','dusk-stone':'暗之石',
  'dawn-stone':'觉醒之石','ice-stone':'冰之石','oval-stone':'浑圆之石','kings-rock':'王者之证',
  'metal-coat':'金属膜','dragon-scale':'龙之鳞片','prism-scale':'美丽鳞片','deep-sea-tooth':'深海之牙',
  'deep-sea-scale':'深海鳞片',mega:'胡地超级石',egg:'神秘蛋'
};
function pushName(r){
  if(r.item==='gem'){
    const [type,grade]=String(r.g||'').split('.');
    return (GRADES[grade]||'')+(TYPES[type]||'')+'宝石';
  }
  return Object.hasOwn(PUSH_ITEM_NAMES,r.item)?PUSH_ITEM_NAMES[r.item]:r.item;
}
function pushBatch(count){
  if(!Number.isSafeInteger(count)||count<=0)return '';
  // Keep the last launch separate so the player can stop and check the table.
  let rest=count-1;
  const groups=[];
  for(const size of [100,50,10,5]){
    const n=Math.floor(rest/size);
    if(n)groups.push('×'+size+' 按 '+n+' 次');
    rest%=size;
  }
  return groups.concat('×1 按 '+(rest+1)+' 次').join('，');
}
function pusherLines(s){
  if(!s?.pusher)return [];
  const rows=pushQueue(s.pusher),now=rows.filter(r=>!r.gap),later=rows.filter(r=>r.gap),m=later.find(r=>r.item==='mega');
  const lines=['推币机 · 普通进度 '+s.pusher.gauge+'/50 · '+nfmt(s.pusher.coins)+' 代币'];
  if(now.length)lines.push('在场 '+now.map(r=>pushName(r)+' 左起'+Math.round(r.x/272*100)+'%'+(r.source==='air'?'（空中）':'')).join(' / '));
  if(s.pusher.next.length)lines.push('预计上台 '+later.slice(0,5).map(r=>'第'+r.gap+'枚 '+pushName(r)).join(' / '));
  if(m)lines.push('胡地超级石 · 再投 '+nfmt(m.gap)+' 枚上台');
  return lines;
}
