// Keep the browser prompt tied to an explicit tap. iOS needs the Share menu.
(() => {
  const get=id=>document.getElementById(id);
  const links=document.querySelectorAll('.installLink');
  const help=get('installHelp'),now=get('installNow');
  const standalone=matchMedia('(display-mode: standalone)');
  const mobileAndroid=/Android/i.test(navigator.userAgent);
  const preview=location.protocol==='file:'||typeof previewWatches!=='undefined';
  let promptEvent,installed=false;
  function refreshInstall(){
    const hidden=installed||standalone.matches||navigator.standalone===true;
    for(const button of links)button.hidden=hidden;
    now.hidden=hidden||!promptEvent;
    if(hidden&&help.open)help.close();
  }
  function platform(android){
    get('installIOS').setAttribute('aria-pressed',String(!android));
    get('installAndroid').setAttribute('aria-pressed',String(android));
    get('iosSteps').hidden=android;
    get('androidSteps').hidden=!android;
  }
  function instructions(){
    platform(mobileAndroid);
    get('installPreview').hidden=!preview;
    if(!help.open)help.showModal();
  }
  async function install(){
    if(!promptEvent)return instructions();
    const event=promptEvent;
    promptEvent=null;
    refreshInstall();
    try{
      await event.prompt();
      const choice=await event.userChoice;
      if(choice.outcome==='accepted'&&help.open)help.close();
    }catch{instructions()}
  }
  for(const link of links)link.onclick=install;
  now.onclick=install;
  get('installIOS').onclick=()=>platform(false);
  get('installAndroid').onclick=()=>platform(true);
  get('installClose').onclick=()=>help.close();
  help.onclick=e=>{
    if(e.target!==help)return;
    const box=help.getBoundingClientRect();
    if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)help.close();
  };
  window.addEventListener('beforeinstallprompt',event=>{
    if(preview)return;
    event.preventDefault();
    promptEvent=event;refreshInstall();
  });
  window.addEventListener('appinstalled',()=>{
    installed=true;promptEvent=null;refreshInstall();
  });
  standalone.addEventListener?.('change',refreshInstall);
  refreshInstall();
  if(!preview&&window.isSecureContext&&'serviceWorker' in navigator){
    navigator.serviceWorker.register('/sw.js').catch(()=>{/* The online editor still works. */});
  }
})();
