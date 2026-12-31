// Public species data. Only non-identity evolution roots are listed.
const PC_ROOTS={
  2:1,3:1,5:4,6:4,8:7,9:7,11:10,12:10,14:13,15:13,
  17:16,18:16,20:19,22:21,24:23,25:172,26:172,28:27,30:29,31:29,
  33:32,34:32,35:173,36:173,38:37,39:174,40:174,42:41,44:43,45:43,
  47:46,49:48,51:50,53:52,55:54,57:56,59:58,61:60,62:60,64:63,
  65:63,67:66,68:66,70:69,71:69,73:72,75:74,76:74,78:77,80:79,
  82:81,85:84,87:86,89:88,91:90,93:92,94:92,97:96,99:98,101:100,
  103:102,105:104,106:236,107:236,110:109,112:111,113:440,117:116,119:118,121:120,
  122:439,124:238,125:239,126:240,130:129,134:133,135:133,136:133,139:138,141:140,
  143:446,148:147,149:147,153:152,154:152,156:155,157:155,159:158,160:158,162:161,
  164:163,166:165,168:167,169:41,171:170,176:175,178:177,180:179,181:179,182:43,
  183:298,184:298,185:438,186:60,188:187,189:187,192:191,195:194,196:133,197:133,
  199:79,202:360,205:204,208:95,210:209,212:123,217:216,219:218,221:220,224:223,
  226:458,229:228,230:116,232:231,237:236,242:440,247:246,248:246,253:252,254:252,
  256:255,257:255,259:258,260:258,262:261,264:263,266:265,267:265,268:265,269:265,
  271:270,272:270,274:273,275:273,277:276,279:278,281:280,282:280,284:283,286:285,
  288:287,289:287,291:290,292:290,294:293,295:293,297:296,301:300,305:304,306:304,
  308:307,310:309,315:406,317:316,319:318,321:320,323:322,326:325,329:328,330:328,
  332:331,334:333,340:339,342:341,344:343,346:345,348:347,350:349,354:353,356:355,
  358:433,362:361,364:363,365:363,367:366,368:366,372:371,373:371,375:374,376:374,
  388:387,389:387,391:390,392:390,394:393,395:393,397:396,398:396,400:399,402:401,
  404:403,405:403,407:406,409:408,411:410,413:412,414:412,416:415,419:418,421:420,
  423:422,424:190,426:425,428:427,429:200,430:198,432:431,435:434,437:436,444:443,
  445:443,448:447,450:449,452:451,454:453,457:456,460:459,461:215,462:81,463:108,
  464:111,465:114,466:239,467:240,468:175,469:193,470:133,471:133,472:207,473:220,
  475:280,476:299,477:355,478:361,490:489,496:495,497:495,499:498,500:498,502:501,
  503:501,505:504,507:506,508:506,510:509,512:511,514:513,516:515,518:517,520:519,
  521:519,523:522,525:524,526:524,528:527,530:529,533:532,534:532,536:535,537:535,
  541:540,542:540,544:543,545:543,547:546,549:548,552:551,553:551,555:554,558:557,
  560:559,563:562,565:564,567:566,569:568,571:570,573:572,575:574,576:574,578:577,
  579:577,581:580,583:582,584:582,586:585,589:588,591:590,593:592,596:595,598:597,
  600:599,601:599,603:602,604:602,606:605,608:607,609:607,611:610,612:610,614:613,
  617:616,620:619,623:622,625:624,628:627,630:629,634:633,635:633,637:636,651:650,
  652:650,654:653,655:653,657:656,658:656,660:659,662:661,663:661,665:664,666:664,
  668:667,670:669,671:669,673:672,675:674,678:677,680:679,681:679,683:682,685:684,
  687:686,689:688,691:690,693:692,695:694,697:696,699:698,700:133,705:704,706:704,
  709:708,711:710,713:712,715:714,35101:351,35102:351,35103:351,41301:41201,41302:41202,42101:420,
  42201:422,42301:422,52101:519,55001:550,55501:554,58601:58501,58602:58502,58603:58503,59201:592,59301:592,
  66601:664,66602:664,66603:664,66604:664,66605:664,66606:664,66607:664,66608:664,66609:664,66610:664,
  66611:664,66612:664,66613:664,66614:664,66615:664,66616:664,66617:664,66618:664,66619:664,66801:667,
  67001:66901,67002:66902,67003:66903,67004:66904,67101:66901,67102:66902,67103:66903,67104:66904,67601:676,67602:676,
  67603:676,67604:676,67605:676,67606:676,67607:676,67608:676,67609:676,67801:677,68101:679,70031:1,
  70061:4,70062:4,70091:7,70151:13,70181:16,70651:63,70801:79,70941:92,71101:71001,71102:71002,
  71103:71003,71151:115,71271:127,71301:129,71421:142,71811:179,72081:95,72121:123,72141:214,72291:228,
  72481:246,72541:252,72571:255,72601:258,72821:280,73021:302,73031:303,73061:304,73081:307,73101:309,
  73191:318,73231:322,73341:333,73541:353,73591:359,73621:361,73731:371,73761:374,74281:427,74451:443,
  74481:447,74601:459,74751:280,75311:531
};
const PC_NO_EGG=new Set([
  137,144,145,146,150,151,233,243,244,245,249,250,251,377,378,379,380,
  381,382,383,384,385,386,474,480,481,482,483,484,485,486,487,488,491,
  492,493,494,556,638,639,640,641,642,643,644,645,646,647,648,649,707,
  716,717,718,719,720,721,17201,38601,38602,38603,48701,49201,49301,49302,49303,49304,49305,
  49306,49307,49308,49309,49310,49311,49312,49313,49314,49315,49316,49317,64101,64201,64501,64601,64602,
  64801,64901,64902,64903,64904,71501,71502,72001,73801,73811,73821,73831,73841,77191,90025,90125,90225
]);

