'use strict';
// Picker order doubles as the default for new stories and retired styles.
// Keep the saved keys stable when changing the labels.
const films={
  cardreview:'Spotlight',diary:'Diary',ticket:'Ticket',vertical:'Spine',
  ...reviewDesigns.names,
  score:'Score',quote:'Quote',duotone:'Tint',sticker:'Inset',
  poster:'Cover',backdrop:'Still',backdrop2:'Minimal'
};
const firstFilm=Object.keys(films)[0];
const profiles={editorial:'Editorial',marquee:'Marquee'};
const summaries={lastfour:'Last four',monthly:'Monthly recap'};
const lists={collection:'Collection',ranked:'Ranked',paper:'Paper'};
const palettes={'#ff8047':'Tangerine','#ffd062':'Gold','#6ce5a3':'Mint','#67c5ff':'Sky','#b99aff':'Lilac','#ff8ab1':'Pink','#fffaf2':'Ivory'};
const fields=['ty','ti','us','yr','dr','dt','rv','it','s1','s2','s3','lbl'];
const mobile=matchMedia('(max-width:760px),(any-pointer:coarse)');
const scrollPane=document.querySelector('.scroll');
const canvas=$('out');
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const transitions=new WeakMap();
function reveal(el,from,duration=190,delay=0){
  transitions.get(el)?.cancel();
  if(reducedMotion.matches||!el.animate)return;
  transitions.set(el,el.animate([from,{opacity:1,transform:'none'}],
    {duration,delay,fill:'backwards',easing:'cubic-bezier(.2,.75,.25,1)'}));
}
const recent=[],future=[],cache=new Map();
let diaryUsername='';
const sampleUrl='https://letterboxd.com/film/past-lives/';
const today=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)};
function blank(){
  return {url:'',ty:'review',ti:'',us:'',yr:'',dr:'',dt:today(),rv:'',it:'',s1:'',s2:'',s3:'',lbl:'',
    liked:false,rewatch:false,rating:0,logs:[],month:'',font:'serif',diaryFont:'hand',jewelFont:'sans',foldFont:'sans',lucentFont:'sans',jewelColor:'#b9cce1',spineDark:false,style:firstFilm,color:'#ff8047',poster:'',bg:'',avatar:'',posters:[],backs:[],portraits:[],crop:null,favorites:[],stills:[]};
}
function sample(){
  return {...blank(),url:sampleUrl,ty:'film',ti:'Past Lives',yr:'2023',dr:'Celine Song',us:'cinephile',rv:'Some people stay with you, even when they don’t.',rating:4.5,liked:true,
    poster:'assets/poster.jpg',bg:'assets/still.jpg',posters:['assets/poster.jpg'],backs:['assets/still.jpg']};
}
let state=sample(),accent=null,clipped=false,pane='styles',generation=0;
let lastEdit='',lastTime=0,importId=0,request,thumbTimer,drawId,toastId,noticeId,favTimer,saveTimer,db;
function toast(msg){
  $('toast').textContent=msg;clearTimeout(toastId);
  toastId=setTimeout(()=>$('toast').textContent='',3400);
}
function notice(msg='',error=false,busy=false){
  clearTimeout(noticeId);$('det').textContent=msg;$('det').classList.toggle('error',error);
  if(!busy)noticeId=setTimeout(()=>$('det').textContent='',error?6500:3800);
}
function isSummary(){return state.ty==='summary'}
function templates(){return isSummary()?summaries:state.ty==='profile'?profiles:state.ty==='list'?lists:films}
function isFilm(){return templates()===films}
function ensureStyle(){
  if(state.style==='acid'&&isFilm()){
    state.style='fold';
    if(state.acidFont)state.foldFont=state.acidFont;
    delete state.acidFont;
  }
  if(!Object.hasOwn(templates(),state.style))state.style=Object.keys(templates())[0];
}
function pressed(b,on){b.setAttribute('aria-pressed',String(!!on))}
function remember(group=''){
  const now=Date.now();
  if(!group||group!==lastEdit||now-lastTime>750){
    recent.push({...state});if(recent.length>40)recent.shift();
  }
  lastTime=now;lastEdit=group;future.length=0;
}
function usesFilmAvatar(style){
  return style==='vertical'||Object.hasOwn(reviewDesigns.names,style);
}
function change(patch,group=''){
  remember(group);Object.assign(state,patch);
  if(patch.ty||patch.style)ensureStyle();
  // A draft opened in a different style may only have the reviewer's handle.
  if(usesFilmAvatar(patch.style)&&!loading&&!media.avatar&&!state.avatarRemoved){
    loadFilmAvatar(generation);
  }
  refresh();persist();
}
function restore(stack,other){
  if(!stack.length)return;
  cancelImport();other.push(state);state={...stack.pop()};lastEdit='';
  ensureStyle();sync();persist();
}
$('undo').onclick=()=>restore(recent,future);
$('redo').onclick=()=>restore(future,recent);
function newStory(){
  cancelImport();remember();state=blank();state.us=diaryUsername;ensureStyle();selectPane('text');sync();persist();
  toast('New story started. Undo to restore your draft.');
}
$('mobileNew').onclick=$('reset').onclick=newStory;

