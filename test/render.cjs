// Optional integration test. Uses native Canvas instead of a browser or external API.
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const files=fs.readFileSync('templates.js','utf8')+'\n'+fs.readFileSync('studio.js','utf8');
const elements={}, listeners={};
function element(tag='button'){
  if(tag==='canvas'){
    let c=createCanvas(216,384);
    c.dataset={};c.style={};c.setAttribute=()=>{};c.toBlob=fn=>fn(new Blob([c.toBuffer('image/png')],{type:'image/png'}));
    return c;
  }
  return {tag,style:{setProperty(){}},dataset:{},children:[],value:'',classList:{toggle(){},add(){},remove(){}},
    setAttribute(k,v){this[k]=v},addEventListener(k,fn){this['on'+k]=fn},click(){this.onclick?.()},
    append(...kids){this.children.push(...kids)},insertBefore(k){this.append(k)},replaceChildren(){this.children=[]},
    querySelectorAll(tag){return this.children.flatMap(el=>el.tag===tag||tag==='canvas'&&el.getContext?[el]:el.querySelectorAll?.(tag)||[])},
    blur(){},focus(){}};
}
const html=fs.readFileSync('index.html','utf8');
for(const [,id] of html.matchAll(/ id="([\w-]+)"/g)){
  assert(!elements[id],id);elements[id]=element();
  elements[id].firstElementChild=element();elements[id].lastElementChild=element();
  elements[id].parentNode=element();elements[id].parentNode.lastElementChild=element();
}
for(const id of ['starControl','heartControl']){
  elements[id]=element('canvas');
  elements[id].width=id==='starControl'?620:80;
  elements[id].height=id==='starControl'?124:80;
}
for(const [,f] of html.matchAll(/<button data-f="(\w+)"/g)){
  const button=element();button.dataset.f=f;elements.fonts.append(button);
}
elements.cropView=element('canvas');elements.cropView.width=540;elements.cropView.height=960;
elements.largeCanvas=element('canvas');elements.largeCanvas.width=1080;elements.largeCanvas.height=1920;
elements.out=element('canvas');elements.out.width=1080;elements.out.height=1920;
elements.frame.getBoundingClientRect=()=>({left:30,top:40,width:180,height:320});
elements.frame.setPointerCapture=()=>{};
const dock=element('nav');
dock.style={setProperty(k,v){this[k]=v},removeProperty(k){delete this[k]}};
dock.setPointerCapture=id=>dock.captured=id;
const tabs=Array.from(html.matchAll(/data-t="(\w+)" aria-controls="([^"]+)"/g),([,t,panel])=>{
  assert(elements[panel]);
  return {...element(),dataset:{t},contains(el){return el===this},getBoundingClientRect(){return {left:10,width:90}}};
});
const panels=tabs.map(({dataset:{t}})=>Object.assign(elements['pane-'+t],{dataset:{pane:t}}));
const motion={matches:true};
let animations=0;
for(const el of [...panels,elements.out,elements.feedback])el.animate=()=>{animations++;return {cancel(){}}};
const document={getElementById(id){assert(elements[id],id);return elements[id]},createElement:element,querySelector:q=>q==='nav'?dock:{...element(),lastChild:{}},
  querySelectorAll:q=>q==='nav button'?tabs:q==='[data-pane]'?panels:[],addEventListener(k,fn){listeners[k]=fn}};
