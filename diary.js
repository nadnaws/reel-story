// A remembered public handle is independent of the editable story byline.
(() => {
  const dialog=$('welcome'),input=$('handle'),list=$('watchList');
  const demo=typeof previewWatches!=='undefined';
  const key=demo?'premiere.preview.username':'premiere.letterboxd.username';
  const valid=user=>/^[a-z0-9_]{1,40}$/i.test(user);
  const shell=$('welcomeShell'),opening=$('opening'),returnIntro=$('returnIntro');
  let pending,introTimer,activeIntro,exitAnimation;
  const guide=[
    ['What’s Premiere?', 'Turn your Letterboxd reviews, lists and profile into Instagram Stories.'],
    ['Pick a film', 'Enter your username to see recent watches, or paste a Letterboxd link.'],
    ['Make it yours', 'Drag the poster, pinch to resize or swipe the background. Then tap Share story.']
  ];
  // Increment only for a feature announcement, independently of deployments.
  const edition=6;
  const highlights=[
    ['Fold', 'Turn a still into a folded photo. The paper picks up a tint from your artwork.'],
    ['Lucent', 'See your scene bend along a curved glass edge above your review.'],
    ['Jewel', 'Make a collectible CD cover and choose the tint of its reflective background.']
  ];
  const seenKey=demo?'premiere.preview.features':'premiere.features';
  const spot=$('spotlight');
  let step=0,newsPending=false,swipe;
  function featureMarker(write=false){
    for(const storage of ['localStorage','sessionStorage']){
      try{
        if(write){globalThis[storage].setItem(seenKey,String(edition));return}
        const value=Number(globalThis[storage].getItem(seenKey));
        if(value>0)return value;
      }catch{/* Private windows may only allow session storage. */}
    }
    return 0;
  }
  // Use local sample images and the real templates without reading the user's draft.
  async function illustrate(){
    const [poster,bg]=await Promise.all([load('assets/poster.jpg'),load('assets/still.jpg')]);
    if(spot.hidden)return;
    const film=sample();
    const d={...film,type:'review',title:film.ti,user:film.us,year:film.yr,dir:film.dr,
      date:film.dt,review:film.rv,poster,bg};
    const fan=$('storyFan');
    fan.replaceChildren();
    for(const style of ['vertical','quote','cardreview']){
      const card=document.createElement('canvas');
      card.width=288;card.height=512;
      const c=card.getContext('2d');
      c.scale(card.width/W,card.height/H);
      X[style](c,d);fan.append(card);
    }
    const rating=document.createElement('canvas');
    rating.width=226;rating.height=40;
    starRow(rating.getContext('2d'),d,0,20,17,'left');
    $('spotRating').replaceChildren(rating);
  }
  function showSlide(index){
    const forward=index>step;
    step=index;
    spot.dataset.page=String(step);
    $('spotTitle').textContent=guide[step][0];
    $('spotText').textContent=guide[step][1];
    $('spotBack').hidden=step===0;
    $('spotLabel').textContent=step===guide.length-1?'Get started':'Next';
    Array.from($('spotSteps').children).forEach((b,i)=>b.setAttribute('aria-current',String(i===step)));
    reveal($('spotCopy'),{opacity:0,transform:'translateX('+(forward?16:-16)+'px)'},260);
  }
  function showSpot(news){
    newsPending=false;
    shell.hidden=true;spot.hidden=false;dialog.scrollTop=0;
    dialog.setAttribute('aria-labelledby','spotTitle');
    $('spotSteps').hidden=$('spotSkip').hidden=$('spotText').hidden=news;
    $('spotNews').hidden=!news;
    if(news){
      spot.dataset.page='news';
      $('spotTitle').textContent='What’s new';
      $('spotBack').hidden=true;
      $('spotLabel').textContent='Continue';
      $('spotNews').replaceChildren();
      for(const [title,detail] of highlights.slice(0,featureMarker()===5?1:highlights.length)){
        const item=document.createElement('li'),name=document.createElement('strong');
        name.textContent=title;item.append(name,detail);$('spotNews').append(item);
      }
    }else{
      $('spotSteps').replaceChildren();
      guide.forEach(([title],i)=>{
        const b=document.createElement('button');
        b.type='button';b.setAttribute('aria-label','Slide '+(i+1)+' of '+guide.length+', '+title);
        b.onclick=()=>showSlide(i);$('spotSteps').append(b);
      });
      showSlide(0);
    }
    $('spotTitle').focus({preventScroll:true});
    reveal(spot,{opacity:0,transform:'translateY(8px)'},280);
    featureMarker(true);
    illustrate();
  }
  function dismissSpot(){
    spot.hidden=true;shell.hidden=false;dialog.scrollTop=0;
    dialog.setAttribute('aria-labelledby','welcomeTitle');
    $('welcomeTitle').focus({preventScroll:true});
    reveal(shell,{opacity:0,transform:'translateY(8px)'},260);
  }
  function moveSlide(by){
    if(spot.dataset.page==='news'||step+by<0||step+by>=guide.length)return;
    showSlide(step+by);
  }
  $('spotNext').onclick=()=>{
    if(spot.dataset.page==='news'||step===guide.length-1)dismissSpot();
    else moveSlide(1);
  };
  $('spotBack').onclick=()=>moveSlide(-1);
  $('spotSkip').onclick=dismissSpot;
  dialog.onkeydown=e=>{
    if(!spot.hidden&&(e.key==='ArrowRight'||e.key==='ArrowLeft')){
      e.preventDefault();moveSlide(e.key==='ArrowRight'?1:-1);
    }
  };
  spot.onpointerdown=e=>{
    swipe=e.isPrimary&&!e.target.closest('button')?e:null;
  };
  spot.onpointercancel=()=>{swipe=null};
  spot.onpointerup=e=>{
    if(!swipe||swipe.pointerId!==e.pointerId)return;
    const dx=e.clientX-swipe.clientX,dy=e.clientY-swipe.clientY;
    swipe=null;
    if(Math.abs(dx)>Math.max(36,Math.abs(dy)*1.4))moveSlide(dx<0?1:-1);
  };
  // Run the CSS logo from the first frame. A clip only takes over if it
  // starts promptly, so offline launches and blocked autoplay stay on time.
  const film=$('openingFilm');
  function stopFilm(){
    film.onended=film.onwaiting=film.onerror=null;
    film.classList.remove('playing');
    film.pause();
    film.removeAttribute('src');
    film.load();
  }
  function playFilm(first){
    if(navigator.connection?.saveData||!film.canPlayType('video/mp4'))return;
    const started=Date.now();
    film.muted=true;
    film.src=first?'assets/intro-first.mp4':'assets/intro-returning.mp4';
    film.onerror=stopFilm;
    film.play().then(()=>{
      if(!activeIntro)return;
      if(Date.now()-started>350)return stopFilm();
      // Once playback starts, wait for the actual last frame. The original
      // timer still bounds a stalled or interrupted clip.
      film.onended=()=>finishIntro(true);
      film.onwaiting=stopFilm;
      film.classList.add('playing');
    }).catch(()=>{if(activeIntro)stopFilm()});
  }
  let logoFlight;
  function finishArrival(){
    logoFlight?.cancel();
    logoFlight=null;
    shell.classList.remove('arriving');
  }
  shell.addEventListener('animationend',event=>{
    if(event.animationName==='introDissolve')finishArrival();
  });
  function finishIntro(animate=false){
    if(!activeIntro)return;
    clearTimeout(introTimer);
    const move=animate&&dialog.open&&!reducedMotion.matches;
    const from=move&&$('openingBrand').getBoundingClientRect();
    activeIntro.hidden=true;activeIntro=null;
    if(film.hasAttribute('src'))stopFilm();
    if(!dialog.open)return;
    if(newsPending)return showSpot(true);
    shell.hidden=false;
    $('welcomeTitle').focus({preventScroll:true});
    if(!move)return;

    // Use the actual header position, including the safe area and short screens.
    const brand=$('welcomeBrand'),to=brand.getBoundingClientRect();
    if(from.width&&to.width&&brand.animate){
      const dx=from.left+from.width/2-to.left-to.width/2;
      const dy=from.top+from.height/2-to.top-to.height/2;
      const transform='translate('+dx+'px,'+dy+'px) scale('+from.width/to.width+')';
      // Carry the last frame's glow into the header as the diary comes into focus.
      shell.classList.add('arriving');
      logoFlight=brand.animate([
        {transform,color:'#fff2df',textShadow:'-.04em 0 .09em #ff692d99,.04em 0 .09em #80daff66'},
        {transform:'none',color:'inherit',textShadow:'none'}
      ],{duration:610,easing:'cubic-bezier(.42,0,.18,1)'});
    }
  }
  function startIntro(intro){
    if(reducedMotion.matches||activeIntro)return;
    const duration=intro===opening?2870:2230;
    intro.style.setProperty('--intro-time',duration+'ms');
    intro.append($('ident'));
    activeIntro=intro;
    shell.hidden=true;spot.hidden=true;intro.hidden=false;
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
    intro.focus({preventScroll:true});
    introTimer=setTimeout(()=>{
      // Playback can start up to 350 ms late. Allow a little extra time for
      // the ended event without delaying CSS-only or blocked launches.
      if(film.onended)introTimer=setTimeout(()=>finishIntro(true),600);
      else finishIntro(true);
    },duration);
    playFilm(intro===opening);
  }
  opening.onclick=returnIntro.onclick=()=>finishIntro();
  dialog.oncancel=event=>{
    if(activeIntro){event.preventDefault();finishIntro()}
    else if(!spot.hidden){event.preventDefault();dismissSpot()}
  };
  reducedMotion.addEventListener?.('change',event=>{
    if(event.matches){finishIntro();finishArrival();finishExit()}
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
    finishArrival();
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
    if(!picking)finishArrival();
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
    if(spot.hidden)dialog.scrollTop=0;
    if(dialog.open&&!shell.hidden)$('welcomeTitle').focus({preventScroll:true});
  }
  function open(launch=false,guideNeeded=false){
    finishExit();finishArrival();
    setMenu(false);
    // Select the initial surface before showModal can focus or paint the picker.
    shell.hidden=true;
    screen(!!diaryUsername);
    if(launch&&diaryUsername)startIntro(returnIntro);
    if(!activeIntro){
      shell.hidden=guideNeeded||newsPending;
      if(!dialog.open)dialog.showModal();
      if(guideNeeded||newsPending)showSpot(newsPending);
    }
    if(diaryUsername)lookup(diaryUsername);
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
    meta.textContent=[entry.year,watched].filter(Boolean).join('  ·  ');
    if(watched)button.setAttribute('aria-label',[entry.title,entry.year,'Watched '+watched,
      entry.rating&&entry.rating+' out of 5',entry.liked&&'Liked',entry.rewatch&&'Rewatched'].filter(Boolean).join(', '));
    copy.append(title,meta);
    if(entry.rating||entry.liked||entry.rewatch){
      const icons=document.createElement('canvas');
      icons.width=Math.ceil(ratingWidth(entry,15))+4;icons.height=34;
      icons.style.width=icons.width/2+'px';
      icons.setAttribute('role','img');
      icons.setAttribute('aria-label',[entry.rating?entry.rating+' out of 5':'',entry.liked?'Liked':'',entry.rewatch?'Rewatched':''].filter(Boolean).join(', '));
      starRow(icons.getContext('2d'),entry,2,17,15,'left');copy.append(icons);
    }
    const arrow=document.createElement('span');arrow.className='watchArrow';arrow.setAttribute('aria-hidden','true');
    button.append(cover,copy,arrow);
    button.onclick=()=>{
      cancelImport();
      applyImport({...entry,type:'review',user:diaryUsername},entry.url);
      enterEditor();
      if(!demo)enrichWatch(entry);
    };
    return button;
  }
  // Open the exact diary entry immediately. Fill in additional artwork later,
  // without overriding edits, an upload or another film chosen in the meantime.
  async function enrichWatch({url,tmdbId,year}){
    const draft=state,version=generation;
    try{
      const response=await fetch('/api/story?url='+encodeURIComponent(url),{signal:AbortSignal.timeout(24000)});
      if(!response.ok)return;
      const film=await response.json();
      if(state!==draft||version!==generation||state.url!==url||film.type!=='review')return;
      // Keep the diary poster if a cached or incomplete lookup points elsewhere.
      if(tmdbId ? film.tmdbId!==tmdbId : year&&film.year&&film.year!==year)return;
      if(!film.poster&&!film.backdrops?.length&&!film.avatar&&!film.director&&!film.moreArtwork)return;
      state.posters=[...new Set([state.poster,film.poster,...(film.posters||[])].filter(Boolean))];
      state.backs=film.backdrops||[];state.portraits=film.portraits||[];
      state.poster=film.poster||state.poster;state.bg=state.backs[0]||'';
      state.suggestedCrops=film.suggestedCrops;state.crop=state.suggestedCrops?.[state.bg]||null;
      if(!state.avatarRemoved&&!state.avatar)state.avatar=film.avatar||'';
      if(!state.dr&&film.director)$('dr').value=state.dr=film.director;
      loadMedia();persist();
      moreBackdrops(film.moreArtwork);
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
    cancel();finishIntro();finishArrival();
    if(!exitAnimation)list.replaceChildren();
  };
  $('recentBtn').onclick=()=>open();
  try{
    const saved=localStorage.getItem(key);
    if(saved&&valid(saved))setUser(saved);
  }catch{/* Keep manual entry available without persistent storage. */}
  if(demo)$('rememberNote').textContent='Offline preview · Enter @cinephile to try four sample films. Your username is saved in this browser.';
  async function launch(){
    const seen=featureMarker();
    // Older installations have no feature marker. Reuse the editor's existing
    // draft read for guests, without holding up a saved diary or a slow database.
    let returning=!!(seen||diaryUsername);
    if(!returning){
      shell.hidden=true;
      dialog.showModal();
      returning=await Promise.race([
        restoredDraft,new Promise(resolve=>setTimeout(()=>resolve(false),300))
      ]);
      if(!dialog.open)return;
    }
    newsPending=!!returning&&seen<edition&&highlights.length>0;
    open(true,!returning);
  }
  const ready=()=>document.body.classList.remove('launching');
  if(!demo||location.hash!=='#list')launch().finally(ready);
  else ready();
})();
