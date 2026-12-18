// A remembered public handle is independent of the editable story byline.
(() => {
  const dialog=$('welcome'),input=$('handle'),list=$('watchList');
  const demo=typeof previewWatches!=='undefined';
  const key=demo?'premiere.preview.username':'premiere.letterboxd.username';
  const valid=user=>/^[a-z0-9_]{1,40}$/i.test(user);
  const shell=$('welcomeShell'),opening=$('opening'),returnIntro=$('returnIntro');
  let pending,introTimer,activeIntro,exitAnimation;
  function finishIntro(animate=false){
    if(!activeIntro)return;
    clearTimeout(introTimer);
    const first=activeIntro===opening;
    const move=!first&&animate&&dialog.open&&!reducedMotion.matches;
    const from=move&&$('openingBrand').getBoundingClientRect();
    activeIntro.hidden=true;activeIntro=null;shell.hidden=false;
    if(!dialog.open)return;
    $('welcomeTitle').focus({preventScroll:true});
    if(first)reveal(shell,{opacity:0,transform:'translateY(6px)'},250);
    if(!move)return;

    // Use the actual header position, including the safe area and short screens.
    const brand=$('welcomeBrand'),to=brand.getBoundingClientRect();
    if(from.width&&to.width&&brand.animate){
      const dx=from.left+from.width/2-to.left-to.width/2;
      const dy=from.top+from.height/2-to.top-to.height/2;
      const transform='translate('+dx+'px,'+dy+'px) scale('+from.width/to.width+')';
      reveal(brand,{opacity:1,transform},420);
    }
    reveal($('welcomeContent'),{opacity:0,transform:'translateY(12px)'},370);
  }
  function startIntro(intro){
    if(reducedMotion.matches||!dialog.open)return;
    const duration=intro===opening?1450:1350;
    if(intro===returnIntro){
      $('openingUser').textContent='@'+diaryUsername;
      intro.setAttribute('aria-label','Welcome back, @'+diaryUsername+'. Skip Premiere intro');
      intro.style.setProperty('--intro-time',duration+'ms');
    }
    activeIntro=intro;
    shell.hidden=true;intro.hidden=false;
    intro.focus({preventScroll:true});
    introTimer=setTimeout(()=>finishIntro(true),duration);
  }
  opening.onclick=returnIntro.onclick=()=>finishIntro();
  dialog.oncancel=event=>{
    if(activeIntro){event.preventDefault();finishIntro()}
  };
  reducedMotion.addEventListener?.('change',event=>{
    if(event.matches){finishIntro();finishExit()}
  });
  function finishExit(){
    if(!exitAnimation)return;
    exitAnimation.onfinish=null;
    exitAnimation.cancel();
    exitAnimation=null;
    dialog.classList.remove('leaving');
    dialog.inert=false;
    list.replaceChildren();
  }
  function enterEditor(){
    // Close synchronously so Other movie can focus the URL field on iOS.
    dialog.close();
    if(reducedMotion.matches||!dialog.animate)return;
    dialog.inert=true;
    dialog.classList.add('leaving');
    exitAnimation=dialog.animate([{opacity:1},{opacity:0}],
      {duration:230,easing:'ease-in-out',fill:'forwards'});
    exitAnimation.onfinish=finishExit;
    reveal(document.querySelector('main'),{opacity:.6,transform:'translateY(9px)'},340);
  }
  function setUser(user){
    diaryUsername=user;
    const label=user?'Recently watched by @'+user:'Recently watched';
    $('recentBtn').setAttribute('aria-label',label);
    $('recentBtn').title=label;
    $('recentBtn').classList.toggle('connected',!!user);
  }
  function status(text='',error=false){
    $('diaryStatus').textContent=text;
    $('diaryStatus').classList.toggle('error',error);
  }
  function busy(on){
    input.readOnly=on;
    $('loadDiary').disabled=$('refreshDiary').disabled=on;
    $('loadLabel').textContent=on?'Finding films…':'See recent films';
    $('refreshDiary').setAttribute('aria-busy',String(on));
  }
  function cancel(){
    pending?.abort();pending=null;busy(false);
  }
  function screen(picking){
    dialog.classList.toggle('picking',picking);
    $('usernameForm').hidden=picking;
    $('diaryTools').hidden=list.hidden=!picking;
    $('forgetUser').hidden=picking||!diaryUsername;
    $('skipWelcome').textContent=picking?'Other movie':diaryUsername?'Back to recent films':'Continue without a username';
    $('currentUser').textContent=diaryUsername?'@'+diaryUsername:'';
    $('welcomeTitle').textContent=picking?'Recently watched':diaryUsername?'Switch account':'Welcome';
    if(!picking){
      const dot=document.createElement('span');dot.textContent='.';$('welcomeTitle').append(dot);
      input.value=diaryUsername;
    }
    status();list.replaceChildren();$('diaryStories').hidden=true;
    dialog.scrollTop=0;
    if(dialog.open&&!shell.hidden)$('welcomeTitle').focus({preventScroll:true});
  }
  function open(launch=false){
    finishExit();
    setMenu(false);
    screen(!!diaryUsername);
    dialog.showModal();
    if(diaryUsername){
      // A launch and the diary fetch run together. Reopening the picker is instant.
      if(launch)startIntro(returnIntro);
      lookup(diaryUsername);
    }
  }
  function watchButton(entry){
    const button=document.createElement('button'),cover=document.createElement('span'),copy=document.createElement('span');
    button.className='watch';cover.className='cover';copy.className='watchCopy';
    cover.setAttribute('aria-hidden','true');cover.textContent=Array.from(entry.title)[0]||'';
    if(entry.poster){
      const img=document.createElement('img');img.alt='';
      img.onerror=()=>img.remove();img.src=imageUrl(entry.poster);cover.append(img);
    }
    const title=document.createElement('strong'),meta=document.createElement('small');
    title.textContent=entry.title;
    const date=new Date(entry.date+'T12:00:00');
    const watched=Number.isNaN(date.getTime())?'':date.toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});
    meta.textContent=[entry.year,watched&&'Watched '+watched].filter(Boolean).join('  ·  ');
    copy.append(title,meta);
    if(entry.rating||entry.liked||entry.rewatch){
      const icons=document.createElement('canvas');
      icons.width=Math.ceil(ratingWidth(entry,17))+4;icons.height=40;
      icons.style.width=icons.width/2+'px';
      icons.setAttribute('role','img');
      icons.setAttribute('aria-label',[entry.rating?entry.rating+' out of 5':'',entry.liked?'Liked':'',entry.rewatch?'Rewatched':''].filter(Boolean).join(', '));
      starRow(icons.getContext('2d'),entry,2,20,17,'left');copy.append(icons);
    }
    const arrow=document.createElement('span');arrow.textContent='›';arrow.className='watchArrow';arrow.setAttribute('aria-hidden','true');
    button.append(cover,copy,arrow);
    button.onclick=()=>{
      cancelImport();
      applyImport({...entry,type:'review',user:diaryUsername},entry.url);
      enterEditor();
      if(!demo)enrichWatch(entry.url);
    };
    return button;
  }
  // Open the exact diary entry immediately. Fill in additional artwork later,
  // without overriding edits, an upload or another film chosen in the meantime.
  async function enrichWatch(url){
    const draft=state,version=generation;
    try{
      const response=await fetch('/api/story?url='+encodeURIComponent(url),{signal:AbortSignal.timeout(24000)});
      if(!response.ok)return;
      const film=await response.json();
      if(state!==draft||version!==generation||state.url!==url||film.type!=='review')return;
      if(!film.poster&&!film.backdrops?.length&&!film.avatar&&!film.director)return;
      state.posters=[...new Set([state.poster,film.poster,...(film.posters||[])].filter(Boolean))];
      state.backs=film.backdrops||[];state.portraits=film.portraits||[];state.crop=null;
      state.poster=film.poster||state.poster;state.bg=state.backs[0]||'';
      if(!state.avatarRemoved&&!state.avatar)state.avatar=film.avatar||'';
      if(!state.dr&&film.director)$('dr').value=state.dr=film.director;
      loadMedia();persist();
      if(pane==='artwork')artwork();
    }catch{/* The public feed already provided the diary entry. */}
  }
  async function lookup(user){
    cancel();
    const task=new AbortController();pending=task;
    const timeout=setTimeout(()=>task.abort(),10000);
    busy(true);status($('usernameForm').hidden?'Loading recent films…':'');
    try{
      let entries,watches;
      if(demo){
        if(user.toLowerCase()!=='cinephile')return status('Use @cinephile for the offline demo. Personal diaries need the hosted app.',true);
        entries=previewWatches;
      }else{
        const response=await fetch('/api/story?recent='+encodeURIComponent(user),{signal:task.signal});
        const data=await response.json();
        if(pending!==task)return;
        if(!response.ok)return status(data.error||'Could not load this public diary.',true);
        if(!Array.isArray(data.entries))throw Error('Invalid diary');
        entries=data.entries;watches=data.watches;
      }
      if(!diaryUsername)startIntro(opening);
      setUser(user);
      screen(true);
      const messages=[];
      try{localStorage.setItem(key,user)}catch{messages.push('Browser storage is unavailable. This username will only last until you leave.')}
      if(!entries.length)messages.push('No recent public films. Choose Other movie to paste a link.');
      if(demo)messages.push('Offline sample diary');
      status(messages.join(' '));
      for(const entry of entries.slice(0,4))list.append(watchButton(entry));
      list.scrollTop=0;
      const logs=(watches||entries).filter(e=>e.date).map(({title,date,year,rating,liked,rewatch,poster})=>
        ({title,date,year,rating,liked,rewatch,poster}));
      $('diaryStories').hidden=!logs.length;
      $('lastFour').hidden=logs.length<4;
      const openSummary=style=>{
        cancelImport();
        const month=logs[0].date.slice(0,7);
        applyImport({type:'summary',user,avatar:entries[0]?.avatar,logs,month,style,
          posters4:summaryCovers(logs,style,month)},'https://letterboxd.com/'+user+'/');
        enterEditor();
      };
      $('lastFour').onclick=()=>openSummary('lastfour');
      $('monthly').onclick=()=>openSummary('monthly');
    }catch{
      if(pending===task)status('Could not load your recent films. Try again or continue to the editor.',true);
    }finally{
      clearTimeout(timeout);
      if(pending===task){pending=null;busy(false)}
    }
  }
  $('usernameForm').onsubmit=e=>{
    e.preventDefault();
    const user=input.value.trim().replace(/^@/,'').replace(/^(?:https?:\/\/)?(?:www\.)?letterboxd\.com\//i,'').replace(/\/$/,'');
    if(!valid(user))return status('Enter just your Letterboxd username, like @cinephile.',true);
    input.blur();lookup(user);
  };
  $('switchUser').onclick=()=>{cancel();screen(false);input.focus();input.select()};
  $('openProfile').onclick=()=>{
    if(!diaryUsername)return;
    cancel();enterEditor();
    $('u').value='https://letterboxd.com/'+diaryUsername+'/';
    importLink();
  };
  $('refreshDiary').onclick=()=>lookup(diaryUsername);
  $('forgetUser').onclick=()=>{
    cancel();
    try{localStorage.removeItem(key)}catch{return status('Could not clear this browser’s saved username.',true)}
    setUser('');screen(false);status('Username forgotten. Your story draft is unchanged.');
  };
  $('skipWelcome').onclick=()=>{
    cancel();
    if(!$('usernameForm').hidden&&diaryUsername){screen(true);lookup(diaryUsername);return}
    const paste=$('usernameForm').hidden;
    enterEditor();
    if(paste){
      cancelImport();$('u').value='';$('u').focus();
    }
  };
  dialog.onclose=()=>{
    if(dialog.open)return;
    cancel();finishIntro();
    if(!exitAnimation)list.replaceChildren();
  };
  $('recentBtn').onclick=()=>open();
  try{
    const saved=localStorage.getItem(key);
    if(saved&&valid(saved))setUser(saved);
  }catch{/* Keep manual entry available without persistent storage. */}
  if(demo)$('rememberNote').textContent='Offline preview · Enter @cinephile to try four sample films. Your username is saved in this browser.';
  if(!demo||location.hash!=='#list')open(true);
})();