// Only the most recent draft is persisted. Images from uploads are downscaled first.
function persist(){
  clearTimeout(saveTimer);$('saved').textContent='';
  if(!db)return;
  saveTimer=setTimeout(saveNow,350);
}
function saveNow(){
  clearTimeout(saveTimer);
  if(!db)return;
  try{
    const tx=db.transaction('drafts','readwrite');
    tx.objectStore('drafts').put(state,'current');
    tx.oncomplete=()=>$('saved').textContent='Saved on this device';
    tx.onabort=()=>$('saved').textContent='Draft could not be saved';
  }catch{$('saved').textContent='Storage unavailable'}
}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&lastTime)saveNow()});
function openDraft(found){
  try{
    const req=indexedDB.open('premiere-editor',1);
    req.onerror=req.onblocked=()=>found(false);
    req.onupgradeneeded=()=>req.result.createObjectStore('drafts');
    req.onsuccess=()=>{
      db=req.result;
      const read=db.transaction('drafts').objectStore('drafts').get('current');
      read.onerror=()=>found(false);
      read.onsuccess=()=>{
        found(!!read.result);
        if(lastTime){persist();return}
        const d=read.result;
        if(!d||request||$('u').value!==sampleUrl||!['review','film','list','profile','summary'].includes(d.ty))return;
        state={...blank(),...d};ensureStyle();sync();$('saved').textContent='Saved on this device';
      };
    };
  }catch{found(false)}
}
function imageUrl(src){
  if(!src||src.startsWith('data:image/')||src==='assets/poster.jpg'||src==='assets/still.jpg')return src;
  return '/api/img?u='+encodeURIComponent(src);
}
// The strip uses thumbnails. Decode only the chosen originals at full size.
function tmdbSize(src,size){
  if(src.startsWith('https://assets.fanart.tv/fanart/'))return src.replace('/fanart/','/preview/');
  return src.replace(/^(https:\/\/image\.tmdb\.org\/t\/p\/)(?:original|w780|w1280)\//,'$1'+size+'/');
}
function isOriginal(src){
  return src.startsWith('https://image.tmdb.org/t/p/original/')||
    src.startsWith('https://assets.fanart.tv/fanart/')||src.startsWith('https://miseenscenecompany.com/');
}
// TMDB serves canvas-safe images directly. Keep the same-origin route for
// restricted networks, unsupported CDNs and Letterboxd artwork.
function setImageSource(img,src,failed){
  const local=imageUrl(src);
  if(src.startsWith('https://image.tmdb.org/t/p/')&&local.startsWith('/api/')){
    img.crossOrigin='anonymous';
    img.referrerPolicy='no-referrer';
    img.onerror=()=>{img.onerror=failed;img.src=local};
    img.src=src;
  }else{
    img.onerror=failed;img.src=local;
  }
}
function requestImage(src,priority){
  const img=new Image();
  let cancel;
  const promise=new Promise(resolve=>{
    const timer=setTimeout(()=>cancel(),15000);
    function finish(result){clearTimeout(timer);img.onload=img.onerror=null;resolve(result)}
    cancel=()=>{finish(null);img.removeAttribute?.('src')};
    img.decoding='async';img.fetchPriority=priority;
    img.onload=async()=>{
      // Decode off the rendering path before handing a large still to canvas.
      try{await img.decode?.()}catch{/* A loaded image can still be drawn on older browsers. */}
      finish(img);
    };
    setImageSource(img,src,()=>finish(null));
  });
  promise.cancel=cancel;
  return promise;
}
function load(src){
  if(!src)return Promise.resolve(null);
  if(cache.has(src)){
    const hit=cache.get(src);
    cache.delete(src);cache.set(src,hit);
    return hit;
  }
  const promise=requestImage(src,'high');
  cache.set(src,promise);
  // Keep only three decoded originals on phones. Thumbnails have a separate budget.
  const originals=[...cache.keys()].filter(isOriginal);
  if(originals.length>3)cache.delete(originals[0]);
  if(cache.size>12)cache.delete(cache.keys().next().value);
  promise.then(img=>{if(!img&&cache.get(src)===promise)cache.delete(src)});
  return promise;
}
const miniatures=new Map();
function thumbnail(src,portrait,priority='high'){
  const small=tmdbSize(src,portrait?'w185':'w300');
  if(small===src)return;
  if(miniatures.has(small))return miniatures.get(small);
  const task=requestImage(small,priority);
  miniatures.set(small,task);
  if(miniatures.size>6)miniatures.delete(miniatures.keys().next().value);
  task.then(img=>{if(!img&&miniatures.get(small)===task)miniatures.delete(small)});
  return task;
}
function warmNeighbours(){
  if(!usesBackdrop()||state.backs.length<2||navigator.connection?.saveData||
    /2g/.test(navigator.connection?.effectiveType))return;
  const n=state.backs.length,i=state.backs.indexOf(selectedArt('bg'));
  if(i<0)return;
  for(const step of [-1,1]){
    const src=state.backs[(i+n+step)%n];
    if(!cache.has(src))thumbnail(src,state.portraits.includes(src),'low');
  }
}
let media={},loading=false,avatarRequest;
const pendingArt={poster:null,bg:null};
function artBusy(){return !!(pendingArt.bg||pendingArt.poster)}
function selectedArt(key){return pendingArt[key]?.src||state[key]}
function cancelArt(key){
  const task=pendingArt[key];
  pendingArt[key]=null;
  if(!task||task.src===pendingArt[key==='bg'?'poster':'bg']?.src)return;
  const original=cache.get(task.src);
  if(original?.cancel&&isOriginal(task.src)){
    cache.delete(task.src);original.cancel();
  }
}
function markArt(key,scroll=false){
  if(pane!=='artwork')return;
  const strip=$(key==='poster'?'pp':'bd');
  const items=key==='poster'?state.posters:state.backs;
  if(strip.artItems!==items)return;
  const selected=items.indexOf(selectedArt(key));
  for(let i=0;i<strip.children.length;i++){
    const b=strip.children[i],chosen=i===selected;
    if(!chosen&&b.getAttribute?.('aria-pressed')==='false')continue;
    pressed(b,chosen);
    b.setAttribute('aria-busy',String(chosen&&!!pendingArt[key]));
    if(key==='bg'&&b.firstElementChild)frameThumbnail(b.firstElementChild,chosen&&state.bg===selectedArt(key)?state.crop:null);
    if(chosen&&scroll)b.scrollIntoView?.({block:'nearest',inline:'center',behavior:reducedMotion.matches?'instant':'smooth'});
  }
}
// A tap changes only its own layer. Keep the last good image until the new
// thumbnail is visible and commit the selection only once the original succeeds.
async function chooseArt(key,src,tile,initial=false,scroll=false){
  if(!src||(!initial&&request))return;
  if(pendingArt[key]?.src===src&&!initial)return;
  if(pendingArt[key]?.src!==src)cancelArt(key);
  if(!initial&&src===state[key]&&media[key]){
    markArt(key);setActions();schedule();return;
  }
  const job=pendingArt[key]={src};
  clearTimeout(prepareTimer);
  const portrait=key==='poster'||state.portraits.includes(src);
  const show=img=>{
    if(pendingArt[key]!==job||!img)return;
    job.preview=img;schedule();
  };
  const cached=cache.has(src);
  if(!cached&&tile?.naturalWidth&&tile.naturalWidth<=300){
    // The gallery sizes its <img> with CSS. Copy its native pixels for cover().
    const small=document.createElement('canvas');
    small.width=tile.naturalWidth;small.height=tile.naturalHeight;
    small.getContext('2d').drawImage(tile,0,0);
    show(small);
  }else if(!cached)thumbnail(src,portrait)?.then(show);
  markArt(key,scroll);setActions();
  let image=await load(src);
  if(pendingArt[key]!==job)return;
  if(!image&&key==='poster'&&src.startsWith('https://image.tmdb.org/t/p/original/')){
    image=await load(tmdbSize(src,'w780'));
    if(pendingArt[key]!==job)return;
  }
  if(!image&&initial&&key==='bg'&&portrait){
    const wide=state.backs.find(s=>!state.portraits.includes(s)&&!s.startsWith('data:'));
    if(wide){
      state.bg=wide;state.crop=state.suggestedCrops?.[wide]||null;persist();
      return chooseArt(key,wide,null,true);
    }
  }
  pendingArt[key]=null;
  if(image){
    media[key]=image;
    if(!initial&&state[key]!==src)change(key==='bg'?{bg:src,crop:state.suggestedCrops?.[src]||null}:{poster:src});
  }else toast('This '+(key==='bg'?'backdrop':'poster')+' could not load. Try another.');
  markArt(key);setActions();schedule();
}

// Avoid re-fetching a missing picture on every edit to the favorites list.
const missingPictures=new WeakSet();
async function loadAvatar(version,delay){
  if(state.ty==='list'||state.avatarRemoved)return null;
  const source=state.avatar||'',user=state.us.trim().replace(/^@/,'');
  const photo=await load(source);
  const filmPhoto=usesFilmAvatar(state.style)&&!(state.url===sampleUrl&&user==='cinephile');
  if(version!==generation||photo||!(state.ty==='profile'||isSummary()||filmPhoto)||source.startsWith('data:')||
    missingPictures.has(state)||typeof previewWatches!=='undefined'||
    !/^[a-z0-9_]{1,40}$/i.test(user))return photo;
  // Manual profile edits and older drafts may have a username but no picture.
  if(delay)await new Promise(resolve=>setTimeout(resolve,delay));
  if(version!==generation)return null;
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),10500);
  avatarRequest=controller;
  try{
    const url='/api/story?avatar='+encodeURIComponent(user)+(source?'&retry=1':'');
    const response=await fetch(url,{signal:controller.signal});
    if(!response.ok)return null;
    const {avatar}=await response.json();
    if(version!==generation)return null;
    if(!avatar||avatar===source){missingPictures.add(state);return null}
    const image=await load(avatar);
    if(!image||version!==generation)return null;
    state.avatar=avatar;persist();
    return image;
  }catch{return null}
  finally{clearTimeout(timeout);if(avatarRequest===controller)avatarRequest=null}
}
async function loadFilmAvatar(version,delay=0){
  loading=true;setActions();
  const avatar=await loadAvatar(version,delay);
  if(version!==generation)return;
  media.avatar=avatar;loading=false;
  $('remove').hidden=!state.avatar;
  setActions();schedule();
}
async function loadMedia(avatarDelay=0){
  avatarRequest?.abort();
  $('photoStatus').textContent='';
  const version=++generation,film=isFilm();
  for(const key of ['poster','bg']){
    if(!film||state[key]!==pendingArt[key]?.src)cancelArt(key);
  }
  media={};loading=true;setActions();schedule();
  if(film){
    // Resolve independent layers as they arrive, including on the first import.
    const artwork=['poster','bg'].map(key=>chooseArt(key,state[key],null,true));
    await Promise.all([...artwork,loadFilmAvatar(version,avatarDelay)]);
    return;
  }
  const stills=state.ty==='profile'?state.stills.map(load):[];
  const [avatar,...favs]=await Promise.all([loadAvatar(version,avatarDelay),...state.favorites.map(load)]);
  if(version!==generation)return;
  media={avatar,favs};loading=false;setActions();schedule();
  if(stills.length){
    media.stillsPending=true;setActions();
    const frames=await Promise.all(stills);
    if(version!==generation)return;
    media.stills=frames;media.stillsPending=false;setActions();schedule();
  }
  $('remove').hidden=!state.avatar;
  $('photoStatus').textContent=(state.ty==='profile'||isSummary())&&!avatar&&!state.avatarRemoved?
    'No public picture loaded. Upload a photo or keep your initial.':'';
}
function setActions(){
  const busy=loading||artBusy()||!!request||!!posterDrag?.moved;
  for(const id of ['sh','export','jpg','png','copy'])$(id).disabled=(state.style==='marquee'&&!!media.stillsPending)||busy;
  $('movePoster').hidden=!['cardreview','diary','vertical','score','sticker','poster'].includes(state.style);
  $('movePoster').disabled=busy||!media.poster;
  $('frame').setAttribute('aria-busy',String(artBusy()));
  $('reframe').disabled=loading||!!pendingArt.bg||!!request||!media.bg;
  $('expandBtn').disabled=loading&&isSummary();
  $('frame').disabled=loading&&isSummary();
  $('go').disabled=!!request;
  $('go').setAttribute('aria-busy',String(!!request));
}
function data(crop=state.crop){
  const s=state,poster=pendingArt.poster?.preview||media.poster,bg=pendingArt.bg?.preview||media.bg;
  const user=s.us.trim().replace(/^@+/,'')||'you';
  return {type:s.ty,title:s.ty==='profile'?'@'+user:s.ti.trim()||'Untitled',user,year:s.yr,dir:s.dr,date:s.dt,
    rating:s.rating,liked:s.liked,rewatch:s.rewatch,logs:s.logs,month:s.month,fromFile:s.fromFile,review:s.rv.trim(),items:s.it.split('\n').map(x=>x.trim()).filter(Boolean).slice(0,s.ty==='list'?10:4),
    label:(s.lbl||'Four favorites').toUpperCase(),stats:[[s.s1,'Films'],[s.s2,'This year'],[s.s3,'Lists']],
    poster,bg:bg||poster,crop:media.bg&&!pendingArt.bg?.preview?crop:null,avatar:media.avatar,spineDark:s.spineDark,favs:media.favs||[],stills:media.stills||[]};
}
// Split on rendered line boundaries so each page stays inside the review area.
let slide=0,slides=[],paginationKey='';
function fontKey(style){
  if(['jewel','fold','lucent'].includes(style))return style+'Font';
  return style==='diary'?'diaryFont':'font';
}
function reviewFont(style){return state[fontKey(style)]||'sans'}
function accentKey(style){return style==='jewel'?'jewelColor':'color'}
function storyAccent(style){return state[accentKey(style)]||'#b9cce1'}
function paginate(){
  const key=JSON.stringify([state.style,reviewFont(state.style),state.rv,state.ti,!!(state.rating||state.liked||state.rewatch)]);
  if(key===paginationKey)return;
  slide=0;slides=[];paginationKey=key;
  const reviewBox=state.style==='diary'?diaryReviewBox:state.style==='cardreview'?cardReviewBox:
    Object.hasOwn(reviewDesigns.names,state.style)?()=>reviewDesigns.box(state.style):null;
  if(!reviewBox||!state.rv.trim())return;
  setRV(reviewFont(state.style),state.style);
  const c=canvas.getContext('2d');
  c.save();
  const {start,bottom,width,spacing,sizes,weight='400'}=reviewBox(c,data());
  const s=sizes.at(-1),lh=s*spacing;
  c.letterSpacing=RV.spacing;
  c.font=RV.st(weight)+' '+s+'px '+RV.fam;
  const rows=lines(c,state.rv.trim(),width);
  c.restore();
  const n=Math.floor((bottom-start)/lh)+1;
  if(rows.length<=n)return;
  const pages=Math.ceil(rows.length/n);
  for(let i=0;i<pages;i++){
    const linesLeft=Math.ceil(rows.length/(pages-i));
    slides.push({s,lh,n,rows:rows.splice(0,linesLeft),index:i+1,total:pages});
  }
}
function showSlide(index){
  slide=Math.max(0,Math.min(slides.length-1,index));
  schedule();
}
$('previousSlide').onclick=()=>showSlide(slide-1);
$('nextSlide').onclick=()=>showSlide(slide+1);
function draw(target,style,crop=state.crop,options={}){
  const c=target.getContext('2d');
  c.save();c.scale(target.width/W,target.height/H);c.clearRect(0,0,W,H);
  accent=storyAccent(style);setRV(reviewFont(style),style);
  const d=data(crop);
  d.placement=options.placement||state.placements?.[style];
  d.onPoster=options.onPoster;
  if(isSummary()&&style!==state.style){
    const images=new Map(state.favorites.map((url,i)=>[url,d.favs[i]]));
    d.favs=summaryCovers(state.logs,style,state.month).map(url=>images.get(url));
  }
  // Only refine the full-size export buffer, never moving previews or thumbnails.
  d.refine=target===canvas&&!artBusy();
  if(target.dataset.style&&d.review.length>650)d.review=d.review.slice(0,650)+'…';
  if(style===state.style&&slides.length)d.split=slides[slide];
  try{X[style](c,d)}finally{c.restore()}
}
const reviewStyles=[...Object.keys(reviewDesigns.names),'cardreview','diary','ticket','vertical','score','quote','duotone','sticker'];
const posterTarget=$('posterTarget');
let livePoster,posterDrag,posterTick;
function positionTarget(box,pose){
  const w=box?box.w*pose.zoom:W,h=box?box.h*pose.zoom:H;
  const x=box?box.x+pose.x-w/2:0,y=box?box.y+pose.y-h/2:0;
  Object.assign(posterTarget.style,{left:100*x/W+'%',top:100*y/H+'%',width:100*w/W+'%',height:100*h/H+'%'});
}
function drawPreview(provisional){
  livePoster=null;
  const editable=!provisional&&media.poster&&isFilm();
  draw(provisional?quickView:canvas,state.style,state.crop,{
    onPoster:editable?(box,pose)=>{livePoster={box,pose}}:null
  });
  if(editable&&state.style==='poster')livePoster={box:null,pose:state.placements?.poster||centeredCrop};
  posterTarget.hidden=!livePoster;
  $('frame').classList.toggle('editable',!!livePoster);
  $('frame').setAttribute('aria-label','Enlarge story'+
    (livePoster?'. Drag the poster or pinch to resize':'')+
    (usesBackdrop()&&state.backs.length>1?'. Swipe the background or use arrow keys to change backdrop':''));
  if(livePoster)positionTarget(livePoster.box,livePoster.pose);
  quickView.hidden=!provisional;canvas.hidden=provisional;
}
let lastStyle,lastSlide,lastBackdrop,blend,lastStills,warmTimer;
const quickView=document.createElement('canvas');
quickView.width=540;quickView.height=960;quickView.id='quickView';
quickView.hidden=true;quickView.setAttribute('aria-hidden','true');
$('frame').append(quickView);
function transitionPreview(){
  const layer=$('outgoing');
  blend?.cancel();
  layer.hidden=true;
  if(reducedMotion.matches||!layer.animate||!lastStyle)return;
  layer.getContext('2d').drawImage(quickView.hidden?canvas:quickView,0,0,layer.width,layer.height);
  layer.hidden=false;
  blend=layer.animate([{opacity:1,transform:'scale(1)'},{opacity:0,transform:'scale(1.035)'}],
    {duration:300,easing:'cubic-bezier(.33,0,.18,1)'});
  blend.onfinish=()=>{layer.hidden=true};
}
function render(){
  if(loading&&isSummary()&&lastStyle)return;
  if(posterDrag)endPosterDrag(false);
  paginate();
  $('slides').hidden=!slides.length;
  document.querySelector('.dimensions').hidden=!!slides.length;
  $('slideCount').textContent=slides.length?'Story '+(slide+1)+' of '+slides.length:'';
  $('previousSlide').disabled=slide===0;
  $('nextSlide').disabled=slide>=slides.length-1;
  const label=slides.length?'Share story '+(slide+1)+' of '+slides.length:'Share story';
  $('sh').setAttribute('aria-label',label);
  document.querySelector('#sh .mobileText').lastChild.nodeValue=label;
  // Preview-only blend. Exports read the final pixels directly from the main canvas.
  const styleChanged=lastStyle!==state.style||lastSlide!==slide;
  const backdrop=selectedArt('bg');
  if(styleChanged||(!artBusy()&&lastBackdrop!==backdrop)||(state.style==='marquee'&&media.stills!==lastStills))transitionPreview();
  else if(artBusy()&&blend){blend.cancel();$('outgoing').hidden=true}
  clipped=false;
  // Display the smaller canvas directly. Never copy preview pixels into an export.
  const provisional=artBusy();
  drawPreview(provisional);
  if(!provisional)prepare();
  if(styleChanged||lastBackdrop!==backdrop){
    clearTimeout(warmTimer);warmTimer=setTimeout(warmNeighbours,350);
  }
  lastStyle=state.style;lastSlide=slide;lastStills=media.stills;
  if(!pendingArt.bg||pendingArt.bg.preview)lastBackdrop=backdrop;
  if($('modal').open&&!$('large').hidden)paintExpanded();
  $('reviewTip').textContent=slides.length?'Your review spans '+slides.length+' stories. Use the arrows to share each one in order.':clipped?'This template shortens the review. Choose Diary to split it into stories.':
    state.rv&&!reviewStyles.includes(state.style)?'This template hides review text. Choose Diary to show it.':'';
  canvas.setAttribute('aria-label',data().title+' — '+templates()[state.style]+' story preview');
}
function schedule(){
  prepared=null;renderVersion++;clearTimeout(prepareTimer);
  cancelAnimationFrame(drawId);drawId=requestAnimationFrame(render);
  clearTimeout(thumbTimer);thumbTimer=setTimeout(drawThumbs,180);
}
const rail=$('rail');
let railTemplates,selectedTile;
// Limit expensive poster renders to the visible strip plus one card on either side.
const nearby=new Set();
const thumbObserver=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{
  for(const {target,isIntersecting} of entries){
    if(isIntersecting&&rail.contains(target)){
      nearby.add(target);
      draw(target,target.dataset.style);
    }else nearby.delete(target);
  }
},{root:rail,rootMargin:'0px 125px'});
function drawThumbs(){
  if(pane!=='styles')return;
  for(const el of thumbObserver?nearby:rail.querySelectorAll('canvas'))draw(el,el.dataset.style);
}
function railEdges(){
  const end=rail.scrollWidth-rail.clientWidth;
  $('railControls').hidden=end<=1;
  $('prev').disabled=rail.scrollLeft<=1;
  $('next').disabled=rail.scrollLeft>=end-1;
}
function revealTile(smooth=false){
  if(!rail.clientWidth||!selectedTile)return;
  const left=selectedTile.offsetLeft-rail.scrollLeft;
  if(left<6||left+selectedTile.offsetWidth>rail.clientWidth-6){
    rail.scrollTo({left:selectedTile.offsetLeft-rail.firstElementChild.offsetLeft,
      behavior:smooth&&!reducedMotion.matches?'smooth':'instant'});
  }
  railEdges();
}
function updateRail(){
  const styles=templates();
  if(railTemplates!==styles){
    railTemplates=styles;selectedTile=null;
    thumbObserver?.disconnect();nearby.clear();rail.replaceChildren();rail.scrollLeft=0;
    for(const [k,title] of Object.entries(styles)){
      const b=document.createElement('button'),thumb=document.createElement('canvas');
      b.className='tpl';b.dataset.style=k;b.setAttribute('aria-label',title);
      thumb.width=216;thumb.height=384;thumb.dataset.style=k;thumb.setAttribute('aria-hidden','true');
      b.append(thumb,title);b.onclick=()=>{
        if(k===state.style)return revealTile(true);
        if(isSummary())return showSummary(k);
        change({style:k});
      };
      rail.append(b);thumbObserver?.observe(thumb);
    }
    if(!thumbObserver)drawThumbs();
  }
  if(isSummary())rail.children[0].hidden=state.logs.length<4;
  if(selectedTile?.dataset.style===state.style)return;
  const smooth=!!selectedTile;
  for(const tile of rail.children){
    const chosen=tile.dataset.style===state.style;
    pressed(tile,chosen);
    if(chosen)selectedTile=tile;
  }
  revealTile(smooth);
}
rail.onscroll=railEdges;
if(typeof ResizeObserver!=='undefined')new ResizeObserver(()=>revealTile()).observe(rail);
for(const [id,sign] of [['prev',-1],['next',1]])$(id).onclick=()=>{
  const [first,second]=rail.children;
  if(!second)return;
  const step=second.offsetLeft-first.offsetLeft;
  rail.scrollBy({left:sign*step*Math.max(1,Math.floor(rail.clientWidth/step)-1),
    behavior:reducedMotion.matches?'instant':'smooth'});
};
rail.onkeydown=e=>{
  const tiles=Array.from(rail.children).filter(tile=>!tile.hidden),i=tiles.indexOf(e.target);
  const index={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:tiles.length-1}[e.key];
  if(i<0||e.altKey||e.ctrlKey||e.metaKey||!Number.isInteger(index))return;
  e.preventDefault();
  const tile=tiles[index];
  if(tile){tile.focus({preventScroll:true});tile.click()}
};
const dock=document.querySelector('nav');
const tabs=Array.from(document.querySelectorAll('nav button'));
const panels=document.querySelectorAll('[data-pane]');
function visibleTabs(){return tabs.filter(tab=>!tab.hidden)}
function syncDock(){
  for(const tab of tabs){
    const selected=tab.dataset.t===pane;
    tab.hidden=state.ty==='list'&&tab.dataset.t==='artwork';
    pressed(tab,selected);
  }
  const visible=visibleTabs();
  dock.style.setProperty('--tabs',visible.length);
  dock.style.setProperty('--slot',visible.findIndex(tab=>tab.dataset.t===pane));
}
function selectPane(next){
  const changed=next!==pane;
  pane=next;
  for(const el of panels)el.hidden=el.dataset.pane!==next;
  scrollPane.scrollTop=0;
  if(pane==='artwork')artwork();
  if(pane==='styles')drawThumbs();
  refresh();
  if(changed){
    const from={opacity:.6,transform:'translateY(5px)'};
    for(const el of panels)if(!el.hidden)reveal(el,from);
    if(!$('feedback').hidden)reveal($('feedback'),from);
  }
}
for(const tab of tabs)tab.onclick=()=>selectPane(tab.dataset.t);
dock.onkeydown=e=>{
  if(e.altKey||e.ctrlKey||e.metaKey)return;
  const visible=visibleTabs(),i=visible.indexOf(e.target),n=visible.length;
  const index={ArrowLeft:(i+n-1)%n,ArrowRight:(i+1)%n,Home:0,End:n-1}[e.key];
  if(i<0||!Number.isInteger(index))return;
  e.preventDefault();
  visible[index].focus({preventScroll:true});
  visible[index].click();
};

