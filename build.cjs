const fs=require('node:fs');
process.chdir(__dirname);
const read=name=>fs.readFileSync('src/'+name,'utf8'),write=(name,data)=>fs.writeFileSync(name,data);
const extension='Chrome扩展/';
const facts=JSON.parse(read('facts.js').replace(/^const PC_FACTS=/,'').replace(/;\s*$/,''));
const moveKeys="const PC_MOVE_KEYS=new Set('"+Object.keys(facts.moves).join(' ')+ "'.split(' '));\n";
const shared=['training.js','daily.js','elite.js'].map(read).join('\n');
const app=moveKeys+shared+'\n'+['pusher-read.js','pusher.js','pusher-ui.js','slots.js','slots-ui.js','catalog.js','breeding.js','exchange-data.js','exchange-read.js','exchange.js','exchange-parent.js','exchange-parent-ui.js','exchange-scores.js','exchange-scores-ui.js','exchange-ui.js','facts.js','sched.js','model.js','hunt.js','planner.js','pit-data.js','pit-sim.js','dispatch.js','spark-prep.js','plan-ui.js','taste.js','hunt-ui.js','park-ui.js','duel-data.js','duel-engine.js','duel-future.js','duel-plan.js','duel-ui.js','ui.js'].map(read).join('\n');
const catalog=JSON.parse(read('catalog.js').replace(/^const DB=/,'').replace(/;\s*$/,''));
const labels=Object.fromEntries(Object.entries(catalog.mon).map(([id,meta])=>[id,meta[0]]));
const capture=moveKeys+shared+'\n'+read('slots.js').split('// Dashboard only.')[0]+'\nconst PC_LABELS='+JSON.stringify(labels)+';\n'+['pusher-read.js','mines.js','breeding.js','nursery.js','exchange-read.js','hunt-read.js','capture.js'].map(read).join('\n');
const readTab='(()=>{'+capture+'\nreturn captureTab()})()';
async function main(){
  const head=read('index.html').replace('<!-- SCORES_PANEL -->',()=>read('exchange-scores.html')).replace('<!-- EXCHANGE_PANEL -->',()=>read('exchange-panel.html')).replace('<!-- PUSHER_PANEL -->',()=>read('pusher-panel.html')).replace('<!-- SLOT_PANEL -->',()=>read('slots-panel.html')).replace('<!-- DUEL_PANEL -->',()=>read('duel-panel.html')).replace('<!-- HUNT_PANEL -->',()=>read('hunt-panel.html')).replace('<!-- TASTE_PANEL -->',()=>read('taste-panel.html'));
  const style=read('ui.css')+'\n'+read('taste.css')+'\n'+read('hunt.css')+'\n'+read('pusher.css')+'\n'+read('slots.css')+'\n'+read('exchange.css')+'\n'+read('exchange-parent.css')+'\n'+read('exchange-scores.css')+'\n'+read('duel.css');
  fs.mkdirSync(extension,{recursive:true});
  for(const f of ['manifest.json','worker.js'])write(extension+f,read(f));
  write(extension+'ui.css',style);
  write(extension+'read.js',readTab);
  write(extension+'app.js',app);
  write(extension+'index.html',head.replace('href="BOOKMARK"','href="#"'));
  const body='void(()=>{'+capture+'\n'+read('bookmark.js')+'})()';
  const {code:short}=await require('terser').minify(body,{ecma:2021});
  if(!short)throw Error('书签脚本生成失败');
  const url='javascript:'+encodeURIComponent(short);
  const local=head.replace('BOOKMARK',()=>url).replace('<link rel="stylesheet" href="ui.css">','<style>'+style+'</style>')
    .replace('<script src="app.js"></script>',()=>'<script>'+app.replace(/<\/script/gi,'<\\/script')+'</script>');
  write('挂机看板.html',local);
  console.log('看板已生成，书签长度为',url.length);
}
main().catch(e=>{console.error(e);process.exitCode=1});
