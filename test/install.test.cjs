const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const read=file=>fs.readFileSync(file,'utf8');
const html=read('index.html');

test('manifest launches the editor and uses correctly sized PNG icons',()=>{
  const manifest=JSON.parse(read('manifest.webmanifest'));
  assert.match(html,/rel="manifest" href="\/manifest.webmanifest"/);
  assert.equal(manifest.display,'standalone');assert.equal(manifest.start_url,'/');
  assert(manifest.icons.some(icon=>icon.purpose==='maskable'));
  for(const size of [192,512])assert(manifest.icons.some(i=>i.sizes===size+'x'+size&&i.purpose!=='maskable'));
  const apple=html.match(/rel="apple-touch-icon" sizes="180x180" href="([^"]+)"/)[1];
  for(const icon of [...manifest.icons,{src:apple,sizes:'180x180'}]){
    const png=fs.readFileSync(icon.src.replace(/^\//,''));
    assert.equal(png.toString('ascii',1,4),'PNG');
    assert.equal(png.readUInt32BE(16)+'x'+png.readUInt32BE(20),icon.sizes);
  }
});

function app({userAgent='Android',standalone=false,iosApp=false,protocol='https:'}={}){
  const buttons=Array.from(html.matchAll(/class="installLink"/g),()=>({hidden:true}));
  const elements={},listeners={},registrations=[];
  const document={
    querySelectorAll:selector=>selector==='.installLink'?buttons:[],
    getElementById(id){
      assert(html.includes('id="'+id+'"'));
      return elements[id]??={setAttribute(k,v){this[k]=v},showModal(){this.open=true},close(){this.open=false}};
    }
  };
  vm.runInNewContext(read('install.js'),{
    document,location:{protocol},matchMedia:()=>({matches:standalone}),
    window:{isSecureContext:true,addEventListener(k,cb){listeners[k]=cb}},
    navigator:{userAgent,standalone:iosApp,serviceWorker:{register:async url=>registrations.push(url)}}
  });
  return {buttons,elements,listeners,registrations};
}
test('Safari has Home Screen instructions and can switch platforms',async()=>{
  const {buttons,elements,registrations}=app({userAgent:'iPhone'});
  assert.equal(buttons.length,2);assert.deepEqual(registrations,['/sw.js']);
  await buttons[0].onclick();
  assert(elements.installHelp.open);assert.equal(elements.iosSteps.hidden,false);
  elements.installAndroid.onclick();assert(elements.iosSteps.hidden);
  elements.installClose.onclick();assert(!elements.installHelp.open);
  await buttons[1].onclick();assert(!elements.iosSteps.hidden);
});
test('Android consumes the native prompt once and keeps a fallback after dismissal',async()=>{
  const {buttons,elements,listeners}=app();
  let prompted=0;
  listeners.beforeinstallprompt({preventDefault(){},prompt(){prompted++},userChoice:Promise.resolve({outcome:'dismissed'})});
  assert.equal(prompted,0);
  await buttons[0].onclick();await buttons[0].onclick();
  assert.equal(prompted,1);assert(elements.installHelp.open);assert(!elements.androidSteps.hidden);
  listeners.beforeinstallprompt({preventDefault(){},prompt(){prompted++},userChoice:Promise.resolve({outcome:'accepted'})});
  assert(!elements.installNow.hidden);await elements.installNow.onclick();
  assert.equal(prompted,2);assert(!elements.installHelp.open);
  listeners.appinstalled();assert(buttons.every(b=>b.hidden));
});
test('standalone launches hide install links and local previews direct users online',async()=>{
  for(const options of [{standalone:true},{iosApp:true}])assert(app(options).buttons.every(b=>b.hidden));
  const {buttons,elements,registrations}=app({protocol:'file:'});
  await buttons[0].onclick();assert(!elements.installPreview.hidden);assert.equal(registrations.length,0);
});
test('offline fallback handles only shipped assets and never intercepts API requests',async()=>{
  const origin='https://premiere.example',listeners={},cached=new Map();
  const cache={addAll:files=>files.forEach(file=>cached.set(file,fs.readFileSync(file==='/'?'index.html':file.slice(1),'utf8'))),
    match:file=>cached.get(file),put:(file,response)=>cached.set(file,response)};
  let offline=true;
  vm.runInNewContext(read('sw.js'),{URL,Response,
    self:{location:{origin},addEventListener(k,fn){listeners[k]=fn}},
    caches:{open:async()=>cache},fetch:async()=>{if(offline)throw Error('Offline');return new Response('updated')}});
  let job,response;
  const waitUntil=p=>{job=p};
  listeners.install({waitUntil});await job;
  const load=async url=>{
    response=undefined;
    listeners.fetch({request:new Request(new URL(url,origin)),waitUntil,respondWith:p=>{response=p}});
    await job;return response;
  };
  assert.equal(await load('/'),html);
  assert.equal(await load('/index.html'),html);
  for(const path of ['/api/story?recent=ana','/api/img?u=poster','/api/story','/?recent=ana','https://other.example/'])assert.equal(await load(path),undefined);
  offline=false;assert.equal(await (await load('/studio.css')).text(),'updated');
  offline=true;assert.equal(await (await load('/studio.css')).text(),'updated');
});