// Let vertical scrolling and ordinary button taps pass through. Capture a
// horizontal drag on the dock so releasing it doesn't click the starting tab.
let drag=null;
dock.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0||!tabs.some(t=>t.contains(e.target)))return;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,active:false};
};
dock.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  if(!e.buttons){stopDrag(e);return}
  if(!drag.active){
    const dx=Math.abs(e.clientX-drag.x),dy=Math.abs(e.clientY-drag.y);
    if(dy>dx&&dy>6){drag=null;return}
    if(dx<6)return;
    dock.setPointerCapture(e.pointerId);
    dock.classList.add('dragging');
    drag.active=true;
    const first=visibleTabs()[0].getBoundingClientRect();
    drag.left=first.left;drag.width=first.width;
  }
  drag.slot=Math.max(0,Math.min(visibleTabs().length-1,(e.clientX-drag.left)/drag.width-.5));
  dock.style.setProperty('--drag-slot',drag.slot);
};
function stopDrag(e){
  if(!drag||drag.id!==e.pointerId)return;
  const {active,slot}=drag;
  drag=null;
  if(!active)return;
  dock.classList.remove('dragging');
  dock.style.removeProperty('--drag-slot');
  if(e.type==='pointerup'){
    const target=visibleTabs()[Math.round(slot)];
    target?.focus({preventScroll:true});
    target?.click();
  }
}
dock.onpointerup=dock.onpointercancel=stopDrag;
// Touch browsers first release implicit capture on the button itself.
dock.onlostpointercapture=e=>{if(e.target===dock)stopDrag(e)};
for(const [color,name] of Object.entries(palettes)){
  const b=document.createElement('button');b.style.setProperty('--swatch',color);b.dataset.color=color;b.title=name;
  b.setAttribute('aria-label',name);b.onclick=()=>change({[accentKey(state.style)]:color});
  $('colors').insertBefore(b,$('custom').parentNode);
}
$('custom').oninput=e=>change({[accentKey(state.style)]:e.target.value},'color');
for(const b of $('fonts').children)b.onclick=()=>change({[fontKey(state.style)]:b.dataset.f});
$('spineLight').onclick=()=>{if(state.spineDark)change({spineDark:false})};
$('spineDark').onclick=()=>{if(!state.spineDark)change({spineDark:true})};
$('lk').onclick=()=>change({liked:!state.liked});
function drawRatingControl(value){
  const ctx=$('starControl').getContext('2d');
  ctx.clearRect(0,0,620,124);
  for(let i=0;i<5;i++){
    const x=62+i*124;
    if(value-i<1)star(ctx,x,64,54,false,false);
    if(i<value)star(ctx,x,64,54,value-i<1);
  }
}
function drawLikeControl(liked){
  const ctx=$('heartControl').getContext('2d');
  ctx.clearRect(0,0,80,80);heart(ctx,40,42,76,liked);
}
$('rate').oninput=e=>change({rating:+e.target.value},'rating');
$('rate').onpointerdown=e=>{
  if(e.button!==0)return;
  e.preventDefault();
  const el=e.currentTarget,box=el.getBoundingClientRect();
  const value=ev=>Math.max(0,Math.min(5,Math.ceil((ev.clientX-box.left)*10/box.width)/2));
  const start=value(e),old=state.rating;
  el.focus({preventScroll:true});el.setPointerCapture(e.pointerId);
  drawRatingControl(start);
  el.onpointermove=ev=>drawRatingControl(value(ev));
  el.onpointerup=ev=>{
    const v=value(ev);change({rating:v===start&&v===old?0:v});end();
  };
  function end(){el.onpointerup=el.onpointermove=null;refresh()}
  el.onpointercancel=end;
};
function refresh(){
  const film=isFilm(),profile=state.ty==='profile',summary=isSummary();
  setActions();
  $('rewatch').hidden=!film;pressed($('rewatch'),!!state.rewatch);
  $('summaryOption').hidden=!summary;
  $('summaryDetails').hidden=!summary;
  $('styleHint').hidden=!summary;
  if(summary)summaryControls();else displayedLogs=null;
  $('undo').disabled=!recent.length;$('redo').disabled=!future.length;
  $('artFilm').hidden=!film;$('typeface').hidden=!film;$('items').hidden=film||summary;
  $('ti').parentNode.hidden=profile||summary;
  $('titleLabel').textContent=film?'Title':'List title';
  $('templateTitle').textContent=profile?'Profile templates':summary?'Diary stories':'Templates';
  $('itemsLabel').textContent=profile?'Favorite films (up to 4, one per line)':'Films (up to 10, one per line)';
  for(const k of ['yr','dr','dt'])$(k).parentNode.hidden=!film;
  for(const k of ['s1','s2','s3','lbl'])$(k).parentNode.hidden=!profile;
  $('feedback').hidden=!film||pane==='artwork';
  scrollPane.classList.toggle('writing',pane==='text'&&film);
  $('textLabel').textContent=film?'Review':'Films';
  $('listTip').hidden=state.ty!=='list';
  $('listTip').textContent=state.it.trim().split(/\n/).filter(t=>t.trim()).length>10
    ?'This story shows the first 10 films.'
    :'One film per line. Add a year in parentheses, as in Past Lives (2023).';
  $('linkCopy').hidden=!state.url;
  $('accents').hidden=!['ranked','paper','score','jewel'].includes(state.style);
  $('spineMode').hidden=state.style!=='vertical';
  pressed($('spineLight'),!state.spineDark);pressed($('spineDark'),!!state.spineDark);
  $('rate').value=state.rating;$('score').textContent=state.rating?state.rating.toFixed(1):'—';
  drawRatingControl(state.rating);drawLikeControl(state.liked);
  $('count').textContent=state.rv.length+' characters';
  pressed($('lk'),state.liked);$('lk').lastElementChild.textContent=state.liked?'Liked':'Like';
  for(const b of $('fonts').children){
    b.hidden=b.dataset.f==='hand'&&state.style!=='diary';
    pressed(b,b.dataset.f===reviewFont(state.style));
  }
  const color=storyAccent(state.style);
  for(const b of $('colors').querySelectorAll('button'))pressed(b,b.dataset.color===color);
  $('custom').value=color;
  const picker=$('custom').parentNode;
  pressed(picker,!palettes[color]);picker.lastElementChild.style.background=palettes[color]?'':color;
  if(state.ty==='list'&&pane==='artwork')return selectPane('styles');
  syncDock();updateRail();schedule();
}
function sync(){
  paginationKey='';
  for(const key of fields)$(key).value=state[key];
  $('u').value=state.url;
  clearTimeout(favTimer);artworkRequest?.abort();loadMedia();refresh();
  if(!isFilm()&&!isSummary()&&coverTitles()&&!state.favorites.length)findFavorites();
  if(pane==='artwork')artwork();
}
for(const key of fields)$(key).addEventListener(key==='ty'?'change':'input',()=>{
  if(key==='ty'){
    const patch={ty:$('ty').value,favorites:[],stills:[]};
    if(isSummary())Object.assign(patch,{logs:[],month:'',fromFile:false,ti:'',it:''});
    if(patch.ty==='profile'&&diaryUsername&&(!state.us||(state.url===sampleUrl&&state.us==='cinephile'))){
      patch.us=diaryUsername;$('us').value=diaryUsername;
    }
    change(patch);loadMedia();
    if(!isFilm()&&!isSummary())findFavorites();
  }else if(key==='us'&&state.ty!=='list'&&!state.avatar.startsWith('data:')){
    missingPictures.delete(state);
    change({us:$('us').value,avatar:'',avatarRemoved:false},key);
    if(isFilm()){
      avatarRequest?.abort();
      media.avatar=null;
      loadFilmAvatar(++generation,450);
    }else loadMedia(450);
  }else if(key==='it'&&!isFilm()){
    const before=coverTitles(),after=coverTitles($('it').value);
    if(before===after)return change({it:$('it').value},key);
    const previous=data().items.slice(0,4);
    const keep=after?after.split('|').map(name=>state.favorites[previous.indexOf(name)]||''):[];
    change({it:$('it').value,favorites:keep,stills:[]},key);
    loadMedia();findFavorites();
  }else change({[key]:$(key).value},key);
});
// Newest first. The month totals include all watches, including repeat viewings.
function summaryCovers(logs,style,month){
  return storyWatches(logs,style,month).slice(0,10).map(e=>e.poster||'');
}
function showSummary(style,month=state.month,logs=state.logs,fromFile=state.fromFile){
  if(style==='lastfour'&&logs.length<4)return;
  const favorites=summaryCovers(logs,style,month);
  change({style,month,logs,fromFile,favorites});
  loadMedia();
}
let displayedLogs,displayedMonth,displayedSummary;
function rewatchIcon(){
  const icon=document.createElement('canvas');
  icon.width=icon.height=72;icon.className='rewatchIcon';
  icon.setAttribute('aria-hidden','true');
  rewatchMark(icon.getContext('2d'),36,36,36);
  return icon;
}
$('rewatch').insertBefore(rewatchIcon(),$('rewatch').firstChild);
function summaryControls(){
  if(displayedLogs===state.logs&&displayedMonth===state.month&&displayedSummary===state.style)return;
  displayedLogs=state.logs;displayedMonth=state.month;displayedSummary=state.style;
  const monthly=state.style==='monthly',select=$('month');
  const months=[...new Set(state.logs.map(e=>e.date.slice(0,7)))];
  const films=storyWatches(state.logs,state.style,state.month);
  $('monthField').hidden=!monthly;
  select.replaceChildren();
  for(const month of months){
    const option=document.createElement('option');
    option.value=month;option.textContent=monthName(month)+' '+month.slice(0,4);
    select.append(option);
  }
  select.value=state.month;
  const info=state.fromFile?'From your imported diary.':'From the public feed. Older watches may be missing.';
  $('styleHint').textContent=monthly?info+' Open Films to choose a month or import diary.csv.':'Your latest watches, newest first.';
  $('summaryInfo').textContent=films.length+' '+(films.length===1?'watch':'watches')+'. '+info;
  $('loggedFilms').replaceChildren();
  for(const e of films){
    const row=document.createElement('li');
    row.textContent=mon(e.date).slice(0,6)+'  ·  '+e.title;
    if(e.rewatch){
      const mark=rewatchIcon();
      mark.setAttribute('aria-hidden','false');mark.setAttribute('role','img');
      mark.setAttribute('aria-label','Rewatched');row.append(mark);
    }
    $('loggedFilms').append(row);
  }
}
$('month').onchange=()=>showSummary('monthly',$('month').value);
// Read Letterboxd's diary.csv locally. Never upload diary rows or send private
// film names for artwork lookup. Reuse public posters only for the same film.
function parseDiaryCSV(text,known){
  const rows=[];
  let row=[],cell='',quoted=false;
  for(let i=0;i<=text.length;i++){
    const ch=text[i]??'\n';
    if(ch==='"'){
      if(quoted&&text[i+1]==='"'){cell+='"';i++}
      else quoted=!quoted;
    }else if(!quoted&&(ch===','||ch==='\n')){
      row.push(cell.trim());cell='';
      if(ch==='\n'){rows.push(row);row=[]}
    }else cell+=ch;
  }
  const header=rows.shift()||[];
  if(quoted||!header.includes('Watched Date')||!header.includes('Name'))throw Error('Invalid diary');
  const pictures=new Map(known.map(e=>[e.title+'|'+e.year,e.poster]));
  const logs=[];
  for(const r of rows){
    const field=name=>r[header.indexOf(name)]||'';
    const date=field('Watched Date'),title=field('Name'),year=field('Year');
    if(!title||!/^\d{4}-(0[1-9]|1[012])-(0[1-9]|[12]\d|3[01])$/.test(date))continue;
    const rating=Number(field('Rating'));
    logs.push({date,title,year,poster:pictures.get(title+'|'+year)||'',rewatch:/^yes$/i.test(field('Rewatch')),
      rating:rating>0&&rating<=5&&Number.isInteger(rating*2)?rating:0});
  }
  if(!logs.length)throw Error('Empty diary');
  return logs.reverse().sort((a,b)=>b.date.localeCompare(a.date));
}
$('csv').onchange=async e=>{
  const file=e.target.files[0],draft=state;
  if(!file)return;
  e.target.value='';
  if(file.size>12*1024*1024)return toast('Choose a diary.csv smaller than 12 MB.');
  try{
    const text=await file.text();
    if(state!==draft||!isSummary())return;
    const logs=parseDiaryCSV(text,state.logs);
    const month=logs.some(e=>e.date.startsWith(state.month))?state.month:logs[0].date.slice(0,7);
    showSummary('monthly',month,logs,true);
  }catch{toast('Choose diary.csv from your Letterboxd export with a Name and Watched Date column.')}
};

