// Optional integration test. Uses native Canvas instead of a browser or external API.
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const files=fs.readFileSync('templates.js','utf8')+'\n'+fs.readFileSync('studio.js','utf8');
const elements={}, listeners={};
function element(tag='button'){
  if(tag==='canvas'){
    let c=createCanvas(216,384);
    c.dataset={};c.setAttribute=()=>{};c.toBlob=fn=>fn(new Blob([c.toBuffer('image/png')],{type:'image/png'}));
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
elements.out=element('canvas');elements.out.width=1080;elements.out.height=1920;
const document={getElementById(id){assert(elements[id],id);return elements[id]},createElement:element,querySelector:()=>({...element(),lastChild:{}}),querySelectorAll:()=>[],addEventListener(k,fn){listeners[k]=fn}};
let shared,requestCount=0;
const ctx=vm.createContext({document,console,File,Blob,atob,URL,AbortController,
  Image:class extends require("@napi-rs/canvas").Image{set src(url){super.src=fs.readFileSync(url)}},
  matchMedia:()=>({matches:true}),requestAnimationFrame(){},cancelAnimationFrame(){},clearTimeout,setTimeout(){},
  navigator:{canShare:()=>true,share:async({files})=>{shared=files[0]}},
  fetch:async()=>{requestCount++;return {ok:true,json:async()=>({title:'No stars',type:'film'})}}
});
const run=source=>vm.runInContext(source,ctx);
(async()=>{
  ctx.poster=await loadImage('assets/poster.jpg');ctx.bg=await loadImage('assets/still.jpg');
  run(files);
  await new Promise(resolve=>setTimeout(resolve,80));
  run('media={poster,bg,favs:[poster]};loading=false;setActions();render()');
  const grid=createCanvas(1080,1536),c=grid.getContext('2d');
  const keys=run('[...Object.keys(films),...Object.keys(profiles),...Object.keys(lists)]');
  let i=0;
  for(ctx.key of keys){
    run("state.style=key;state.ty=profiles[key]?'profile':lists[key]?'list':'review';state.it='Past Lives\\nAftersun\\nAnora\\nMoonlight';render()");
    c.drawImage(elements.out,i%5*216,Math.floor(i/5)*384,216,384);i++;
    if(ctx.key==='cinema'&&process.env.PREVIEW)fs.writeFileSync(process.env.PREVIEW+'-story.png',elements.out.toBuffer('image/png'));
  }
  if(process.env.PREVIEW)fs.writeFileSync(process.env.PREVIEW+'-grid.jpg',grid.toBuffer('image/jpeg',90));
  assert.equal(i,17);
  for(const retired of ['gallery','credits']){
    ctx.retired=retired;
    assert(!keys.includes(retired));
    assert.equal(run('typeof X[retired]'),'undefined');
    run("state={...sample(),ty:'review',style:retired,rv:'Saved review'};ensureStyle();render()");
    assert.equal(run('state.style'),'cinema');
    assert.equal(run('state.rv'),'Saved review');
  }
  run("state=sample();sync();media={poster,bg,favs:[]};state.rv='Very long words '.repeat(90);render()");
  assert.equal(run('clipped'),false);
  assert(run('slides.length')>1);
  assert.equal(run("slides.flatMap(x=>x.rows).join(' ')"),run('state.rv.trim()'));
  run("showSlide(1);render()");
  assert.match(run("filename('png')"),/-2-of-/);
  run("state.style='ticket';render()");
  assert.equal(run('clipped'),true);
  run("state.style='cinema'");
  run("state.rv='Most recent edit';change({rating:3});$('undo').click()");
  assert.equal(run('state.rating'),4.5);
  run("$('redo').click()");assert.equal(run('state.rating'),3);
  run("media={poster,bg,favs:[]};render();prepared=currentFile();change({rv:'Another edit, immediately before sharing.'})");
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
  console.log('17 layouts, retired draft fallback, multi-story pagination, truncation warning, history, immediate file sharing, 1080x1920 PNG, JPEG, link handling and import reset passed');
})().catch(e=>{console.error(e);process.exitCode=1});