// v0.6.401. Positions are zero-based within parents. Counters are one-based
// individual eggs. Two eggs in one nest advance two counters but use one parent.
const PC_PEN_LEVELS=[60,800,2500,6000,13000,25000,44000];
const PC_PEN_DITTO=[1.03,1.05,1.08,1.12,1.18,1.25,1.30];
const PC_PEN_HATCH=[265,260,250,240,230,210,210],PC_PEN_TWO=[5,7,10,13,16,20,25];
function nurseryEffects(parents,supports){
  const get=(...ids)=>supports.find(s=>ids.includes(parents[s.slot]?.[0]));
  const ditto=get(132),hatch=get(113,242,440),feed=get(492),extra=+!!get(494);
  const rank=s=>s.rank+extra;
  return {layMinutes:240,hatchMinutes:hatch?PC_PEN_HATCH[rank(hatch)]:270,
    shinyMult:ditto&&parents[ditto.slot][1]?PC_PEN_DITTO[rank(ditto)]:1,
    twinPct:hatch?PC_PEN_TWO[rank(hatch)]:0,autoFeed:!!feed,autoBerry:!!feed&&rank(feed)>=4};
}
function validNursery(raw,parents,eggs,plan){
  const nat=(n,max=Number.MAX_SAFE_INTEGER,min=0)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
  const stamp=n=>n===null||nat(n,8640000000000000,1);
  if(!raw||typeof raw!=='object'||Array.isArray(raw)||!Array.isArray(parents)||parents.length>6||
    !Array.isArray(eggs)||eggs.length>8||typeof raw.legacy!=='boolean')return null;
  const {legacy,level,points,slots,nests,supportSlots,progressMs}=raw;
  if(!nat(points)||level!==1+PC_PEN_LEVELS.filter(n=>points>=n).length||
     !nat(slots,4,1)||!nat(nests,4,1)||!nat(supportSlots,2,1)||
     !nat(progressMs,14400000)||!Array.isArray(raw.supports)||raw.supports.length>supportSlots||
     parents.length-raw.supports.length>slots)return null;
  const supports=[],blocked=new Set();
  for(const r of raw.supports){
    if(!r||!nat(r.slot,parents.length-1)||blocked.has(r.slot)||!nat(r.rank,5)||!stamp(r.until))return null;
    supports.push({slot:r.slot,rank:r.rank,until:r.until});blocked.add(r.slot);
  }
  if(!Array.isArray(raw.eggs)||raw.eggs.length!==eggs.length)return null;
  const packed=[];
  for(const [i,r] of raw.eggs.entries()){
    if(!r||r.slot!==i||typeof r.twin!=='boolean'||!stamp(r.at))return null;
    if(r.twin&&(i===0||packed[i-1].twin||packed[i-1].at!==r.at||eggs[i][0]!==eggs[i-1][0]||eggs[i][0]===17201))return null;
    const no=nat(r.no,Number.MAX_SAFE_INTEGER,1)?r.no:null;
    packed.push({slot:i,at:r.at,twin:r.twin,no,berry:r.berry===true,bred:r.bred===true});
  }
  if(packed.filter(e=>!e.twin).length>nests)return null;
  const fx=nurseryEffects(parents,supports);
  if(Object.keys(fx).some(k=>raw[k]!==fx[k]))return null;
  const hasDitto=supports.some(r=>parents[r.slot][0]===132);
  if(plan&&(!plan.reason&&!hasDitto||plan.rows?.some(([slot])=>blocked.has(slot))||
      plan.spiky?.windows?.some(([,slot])=>blocked.has(slot))||blocked.has(plan.spiky?.current?.[1])))return null;
  if(!Array.isArray(raw.twins)||raw.twins.length>50||!fx.twinPct&&raw.twins.length)return null;
  const twins=[];
  for(const no of raw.twins){
    if(!nat(no,101,2)||twins.length&&no<=twins.at(-1)+1)return null;
    const a=plan?.rows?.[no-2],b=plan?.rows?.[no-1];
    if(plan&&(!a||a[1]===17201||no<=100&&(!b||a[0]!==b[0]||a[1]!==b[1])||
      plan.spiky?.windows?.some(([n])=>n===no)))return null;
    twins.push(no);
  }
  const d=raw.dittoPlan;
  if(!d||typeof d.eligible!=='boolean'||d.eligible&&!hasDitto)return null;
  const dittoPlan={eligible:d.eligible};
  for(const key of ['natural','boosted']){
    const n=d[key],second=d[key+'Twin'];
    if(n!==null&&(!d.eligible||!nat(n,6000,1))||typeof second!=='boolean'||
       second&&(!fx.twinPct||n===null||n<2))return null;
    dittoPlan[key]=n;dittoPlan[key+'Twin']=second;
  }
  if(d.natural!==null&&(d.boosted===null||d.boosted>d.natural||
     d.boosted===d.natural&&d.naturalTwin!==d.boostedTwin))return null;
  return {legacy,level,points,slots,nests,supportSlots,progressMs,supports,eggs:packed,...fx,twins,dittoPlan};
}
// The game consumes one queued berry per egg, both at the moment the nest is
// filled. To cover only the second egg, the first must still be covered.
function nurseryFeed(s,limit=75){
  const plan=s?.eggPlan;
  if(!plan||plan.reason||!Array.isArray(plan.rows))return [];
  const twins=new Set(s.nursery?.twins||[]),requests=[];
  for(let i=0;i<Math.min(limit,plan.rows.length);i++){
    const no=i+1;
    if(plan.rows[i][2]!==1||no<=plan.queued)continue;
    const first=twins.has(no)?no-1:no;
    if(requests.at(-1)?.no!==first)requests.push({no:first,count:0,targets:[]});
    const r=requests.at(-1);
    r.targets.push(no);r.count=no-Math.max(first-1,plan.queued);
  }
  return requests;
}