let shared,requestCount=0;
const ctx=vm.createContext({document,console,File,Blob,atob,URL,AbortController,
  Image:class extends require("@napi-rs/canvas").Image{set src(url){super.src=fs.readFileSync(url)}},
  matchMedia:q=>q.includes('reduced-motion')?motion:{matches:true},requestAnimationFrame(){},cancelAnimationFrame(){},clearTimeout,setTimeout(){},
  navigator:{canShare:()=>true,share:async({files})=>{shared=files[0]}},
  fetch:async()=>{requestCount++;return {ok:true,json:async()=>({title:'No stars',type:'film'})}}
});
const run=source=>vm.runInContext(source,ctx);
(async()=>{
  ctx.poster=await loadImage('assets/poster.jpg');ctx.bg=await loadImage('assets/still.jpg');
  run(files);
  await new Promise(resolve=>setTimeout(resolve,80));
  run('media={poster,bg,favs:[poster]};loading=false;setActions();render()');
  // Check gesture arbitration and the sliding lens for both dock widths.
  assert.equal(dock.style['--tabs'],4);
  const [styles,art,text,details]=tabs;
  const pointer={target:styles,isPrimary:true,button:0,buttons:1,pointerId:2,clientX:55,clientY:15};
  dock.onpointerdown(pointer);
  dock.onpointermove({...pointer,clientX:56,clientY:34});
  assert.equal(dock.captured,undefined);
  dock.onpointerdown(pointer);
  dock.onpointermove({...pointer,clientX:224});
  assert.equal(dock.captured,2);
  dock.onlostpointercapture(pointer);
  assert.ok(dock.style['--drag-slot']>1.8);
  dock.onpointerup({...pointer,type:'pointerup'});
  assert.equal(dock.style['--slot'],2);
  assert.equal(text['aria-pressed'],'true');
  assert.deepEqual(panels.filter(p=>!p.hidden).map(p=>p.dataset.pane),['text']);
  assert.equal(animations,0,'reduced motion');
  motion.matches=false;
  dock.onkeydown({key:'ArrowRight',target:text,preventDefault(){}});
  assert.equal(details['aria-pressed'],'true');
  assert.ok(animations>0);
  const previous=animations;
  run("refresh();render();render()");
  assert.equal(animations,previous,'ordinary edits must not restart transitions');
  run("state.ty='list';ensureStyle();refresh()");
  assert.equal(art.hidden,true);
  assert.equal(dock.style['--tabs'],3);
  assert.equal(dock.style['--slot'],2);
  dock.onkeydown({key:'ArrowLeft',target:details,preventDefault(){}});
  assert.equal(dock.style['--slot'],1);
  assert.equal(elements.textLabel.textContent,'Films');
  dock.onpointerdown(pointer);
  dock.onpointermove({...pointer,clientX:25});
  dock.onpointercancel({...pointer,type:'pointercancel'});
  assert.equal(dock.style['--drag-slot'],undefined);
  assert.equal(dock.style['--slot'],1);
  run("state=sample();ensureStyle();refresh()");
  assert.equal(art.hidden,false);
  assert.equal(dock.style['--slot'],2);
  styles.click();
  motion.matches=true;
  console.log('Dock dragging, cancellation, vertical gestures, arrow keys, list sections and reduced motion passed');
  // Model the strip at phone width. Browsing and selecting are separate.
  const rail=elements.rail,tiles=rail.children;
  assert.deepEqual(tiles.map(tile=>tile['aria-label']),[
    'Spotlight','Diary','Ticket','Spine','Prism','Palette','Replay','Fold','Lucent','Jewel','Silver','Ripple',
    'Score','Quote','Tint','Inset','Cover','Still','Minimal'
  ]);
  assert.equal(tiles[0]['aria-pressed'],'true');
  assert.equal(run('state.style'),tiles[0].dataset.style);
  assert.equal(elements.all,undefined);
  Object.assign(rail,{clientWidth:390,scrollWidth:tiles.length*100+32,firstElementChild:tiles[0],
    scrollTo({left,behavior}){
      this.scrollLeft=Math.max(0,Math.min(left,this.scrollWidth-this.clientWidth));
      this.behavior=behavior;this.onscroll();
    },
    scrollBy(options){this.scrollTo({...options,left:this.scrollLeft+options.left})}
  });
  tiles.forEach((tile,i)=>Object.assign(tile,{offsetLeft:22+i*100,offsetWidth:88}));
  rail.onscroll();assert(elements.prev.disabled);
  elements.next.click();assert.equal(rail.scrollLeft,200);
  assert.equal(run('state.style'),'cardreview');
  elements.prev.click();assert.equal(rail.scrollLeft,0);
  const score=tiles.find(tile=>tile.dataset.style==='score');
  score.click();
  assert.equal(run('state.style'),'score');assert.equal(score['aria-pressed'],'true');
  assert.equal(rail.behavior,'instant');assert(!elements.accents.hidden);
  assert(score.offsetLeft+score.offsetWidth<=rail.scrollLeft+rail.clientWidth);
  const press=(target,key)=>rail.onkeydown({key,target,preventDefault(){}});
  motion.matches=false;press(score,'End');
  assert.equal(run('state.style'),'backdrop2');assert(elements.next.disabled);
  assert.equal(rail.behavior,'smooth');
  press(tiles.at(-1),'Home');assert.equal(rail.scrollLeft,0);
  press(tiles[0],'ArrowRight');assert.equal(run('state.style'),'diary');
  press(tiles[1],'ArrowRight');assert.equal(run('state.style'),'ticket');
  press(tiles[2],'ArrowLeft');assert.equal(run('state.style'),'diary');
  press(tiles[1],'ArrowLeft');assert.equal(run('state.style'),'cardreview');
  motion.matches=true;
  delete rail.clientWidth;
  run("state.ty='list';ensureStyle();refresh()");
  assert.equal(rail.children.length,3);
  run("state.ty='profile';ensureStyle();refresh()");
  assert.equal(rail.children.length,2);
  assert(elements.ti.parentNode.hidden);
  run('state=sample();ensureStyle();refresh();recent.length=0;future.length=0');
  console.log('Template strip, arrow scrolling, keyboard selection and story type changes passed');
  // Guard the flat shoulders, central notch and tip positions in 24-unit space.
  for(const [name,width,edges] of [
    ['star',120,[[12,.5,18.5],[6,8.3,22.4],[2,8.3,10.7]]],
    ['heart',240,[[12,5.3,21.7],[6,2.4,16.6],[2,3.9,12.8]]]
  ]){
    const icon=createCanvas(240,240),pen=icon.getContext('2d');
    ctx[name](pen,120,120,width);
    for(const [x,top,bottom] of edges){
      const data=pen.getImageData(x*10,0,1,240).data;
      const inside=Array.from({length:240},(_,j)=>data[4*j+3]>127);
      assert(Math.abs(inside.indexOf(true)/10-top)<.55,name+' upper contour');
      assert(Math.abs((inside.lastIndexOf(true)+1)/10-bottom)<.55,name+' lower contour');
    }
  }
  // Sample the active and inactive portions of the half-star and like button.
  const pixel=(canvas,x,y)=>Array.from(canvas.getContext('2d').getImageData(x,y,1,1).data);
  const repeat=createCanvas(160,160);
  ctx.rewatchMark(repeat.getContext('2d'),80,80,80);
  for(const [x,y] of [[135,20],[24,140],[80,15],[80,147]]){
    assert.deepEqual(pixel(repeat,x,y),[154,166,183,255]);
  }
  assert.equal(pixel(repeat,80,80)[3],0);
  run("state.color='#b99aff';state.liked=true;refresh()");
  assert.deepEqual(pixel(elements.starControl,544,64),[0,224,84,255]);
  assert.deepEqual(pixel(elements.starControl,572,64),[73,73,79,255]);
  assert.deepEqual(pixel(elements.heartControl,40,40),[255,128,0,255]);
  run("drawLikeControl(false);drawRatingControl(0)");
  assert.deepEqual(pixel(elements.heartControl,40,40),[150,150,158,255]);
  assert.deepEqual(pixel(elements.starControl,62,64),[73,73,79,255]);
  run("refresh()");
  // A hard black/white edge should turn into a continuous ramp in a story-size Ticket.
  const edge=createCanvas(1080,1920),paintEdge=edge.getContext('2d');
  paintEdge.fillStyle='#000';paintEdge.fillRect(0,0,540,1920);
  paintEdge.fillStyle='#fff';paintEdge.fillRect(540,0,540,1920);
  ctx.edge=edge;
  const ticket=createCanvas(1080,1920);
  ctx.ticketPen=ticket.getContext('2d');
  run("X.ticket(ticketPen,{...data(),bg:null,poster:edge})");
  const ramp=Array.from(ctx.ticketPen.getImageData(0,100,1080,1).data).filter((_,i)=>i%4===0);
  assert.equal(ramp[0],0);
  assert(ramp.at(-1)>100&&ramp[480]>2&&ramp[600]<ramp.at(-1)-2);
  assert(ramp.every((value,i)=>!i||Math.abs(value-ramp[i-1])<=2));
  assert(run('ticketBackground(edge)===ticketBackground(edge)'));
  console.log('Ticket exports a smooth full-width blur and reuses its background');
  // Only modest image details should be sharpened. Flat color, noise,
  // transparent edges and high-contrast transitions must stay intact.
  {
    const patch=createCanvas(32,16),p=patch.getContext('2d');
    p.fillStyle='#808080';p.fillRect(0,0,32,16);
    for(const [x,col] of [[2,'#818181'],[6,'#909090'],[10,'#606060'],[15,'#ffffff'],[20,'#999999']]){
      p.fillStyle=col;p.fillRect(x,5,1,1);
    }
    p.clearRect(21,5,1,1);
    ctx.patch=p;
    run('refineDetail(patch,32,16,.32)');
    assert.deepEqual([2,6,10,15,20,21].map(x=>pixel(patch,x,5)[0]),[129,149,91,255,153,0]);
    assert.equal(pixel(patch,22,8)[0],128);
    run("state={...sample(),style:'quote'};media={poster,bg};render()");
    const layer=run('detailLayer');
    run("state.rv='Edit the words';render()");
    assert.equal(run('detailLayer'),layer);
    run("state.crop={x:0,y:.5,zoom:1.2};render()");
    assert.notEqual(run('detailLayer'),layer);
    run("state=sample()");
    console.log('Selective detail enhancement and backdrop reuse passed');
  }
  // Exercise the same gestures as on a phone, on a 16:9 three-color still.
  {
    const wide=createCanvas(1600,900),p=wide.getContext('2d');
    for(const [i,col] of ['red','lime','blue'].entries()){
      p.fillStyle=col;p.fillRect(i*534,0,534,900);
    }
    ctx.wide=wide;
    run("state={...sample(),style:'cardreview'};media={poster,bg:wide};loading=false;setActions();render()");
    const {cropDialog:dlg,cropView:view,cropZoom:zoom,reframe,cropApply:apply}=elements;
    dlg.showModal=()=>dlg.open=true;
    dlg.close=()=>{dlg.open=false;dlg.onclose()};
    view.getBoundingClientRect=()=>({left:0,top:0,width:270,height:480});
    view.setPointerCapture=()=>{};
    const touch=(pointerId,clientX,clientY=230)=>({pointerId,button:0,clientX,clientY});
    // Sample just right of center. Score only crops 257px horizontally
    // on this fixture, so its center pixel never leaves the middle band.
    const color=()=>pixel(elements.out,700,60).slice(0,3);
    const drag=()=>{
      view.onpointerdown(touch(1,240));view.onpointermove(touch(1,-110));view.onpointerup(touch(1,-110));
    };
    assert(color()[1]>150);
    const oldFrame=ctx.requestAnimationFrame;
    ctx.requestAnimationFrame=callback=>callback();
    reframe.click();drag();
    assert.match(elements.cropQuality.textContent,/Low resolution/);
    assert(pixel(view,270,30)[2]>150);
    elements.cropLayout.click();assert.equal(pixel(view,270,30)[2],255);
    elements.cropCancel.click();assert.equal(run('state.crop'),null);
    ctx.requestAnimationFrame=oldFrame;
    run("media.bg={width:3840,height:2160}");
    reframe.click();
    assert.match(elements.cropQuality.textContent,/Full resolution up to 112%/);
    zoom.value=113;zoom.oninput();assert.match(elements.cropQuality.textContent,/May look soft/);
    zoom.value=112;zoom.oninput();assert.match(elements.cropQuality.textContent,/Full resolution/);
    elements.cropCancel.click();
    run("state.style='score';media.bg=wide");
    reframe.click();assert.match(elements.cropQuality.textContent,/119%/);
    elements.cropCancel.click();
    run("state.style='cardreview'");
    reframe.click();
    view.onpointerdown(touch(1,75));view.onpointerdown(touch(2,175));
    view.onpointermove(touch(2,225));assert.equal(zoom.value,150);
    view.onpointercancel(touch(1,75));view.onpointerup(touch(2,225));
    zoom.value=200;zoom.oninput();apply.click();
    assert.equal(run('state.crop.zoom'),2);
    reframe.click();elements.cropReset.click();drag();apply.click();
    assert.equal(run('state.crop.x'),1);
    assert.equal(run('state.crop.zoom'),1);
    for(const style of ['cardreview','quote','ticket','score','backdrop','backdrop2','sticker']){
      ctx.styleKey=style;
      run('state.style=styleKey;render()');
      const [r,g,b]=color();
      assert(b>r+40&&b>g+40,style+' lost the backdrop crop');
    }
    run("state.style='cardreview';render()");
    const file=await run("currentFile().arrayBuffer()");
    assert.deepEqual(Buffer.from(file),elements.out.toBuffer('image/png'));
    elements.undo.click();assert.equal(run('state.crop.zoom'),2);
    elements.redo.click();assert.equal(run('state.crop.x'),1);
    assert.equal(run("tmdbSize('https://image.tmdb.org/t/p/original/c.jpg','w185')"),'https://image.tmdb.org/t/p/w185/c.jpg');
    const clean='https://image.tmdb.org/t/p/original/clean.jpg';
    ctx.clean=clean;
    run("cache.set(clean,Promise.resolve(poster));applyImport({type:'film',title:'Past Lives',poster:'assets/poster.jpg',backdrops:[clean,'assets/still.jpg'],portraits:[clean]},'')");
    await run("loadMedia()");
    assert.equal(run('state.bg'),clean);
    assert.equal(run('media.bg'),ctx.poster);
    assert.equal(run('state.crop'),null);
    run("cache.set(clean,Promise.resolve(null));cache.set(tmdbSize(clean,'w780'),Promise.resolve(null));cache.set('assets/still.jpg',Promise.resolve(wide))");
    await run("loadMedia()");
    assert.equal(run('media.bg'),wide);
    assert.equal(run('state.bg'),'assets/still.jpg');
    run("cache.delete('assets/still.jpg');state=sample();media={poster,bg,favs:[]};recent.length=future.length=0");
    console.log('Backdrop pan, pinch, zoom, undo, exports and failed portrait fallback passed');
  }
  {
    const {cropView:view,cropZoom:zoom,movePoster:adjust,cropApply:apply}=elements;
    const art=createCanvas(400,600),brush=art.getContext('2d');
    brush.fillStyle='#fc01e3';brush.fillRect(0,0,400,600);
    ctx.printArt=art;
    const pink=(image,x,y)=>pixel(image,x,y)[2]>215&&pixel(image,x,y)[1]<10;
    const touch=(pointerId,clientX,clientY)=>({pointerId,clientX,clientY,button:0});
    run("state={...sample(),style:'vertical',crop:{x:.2,y:.3,zoom:1.2}};media={poster:printArt,bg};loading=false;refresh();render()");
    assert(!adjust.hidden&&!adjust.disabled&&pink(elements.out,620,845));
    adjust.click();zoom.value=50;zoom.oninput();elements.cropCancel.click();
    assert(!run('state.placements'));
    adjust.click();
    view.onpointerdown(touch(1,100,200));view.onpointerdown(touch(2,200,200));
    view.onpointermove(touch(2,150,200));view.onpointerup(touch(2,150,200));
    assert.equal(+zoom.value,50);
    view.onpointermove(touch(1,60,160));view.onpointerup(touch(1,60,160));
    apply.click();
    assert.equal(run('recent.length'),1);
    assert.equal(run('state.placements.vertical.zoom'),.5);
    assert.equal(run('state.crop.zoom'),1.2);
    const moved=Buffer.from(await run('currentFile().arrayBuffer()'));
    assert(pink(elements.out,280,645)&&!pink(elements.out,620,845));
    assert.deepEqual(moved,elements.out.toBuffer('image/png'));
    elements.undo.click();assert(!run('state.placements'));
    elements.redo.click();await run('loadMedia()');
    run("media.poster=printArt;media.avatar=poster;render()");
    assert(pink(elements.out,280,645));
    adjust.click();elements.cropReset.click();apply.click();run('render()');
    assert(pink(elements.out,620,845));
    for(const [style,x,y] of [['diary',796,503],['score',859,882],['sticker',540,520],['cardreview',540,655],['vertical',620,845]]){
      run("change({style:'"+style+"'});render()");
      assert(!adjust.hidden&&pink(elements.out,x,y),style);
      assert(!adjust.disabled,style);adjust.click();assert.equal(+zoom.value,100,style);
      zoom.value=40;zoom.oninput();
      view.onpointerdown(touch(1,50,50));view.onpointermove(touch(1,500,600));view.onpointerup(touch(1,500,600));
      apply.click();run('render()');
      assert(!pink(elements.out,x,y)&&(style==='vertical'?pink(elements.out,950,1750):pink(elements.out,1040,1850)),style+' placement');
    }
    run("change({style:'poster'})");
    adjust.click();assert.equal(+zoom.min,100);
    zoom.value=135;zoom.oninput();apply.click();
    assert.equal(run('state.placements.poster.zoom'),1.35);
    assert.equal(run('state.crop.zoom'),1.2);
    run("change({style:'quote'})");assert(adjust.hidden);
    run("change({style:'vertical'});render()");
    const before=elements.out.toBuffer('image/png');
    let attachments;
    const share=ctx.navigator.share;
    ctx.navigator.share=async({files})=>{attachments=files};
    await run("output('share')");
    ctx.navigator.share=share;
    assert.equal(attachments.length,1);
    assert.deepEqual(Buffer.from(await attachments[0].arrayBuffer()),before);
    run("state=sample();media={poster,bg,favs:[]};recent.length=future.length=0;refresh()");
    console.log('Poster gestures, bounds, undo, independent layouts, Cover crop and single-image sharing passed');
  }
  {
    const {frame,posterTarget:target,posterGrip:grip,out,modal}=elements;
    const pt=(x,y,id=1,hit=target)=>({clientX:30+x,clientY:40+y,button:0,pointerId:id,isPrimary:id===1,target:hit});
    const oldFrame=ctx.requestAnimationFrame;
    ctx.requestAnimationFrame=fn=>fn();
    run("state={...sample(),backs:['assets/still.jpg','other']};media={poster:printArt,bg};loading=false;refresh();render()");
    assert(!target.hidden&&parseFloat(target.style.width)>35);
    const pulses=[];
    let clock=1000;
    ctx.Date=class extends Date{static now(){return clock}};
    ctx.navigator.vibrate=duration=>pulses.push(duration);
    const initial=out.toBuffer('image/png');
    frame.onpointerdown(pt(90,110));frame.onpointermove(pt(92,110));
    frame.onpointerup(pt(92,110));
    assert(!run('state.placements'));
    modal.showModal=()=>modal.open=true;
    frame.onclick({detail:1});assert(modal.open);modal.open=false;
    frame.onpointerdown(pt(90,110));frame.onpointermove(pt(55,110));
    assert(out.hidden&&elements.sh.disabled);
    assert.deepEqual(out.toBuffer('image/png'),initial);
    frame.onpointercancel(pt(55,110));
    assert(!out.hidden&&!elements.sh.disabled&&!run('state.placements'));
    frame.onpointerdown(pt(90,110));frame.onpointermove(pt(120,115));frame.onpointerup(pt(126,120));
    frame.onclick({detail:1});assert(!modal.open);
    assert.equal(run('state.bg'),'assets/still.jpg');
    assert.equal(run('recent.length'),1);
    assert.equal(run('state.placements.cardreview.x'),216);
    assert.equal(run('state.placements.cardreview.y'),60);
    const file=await run('currentFile().arrayBuffer()');
    assert.deepEqual(Buffer.from(file),out.toBuffer('image/png'));
    assert(!initial.equals(Buffer.from(file)));
    // One preview pixel represents six Story pixels here. Approach both
    // axes from off-center, then cross the snap zone in one-pixel steps.
    assert.deepEqual(pulses,[],'tapping and leaving center should be silent');
    const centerY=run('110+(H/2-livePoster.box.y)/6');
    frame.onpointerdown(pt(126,120));
    frame.onpointermove(pt(92,120));
    assert.equal(frame.dataset.center,'x');
    assert.deepEqual(pulses,[10]);
    clock+=150;
    frame.onpointermove(pt(91,121));
    assert.deepEqual(pulses,[10],'holding an axis should be silent even after cooldown');
    assert.equal(run('posterDrag.pose.x'),0);
    frame.onpointermove(pt(112,centerY-2));
    assert.equal(frame.dataset.center,'y');
    assert.deepEqual(pulses,[10,10],'a later snap to the other axis should pulse');
    clock+=20;
    frame.onpointermove(pt(88,centerY+1));
    assert.deepEqual(pulses,[10,10],'near-simultaneous snaps should coalesce');
    delete ctx.navigator.vibrate;
    assert.equal(frame.dataset.center,'xy');
    assert(run('posterDrag.pose.y+posterDrag.box.y===H/2&&posterDrag.pose.x+posterDrag.box.x===W/2'));
    assert.deepEqual(out.toBuffer('image/png'),Buffer.from(file),'guides cannot enter the export');
    for(let x=89;x<=96;x++)frame.onpointermove(pt(x,centerY));
    assert.equal(frame.dataset.center,'y');
    assert.equal(run('posterDrag.pose.x'),36);
    frame.onpointercancel(pt(96,centerY));
    assert(!frame.dataset.center.includes('y'));
    assert.equal(run('state.placements.cardreview.x'),216);
    assert.equal(run('recent.length'),1);
    // Start outside a small print. A second finger takes over the swipe,
    // then the remaining finger continues to drag without jumping.
    frame.onpointerdown(pt(76,120,1,out));frame.onpointerdown(pt(176,120,2,out));
    frame.onpointermove(pt(126,120,2));frame.onpointerup(pt(126,120,2));
    frame.onlostpointercapture(pt(126,120,2));
    frame.onpointermove(pt(80,125));frame.onpointerup(pt(80,125));
    assert.equal(run('recent.length'),2);
    assert.equal(run('state.placements.cardreview.zoom'),.5);
    assert.equal(run('state.bg'),'assets/still.jpg');
    assert(!elements.sh.disabled&&!out.hidden);
    frame.onpointerdown(pt(120,150,1,grip));frame.onpointermove(pt(136,174,1,grip));
    frame.onpointerup(pt(136,174,1,grip));
    assert(run('state.placements.cardreview.zoom')>.5);
    assert.equal(run('recent.length'),3);
    // Spine's default anchor is off-center. Check that both editors
    // agree on the physical center after a resize, including on release.
    run("media.avatar=poster;change({style:'vertical',placements:{...state.placements,vertical:{x:0,y:0,zoom:.7}}});render()");
    const x0=run('livePoster.box.x/6'),y0=run('livePoster.box.y/6');
    ctx.navigator.vibrate=duration=>pulses.push(duration);
    clock+=200;
    frame.onpointerdown(pt(x0,y0));
    frame.onpointermove(pt(91,159));
    assert.equal(frame.dataset.center,'xy');
    clock+=200;
    frame.onpointerup(pt(91,159));
    assert.deepEqual(pulses,[10,10,10],'both guides together should pulse once, with no repeat on release');
    assert.equal(frame.dataset.center,'');
    assert(run('livePoster.box.x+state.placements.vertical.x===W/2&&livePoster.box.y+state.placements.vertical.y===H/2'));
    assert.equal(run('state.placements.vertical.zoom'),.7);
    const stage=elements.cropStage,view=elements.cropView;
    elements.movePoster.click();
    view.onpointerdown(pt(110,190));
    view.onpointermove(pt(120,200));
    view.onpointermove(pt(111,192));
    assert.equal(stage.dataset.center,'xy');
    view.onpointerup(pt(111,192));
    assert.equal(stage.dataset.center,'');
    assert.deepEqual(pulses,[10,10,10,10],'Adjust should pulse once when returning to center');
    clock+=200;
    elements.cropCenter.click();assert.equal(stage.dataset.center,'xy');
    assert.equal(pulses.length,4,'already centered');
    elements.cropReset.click();elements.cropCenter.click();
    assert.equal(pulses.length,5,'Center button moved the poster');
    clock+=200;
    ctx.navigator.vibrate=()=>{throw Error('unavailable')};
    elements.cropReset.click();elements.cropCenter.click();
    assert.equal(stage.dataset.center,'xy');
    delete ctx.navigator.vibrate;delete ctx.Date;
    console.log('Single snap haptics, cooldown, Center and unavailable vibration passed');
    elements.cropReset.click();assert.equal(stage.dataset.center,'');
    elements.cropCancel.click();
    assert.equal(run("alignPoster($('frame'),null,{zoom:1.5,x:.501,y:.82},20).x"),.5);
    assert.equal(frame.dataset.center,'x');
    console.log('Center guides, soft snap, slow escape, scaled placement and export isolation passed');
    run("change({style:'poster'})");
    frame.onpointerdown(pt(60,120));frame.onpointerdown(pt(120,120,2));
    frame.onpointermove(pt(150,120,2));frame.onpointerup(pt(150,120,2));frame.onpointerup(pt(60,120));
    assert.equal(run('state.placements.poster.zoom'),1.5);
    run("change({style:'ticket'})");assert(target.hidden);
    ctx.requestAnimationFrame=oldFrame;
    run("state=sample();media={poster,bg,favs:[]};recent.length=future.length=0;refresh();render()");
    console.log('Live poster tap, drag, pinch, resize handle, cancellation, undo grouping and export passed');
  }
  const grid=createCanvas(1080,1920),c=grid.getContext('2d');
  const keys=run('[...Object.keys(films),...Object.keys(profiles),...Object.keys(lists)]');
  let i=0;
  for(ctx.key of keys){
    run("state.style=key;state.ty=profiles[key]?'profile':lists[key]?'list':'review';state.it='Past Lives\\nAftersun\\nAnora\\nMoonlight';render()");
    if (run('isFilm()')) {
      // Count exact active fill pixels. The tiny Letterboxd footer also uses these
      // colors, so require an area larger than the footer's colored dots.
      const pixels=elements.out.getContext('2d').getImageData(0,0,1080,1920).data;
      let green=0,orange=0;
      for(let k=0;k<pixels.length;k+=4){
        if(pixels[k]===0&&pixels[k+1]===224&&pixels[k+2]===84)green++;
        if(pixels[k]===255&&pixels[k+1]===128&&pixels[k+2]===0)orange++;
      }
      assert(green>1000,ctx.key+' lost green stars');
      assert(orange>480,ctx.key+' lost orange heart');
    }
    c.drawImage(elements.out,i%5*216,Math.floor(i/5)*384,216,384);i++;
    if(ctx.key==='diary'&&process.env.PREVIEW)fs.writeFileSync(process.env.PREVIEW+'-story.png',elements.out.toBuffer('image/png'));
  }
  if(process.env.PREVIEW)fs.writeFileSync(process.env.PREVIEW+'-grid.jpg',grid.toBuffer('image/jpeg',90));
  assert.equal(i,24);
  for(ctx.key of run('Object.keys(reviewDesigns.names)')){
    run("state={...sample(),ty:'review',style:key,rv:'One quick thought.',crop:{x:.8,y:.2,zoom:1.5}};media={poster,bg,avatar:poster};refresh();render()");
    assert.equal(elements.reviewTip.textContent,'');
    assert.equal(elements.accents.hidden,ctx.key!=='jewel');
    assert.equal(run('reviewFont(key)'),['jewel','fold','lucent'].includes(ctx.key)?'sans':'serif');
    assert.equal(run('storyAccent(key)'),ctx.key==='jewel'?'#b9cce1':'#ff8047');
    for(ctx.font of ['serif','sans','mono']){
      run("state.rv='This scene stayed with me. '.repeat(32);state.ti='A very long film title '.repeat(5);state[fontKey(key)]=font;render()");
      assert(run("slides.length>1 && slides.every(p=>p.rows.length<=p.n)"));
      assert.equal(run("slides.flatMap(p=>p.rows).join(' ')"),run("state.rv.trim()"));
      run("showSlide(slides.length-1);render()");
      assert(run("slide===slides.length-1"));
    }
    run("state={...blank(),style:key};media={};render()");
    assert.equal(run("slides.length"),0);
  }
  {
    const pen=createCanvas(1080,1920).getContext('2d');
    const labels=[];
    pen.fillText=function(text,x,y){
      labels.push({text,x,y,width:this.measureText(text).width,font:this.font});
    };
    for(const style of ['fold','lucent','jewel']){
      const draw=run("setRV(reviewFont('"+style+"'),'"+style+"');X."+style);
      for(const title of ['Heat','La La Land','The Further Mis-Adventures of Cliff Booth','Everything Everywhere All at Once']){
        labels.length=0;
        draw(pen,{title,review:'One quick thought.'});
        const rows=labels.filter(l=>style==='jewel'?l.x===29&&l.y<=-187:style==='fold'?l.y<=461:l.y<=1284);
        assert.equal(rows.map(l=>l.text).join(' '),title);
        if(style==='fold')assert(rows.every(l=>l.width<=928&&l.y>300));
        if(style==='jewel')assert(rows.every(l=>l.width<=646));
        const review=labels.find(l=>l.text==='One quick thought.');
        assert.match(review.font,style==='jewel'?/Inter|sans-serif/:/DM Sans/);
      }
    }
  }
  {
    // Changing the crop must invalidate both effects, but text edits leave the image intact.
    const scene=createCanvas(800,300),paint=scene.getContext('2d');
    paint.fillStyle='#eb5431';paint.fillRect(0,0,400,300);
    paint.fillStyle='#3531ef';paint.fillRect(400,0,400,300);
    const pen=createCanvas(216,384).getContext('2d');
    pen.scale(.2,.2);
    for(const style of ['fold','lucent']){
      const draw=run('X.'+style);
      const d={title:'Heat',bg:scene,crop:{x:0,y:.5,zoom:1}};
      const sample=()=>{draw(pen,d);return Buffer.from(pen.getImageData(0,0,216,224).data)};
      const first=sample();
      d.review='Same artwork.';
      assert(first.equals(sample()));
      d.crop={x:1,y:.5,zoom:1};
      assert(!first.equals(sample()),style+' used stale artwork');
      d.crop={x:0,y:.5,zoom:1};
      assert(first.equals(sample()));
    }
  }
  // The effects must follow a change of crop on the same image.
  {
    const scene=createCanvas(800,200),paint=scene.getContext('2d');
    paint.fillStyle='red';paint.fillRect(0,0,400,200);
    paint.fillStyle='blue';paint.fillRect(400,0,400,200);
    const pen=createCanvas(1080,1920).getContext('2d');
    for(const [style,y] of [['palette',1180],['prism',1460],['ripple',1140]]){
      const draw=run('X.'+style);
      for(const x of [0,1,0]){
        draw(pen,{title:'',bg:scene,crop:{x,y:.5,zoom:1}});
        const [red,,blue]=pen.getImageData(128,y,1,1).data;
        assert(x?blue>red:red>blue,style+' effect used stale artwork');
      }
    }
  }
  run("state={...sample(),style:'jewel'};refresh()");
  elements.fonts.children.find(b=>b.dataset.f==='mono').click();
  assert.equal(run("reviewFont('jewel')"),'mono');
  assert.equal(run("reviewFont('silver')"),'serif');
  run("render()");
  const jewelBefore=elements.out.toBuffer('image/png');
  elements.custom.oninput({target:{value:'#aabbcc'}});
  run("render()");
  assert(!jewelBefore.equals(elements.out.toBuffer('image/png')),'Jewel tint did not update');
  assert.equal(run("storyAccent('jewel')"),'#aabbcc');
  assert.equal(run("storyAccent('score')"),'#ff8047');
  console.log('Eight review styles, Fold, Lucent and Jewel typography, pagination, custom framing and empty states passed');
  run("state=sample();media={poster,bg};render()");
  // Measure the rotated ink in both thumbnail and Story coordinates.
  {
    const draw=run('verticalTitle');
    const title='The Further Mis-Adventures of Cliff Booth';
    for(const zoom of [1,.2]){
      const pen=createCanvas(1080*zoom,1920*zoom).getContext('2d');
      const rows=[];
      pen.scale(zoom,zoom);
      pen.fillText=function(text,x,y){
        const m=this.getTransform(),ink=this.measureText(text);
        assert(Math.abs(-m.b-m.c)<.001,'Spine distorted the title');
        assert(m.e+m.c*(y-ink.actualBoundingBoxAscent)>=14*zoom-.1);
        assert(m.e+m.c*(y+ink.actualBoundingBoxDescent)<=70*zoom+.1);
        assert(m.f+m.b*(x+ink.actualBoundingBoxRight)>=140*zoom-.1);
        assert(m.f+m.b*(x-ink.actualBoundingBoxLeft)<=826*zoom+.1);
        rows.push(text);
      };
      draw(pen,title,14,140,686,56);
      assert.equal(rows.length,2);
      assert.equal(rows.join(' '),title.toUpperCase());
      rows.length=0;
      draw(pen,'Past Lives',14,140,686,56);
      assert.deepEqual(rows,['PAST LIVES']);
      rows.length=0;
      draw(pen,'W'.repeat(100),14,140,686,56);
      assert.equal(rows.join(''),'W'.repeat(100));
      assert(rows.length>1);
    }
  }
  // A watch in the first week of January crosses a calendar year on the diary.
  {
    const pen=elements.out.getContext('2d'),fill=pen.fillText,labels=[];
    pen.fillText=function(text,x,y,...args){
      labels.push({text,x,y,font:this.font});return fill.call(this,text,x,y,...args);
    };
    run("state={...sample(),style:'diary',dt:'2026-01-01'};refresh();render()");
    assert.deepEqual(labels.filter(t=>t.y===777).slice(-7).map(t=>t.text),['29','30','31','1','2','3','4']);
    assert(labels.some(t=>t.text.includes('Some people')&&t.font.includes('Bradley Hand')));
    const hand=elements.fonts.children.find(b=>b.dataset.f==='hand');
    assert.equal(hand['aria-pressed'],'true');
    elements.fonts.children.find(b=>b.dataset.f==='mono').click();
    assert.equal(run('state.diaryFont'),'mono');
    run("change({style:'vertical'})");labels.length=0;run('render()');
    assert(hand.hidden);
    assert.equal(run('state.font'),'serif');
    const review=labels.find(t=>t.text.startsWith('Some people'));
    assert(review.font.includes('italic 400 29px')&&review.font.includes('Newsreader'));
    assert(!elements.spineMode.hidden);
    assert.equal(elements.spineLight['aria-pressed'],'true');
    assert(pixel(elements.out,20,20)[0]>245);
    const quoteInk=()=>{
      const marks=[];
      const {data}=pen.getImageData(120,1490,70,65);
      for(let i=0;i<data.length;i+=4){
        if(data[i]>205&&data[i+1]<170&&data[i+2]<110)marks.push([120+i/4%70,1490+Math.floor(i/280)]);
      }
      return marks;
    };
    const mark=quoteInk(),xs=mark.map(p=>p[0]),ys=mark.map(p=>p[1]);
    assert(mark.length>130);
    assert(review.x-Math.max(...xs)<=11&&review.x-Math.max(...xs)>=7);
    assert(Math.max(...ys)-Math.min(...ys)>=16);
    elements.spineDark.click();run('render()');
    assert.equal(elements.spineDark['aria-pressed'],'true');
    assert(pixel(elements.out,20,20)[0]<80);
    // Edge antialiasing blends into a different background in dark mode.
    assert(Math.abs(quoteInk().length-mark.length)<mark.length*.1);
    assert(labels.some(t=>t.text==='2023'&&t.x===59));
    assert(labels.some(t=>t.text==='Celine Song'&&t.font.includes('italic')));
    run("state.rv='';state.ti='Up'");labels.length=0;run("render()");
    assert.equal(quoteInk().length,0);
    run("change({style:'diary'})");assert(!hand.hidden);
    assert.equal(run('state.diaryFont'),'mono');
    assert(elements.spineMode.hidden);
    run("render()");assert(pixel(elements.out,200,600)[0]>210);
    run("change({style:'vertical'})");
    assert.equal(elements.spineDark['aria-pressed'],'true');
    elements.spineLight.click();run('render()');
    assert(pixel(elements.out,20,20)[0]>245);
    pen.fillText=fill;
  }
  // Old Poster card drafts open in Spotlight with the same art, rating and review.
  run("state={...sample(),ty:'review',style:'card',rv:'Worth a rewatch.',crop:{x:.7,y:.3,zoom:1.1}}");
  const draft=run('JSON.stringify(state)');
  run("ensureStyle();render()");
  assert.equal(run('state.style'),'cardreview');
  assert.deepEqual(JSON.parse(run('JSON.stringify(state)')),{...JSON.parse(draft),style:'cardreview'});
  assert.equal(elements.reviewTip.textContent,'');
  const withText=elements.out.toBuffer('image/png');
  run("state.rv='';render()");
  assert(!withText.equals(elements.out.toBuffer('image/png')));
  run("state.style='poster'");
  run("applyImport({type:'review',title:'Past Lives',review:'Worth a rewatch.'},'');media={};render()");
  assert.equal(run('state.style'),'cardreview');
  assert.equal(elements.reviewTip.textContent,'');
  {
    const pen=elements.out.getContext('2d'),fill=pen.fillText,labels=[];
    pen.fillText=function(text,x,y,...args){
      labels.push({text,x,y,font:this.font,width:this.measureText(text).width});return fill.call(this,text,x,y,...args);
    };
    run("render()");
    assert(labels.some(t=>t.text==='“Worth a rewatch.”'&&t.x===540&&t.font.includes('italic')));
    assert.equal(labels.filter(({text})=>text==='on Letterboxd').length,1);
    // A bright still should stay visible through the neutral fade. Keep both
    // the poster and the attribution clear of the Instagram story controls.
    ctx.whiteStill=createCanvas(1080,1920);
    const white=ctx.whiteStill.getContext('2d');
    white.fillStyle='#fff';white.fillRect(0,0,1080,1920);
    labels.length=0;
    run("state={...sample(),ty:'review',style:'cardreview',rv:'“Worth a rewatch.”'};media={bg:whiteStill,avatar:poster};render()");
    // The fallback initial sits 0.93 poster widths below the poster's top.
    const posterTop=labels.find(t=>t.text==='P').y-458*.93;
    assert(posterTop>=400&&posterTop<=430);
    assert(labels.some(t=>t.text==='“Worth a rewatch.”'&&t.y>1400));
    assert(labels.some(t=>t.text==='@cinephile'&&t.y<1600));
    const [red,green,blue]=pixel(elements.out,30,1600);
    assert(red>50&&red<105&&Math.abs(red-blue)<=3&&Math.abs(red-green)<=3);
    assert(pixel(elements.out,30,780)[0]>160);
    // At the 67% peak, white under the 30% base shade blends to roughly RGB(67,66,66).
    const peak=pixel(elements.out,30,1688);
    assert(peak.slice(0,3).every(value=>Math.abs(value-67)<=2));
    for(ctx.emptyReview of ['','   ']){
      run("state.rv=emptyReview;render()");
      assert.deepEqual(pixel(elements.out,30,1688),peak);
      assert(pixel(elements.out,30,780)[0]>160);
    }
    labels.length=0;
    run("state.rv='Some people stay with you, even when they don’t.';render()");
    const quote=labels.filter(t=>t.y>1300&&t.y<1500&&t.x===540);
    assert.equal(quote.length,2);
    assert.equal(quote.map(t=>t.text).join(' '),'“Some people stay with you, even when they don’t.”');
    assert(Math.abs(quote[0].width-quote[1].width)<250);
    assert(quote.every(t=>t.width<=864));
    run("state={...sample(),style:'cardreview',rv:'Every scene stayed with me. '.repeat(40)};media={poster,bg,avatar:poster}");
    for(const font of ['serif','sans','mono']){
      ctx.font=font;
      run("state.font=font;render()");
      assert(run('slides.length>1 && slides.every(p=>p.rows.length<=p.n)'));
      assert.equal(run("slides.flatMap(p=>p.rows).join(' ')"),run('state.rv.trim()'));
      labels.length=0;
      run("showSlide(1);render()");
      assert.match(run("filename('png')"),/-2-of-/);
      assert.deepEqual(labels.filter(t=>t.x===540&&t.y>=1256&&t.y<=1516).map(t=>t.text),
        Array.from(run("slides[1].rows")));
      assert(labels.some(t=>t.text==='2  /  '+run('slides.length')));
      assert(labels.every(t=>t.y<1700));
    }
    pen.fillText=fill;
  }
  console.log('Spotlight fades, review import, placement and multi-story export passed');
  run("state={...sample(),style:'score',color:'#000000'};media={};render()");
  assert.equal(run('clipped'),false);
  // Text-only artwork fallback, long reviews, and unrated stories must export.
  run("state.ti='Long title '.repeat(16);state.rv='Long review '.repeat(45);render()");
  assert.equal(run('clipped'),true);
  run("state.rating=0;state.rv='';render();state.liked=false;render()");
  assert.equal(run('clipped'),false);
  run("media={poster,bg,favs:[]}");

  assert.equal(run("Object.keys(profiles).join()"),'editorial,marquee');
  for(const old of ['top4','spotlight','nocturne']){
    ctx.old=old;
    run("state={...blank(),ty:'profile',style:old,ti:'Ana',it:'Moonlight'};ensureStyle();render()");
    assert.equal(run("state.style"),'editorial');
    assert.equal(run("state.it"),'Moonlight');
    assert.equal(run("typeof X[old]"),'undefined');
  }
  run("state={...blank(),ty:'list',ti:'Somewhere in Time',us:'cinephile'};ensureStyle();refresh()");
  assert.equal(run("state.style"),'collection');
  for(const count of [0,1,4,6,10,11]){
    ctx.count=count;
    run("state.it=Array.from({length:count},(_,i)=>'An exceptionally long title for a list of my most beloved films '+i+' (2023)').join('\\n');state.ti='Long list title '.repeat(9);media.favs=[];render()");
    assert.equal(run('data().items.length'),Math.min(count,10));
    run('media.favs=[poster,poster,poster,poster];render()');
  }
  run("state.ty='list';state.style='paper';ensureStyle()");
  assert.equal(run('state.style'),'paper');
  assert(!keys.includes('acid')&&!run('X.acid'));
  run("state={...sample(),style:'acid',acidFont:'mono',crop:{x:.2,y:.7,zoom:1.5}};ensureStyle();render()");
  assert.equal(run('state.style'),'fold');
  assert.equal(run("reviewFont('fold')"),'mono');
  assert(run('state.rv===sample().rv && state.bg===sample().bg && state.crop.x===.2 && state.crop.zoom===1.5'));
  for(const retired of ['gallery','credits','cinema','card','starlet','velvet','rushes']){
    ctx.retired=retired;
    assert(!keys.includes(retired));
    assert.equal(run('typeof X[retired]'),'undefined');
    run("state={...sample(),ty:'review',style:retired,rv:'Saved review'};ensureStyle();render()");
    assert.equal(run('state.style'),'cardreview');
    assert.equal(run('state.rv'),'Saved review');
    assert(run('state.poster===sample().poster && state.bg===sample().bg'));
  }
  run("state={...sample(),style:'diary'};sync();media={poster,bg,favs:[]};state.rv='Very long words '.repeat(90);render()");
  assert.equal(run('clipped'),false);
  assert(run('slides.length')>1);
  assert.equal(run("slides.flatMap(x=>x.rows).join(' ')"),run('state.rv.trim()'));
  run("showSlide(1);render()");
  assert.match(run("filename('png')"),/-2-of-/);
  const firstPageCapacity=run('slides[0].n');
  run("state.ti='A long title '.repeat(5);render()");
  assert(run('slides[0].n')<firstPageCapacity);
  run("state.liked=false;state.rating=0;render()");
  assert(run('slides[0].n')>firstPageCapacity);
  for(const font of ['hand','serif','sans','mono']){
    ctx.font=font;
    run("state.diaryFont=font;render()");
    assert(run("slides.every(page=>page.rows.length<=page.n)"));
    assert.equal(run("slides.flatMap(x=>x.rows).join(' ')"),run('state.rv.trim()'));
    run("showSlide(slides.length-1);render()");
    assert.equal(run('clipped'),false);
  }
  run("state={...sample(),rv:state.rv,style:'ticket'};render()");
  assert.equal(run('clipped'),true);
  run("state.style='diary'");
  run("state.rv='Most recent edit';change({rating:3});$('undo').click()");
  assert.equal(run('state.rating'),4.5);
  run("$('redo').click()");assert.equal(run('state.rating'),3);
  await run('loadMedia()');
  run("render();prepared=currentFile();change({rv:'Another edit, immediately before sharing.'})");
  await run("output('share')");
  assert.equal(shared.type,'image/png');
  const bytes=Buffer.from(await shared.arrayBuffer());
  assert.equal(bytes.readUInt32BE(16),1080);assert.equal(bytes.readUInt32BE(20),1920);
  assert.deepEqual(bytes,elements.out.toBuffer('image/png'));
  assert.equal(run("currentFile('jpg').type"),'image/jpeg');
  assert.equal(run("normalize('My review https://boxd.it/abc123?t=5')"),'https://boxd.it/abc123');
  assert.equal(run("normalize('https://notletterboxd.com/film/test/')"),'');
  await run("importLink()");
  assert.equal(requestCount,1);assert.equal(run('state.rating'),0);assert.equal(run('state.rv'),'');
  // Run the onboarding script again to simulate each fresh launch.
  const diary=fs.readFileSync('diary.js','utf8'),saved=new Map(),calls=[];
  ctx.localStorage={getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)};
  ctx.location={hash:''};
  const el=elements,handleKey='premiere.letterboxd.username',featureKey='premiere.features';
  let focus,exit,entrances=0;
  const editor=element('main'),query=document.querySelector;
  document.querySelector=q=>q==='main'?editor:query(q);
  editor.animate=frames=>{
    entrances++;
    assert.equal(frames.at(-1).opacity,1);
    return {cancel(){}};
  };
  el.welcome.animate=frames=>{
    assert.equal(frames.at(-1).opacity,0);
    return exit={cancel(){this.cancelled=true}};
  };
  let launching=true,firstPaint;
  document.body={classList:{remove(key){if(key==='launching')launching=false}}};
  assert.match(html,/<body class="launching">/);
  assert.match(html,/id="welcomeShell"[^>]* hidden/);
  el.welcome.showModal=()=>{
    firstPaint={picker:!el.welcomeShell.hidden,returning:!el.returnIntro.hidden};
    el.welcome.open=true;
  };
  el.welcome.close=()=>{el.welcome.open=false;queueMicrotask(el.welcome.onclose)};
  el.u.focus=()=>focus='url';el.handle.select=()=>{};
  const entries=Array.from({length:5},(_,i)=>({url:'https://letterboxd.com/ana/film/past-lives/'+(i+1)+'/',
    title:'Past Lives',rating:4.5,year:'2023',date:'2026-10-12',review:'Rewatch '+i,liked:true,poster:''}));
  entries[2].tmdbId='42';
  let fail=false;
  ctx.fetch=async url=>{
    calls.push(url);
    if(url.includes('?url='))return {ok:true,json:async()=>({
      type:'review',tmdbId:'99',year:'2023',poster:'wrong.jpg',director:'Wrong film',backdrops:['wrong-still.jpg']
    })};
    return {ok:!fail,json:async()=>fail?{error:'Unknown user'}:{entries}};
  };
  const settle=()=>new Promise(resolve=>setImmediate(resolve));
  const submit=async text=>{el.handle.value=text;el.usernameForm.onsubmit({preventDefault(){}});await settle()};
  const film=el.openingFilm;
  let blocked=false;
  film.canPlayType=()=>'probably';
  film.hasAttribute=k=>!!film[k];
  film.removeAttribute=k=>delete film[k];
  film.pause=film.load=()=>{};
  film.classList.add=()=>film.visible=true;
  film.classList.remove=()=>film.visible=false;
  film.play=async()=>{if(blocked)throw Error('autoplay blocked')};
  let endIntro,returnTimer,graceTimer,flight,arriving=false,flightOptions;
  el.welcomeShell.classList.add=name=>{if(name==='arriving')arriving=true};
  el.welcomeShell.classList.remove=name=>{if(name==='arriving')arriving=false};
  el.opening.hidden=el.returnIntro.hidden=true;motion.matches=false;
  el.openingBrand.getBoundingClientRect=()=>({left:75,top:390,width:240,height:60});
  el.welcomeBrand.getBoundingClientRect=()=>({left:135,top:60,width:120,height:30});
  el.welcomeBrand.animate=(frames,options)=>{flight=frames;flightOptions=options;return {cancel(){}}};
  ctx.setTimeout=(callback,ms)=>{
    if(ms===2870)endIntro=callback;
    if(ms===2230)returnTimer=callback;
    if(ms===600)graceTimer=callback;
    return callback;
  };
  ctx.clearTimeout=id=>{
    if(id===returnTimer)returnTimer=null;
    if(id===graceTimer)graceTimer=null;
  };
  run(diary);await settle();
  assert(!launching&&!firstPaint.picker);
  assert(el.welcome.open&&!el.spotlight.hidden&&el.welcomeShell.hidden);
  assert.equal(el.spotTitle.textContent,'What’s Premiere?');
  assert.equal(el.spotSteps.children.length,3);assert.equal(el.storyFan.children.length,3);
  assert.equal(saved.get(featureKey),'6');assert.equal(calls.length,0);
  el.spotNext.click();assert.equal(el.spotlight.dataset.page,'1');
  el.spotBack.click();assert.equal(el.spotlight.dataset.page,'0');
  const swipeGuide=(dx,dy)=>{
    el.spotlight.onpointerdown({isPrimary:true,target:{closest:()=>null},pointerId:1,clientX:160,clientY:250});
    el.spotlight.onpointerup({pointerId:1,clientX:160+dx,clientY:250+dy});
  };
  swipeGuide(-60,100);assert.equal(el.spotlight.dataset.page,'0');
  swipeGuide(-60,2);assert.equal(el.spotlight.dataset.page,'1');
  swipeGuide(60,2);assert.equal(el.spotlight.dataset.page,'0');
  el.spotSteps.children[1].click();
  el.welcome.onkeydown({key:'ArrowRight',preventDefault(){}});
  assert.equal(el.spotLabel.textContent,'Get started');el.spotNext.click();
  assert(el.spotlight.hidden&&!el.welcomeShell.hidden&&!el.usernameForm.hidden);
  el.welcome.close();run(diary);await settle();
  assert(el.spotlight.hidden,'guests see the guide once');
  el.welcome.close();saved.delete(featureKey);
  run(diary.replace('restoredDraft,','Promise.resolve(true),'));await settle();
  assert.equal(el.spotlight.dataset.page,'news','a legacy guest draft counts as a return');
  el.spotNext.click();assert(el.spotlight.hidden&&!el.usernameForm.hidden);
  el.welcome.close();saved.delete(featureKey);run(diary);await settle();
  el.spotSkip.click();assert(el.spotlight.hidden&&!el.welcomeShell.hidden);
  assert(el.welcome.open&&!el.usernameForm.hidden);assert.equal(calls.length,0);
  await submit('bad/name');assert.equal(calls.length,0);
  fail=true;await submit('missing');assert(!saved.has(handleKey));assert.equal(el.diaryStatus.textContent,'Unknown user');
  assert(el.opening.hidden&&!endIntro);
  fail=false;await submit('@ana');
  assert(!el.opening.hidden&&el.welcomeShell.hidden&&el.returnIntro.hidden&&!returnTimer);
  assert.equal(saved.get(handleKey),'ana');
  assert(el.opening.children.includes(el.ident));
  assert.equal(film.src,'assets/intro-first.mp4');
  assert(film.visible&&film.muted&&fs.existsSync(film.src));
  endIntro();endIntro=null;
  assert(graceTimer&&el.welcomeShell.hidden&&!el.opening.hidden,'the first clip still owns the screen');
  film.onended();
  assert(!film.onended&&!graceTimer);
  assert.equal(flight[1].transform,'none');
  assert(arriving&&flightOptions.duration>=500,'the logo settles into the header gradually');
  flight=null;
  assert(el.opening.hidden&&!el.welcomeShell.hidden);
  assert.equal(calls.at(-1),'/api/story?recent=ana');
  assert.equal(el.currentUser.textContent,'@ana');
  assert.equal(el.watchList.children.length,4);
  assert.equal(el.skipWelcome.textContent,'Other movie');
  assert.equal(saved.get(handleKey),'ana');
  el.watchList.children[2].click();await settle();
  assert(!arriving,'selecting a movie clears the intro transition');
  assert(!el.welcome.open);assert.equal(run('state.url'),entries[2].url);
  assert.equal(entrances,1);assert(el.welcome.inert);
  assert.equal(el.watchList.children.length,4,'retain the outgoing image until the fade ends');
  exit.onfinish();assert(!el.welcome.inert);assert.equal(el.watchList.children.length,0);
  assert.equal(run('state.us'),'ana');assert.equal(run('state.rv'),'Rewatch 2');
  assert.equal(run('state.rating'),4.5);assert.equal(run('state.dt'),'2026-10-12');
  assert(run("!state.dr&&!state.poster&&!state.backs.length"),'stale artwork replaced the diary film');
  const relaunch=()=>{run("diaryUsername=''");run(diary)};
  // Migrate a pre-guide installation, then simulate a maintenance push and a feature push.
  saved.delete(featureKey);
  relaunch();await settle();
  assert(el.spotlight.hidden&&returnTimer);assert(!saved.has(featureKey));
  assert.deepEqual(firstPaint,{picker:false,returning:true},'showModal opens directly onto the logo');
  returnTimer();
  assert(el.spotlight.hidden&&el.welcomeShell.hidden,'news stays hidden through the last frame');
  film.onended();
  assert(!el.spotlight.hidden&&el.welcomeShell.hidden);
  assert.equal(el.spotNews.children.length,3);assert.equal(el.spotTitle.textContent,'What’s new');
  assert(el.spotSteps.hidden&&el.spotSkip.hidden);assert.equal(saved.get(featureKey),'6');
  el.spotNext.click();assert(el.spotlight.hidden&&!el.welcomeShell.hidden);
  assert.equal(el.watchList.children.length,4);
  el.welcome.close();relaunch();returnTimer();await settle();
  assert(el.spotlight.hidden,'same edition is silent');el.welcome.close();
  saved.set(featureKey,'5');relaunch();returnTimer();await settle();
  assert.equal(el.spotNews.children.length,1);
  assert.equal(el.spotNews.children[0].children[0].textContent,'Fold');
  el.spotNext.click();el.welcome.close();
  const nextEdition=diary.replace('const edition=6;', 'const edition=7;');
  motion.matches=true;run(nextEdition);await settle();
  assert(!el.spotlight.hidden&&el.returnIntro.hidden&&el.welcomeShell.hidden);
  assert.equal(saved.get(featureKey),'7');
  let dismissed=false;
  el.welcome.oncancel({preventDefault(){dismissed=true}});
  assert(dismissed&&el.spotlight.hidden&&!el.welcomeShell.hidden&&el.welcome.open);
  el.welcome.close();run(nextEdition);await settle();
  assert(el.spotlight.hidden);el.welcome.close();
  motion.matches=false;
  console.log('First-visit slides, swipe, skip, guest persistence, one-time announcements and reduced motion passed');
  const fetchDiary=ctx.fetch;
  let release;
  ctx.fetch=url=>new Promise(resolve=>{release=()=>resolve(fetchDiary(url))});
  relaunch();
  assert(el.opening.hidden&&!endIntro&&el.welcomeShell.hidden&&!el.returnIntro.hidden);
  assert(el.returnIntro.children.includes(el.ident));
  assert.equal(film.src,'assets/intro-returning.mp4');
  assert(fs.existsSync(film.src));
  assert(!el.openingUser,'the launch animation contains only the Premiere logo');
  assert.match(html,/id="returnIntro"[^>]+aria-label="Skip Premiere intro"/);
  assert.equal(el.currentUser.textContent,'@ana','the picker still shows the saved handle');
  assert.equal(typeof release,'function','load films in parallel with the intro');
  release();await settle();
  assert.equal(el.watchList.children.length,4);
  assert(el.welcomeShell.hidden,'fast responses should not cut the intro short');
  returnTimer();
  assert(graceTimer&&el.welcomeShell.hidden&&!el.returnIntro.hidden,'a fast diary cannot interrupt late playback');
  film.onended();
  assert(!graceTimer&&el.returnIntro.hidden&&!el.welcomeShell.hidden);
  assert.equal(flight[0].transform,'translate(0px,345px) scale(2)');
  assert.equal(flight[1].transform,'none');
  assert(arriving);
  el.welcomeShell.onanimationend({animationName:'diaryRise'});
  assert(arriving,'individual section reveals cannot interrupt the dissolve');
  el.welcomeShell.onanimationend({animationName:'introDissolve'});
  assert(!arriving);
  el.welcome.close();
  relaunch();returnTimer();
  assert(!el.welcomeShell.hidden&&el.returnIntro.hidden);
  assert.match(el.diaryStatus.textContent,/Loading recent films/);
  release();await settle();
  assert.equal(el.watchList.children.length,4);
  ctx.fetch=fetchDiary;
  assert(!film.visible&&!film.src);
  el.welcome.close();relaunch();await settle();
  returnTimer();assert(graceTimer&&el.welcomeShell.hidden);
  graceTimer();
  assert(!el.welcomeShell.hidden&&!film.visible&&!graceTimer,'a missing ended event cannot trap the user');
  el.welcome.close();relaunch();await settle();
  film.onwaiting();
  assert(!film.visible&&!film.onended&&el.welcomeShell.hidden,'buffering stays on the logo');
  returnTimer();
  assert(!el.welcomeShell.hidden&&el.returnIntro.hidden);
  blocked=true;
  el.welcome.close();relaunch();await settle();
  assert(!film.visible&&!film.src&&returnTimer&&!el.returnIntro.hidden,'blocked playback keeps the CSS intro and skip action');
  blocked=false;
  el.returnIntro.click();
  assert(!arriving,'skipping the intro opens the diary immediately');
  assert(!returnTimer&&!el.welcomeShell.hidden&&el.returnIntro.hidden);
  el.welcome.close();relaunch();await settle();
  let prevented=false;
  el.welcome.oncancel({preventDefault(){prevented=true}});
  assert(prevented&&!returnTimer&&el.welcome.open&&el.returnIntro.hidden);
  el.welcome.close();motion.matches=true;relaunch();await settle();
  assert(!returnTimer&&el.returnIntro.hidden&&!el.welcomeShell.hidden&&!film.src);
  motion.matches=false;
  assert(el.welcome.open&&el.usernameForm.hidden);assert.equal(el.currentUser.textContent,'@ana');
  assert.equal(el.watchList.children.length,4);assert.equal(calls.at(-1),'/api/story?recent=ana');
  el.skipWelcome.click();
  assert.equal(el.u.value,'');assert.equal(focus,'url');assert(!el.welcome.open);
  assert.equal(entrances,2);assert(el.welcome.inert);
  assert.equal(run('state.rv'),'Rewatch 2');
  el.recentBtn.click();await settle();
  assert(exit.cancelled&&!el.welcome.inert&&el.watchList.children.length===4);
  assert(el.returnIntro.hidden&&!returnTimer,'the editor picker does not replay the intro');
  el.refreshDiary.click();await settle();
  assert(el.returnIntro.hidden&&!returnTimer);
  el.switchUser.click();
  fail=true;await submit('unknown');assert.equal(saved.get(handleKey),'ana');
  fail=false;await submit('https://letterboxd.com/alex/');assert.equal(saved.get(handleKey),'alex');
  assert(el.opening.hidden&&!endIntro);
  el.switchUser.click();el.forgetUser.click();assert(!saved.has(handleKey));
  await submit('alex');assert(!el.opening.hidden);
  el.opening.click();
  assert(el.opening.hidden&&!el.welcomeShell.hidden&&el.welcome.open);
  el.switchUser.click();el.forgetUser.click();
  motion.matches=true;endIntro=null;
  assert.equal(run('state.rv'),'Rewatch 2');
  el.skipWelcome.click();assert(!el.welcome.open);
  assert.equal(entrances,2,'reduced motion skips the editor transition');
  ctx.localStorage.setItem=()=>{throw Error('storage blocked')};
  el.recentBtn.click();await submit('ana');
  assert(el.opening.hidden&&!endIntro);
  assert.match(el.diaryStatus.textContent,/storage is unavailable/);
  assert.equal(el.watchList.children.length,4);
  fail=true;el.refreshDiary.click();await settle();
  assert.equal(el.skipWelcome.textContent,'Other movie');
  assert.equal(el.diaryStatus.textContent,'Unknown user');
  el.skipWelcome.click();assert(!el.welcome.open);
  console.log('Distinct first and returning intros, fast and slow diaries, skip, reduced motion, saved handle, four recent watches, rewatch import, Other movie, switching and forgetting passed');
  // Follow an avatar from a username lookup through to the exported pixels.
  const fixture=createCanvas(90,60),paint=fixture.getContext('2d');
  paint.fillStyle='#2879de';paint.fillRect(0,0,90,60);
  paint.fillStyle='#f81d46';paint.fillRect(0,0,15,60);
  const source='https://a.ltrbxd.com/resized/avatar/upload/owner.jpg';
  ctx.source=source;ctx.fixture=fixture;
  run("cache.set(source,Promise.resolve(fixture));state={...blank(),ty:'profile',ti:'@ana',us:'@ana',it:'Moonlight\\nPast Lives\\nAftersun\\nAnora'};ensureStyle()");
  const lookups=[];
  ctx.fetch=async url=>{lookups.push(url);return {ok:true,json:async()=>({avatar:source})}};
  await run('loadMedia()');
  assert.deepEqual(lookups,['/api/story?avatar=ana']);
  assert.equal(run('state.avatar'),source);
  const pen=el.out.getContext('2d'),original=pen.fillText,labels=[];
  pen.fillText=function(text,...args){
    labels.push({text,font:this.font});return original.call(this,text,...args);
  };
  run('render()');
  pen.fillText=original;
  const identity=labels.filter(({text})=>text.includes('ana'));
  assert.equal(identity.length,1);
  assert.equal(identity[0].text,'@ana');
  assert.match(identity[0].font,/700 126px/);
  assert.equal(run("filename('png')"),'ana-story.png');
  const png=await run("currentFile('png').arrayBuffer()");
  const exported=await loadImage(Buffer.from(png)),out=createCanvas(1080,1920);
  out.getContext('2d').drawImage(exported,0,0);
  assert.deepEqual(pixel(out,903,268),[40,121,222,255]);
  assert.deepEqual(pixel(out,831,268),[40,121,222,255]);
  assert.deepEqual(pixel(out,820,185),[242,237,227,255]);
  {
    labels.length=0;
    pen.fillText=function(text,...args){
      labels.push({text,font:this.font});return original.call(this,text,...args);
    };
    run("state.style='marquee';render()");
    pen.fillText=original;
    const handles=labels.filter(l=>l.text==='@ana');
    assert.equal(handles.length,1);
    const bytes=await run("currentFile('png').arrayBuffer()");
    out.getContext('2d').drawImage(await loadImage(Buffer.from(bytes)),0,0);
    assert.deepEqual(pixel(out,169,1522),[40,121,222,255],'Marquee lost the user photo');
    run("state.it='';media.avatar=null;render();media.avatar=fixture;state.it='One\\nTwo\\nThree\\nFour'");
  }
  run("state.style='editorial'");
  el.remove.click();await settle();run('render()');
  assert.equal(run('media.avatar'),null);
  assert.equal(lookups.length,1);
  assert.notDeepEqual(pixel(el.out,903,268),[58,63,72,255]);
  let resolveOld;
  ctx.fetch=()=>new Promise(resolve=>resolveOld=resolve);
  const oldLookup=run("state.avatarRemoved=false;loadMedia()");
  await settle();
  await run("state.avatar='data:image/png;base64,fixture';cache.set(state.avatar,Promise.resolve(poster));loadMedia()");
  resolveOld({ok:true,json:async()=>({avatar:source})});await oldLookup;
  assert(run("media.avatar===poster&&state.avatar.startsWith('data:')"));
  console.log('Single bold handle, profile avatar lookup, PNG crop, explicit removal and stale lookup handling passed');
  {
    // Select Spine after a film with only a username has already loaded.
    const lookups=[];
    ctx.fetch=async url=>{lookups.push(url);return {ok:true,json:async()=>({avatar:source})}};
    run("state={...blank(),us:'ana',ti:'Up',rv:'Still holds up.',rating:5,liked:true,rewatch:true};media={poster};loading=false;change({style:'vertical'})");
    await settle();
    assert.deepEqual(lookups,['/api/story?avatar=ana']);
    assert(run("media.avatar===fixture"));
    el.spineDark.click();
    const png=await run("currentFile('png').arrayBuffer()");
    out.getContext('2d').drawImage(await loadImage(Buffer.from(png)),0,0);
    assert(pixel(out,20,20)[0]<80);
    const photoX=187,photoY=1444;
    assert.deepEqual(pixel(out,photoX,photoY),[40,121,222,255]);
    assert.notDeepEqual(pixel(out,photoX-30,photoY-30),[40,121,222,255]);
    el.remove.click();await settle();run('render()');
    assert.notDeepEqual(pixel(el.out,photoX,photoY),[40,121,222,255]);
    assert.equal(lookups.length,1);
    console.log('Spine quote spacing, light and dark modes, profile photo and PNG export passed');
  }
  // Hold back both originals. Selecting a loaded tile must paint its native
  // thumbnail now, without losing the other layer or making it exportable.
  {
    const SavedImage=ctx.Image,images=[];
    ctx.Image=class{
      constructor(){
        const tile=createCanvas(185,278);
        tile.naturalWidth=185;tile.naturalHeight=278;
        tile.getContext('2d').fillStyle='#ff2b09';
        tile.getContext('2d').fillRect(0,0,185,278);
        tile.removeAttribute=()=>tile.aborted=true;
        images.push(tile);return tile;
      }
    };
    const root='https://image.tmdb.org/t/p/original/';
    ctx.nextPoster=root+'new-poster.jpg';ctx.nextStill=root+'new-still.jpg';
    ctx.extra=root+'extra.jpg';
    run("state={...sample(),style:'cardreview',posters:[nextPoster,extra],backs:[nextStill,extra],crop:{x:1,y:0,zoom:2}};media={poster,bg,avatar:fixture};loading=false;selectPane('artwork')");
    const first=el.pp.children[0],second=el.bd.children[0];
    run("artwork()");assert.equal(first,el.pp.children[0],'reuse strip and its decoded tiles');
    first.click();
    const fullPoster=images.at(-1);
    assert.equal(fullPoster.src,ctx.nextPoster);
    assert.equal(fullPoster.crossOrigin,'anonymous');
    assert.equal(first['aria-pressed'],'true');
    assert.equal(first['aria-busy'],'true');
    assert.equal(run('data().poster.width'),185);
    assert(run('media.poster===poster&&media.bg===bg&&media.avatar===fixture'));
    second.click();
    const fullStill=images.at(-1);
    assert.equal(fullStill.src,ctx.nextStill);
    assert.equal(run('data().crop'),null);
    assert(run('state.crop.zoom===2&&data().bg.width===185'));
    assert(el.sh.disabled&&el.png.disabled&&el.reframe.disabled);
    run('render()');
    const quick=run('quickView');
    assert(!quick.hidden&&el.out.hidden);
    assert(pixel(quick,270,337)[0]>230,'new poster visible before network completion');
    assert(pixel(quick,35,30)[0]>160,'new backdrop visible before network completion');
    assert.throws(()=>run("currentFile()"),/still loading/);
    fullPoster.onload();await settle();
    assert.equal(run('media.poster'),fullPoster);
    assert.equal(run('state.poster'),ctx.nextPoster);
    assert.equal(first['aria-busy'],'false');
    assert(el.sh.disabled);
    fullStill.onerror();
    assert.equal(fullStill.src,'/api/img?u='+encodeURIComponent(ctx.nextStill));
    fullStill.onload();await settle();
    assert.equal(run('media.bg'),fullStill);
    assert(run('state.bg===nextStill&&state.crop===null&&!artBusy()'));
    assert(!el.sh.disabled);
    run("render()");
    assert(quick.hidden&&!el.out.hidden);
    const finalPNG=await run("currentFile().arrayBuffer()");
    assert.deepEqual(Buffer.from(finalPNG),el.out.toBuffer('image/png'));
    el.pp.children[1].click();
    const superseded=images.at(-1);
    first.click();await settle();
    assert(superseded.aborted);
    assert(run('state.poster===nextPoster&&!artBusy()'));
    assert.equal(run('media.poster'),fullPoster);
    el.pp.children[1].click();
    const failed=images.at(-1);
    failed.onerror();failed.onerror();await settle();
    const resized=images.at(-1);
    assert(resized.src.includes('/w780/'));
    resized.onerror();resized.onerror();await settle();
    assert.equal(run('media.poster'),fullPoster);
    assert.equal(first['aria-pressed'],'true');
    assert(!el.sh.disabled);
    ctx.Image=SavedImage;run("selectPane('styles')");
    console.log('Immediate previews, simultaneous art changes, cancellation, proxy fallback and export guard passed');
  }
  {
    // A secondary provider returns late. Its previews are for comparison only.
    const savedFetch=ctx.fetch;
    const root='https://assets.fanart.tv/fanart/movies/1288229/';
    const primary='https://image.tmdb.org/t/p/original/forge.jpg';
    const tall=root+'movieposter/portrait.jpg',duplicate=root+'moviebackground/copy.jpg';
    const still='https://miseenscenecompany.com/assets/images/forge/still-3.jpg';
    Object.assign(ctx,{primary,tall,duplicate,still});
    run(`state={...sample(),bg:primary,backs:[primary],crop:{x:0,y:1,zoom:2},suggestedCrops:{[still]:{x:0.32,y:0.5,zoom:1.13}}};
      media={poster,bg};miniatures.clear();
      miniatures.set(tmdbSize(primary,'w300'),Promise.resolve(bg));
      miniatures.set(tmdbSize(duplicate,'w300'),Promise.resolve(bg));
      miniatures.set(tmdbSize(tall,'w185'),Promise.resolve(poster));
      cache.set(still,Promise.resolve(bg));cache.set(tall,Promise.resolve(poster))`);
    let resolve;
    ctx.fetch=()=>new Promise(done=>resolve=()=>done({ok:true,json:async()=>({
      id:'1288229',images:[{src:tall,portrait:true},{src:duplicate,portrait:false}]
    })}));
    const extra=run("moreBackdrops('1288229')");
    assert(!run('artBusy()'));
    resolve();await extra;
    assert.deepEqual(Array.from(run('state.backs')),[primary,tall]);
    assert.deepEqual(Array.from(run('state.portraits')),[tall]);
    assert(run('state.bg===primary&&state.crop.zoom===2&&media.bg===bg'));
    assert.equal(run("tmdbSize(tall,'w185')"),tall.replace('/fanart/','/preview/'));
    await run("chooseArt('bg',still)");
    assert.equal(run('state.crop.zoom'),1.13);
    await run("chooseArt('bg',tall)");
    assert(run('state.crop===null&&state.bg===tall&&media.bg===poster'));
    const stale=run("moreBackdrops('1288229')");
    run("state=sample();media={poster,bg};miniatures.clear();recent.length=future.length=0");
    resolve();await stale;
    assert.deepEqual(Array.from(run('state.backs')),['assets/still.jpg']);
    ctx.fetch=savedFetch;
    console.log('Background provider merge, duplicate previews, original selection, framing and stale result rejection passed');
  }
  // Exercise swipe direction, wrap, vertical scroll, cancellation and stale network completions.
  run("cache.set('a',Promise.resolve(bg));cache.set('b',Promise.resolve(poster));state={...sample(),style:'cardreview',bg:'a',backs:['a','b'],crop:{x:0,y:0,zoom:2}};media={poster,bg};loading=false;refresh();render()");
  const drag=async(dx,dy=0)=>{
    el.frame.onpointerdown(pointer);
    el.frame.onpointerup({...pointer,clientX:pointer.clientX+dx,clientY:pointer.clientY+dy});
    await settle();
  };
  el.modal.showModal=()=>el.modal.open=true;
  el.expandBtn.click();
  assert(!el.largeCanvas.hidden);
  assert.deepEqual(pixel(el.largeCanvas,45,55),pixel(el.out,45,55));
  run("prepared=currentFile();showExpandedFile(prepared)");
  assert(el.fullStory.src.startsWith('blob:'));el.fullStory.onload();
  assert(!el.fullStory.hidden&&el.largeCanvas.hidden);
  el.modal.onclose();
  el.modal.open=false;
  await drag(30,75);assert.equal(run('state.bg'),'a');
  el.frame.onpointerdown(pointer);el.frame.onpointercancel(pointer);
  el.frame.onpointerup({...pointer,clientX:0});assert.equal(run('state.bg'),'a');
  await drag(-47);assert.equal(run('state.bg'),'b');assert.equal(run('state.crop'),null);
  assert.equal(run('media.bg'),ctx.poster);
  await drag(-42);assert.equal(run('state.bg'),'a');
  let releaseArt;
  ctx.waitArt=new Promise(resolve=>releaseArt=resolve);
  run("state.backs.push('slow');cache.set('slow',waitArt)");
  await drag(45);assert(el.sh.disabled);
  await drag(45);assert.equal(run('state.bg'),'b');assert(!el.sh.disabled);
  releaseArt(ctx.bg);await settle();assert.equal(run('media.bg'),ctx.poster);
  run("state.style='diary';render()");await drag(-52);
  assert.equal(run('state.bg'),'b');
  el.rewatch.click();run("render()");assert.equal(run('data().rewatch'),true);
  assert.equal(el.rewatch['aria-pressed'],'true');
  const outgoing=el.outgoing=element('canvas');
  let blendCount=0;
  outgoing.animate=()=>{blendCount++;return {cancel(){}}};
  motion.matches=false;run("change({style:'cardreview'});render();render()");
  assert.equal(blendCount,1);
  const still=await run("currentFile('png').arrayBuffer()");
  assert.deepEqual(Buffer.from(still),el.out.toBuffer('image/png'));
  motion.matches=true;run("change({style:'diary'});render()");assert.equal(blendCount,1);
  // Launch each summary through the same actions used by mobile users.
  ctx.fetch=async url=>({ok:true,json:async()=>url.includes('avatar=')?{avatar:''}:{entries, watches:entries}});
  el.recentBtn.click();await settle();assert(!el.diaryStories.hidden);
  el.lastFour.click();await settle();run('render()');
  assert.equal(run('state.style'),'lastfour');assert.equal(el.loggedFilms.children.length,4);
  assert.equal(run("filename('png')"),'ana-last-four-story.png');
  el.recentBtn.click();await settle();el.monthly.click();await settle();run('render()');
  assert.equal(run('state.style'),'monthly');assert.equal(el.loggedFilms.children.length,5);
  const captions=[];
  pen.fillText=function(text,x,...rest){captions.push([text,x]);return original.call(this,text,x,...rest)};
  run("render()");pen.fillText=original;
  assert.deepEqual(captions.filter(([text])=>/WATCHES|RATING/.test(text)),[['WATCHES',370],['REWATCHES',710]]);
  assert.equal(run("filename('png')"),'ana-2026-10-story.png');
  ctx.csv='Name,Year,Rewatch,Rating,Watched Date\r\n"Film, One",2024,Yes,3.5,2026-10-03\r\n"Film ""Two""",2008,,,2026-11-01\r\n';
  await el.csv.onchange({target:{files:[{size:100,text:async()=>ctx.csv}]}});
  await settle();run('render()');
  assert.equal(run('state.logs[1].title'),'Film, One');
  assert.equal(run('state.logs[1].rewatch'),true);
  assert.equal(run('state.logs[0].title'),'Film "Two"');
  assert.equal(el.month.children.length,2);
  el.month.value='2026-11';el.month.onchange();await settle();run('render()');
  assert.equal(el.loggedFilms.children.length,1);
  assert.equal(run('state.month'),'2026-11');
  assert.match(el.loggedFilms.children[0].textContent,/Film "Two"/);
  assert.throws(()=>run("parseDiaryCSV('Review,Date\\ntext,2026',[])"));
  console.log('Swipes, crossfades, rewatch, two recap actions, month selection and CSV parsing passed');

  console.log('26 layouts, Editorial migration, Collection cover and text variants, fixed star and heart colors, retired draft fallback, multi-story pagination, truncation warning, history, immediate file sharing, 1080x1920 PNG, JPEG, link handling and import reset passed');
})().catch(e=>{console.error(e);process.exitCode=1});