function coverTitles(text=state.it){
  return text.split('\n').map(s=>s.trim()).filter(Boolean).slice(0,4).join('|');
}
let artworkRequest;
function findFavorites(){
  clearTimeout(favTimer);artworkRequest?.abort();
  const titles=coverTitles(),type=state.ty;
  if(!titles||isFilm()||isSummary()||(type!=='profile'&&state.favorites.filter(Boolean).length===titles.split('|').length))return;
  const controller=new AbortController();artworkRequest=controller;
  favTimer=setTimeout(async()=>{
    const timeout=setTimeout(()=>controller.abort(),9000);
    try{
      const r=await fetch('/api/story?titles='+encodeURIComponent(titles)+(type==='profile'?'&profile=1':''),{signal:controller.signal});
      const j=await r.json();
      if(controller.signal.aborted||state.ty!==type||coverTitles()!==titles||!Array.isArray(j.posters))return;
      state.favorites=j.posters.map((url,i)=>state.favorites[i]||url||'');
      state.stills=j.stills||[];
      loadMedia();persist();
    }catch{
      if(!controller.signal.aborted)toast(type==='list'?'Posters unavailable. Your list will use text only.':'Favorite artwork unavailable. Film initials will be used.');
    }finally{clearTimeout(timeout)}
  },650);
}

