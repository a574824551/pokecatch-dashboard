const res=captureTab();
if(res.error){alert(res.error);return}
const download=document.createElement('a');
const url=URL.createObjectURL(new Blob([JSON.stringify(res.result)],{type:'application/json'}));
download.href=url;download.download='PokeCatch-'+res.result.at+'.json';download.click();
setTimeout(()=>URL.revokeObjectURL(url),15000);
