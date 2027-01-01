// Light is painted locally so the effect does not depend on media playback.
function createOpening(canvas,first){
  const ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx)return null;
  const clamp=x=>Math.min(1,Math.max(0,x));
  function ease(a,b,t){
    const x=clamp((t-a)/(b-a));
    return x*x*(3-2*x);
  }
  function tile(w,h,paint){
    const image=document.createElement('canvas');
    image.width=w;image.height=h;
    paint(image.getContext('2d'));
    return image;
  }
  // Prepaint the optical falloff once. Each pass only moves and scales it.
  function light(color){
    return tile(256,256,c=>{
      const ramp=c.createRadialGradient(128,128,0,128,128,128);
      for(const [pos,alpha] of [[0,1],[.09,.84],[.24,.52],[.48,.20],[.76,.038],[1,0]]){
        ramp.addColorStop(pos,'rgba('+color+','+alpha+')');
      }
      c.fillStyle=ramp;c.fillRect(0,0,256,256);
    });
  }
  const orange=light('255,73,22'),amber=light('255,154,71'),ivory=light('255,231,184');
  const blue=light('67,155,204'),ice=light('154,218,245');
  function glow(image,x,y,w,h,opacity,angle=0){
    if(opacity<.002)return;
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.globalAlpha=clamp(opacity);
    ctx.drawImage(image,-w,-h,2*w,2*h);ctx.restore();
  }
  // Blur just the small logo textures. Canvas shadowBlur also works in WebKit.
  function logo(mark,soft){
    const width=mark?96:246;
    return tile(width*3,288,c=>{
      c.scale(3,3);c.translate(width/2,48);
      function expose(x,blur,color,opacity){
        c.save();c.globalAlpha=opacity;
        c.shadowColor=color;c.shadowBlur=blur*3;c.shadowOffsetX=1200+x*3;
        c.translate(-400,0);
        if(mark){
          c.beginPath();
          for(let x=-14;x<=14;x+=14){
            c.moveTo(x-11.8,18);c.lineTo(x+2,-18);
            c.lineTo(x+11.8,-18);c.lineTo(x-2,18);c.closePath();
          }
          c.fill();
        }else{
          c.font='700 46px "Fold Inter",Arial,sans-serif';
          c.textAlign='center';c.letterSpacing='-2.15px';
          c.fillText('Premiere',0,16.4,186);
        }
        c.restore();
      }
      expose(-2,14,mark?'#ff4216':'#ff7435',.35);
      expose(soft?4:1,soft?10:2,'#82c6ff',.48);
      expose(soft?-5:-1,soft?12:3,'#ff4a16',.68);
      expose(0,soft?10:.75,mark?'#ff7944':'#fff1db',1);
    });
  }
  const mark=[logo(true,true),logo(true,false)],name=[logo(false,true),logo(false,false)];
  function project(pair,x,s,alpha,focus){
    const w=pair[0].width/3;
    ctx.save();ctx.translate(x,0);ctx.scale(s,s);
    for(let i=0;i<2;i++){
      ctx.globalAlpha=clamp(alpha*(i?focus:1-focus));
      if(ctx.globalAlpha)ctx.drawImage(pair[i],-w/2,-48,w,96);
    }
    ctx.restore();
  }
  let seed=42;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const grain=tile(160,160,c=>{
    const p=c.createImageData(160,160);
    for(let j=0;j<p.data.length;j+=4){
      p.data[j]=p.data[j+1]=p.data[j+2]=255;
      p.data[j+3]=Math.floor(random()**3*13);
    }
    c.putImageData(p,0,0);
  });
  const texture=ctx.createPattern(grain,'repeat');
  const dust=Array.from({length:110},()=>[random()*480-240,random()*540-270,random(),random()*6.28]);
  function frame(u){
    const {width:w,height:h}=canvas,scale=Math.min(w/360,h/510);
    const t=clamp(u),settle=ease(.48,.93,t);
    ctx.setTransform(1,0,0,1,0,0);
    ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
    ctx.fillStyle='#030406';ctx.fillRect(0,0,w,h);
    ctx.setTransform(scale,0,0,scale,w/2,h/2);
    ctx.globalCompositeOperation='lighter';
    // Offset arcs let the two light sources trade places without strobing.
    const a=ease(-.04,.69,t),b=ease(.10,.92,t);
    const ax=-222+468*a,ay=48-105*Math.sin(Math.PI*a);
    const bx=234-458*b,by=-48+106*Math.sin(Math.PI*b);
    const hot=ease(0,.14,t)*(1-ease(.44,.73,t))*(.53+.47*Math.sin(4*Math.PI*t-.32)**2);
    const cold=ease(.08,.31,t)*(1-ease(.64,.92,t))*(.57+.43*Math.sin(4*Math.PI*t+.86)**2);
    const sweep=(color,core,x,y,power,tilt)=>{
      glow(color,x,y,218,328,.61*power,tilt);
      glow(color,x,y,140,91,.84*power,tilt);
      glow(core,x,y,76,47,.77*power,tilt);
      glow(core,x,y,186,8,.35*power);
      glow(color,x*.64,-y*.5,38,96,.16*power,-tilt);
    };
    glow(orange,-110,-112,302,460,.12);
    glow(blue,110,118,346,418,.10);
    sweep(orange,amber,ax,ay,hot,.26);
    sweep(blue,ice,bx,by,cold*.81,-.22);
    // A narrow reflection follows each pass across the angled strokes.
    const x=first?-92*ease(.16,.52,t):-92;
    const size=.88+.10*(1-settle);
    const markSize=size+(first?1.04*(1-ease(0,.47,t)):0);
    const lit=ease(.015,.21,t),letters=first?ease(.29,.60,t):ease(.035,.28,t);
    glow(orange,x,0,105,88,lit*(.19+.21*(1-settle)));
    project(mark,x,markSize,lit,ease(.09,.47,t));
    project(name,27+6*(1-settle),size,letters,ease(first ? .35 : .12,first ? .71 : .57,t));
    const pass=ease(.33,.83,t),flash=Math.sin(Math.PI*pass)**2;
    const fx=-140+280*pass;
    glow(amber,fx,-10,78,81,.36*flash,.2);
    glow(ivory,fx,-10,102,3,.55*flash);
    glow(ivory,fx,-10,11,8,.68*flash);
    for(const [x,y,z,phase] of dust){
      ctx.globalAlpha=.35*z*z*(.6+.4*Math.sin(phase+t*5));
      ctx.fillStyle='#ffdeb0';ctx.fillRect(x+8*t*z,y-16*t*z,.45+z,.45+z);
    }
    const tick=Math.floor(t*(first?68:53));
    ctx.setTransform(1,0,0,1,-tick*47%160,-tick*29%160);
    ctx.globalAlpha=.7;ctx.fillStyle=texture;ctx.fillRect(0,0,w+160,h+160);
  }
  return frame;
}

function playOpening(canvas,first,duration){
  const paint=createOpening(canvas,first);
  if(!paint)return ()=>{};
  let request,origin;
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    // Limit fill rate on high density phones and large displays.
    const ratio=Math.min(window.devicePixelRatio||1,2,Math.sqrt(1200000/(w*h)));
    canvas.width=Math.max(1,Math.round(w*ratio));
    canvas.height=Math.max(1,Math.round(h*ratio));
  }
  function tick(time){
    if(origin===undefined)origin=time;
    const progress=(time-origin)/duration;
    paint(progress);
    if(progress<1)request=requestAnimationFrame(tick);
  }
  resize();
  paint(0);
  canvas.classList.add('lit');
  request=requestAnimationFrame(tick);
  window.addEventListener('resize',resize);
  return ()=>{
    cancelAnimationFrame(request);
    window.removeEventListener('resize',resize);
    canvas.classList.remove('lit');
    canvas.width=canvas.height=1;
  };
}