// Work on a temporary crop. One Done tap creates one undo step.
function frameThumbnail(img,crop){
  const {x,y,zoom}=crop||centeredCrop;
  img.style.objectPosition=img.style.transformOrigin=(x*100)+'% '+(y*100)+'%';
  img.style.transform='scale('+zoom+')';
}
function usesBackdrop(){
  return isFilm()&&!['diary','vertical'].includes(state.style)&&
    (state.style!=='poster'||!media.poster);
}
function reposition(im,height,from,zoom,anchor,to){
  const a=coverSize(im,W,height,from.zoom),b=coverSize(im,W,height,zoom);
  // Keep the point under the pinch center stationary as the image scales.
  function axis(pos,oldSize,newSize,frame,start,end){
    if(newSize-frame<.001)return .5;
    const moved=(start+(oldSize-frame)*pos)*newSize/oldSize-end;
    return Math.max(0,Math.min(1,moved/(newSize-frame)));
  }
  return {zoom,x:axis(from.x,a.dw,b.dw,W,anchor.x,to.x),
    y:axis(from.y,a.dh,b.dh,height,anchor.y,to.y)};
}
function storyPoint(view,e){
  const r=view.getBoundingClientRect();
  return {x:(e.clientX-r.left)*W/r.width,y:(e.clientY-r.top)*H/r.height};
}
function gesture(pointers){
  const [a,b]=pointers.values();
  if(!b)return a;
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,distance:Math.hypot(a.x-b.x,a.y-b.y)};
}
function movePrint(box,pose,zoom,a,b){
  // Keep the part of the print under the fingers at the pinch midpoint.
  const ratio=zoom/pose.zoom;
  return {zoom,x:b.x+(box.x+pose.x-a.x)*ratio-box.x,
    y:b.y+(box.y+pose.y-a.y)*ratio-box.y};
}
// Keep the unsnapped gesture separate from the visible position. Small
// consecutive movements can then cross the center without getting stuck.
function snapRadius(view){
  return Math.min(20,4*W/view.getBoundingClientRect().width);
}
let lastSnapPulse=-Infinity;
function snapPulse(){
  // Coalesce near-simultaneous axes and jitter at the edge of a guide.
  const now=Date.now();
  if(now-lastSnapPulse<90)return;
  lastSnapPulse=now;
  try{navigator.vibrate?.(10)}catch{/* Visual guides work without vibration. */}
}
function alignPoster(stage,box,pose,radius,previous){
  const snapped={...pose};
  const size=box?null:coverSize(media.poster,W,H,pose.zoom);
  let axes='',entered=false;
  for(const axis of ['x','y']){
    const extent=axis==='x'?W:H;
    // Cutouts use offsets from the template. Cover uses fractions of overflow.
    const span=box?1:(axis==='x'?size.dw:size.dh)-extent;
    if(span<.001)continue;
    const center=box?extent/2-box[axis]:.5;
    const tolerance=box?radius:Math.min(radius/span,.1);
    if(Math.abs(pose[axis]-center)<=tolerance){
      // Compare with the last visible pose, including on the first move.
      if(previous&&Math.abs(previous[axis]-center)>tolerance)entered=true;
      snapped[axis]=center;
      axes+=axis;
    }
  }
  stage.dataset.center=axes||'-';
  if(entered)snapPulse();
  return snapped;
}
function savePlacement(pose){
  const initial=state.style==='poster'?centeredCrop:defaultPlacement;
  const old=state.placements?.[state.style]||initial;
  if(old.zoom===pose.zoom&&old.x===pose.x&&old.y===pose.y)return false;
  const placements={...state.placements,[state.style]:pose};
  if(pose.x===initial.x&&pose.y===initial.y&&pose.zoom===1)delete placements[state.style];
  change({placements});
  return true;
}
(()=>{
  const dialog=$('cropDialog'),view=$('cropView'),range=$('cropZoom');
  const pointers=new Map();
  const stage=$('cropStage');
  let crop,height,overlay,raf,poster,moving,box,raw,radius,guideTimer;
  function hideGuides(){
    clearTimeout(guideTimer);
    stage.dataset.center='';
  }
  function activeImage(){return poster?media.poster:media.bg}
  function initial(){return moving?defaultPlacement:centeredCrop}
  function current(){return (poster?state.placements?.[state.style]:state.crop)||initial()}
  function paint(){
    if(!dialog.open)return;
    if(poster&&overlay)draw(view,state.style,state.crop,{placement:crop,onPoster:(bounds,pose)=>{
      box=bounds;crop=pose;
    }});
    else if(overlay)draw(view,state.style,crop);
    else{
      const c=view.getContext('2d');
      c.fillStyle='#080809';c.fillRect(0,0,view.width,view.height);
      bgImage(c,{bg:activeImage(),crop},0,0,view.width,height*view.height/H);
    }
  }
  function preview(next){
    crop=moving?fitPlacement(box,next):next;
    range.value=Math.round(crop.zoom*100);
    $('cropPercent').textContent=range.value+'%';
    const quality=$('cropQuality');
    // Ticket intentionally blurs a quarter-size layer.
    const limit=moving?nativeZoom(media.poster,box.w,box.h):
      nativeZoom(activeImage(),W,height)*(state.style==='ticket'?4:1);
    const soft=crop.zoom>limit;
    const max=Math.floor(limit*100);
    const message=moving?(soft?'May look soft at this size':'Full resolution'):
      limit<1?'Low resolution · Try a larger image':
      soft?'May look soft · Zoom out to '+max+'%':
      max>=300?'Full resolution at any zoom':'Full resolution up to '+max+'% zoom';
    if(quality.textContent!==message)quality.textContent=message;
    quality.classList.toggle('soft',soft);
    pressed($('cropLayout'),overlay);
    cancelAnimationFrame(raf);raf=requestAnimationFrame(paint);
  }
  function openEditor(editPoster){
    if(loading||request)return;
    if(editPoster?($('movePoster').hidden||!media.poster||artBusy()):(!media.bg||pendingArt.bg))return;
    pointers.clear();
    poster=editPoster;moving=poster&&state.style!=='poster';
    height=poster?H:backdropHeight(state.style,media.bg);
    overlay=poster||usesBackdrop();
    $('cropTitle').textContent=moving?'Adjust poster':poster?'Frame poster':'Frame backdrop';
    view.setAttribute('aria-label',poster?'Poster position':'Backdrop position');
    $('cropHint').textContent=moving?'Drag to move · Pinch to resize':'Drag to move · Pinch to zoom';
    $('zoomLabel').textContent=moving?'Size':'Zoom';
    $('cropCenter').hidden=!moving;
    $('cropLayout').hidden=moving||!overlay;
    range.min=moving?25:100;
    dialog.showModal();
    crop=current();
    // Read the live frame once, including review-dependent Spotlight sizing.
    if(moving){paginate();paint()}
    range.max=moving?Math.round(100*posterLimits(box)):300;
    preview(crop);
    reveal(view,{opacity:.7,transform:'scale(.98)'});
  }
  $('reframe').onclick=()=>openEditor(false);
  $('movePoster').onclick=()=>openEditor(true);
  $('cropCancel').onclick=()=>dialog.close();
  $('cropReset').onclick=()=>{hideGuides();preview(initial())};
  $('cropCenter').onclick=()=>{
    const x=W/2-box.x,y=H/2-box.y;
    if(crop.x!==x||crop.y!==y)snapPulse();
    preview({x,y,zoom:crop.zoom});
    clearTimeout(guideTimer);
    stage.dataset.center='xy';
    guideTimer=setTimeout(hideGuides,300);
  };
  $('cropLayout').onclick=()=>{overlay=!overlay;preview(crop)};
  $('cropApply').onclick=()=>{
    dialog.close();
    const old=current();
    if(old.zoom===crop.zoom&&old.x===crop.x&&old.y===crop.y)return;
    if(poster)return savePlacement(crop);
    change({crop});
    const img=$('bd').children[state.backs.indexOf(state.bg)]?.firstElementChild;
    if(img)frameThumbnail(img,crop);
  };
  dialog.onclose=()=>{pointers.clear();raw=null;hideGuides();cancelAnimationFrame(raf)};
  function move(zoom,a,b,guide=false){
    const from=raw||crop;
    const next=moving?fitPlacement(box,movePrint(box,from,zoom,a,b)):
      reposition(activeImage(),height,from,zoom,a,b);
    if(guide&&poster){
      if(pointers.size)raw=next;
      preview(alignPoster(stage,moving?box:null,next,radius,pointers.size?crop:null));
    }else preview(next);
  }
  range.oninput=()=>{
    const center=moving?{x:box.x+crop.x,y:box.y+crop.y}:{x:W/2,y:height/2};
    move(+range.value/100,center,center);
  };
  view.onkeydown=e=>{
    const step=e.shiftKey?100:32;
    const offset={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]}[e.key];
    if(!offset)return;
    e.preventDefault();
    clearTimeout(guideTimer);
    radius=snapRadius(view);
    move(crop.zoom,{x:0,y:0},{x:offset[0],y:offset[1]},true);
  };
  view.onkeyup=view.onblur=()=>{if(!pointers.size)hideGuides()};
  view.onpointerdown=e=>{
    if(e.button!==0||pointers.size>=2)return;
    if(!pointers.size){clearTimeout(guideTimer);radius=snapRadius(view)}
    view.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,storyPoint(view,e));
  };
  view.onpointermove=e=>{
    if(!pointers.has(e.pointerId))return;
    const a=gesture(pointers);
    pointers.set(e.pointerId,storyPoint(view,e));
    const b=gesture(pointers);
    const zoom=a.distance?Math.min(range.max/100,Math.max(range.min/100,crop.zoom*b.distance/a.distance)):crop.zoom;
    move(zoom,a,b,true);
  };
  view.onpointerup=view.onpointercancel=view.onlostpointercapture=e=>{
    if(pointers.delete(e.pointerId)&&!pointers.size){raw=null;hideGuides()}
  };
})();
function artwork(){
  $('remove').hidden=!state.avatar;
  $('artTip').textContent=!usesBackdrop()?'Drag or pinch the poster on the preview. Tap Adjust for precise sizing.':
    state.backs.length>1?'Swipe the background to change backdrops. Tap Frame to adjust the crop.':state.backs.length?'Tap Frame to position the backdrop. Uploads stay on your device.':'Import a film or upload a backdrop to frame it.';
  for(const [id,key,items] of [['pp','poster',state.posters],['bd','bg',state.backs]]){
    const strip=$(id);
    if(strip.artItems===items&&(key==='poster'||strip.portraits===state.portraits)){
      markArt(key);continue;
    }
    strip.artItems=items;strip.portraits=state.portraits;
    strip.replaceChildren();strip.scrollLeft=0;
    if(!items.length)strip.textContent='No artwork yet';
    items.forEach((src,i)=>{
      const b=document.createElement('button'),img=new Image();
      const wide=key==='bg'&&!state.portraits.includes(src);
      const uploaded=src.startsWith('data:');
      img.alt=(id==='pp'?'Poster ':uploaded?'Your backdrop ':wide?'Landscape backdrop ':'Portrait backdrop ')+(i+1);
      if(wide&&!uploaded)b.className='wideStill';
      img.loading='lazy';
      img.decoding='async';img.fetchPriority='low';
      setImageSource(img,tmdbSize(src,wide?'w300':'w185'),null);
      if(key==='bg'&&state.bg===src&&state.crop)frameThumbnail(img,state.crop);
      const selected=selectedArt(key)===src;
      pressed(b,selected);b.setAttribute('aria-busy',String(selected&&!!pendingArt[key]));
      b.append(img);strip.append(b);
      b.onclick=()=>{
        if(state[key]===src&&media[key]&&!pendingArt[key]){
          if(key==='bg')$('reframe').click();
          else if(!$('movePoster').hidden)$('movePoster').click();
          return;
        }
        chooseArt(key,src,img);
      };
    });
  }
}
$('remove').onclick=()=>{change({avatar:'',avatarRemoved:true});loadMedia();artwork()};
for(const [id,key,list] of [['po','poster','posters'],['bg','bg','backs'],['pa','avatar',null]]){
  $(id).onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    e.target.value='';
    if(file.size>20*1024*1024)return toast('Choose an image under 20 MB.');
    const token=generation,src=URL.createObjectURL(file);
    try{
      const img=new Image();img.src=src;await img.decode();
      if(token!==generation)return;
      const scale=Math.min(1,(key==='bg'?3840:list?2560:512)/Math.max(img.width,img.height),Math.sqrt(9000000/(img.width*img.height)));
      const out=document.createElement('canvas');
      out.width=Math.max(1,Math.round(img.width*scale));out.height=Math.max(1,Math.round(img.height*scale));
      const pen=out.getContext('2d');
      smoothImages(pen);
      pen.drawImage(img,0,0,out.width,out.height);
      const value=out.toDataURL('image/jpeg',key==='bg' ? .97 : .92),patch={[key]:value};
      if(key==='avatar')patch.avatarRemoved=false;
      if(key==='bg')patch.crop=null;
      if(list)patch[list]=[value,...state[list].filter(s=>!s.startsWith('data:'))];
      change(patch);loadMedia();artwork();
    }catch{toast('Could not read this image. Try a JPEG or PNG.')}
    finally{URL.revokeObjectURL(src)}
  };
}
function cancelImport(){
  importId++;request?.abort();request=null;notice();setActions();
}
function normalize(text){
  const match=text.match(/(?:^|\s)((?:https?:\/\/)?(?:www\.)?(?:letterboxd\.com|boxd\.it)\/[^\s]+)/i);
  if(!match)return '';
  const raw=match[1].replace(/[.,;!)]+$/,'');
  let u;
  try{u=new URL(/^https?:/i.test(raw)?raw:'https://'+raw)}catch{return ''}
  if(!/^((www\.)?letterboxd\.com|boxd\.it)$/i.test(u.hostname)||u.port||u.pathname==='/')return '';
  return 'https://'+u.hostname.replace(/^www\./,'')+u.pathname;
}
// Compare tiny colour samples across providers. Only the preview passes
// through this canvas. The editor and exporter always load the original URL.
async function artSample(src,portrait){
  try{
    const img=await (thumbnail(src,portrait,'low')||requestImage(src,'low'));
    if(!img)return null;
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=12;
    const pen=canvas.getContext('2d');
    pen.imageSmoothingQuality='high';
    pen.drawImage(img,0,0,12,12);
    return pen.getImageData(0,0,12,12).data;
  }catch{return null}
}
function similarArt(a,b){
  if(!a||!b)return false;
  let error=0;
  for(let i=0;i<a.length;i+=4){
    for(let n=i;n<i+3;n++)error+=(a[n]-b[n])**2;
  }
  return error < a.length*0.75*7**2;
}
async function moreBackdrops(id){
  if(!id||!isFilm())return;
  const draft=state;
  try{
    const response=await fetch('/api/backdrops?id='+encodeURIComponent(id));
    if(!response.ok||draft!==state)return;
    const result=await response.json();
    if(result.id!==id||!result.images?.length||draft!==state)return;
    const items=state.backs.filter(isOriginal).map(src=>({src,portrait:state.portraits.includes(src)}));
    const start=items.length;
    items.push(...result.images);
    const conserve=navigator.connection?.saveData||/2g/.test(navigator.connection?.effectiveType);
    const samples=conserve?[]:await Promise.all(items.map(x=>artSample(x.src,x.portrait)));
    if(draft!==state)return;
    const backs=new Set(state.backs),portraits=new Set(state.portraits);
    for(let i=start;i<items.length;i++){
      const {src,portrait}=items[i];
      if(backs.has(src)||samples.slice(0,i).some(s=>similarArt(s,samples[i])))continue;
      backs.add(src);
      if(portrait)portraits.add(src);
    }
    if(backs.size===state.backs.length)return;
    state.backs=[...backs];state.portraits=[...portraits];
    // Never override an existing crop, upload, selection or in-flight swipe.
    if(!state.bg&&!pendingArt.bg){
      state.bg=state.backs[0];
      chooseArt('bg',state.bg,null,true);
    }
    persist();schedule();
    if(pane==='artwork')artwork();
  }catch{/* Extra artwork is optional. Keep the original gallery usable. */}
}
function applyImport(j,url){
  const d={...blank(),url,ty:j.type,ti:j.title||'',us:j.user||(j.type==='film'?diaryUsername:''),yr:j.year||'',dr:j.director||'',dt:j.date||today(),
    liked:!!j.liked,rewatch:!!j.rewatch,logs:j.logs||[],month:j.month||'',rating:Math.min(5,Math.max(0,Number(j.rating)||0)),rv:j.review||'',it:(j.items||[]).join('\n'),
    s1:j.stats?.films||'',s2:j.stats?.thisyear||'',s3:j.stats?.lists||'',lbl:j.label||'',avatar:j.avatar||'',
    posters:j.posters||[],backs:j.backdrops||[],portraits:j.portraits||[],favorites:j.posters4||[],stills:j.stills||[],style:state.style,color:state.color,font:state.font,diaryFont:state.diaryFont,jewelFont:state.jewelFont,foldFont:state.foldFont,lucentFont:state.lucentFont,jewelColor:state.jewelColor,spineDark:state.spineDark};
  if(d.ty==='summary')d.style=j.style;
  if(d.ty==='list')d.style='collection';
  if(d.ty==='review'&&d.rv&&!reviewStyles.includes(d.style))d.style=firstFilm;
  d.poster=j.poster||d.posters[0]||'';d.bg=d.backs[0]||'';
  d.suggestedCrops=j.suggestedCrops;d.crop=d.suggestedCrops?.[d.bg]||null;
  if(d.poster&&!d.posters.includes(d.poster))d.posters=[d.poster,...d.posters];
  remember();state=d;ensureStyle();sync();selectPane('styles');persist();
  moreBackdrops(j.moreArtwork);
}
async function importLink(){
  const url=normalize($('u').value.trim());
  cancelImport();
  if(!url)return notice('Paste a public Letterboxd film, review, list or profile link.',true);
  $('u').blur();
  const id=importId,version=lastTime;
  request=new AbortController();setActions();notice('Importing from Letterboxd…',false,true);
  const controller=request,timeout=setTimeout(()=>controller.abort(),26000);
  try{
    const res=await fetch('/api/story?url='+encodeURIComponent(url),{signal:request.signal});
    const j=await res.json();
    if(id!==importId)return;
    if(!res.ok||!['film','review','profile','list'].includes(j.type))throw new Error('import');
    if(lastTime!==version)return notice('Your edits were kept. Import again to replace them.',true);
    applyImport(j,url);
    if(j.type==='list'&&!state.it){
      selectPane('text');notice('No films were available to import. Add your titles under Films.',true);
    }else if(j.blocked&&j.source!=='feed')notice('Only part of this page was available. Check the text and details.',true);
    else if(j.type==='list')notice(j.hasMore?'Imported the first 10 films. Edit the selection under Films.':'List imported. Edit titles and order under Films.');
    else if(j.type==='film')notice('Film imported. Add your rating and review, or paste your review link.');
    else notice(j.source==='feed'?'Imported from the public diary feed.':'Imported '+j.type+'.');
    $('u').blur();
  }catch(e){
    if(id===importId)notice(location.protocol==='file:'?'Link import needs the hosted app. You can edit and export offline.':'Could not import. Try the full public link or edit the story manually.',true);
  }finally{
    clearTimeout(timeout);
    if(id===importId){request=null;setActions()}
  }
}
$('source').onsubmit=e=>{e.preventDefault();importLink()};
$('u').onfocus=()=>$('u').select();
$('u').oninput=cancelImport;
$('u').onpaste=e=>{
  const url=normalize(e.clipboardData?.getData('text')||'');
  if(url){e.preventDefault();$('u').value=url;importLink()}
};
function setMenu(open){
  $('menu').hidden=!open;$('export').setAttribute('aria-expanded',String(open));
}
$('export').onclick=()=>setMenu($('menu').hidden);
document.addEventListener('click',e=>{if(!e.target.closest('.export'))setMenu(false)});
document.addEventListener('keydown',e=>{
  if($('welcome').open||$('installHelp').open||$('cropDialog').open)return;
  if(e.key==='Escape')setMenu(false);
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'&&!e.target.matches('input,textarea,select')){
    e.preventDefault();$(e.shiftKey?'redo':'undo').click();
  }
});
function filename(ext){
  const name=isSummary()?data().user+'-'+(state.style==='monthly'?state.month:'last-four'):state.ty==='profile'?data().user:state.ti.trim();
  return (name.replace(/[^\p{L}\p{N}]+/gu,'-').slice(0,70)||'premiere')+'-story'+(slides.length?'-'+(slide+1)+'-of-'+slides.length:'')+'.'+ext;
}
function download(file){
  const a=document.createElement('a');a.download=file.name;a.href=URL.createObjectURL(file);
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
// Swiping in the enlarged view shouldn't synchronously encode a 2MP PNG.
function paintExpanded(){
  const view=$('largeCanvas');
  const source=artBusy()?quickView:canvas;
  if(view.width!==source.width){view.width=source.width;view.height=source.height}
  view.getContext('2d').drawImage(source,0,0);
  // Keep a full-quality PNG for long-press saving on mobile.
  $('fullStory').hidden=true;view.hidden=false;
}
let expandedURL;
function showExpandedFile(file){
  if(!$('modal').open||$('large').hidden||artBusy())return;
  const img=$('fullStory');
  if(expandedURL)URL.revokeObjectURL(expandedURL);
  const url=expandedURL=URL.createObjectURL(file);
  img.onload=()=>{
    if(prepared!==file||expandedURL!==url||artBusy())return;
    img.hidden=false;$('largeCanvas').hidden=true;
  };
  img.src=url;
}
$('modal').onclose=()=>{
  if(expandedURL)URL.revokeObjectURL(expandedURL);
  expandedURL=null;
};
function showDialog(preview){
  $('saveHelp').hidden=true;
  $('info').hidden=preview;$('large').hidden=!preview;
  $('modal').classList.toggle('preview',preview);
  $('modal').showModal();
  if(preview)render();
}
$('modal').onclick=e=>{if(e.target===$('modal')||e.target.closest('.close'))$('modal').close()};
$('about').onclick=()=>showDialog(false);
$('expandBtn').onclick=()=>showDialog(true);
$('rewatch').onclick=()=>change({rewatch:!state.rewatch});
function cycleBackdrop(step){
  const images=state.backs;
  if(request||!usesBackdrop()||images.length<2)return;
  const index=images.indexOf(selectedArt('bg'));
  const next=(index+step+images.length)%images.length;
  const strip=$('bd');
  const tile=strip.artItems===images?strip.children[next]?.firstElementChild:null;
  chooseArt('bg',images[next],tile,false,true);
}
// Work on the small preview until release. Never write controls or temporary
// pixels to the share canvas, and keep a whole pinch/drag in one undo step.
function movePosterDrag(frame,e){
  const drag=posterDrag;
  if(!drag?.points.has(e.pointerId))return;
  const {box,points,grip}=drag,pose=drag.raw||drag.pose;
  if(!drag.moved){
    if(points.size===1&&Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)<4)return;
    drag.moved=true;
    blend?.cancel();$('outgoing').hidden=true;
    frame.classList.add(grip?'resizing':'adjusting');setActions();
  }
  let a=gesture(points);
  points.set(e.pointerId,storyPoint(frame,e));
  let b=gesture(points);
  let zoom=pose.zoom;
  if(grip){
    // Scale about the opposite corner. Full-bleed Cover instead zooms in place.
    const w=box?.w||W,h=box?.h||H;
    zoom+=((b.x-a.x)*w+(b.y-a.y)*h)/(w*w+h*h);
    const anchor=box?{x:box.x+pose.x-w*pose.zoom/2,y:box.y+pose.y-h*pose.zoom/2}:{x:W/2,y:H/2};
    a=b=anchor;
  }else if(a.distance)zoom*=b.distance/a.distance;
  zoom=Math.min(box?posterLimits(box):3,Math.max(box?0.25:1,zoom));
  drag.raw=box?fitPlacement(box,movePrint(box,pose,zoom,a,b)):reposition(media.poster,H,pose,zoom,a,b);
  drag.pose=alignPoster(frame,box,drag.raw,grip?0:drag.radius,grip?null:drag.pose);
  cancelAnimationFrame(posterTick);
  posterTick=requestAnimationFrame(()=>{
    if(posterDrag!==drag)return;
    draw(quickView,state.style,state.crop,{placement:drag.pose});
    positionTarget(box,drag.pose);
    quickView.hidden=false;canvas.hidden=true;
  });
}
function endPosterDrag(commit){
  const drag=posterDrag;
  posterDrag=null;
  cancelAnimationFrame(posterTick);
  if(!drag?.moved)return;
  $('frame').dataset.center=commit?'':'-';
  $('frame').classList.remove('adjusting','resizing');
  setActions();
  if(commit&&state.style===drag.style&&savePlacement(drag.pose))return;
  quickView.hidden=true;canvas.hidden=false;
  positionTarget(drag.box,livePoster.pose);
}
for(const frame of [$('frame'),$('large')]){
  const main=frame===$('frame');
  let swipe,swiped=false;
  frame.onpointerdown=e=>{
    if(e.button!==0)return;
    const grip=e.target===$('posterGrip');
    const editable=main&&livePoster&&!loading&&!request&&!artBusy()&&state.style===lastStyle;
    if(editable&&(posterDrag||grip||e.target===posterTarget||(!e.isPrimary&&swipe))){
      if(!posterDrag){
        posterDrag={...livePoster,style:state.style,points:new Map(),grip,radius:snapRadius(frame),startX:e.clientX,startY:e.clientY};
        // Let the two fingers straddle a poster smaller than a fingertip.
        if(!e.isPrimary&&swipe)posterDrag.points.set(swipe.id,storyPoint(frame,swipe));
        swiped=false;swipe=null;
      }
      const points=posterDrag.points;
      if(points.size===2)return;
      points.set(e.pointerId,storyPoint(frame,e));
      if(points.size===2){posterDrag.grip=false;swiped=true}
      frame.setPointerCapture(e.pointerId);
      return;
    }
    swipe=null;swiped=false;
    if(!e.isPrimary||(!editable&&(!usesBackdrop()||state.backs.length<2)))return;
    swipe={id:e.pointerId,clientX:e.clientX,clientY:e.clientY};
    frame.setPointerCapture?.(e.pointerId);
  };
  if(main)frame.onpointermove=e=>movePosterDrag(frame,e);
  frame.onpointerup=e=>{
    if(main&&posterDrag?.points.has(e.pointerId)){
      if(posterDrag.moved||!swiped)movePosterDrag(frame,e);
      swiped=swiped||posterDrag.moved;
      posterDrag.points.delete(e.pointerId);
      if(!posterDrag.points.size)endPosterDrag(true);
      return;
    }
    if(swipe?.id!==e.pointerId)return;
    const dx=e.clientX-swipe.clientX,dy=e.clientY-swipe.clientY;
    swipe=null;
    swiped=Math.hypot(dx,dy)>12;
    if(Math.abs(dx)>Math.max(26,Math.abs(dy)*1.4))cycleBackdrop(dx<0?1:-1);
  };
  frame.onpointercancel=frame.onlostpointercapture=e=>{
    if(main&&posterDrag?.points.has(e.pointerId)){endPosterDrag(false);swiped=true}
    if(swipe?.id===e.pointerId){swipe=null;swiped=true}
  };
  if(main)frame.onclick=e=>{if(!swiped||!e?.detail)showDialog(true)};
  frame.onkeydown=e=>{
    if(!usesBackdrop()||state.backs.length<2||!['ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();cycleBackdrop(e.key==='ArrowRight'?1:-1);
  };
}

// Prepare the actual file before a share tap to retain transient user activation in Safari.
let prepared=null,prepareTimer,renderVersion=0;
function prepare(){
  if(loading||artBusy())return;
  const version=++renderVersion;
  prepared=null;clearTimeout(prepareTimer);
  prepareTimer=setTimeout(()=>canvas.toBlob(blob=>{
    if(blob&&version===renderVersion&&!artBusy()){
      prepared=new File([blob],filename('png'),{type:'image/png'});
      showExpandedFile(prepared);
    }
  }),160);
}
function currentFile(ext='png'){
  if(artBusy())throw Error('Artwork is still loading');
  cancelAnimationFrame(drawId);
  if(prepared&&ext==='png')return prepared;
  render();
  const type=ext==='jpg'?'image/jpeg':'image/png';
  const encoded=canvas.toDataURL(type,.95).split(',')[1],raw=atob(encoded),bytes=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  return new File([bytes],filename(ext),{type});
}
async function output(mode){
  if(artBusy()||loading)return;
  setMenu(false);
  try{
    const file=currentFile(mode==='jpg'?'jpg':'png');
    if(mode==='png'||mode==='jpg')return download(file);
    if(mode==='share'&&navigator.share&&(!navigator.canShare||navigator.canShare({files:[file]}))){
      await navigator.share({files:[file]});return;
    }
    if(mode==='share'&&mobile.matches)return saveFallback();
    if(navigator.clipboard?.write&&window.ClipboardItem){
      await navigator.clipboard.write([new ClipboardItem({'image/png':file})]);toast('Story image copied.');return;
    }
    saveFallback();
  }catch(e){if(e.name!=='AbortError')saveFallback()}
}
function saveFallback(){
  if(!mobile.matches)return toast('Sharing unavailable. Use Export to download the story.');
  showDialog(true);
  $('saveHelp').hidden=false;
}
for(const mode of ['png','jpg','copy'])$(mode).onclick=()=>output(mode);
$('sh').onclick=()=>output('share');
$('linkCopy').onclick=async()=>{
  setMenu(false);
  try{await navigator.clipboard.writeText(state.url);toast('Link copied for your Instagram link sticker.')}
  catch{$('u').focus();$('u').select();toast('Copy the selected link.')}
};
document.addEventListener('focusin',e=>{
  if(!mobile.matches||!e.target.matches('.scroll textarea,.scroll input:not([type]),.scroll input[type=date]'))return;
  document.body.classList.add('editingText');
  setTimeout(()=>{if(document.activeElement===e.target)e.target.scrollIntoView({block:'nearest'})},260);
});
document.addEventListener('focusout',()=>document.body.classList.remove('editingText'));
sync();
// Identify existing visitors who used the editor without saving a username.
const restoredDraft=new Promise(openDraft);
// Canvas doesn't repaint itself when a web font has finished loading.
if(document.fonts?.load){
  Promise.allSettled(['400 32px "Fold Inter"','700 32px "Fold Inter"','400 32px "Cormorant Garamond"',
    '400 32px "DM Sans"'].map(font=>document.fonts.load(font))).then(()=>{
    if(['fold','lucent'].includes(state.style)){paginationKey='';schedule()}
    else drawThumbs();
  });
}
