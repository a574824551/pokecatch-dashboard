// Each toolbar click grants only temporary access to the selected tab.
chrome.action.onClicked.addListener(async tab=>{
  if(!tab.url||new URL(tab.url).origin!=='https://pokecatch-online.app'){
    await chrome.action.setBadgeBackgroundColor({color:'#10774d',tabId:tab.id});
    await chrome.action.setBadgeText({text:'游戏页',tabId:tab.id});
    await chrome.action.setTitle({title:'请在已登录的 PokeCatch 游戏标签页点击',tabId:tab.id});
    return;
  }
  await chrome.action.setBadgeText({text:'',tabId:tab.id});
  const url=chrome.runtime.getURL('index.html')+'?tab='+tab.id;
  const existing=(await chrome.tabs.query({currentWindow:true})).find(t=>t.url===url);
  if(existing){await chrome.tabs.update(existing.id,{active:true});await chrome.runtime.sendMessage({refresh:tab.id}).catch(()=>{});}
  else await chrome.tabs.create({url});
});
