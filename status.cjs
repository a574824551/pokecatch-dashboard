// Usage: node status.cjs --latest OR node status.cjs [older.json] current.json [--all]
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm');
const args=process.argv.slice(2),context={};
const read=n=>fs.readFileSync(path.join(__dirname,'src',n+'.js'),'utf8');
vm.runInNewContext(['breeding','exchange-read','exchange-data','exchange','pusher-read','pusher','slots','catalog','facts','sched','training','daily','elite','model','hunt','planner','pit-data','pit-sim','dispatch'].map(read).join('\n')+'\nconst PC_MOVE_KEYS=new Set(PC_MOVE_LIST);'+'\nthis.tools={proposeMines,mineDraftLines,getDex,cn,report,validCopy,stones,tagMon,locationInfo,forecast,stamp};',context);
const {getDex,cn,report,validCopy,stones,tagMon,locationInfo,forecast,stamp}=context.tools;
function summary(filename){
  const stat=fs.lstatSync(filename);
  if(!stat.isFile()||stat.size>5000000)throw Error('请选择看板导出的本地 JSON 摘要。');
  let parsed;
  try{parsed=JSON.parse(fs.readFileSync(filename,'utf8'))}catch{throw Error('摘要不是有效 JSON。')}
  return validCopy(parsed);
}
try{
  let files=args.filter(x=>!x.startsWith('--'));
  if(args.includes('--latest')){
    const dir=path.join(os.homedir(),'Downloads');
    const names=fs.readdirSync(dir).filter(n=>/^PokeCatch-[0-9]{13}(?: \([0-9]+\))?\.json$/.test(n)).sort((a,b)=>Number(a.slice(10,23))-Number(b.slice(10,23)));
    files=names.slice(-2).map(n=>path.join(dir,n));
  }
  if(!files.length)throw Error('没有找到看板摘要。请在游戏页面点一次书签，或从扩展保存摘要。');
  const current=summary(files.at(-1)),old=files.length>1?summary(files.at(-2)):null;
  console.log(new Date(current.at).toISOString(),'· 距读取约',Math.round((Date.now()-current.at)/60000),'分钟');
  console.log(report(current,old));
  if(current.mines)console.log(context.tools.mineDraftLines(current,context.tools.proposeMines(current,{reserve:false,preview:current.mines.slots.every(x=>x.status!=='idle')})).join('\n'));
  const d=getDex(current);
  console.log('未登记',d.miss.map(cn).join('、'));
  console.log('升阶和满级异色',current.mons.filter(x=>x[2]||x[3]&&x[1]>=100).map(tagMon).join(' / '));
  console.log('当前蛋',current.eggs.map(([id,sh,k])=>cn(id)+(sh==null?'未知':sh?'★':'普通')+(k?'记录':'推算')).join('、'));
  console.log('待补石头');
  for(const x of stones(current).filter(x=>!(x.A&&x.B)))console.log(x.name,x.a,x.b,x.tip,x.info);
  if(args.includes('--all')){
    for(const id of d.miss)console.log(cn(id),locationInfo(id));
    for(const m of current.mons)console.log(tagMon(m));
  }
}catch(e){console.error(e.message);process.exitCode=1}
