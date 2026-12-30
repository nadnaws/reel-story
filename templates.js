// Template coordinates use a single 1080 × 1920 canvas, including for scaled previews.
const W=1080,H=1920,X={};
const $=id=>document.getElementById(id);
function hue(s){var h=0;for(var i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))%360;return h}
function rr(c,x,y,w,h,r){c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath()}
// Position is a fraction of the overflow, just like CSS object-position.
const centeredCrop={x:.5,y:.5,zoom:1};
// Heights normalized to the full canvas width for backdrop gestures.
const backdropHeights={
  backdrop:1220,backdrop2:1320,score:752,prism:1170,ripple:690,
  palette:W*622/888,replay:W*562/665,acid:958,lucent:1260,jewel:W*699/754
};
function backdropHeight(style,im){
  if(style==='silver'&&im.width>im.height*1.3)return 815;
  return backdropHeights[style]||H;
}
function smoothImages(c){
  c.imageSmoothingEnabled=true;
  c.imageSmoothingQuality='high';
}
function nativeZoom(im,w,h){
  return Math.min(im.width/w,im.height/h);
}
function coverSize(im,w,h,zoom){
  const scale=zoom/nativeZoom(im,w,h);
  return {dw:im.width*scale,dh:im.height*scale};
}
function cover(c,im,x,y,w,h,crop){
  const {zoom,x:px,y:py}=crop||centeredCrop;
  const factor=nativeZoom(im,w,h)/zoom;
  const sw=Math.min(im.width,w*factor),sh=Math.min(im.height,h*factor);
  smoothImages(c);
  c.drawImage(im,(im.width-sw)*px,(im.height-sh)*py,sw,sh,x,y,w,h);
}

function lines(c,text,mw){
  const rows=[];
  // A long unbroken URL or emoji sequence can exceed the column width.
  const split=s=>typeof Intl.Segmenter==='function'
    ?Array.from(new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(s),x=>x.segment)
    :Array.from(s);
  for(const paragraph of text.split(/\r?\n/)){
    let row='';
    for(const token of paragraph.trim().split(/\s+/)){
      const next=row ? row+' '+token : token;
      if(c.measureText(next).width<=mw){row=next;continue}
      if(row)rows.push(row);
      if(c.measureText(token).width<=mw){row=token;continue}
      row='';
      for(const ch of split(token)){
        if(row && c.measureText(row+ch).width>mw){rows.push(row);row=''}
        row+=ch;
      }
    }
    rows.push(row);
  }
  return rows;
}
function para(c,t,x,y,mw,lh,max){
  let rows=lines(c,t,mw);
  if(rows.length>max){
    rows=rows.slice(0,max);
    rows[max-1]=oneLine(c,rows[max-1].trimEnd()+'…',mw);
    if(t===state.rv.trim())clipped=true;
  }
  rows.forEach((s,i)=>c.fillText(s,x,y+i*lh));
  return y+(rows.length-1)*lh;
}
var NS='Newsreader,Georgia,"Times New Roman",serif',IN='Inter,system-ui,-apple-system,"Segoe UI",Arial,sans-serif';
// The rating controls and every template use the same paths and palette.
const STAR_GREEN = '#00e054';
const HEART_ORANGE = '#ff8000';

// Both icons use a 24-unit grid fitted to the iOS rating controls.
// A half star is the left half of this exact silhouette.
function star(c,cx,cy,r,half=false,active=true){
  c.save();
  c.translate(cx-r,cy-r);
  c.scale(r/12,r/12);
  if(half){
    c.beginPath();c.rect(0,0,12,24);c.clip();
  }
  c.beginPath();
  c.moveTo(11.35,1.04);
  c.quadraticCurveTo(12,-.23,12.65,1.04);
  c.lineTo(14.93,8.28);
  c.lineTo(23.12,8.28);
  c.quadraticCurveTo(24.75,8.28,23.54,9.5);
  c.lineTo(17.08,14.42);
  c.lineTo(19.55,21.93);
  c.quadraticCurveTo(20.04,23.78,18.47,22.75);
  c.lineTo(12,18.29);
  c.lineTo(5.53,22.75);
  c.quadraticCurveTo(3.96,23.78,4.45,21.93);
  c.lineTo(6.92,14.42);
  c.lineTo(.46,9.5);
  c.quadraticCurveTo(-.75,8.28,.88,8.28);
  c.lineTo(9.07,8.28);
  c.closePath();
  c.fillStyle=active ? STAR_GREEN : '#49494f';
  c.fill();c.restore();
}

function heart(c,cx,cy,width,active=true){
  c.save();
  c.translate(cx-width/2,cy-width/2);
  c.scale(width/24,width/24);
  c.beginPath();
  c.moveTo(12,5.25);
  c.bezierCurveTo(10.76,3.43,8.6,2.29,6.2,2.29);
  c.bezierCurveTo(2.62,2.29,0,4.91,0,8.28);
  c.bezierCurveTo(0,10.14,.78,11.55,2.08,12.86);
  c.lineTo(11.19,21.51);
  c.quadraticCurveTo(12,22.24,12.81,21.51);
  c.lineTo(21.92,12.86);
  c.bezierCurveTo(23.22,11.55,24,10.14,24,8.28);
  c.bezierCurveTo(24,4.91,21.38,2.29,17.8,2.29);
  c.bezierCurveTo(15.4,2.29,13.24,3.43,12,5.25);
  c.closePath();
  c.fillStyle=active ? HEART_ORANGE : '#96969e';
  c.fill();c.restore();
}

function ratingWidth(d,r){
  const count=Math.ceil(d.rating);
  const width=count ? (count-1)*2.2*r + (d.rating%1 ? r : 2*r) : 0;
  return width + (d.liked ? r*(count?3:2.1) : 0) + (d.rewatch ? r*(count||d.liked?3.25:2.3) : 0);
}
function starRow(c,d,x,y,r,align){
  const width=ratingWidth(d,r);
  const left=align==='center'?x-width/2:x;
  for(let i=0;i<d.rating;i++)star(c,left+r+i*2.2*r,y,r,d.rating-i<1);
  if(d.liked)heart(c,left+width-r*(d.rewatch?4.3:1.05),y-r*.05,r*2.1);
  if(d.rewatch)rewatchMark(c,left+width-r*1.15,y,r);
}
// Letterboxd's inline rewatch glyph, translated to a centered 16-unit grid.
function rewatchMark(c,x,y,r){
  c.save();c.translate(x,y);c.scale(r/8,r/8);
  c.strokeStyle='#9aa6b7';c.lineWidth=1.2;c.lineJoin=c.lineCap='round';
  c.beginPath();
  c.moveTo(5.556,-7);c.lineTo(5.556,-3.5);c.lineTo(2.059,-3.5);
  c.moveTo(-6.5,.077);
  c.bezierCurveTo(-6.5,-3.57,-3.591,-6.531,-.004,-6.531);
  c.bezierCurveTo(1.913,-6.531,3.633,-5.691,4.829,-4.347);
  c.bezierCurveTo(5.059,-4.081,5.276,-3.794,5.472,-3.493);
  c.moveTo(-5.633,7);c.lineTo(-5.633,3.5);c.lineTo(-2.136,3.5);
  c.moveTo(6.5,.077);
  c.bezierCurveTo(6.5,3.731,3.591,6.692,-.003,6.692);
  c.bezierCurveTo(-1.913,6.692,-3.64,5.845,-4.829,4.508);
  c.bezierCurveTo(-5.059,4.242,-5.276,3.955,-5.472,3.647);
  c.stroke();c.restore();
}
function fade(c,y0,y1,rgb,a0,a1){var g=c.createLinearGradient(0,y0,0,y1);g.addColorStop(0,'rgba('+rgb+','+a0+')');g.addColorStop(1,'rgba('+rgb+','+a1+')');c.fillStyle=g;c.fillRect(0,y0,W,H-y0)}
// Gentle luminance-only detail enhancement. Ignore tiny noise differences,
// transparent edges and strong contrast boundaries that would create halos.
function refineDetail(pen,w,h,strength){
  const frame=pen.getImageData(0,0,w,h),rgba=frame.data;
  const light=new Uint8Array(w*h);
  for(let i=0,j=0;i<light.length;i++,j+=4){
    light[i]=(54*rgba[j]+183*rgba[j+1]+19*rgba[j+2]+128)>>8;
  }
  for(let y=1;y<h-1;y++){
    const end=(y+1)*w-1;
    for(let i=y*w+1;i<end;i++){
      const j=i*4;
      if(rgba[j+3]!==255)continue;
      const a=light[i-1],b=light[i+1],u=light[i-w],v=light[i+w];
      const delta=light[i]-(a+b+u+v)*.25;
      if(Math.abs(delta)<2)continue;
      const contrast=Math.max(a,b,u,v,light[i])-Math.min(a,b,u,v,light[i]);
      if(contrast>=96||rgba[j-1]!==255||rgba[j+7]!==255||
        rgba[j-w*4+3]!==255||rgba[j+w*4+3]!==255)continue;
      const amount=strength*Math.min(1,(96-contrast)/56);
      const boost=Math.max(-5,Math.min(5,Math.round(delta*amount)));
      rgba[j]+=boost;rgba[j+1]+=boost;rgba[j+2]+=boost;
    }
  }
  pen.putImageData(frame,0,0);
}

// One reusable story-size layer. Text edits, rating changes and sharing the
// next review page reuse it. All typography and template effects go on later.
let detailLayer;
function drawBackdrop(c,im,x,y,w,h,crop,refine){
  if(!refine)return cover(c,im,x,y,w,h,crop);
  const previous=detailLayer;
  if(!previous||previous.im!==im||previous.crop!==crop||previous.h!==h||previous.w!==w){
    const layer=previous?.layer||document.createElement('canvas');
    detailLayer=null;
    if(layer.width!==w)layer.width=w;
    if(layer.height!==h)layer.height=h;
    const pen=layer.getContext('2d',{willReadFrequently:true});
    if(!pen)return cover(c,im,x,y,w,h,crop);
    pen.clearRect(0,0,w,h);
    cover(pen,im,0,0,w,h,crop);
    const ratio=nativeZoom(im,w,h)/(crop?.zoom||1);
    // Dial back sharpening when the crop is heavily enlarged.
    try{
      refineDetail(pen,w,h,.32*Math.min(1,ratio));
    }catch(error){
      // Keep the resized artwork usable when a phone denies pixel readback.
      if(!(error instanceof RangeError)&&error.name!=='SecurityError'&&error.name!=='InvalidStateError')throw error;
    }
    detailLayer={im,crop,w,h,layer};
  }
  c.drawImage(detailLayer.layer,x,y);
}
function bgImage(c,D,x,y,w,h){c.save();c.beginPath();c.rect(x,y,w,h);c.clip();if(D.bg)drawBackdrop(c,D.bg,x,y,w,h,D.crop,D.refine);else{var hh=hue(D.title),g=c.createLinearGradient(x,y,x+w,y+h);g.addColorStop(0,'hsl('+hh+',45%,32%)');g.addColorStop(1,'hsl('+((hh+50)%360)+',50%,12%)');c.fillStyle=g;c.fillRect(x,y,w,h)}c.restore()}
function posterBox(c,D,x,y,w,h,r,sh){c.save();if(sh){c.shadowColor='rgba(0,0,0,.35)';c.shadowBlur=sh;c.shadowOffsetY=sh/3}c.fillStyle='#2a2a2a';rr(c,x,y,w,h,r);c.fill();c.shadowColor='transparent';c.clip();
 if(D.poster)cover(c,D.poster,x,y,w,h);else{var hh=hue(D.title),g=c.createLinearGradient(x,y,x+w,y+h);g.addColorStop(0,'hsl('+hh+',50%,42%)');g.addColorStop(1,'hsl('+((hh+60)%360)+',55%,20%)');c.fillStyle=g;c.fillRect(x,y,w,h);c.fillStyle='rgba(255,255,255,.85)';c.font='700 '+(w*.5)+'px '+NS;c.textAlign='center';c.fillText(D.title.charAt(0).toUpperCase(),x+w/2,y+h/2+w*.18)}c.restore()}
function byline(c,D,x,yAv,ink,sz,left){var lab=D.rewatch?'Rewatched by ':D.type==='film'?'Watched by ':'Reviewed by ';c.textAlign='left';c.font='400 '+sz+'px '+IN;var w1=c.measureText(lab).width;c.font='700 '+sz+'px '+IN;var user=oneLine(c,D.user,710-w1),w2=c.measureText(user).width,r=sz*.9,x0=left?x:x-(w1+w2)/2,ty=yAv+r+26+sz*.72;
 if(D.avatar){var ax=left?x+r:x;c.save();c.beginPath();c.arc(ax,yAv,r,0,7);c.clip();cover(c,D.avatar,ax-r,yAv-r,2*r,2*r);c.restore()}
 c.fillStyle=ink;c.font='400 '+sz+'px '+IN;c.fillText(lab,x0,ty);c.font='700 '+sz+'px '+IN;c.fillText(user,x0+w1,ty)}
function fit(c,t,fam,st,sizes,mw,maxL){for(var i=0;i<sizes.length;i++){c.font=st+' '+sizes[i]+'px '+fam;if(lines(c,t,mw).length<=maxL)return sizes[i]}return sizes[sizes.length-1]}
function fitBox(c,t,fam,st,sizes,mw,top,bottom,k){
  let s,lh,n,rows;
  for(s of sizes){
    lh=s*k;n=Math.max(1,Math.floor((bottom-top)/lh)+1);
    c.font=st+' '+s+'px '+fam;
    rows=lines(c,t,mw);
    if(rows.length<=n)break;
  }
  return {s,lh,n,rows:rows.slice(0,n)};
}
function sub(D){return [D.dir,D.year].filter(Boolean).join(', ')}
function oneLine(c,t,mw){if(c.measureText(t).width<=mw)return t;while(t.length>1&&c.measureText(t+'…').width>mw)t=t.slice(0,-1);return t.replace(/\s+$/,'')+'…'}
function titleLine(c,D,y,sizes,col){var s=fit(c,D.title,IN,'700',sizes,960,1);c.font='700 '+s+'px '+IN;c.fillStyle=col;c.textAlign='center';c.fillText(oneLine(c,D.title,960),W/2,y)}
function subLine(c,D,y,size,col){c.font='400 '+size+'px '+IN;c.fillStyle=col;c.textAlign='center';c.fillText(oneLine(c,sub(D),960),W/2,y)}
// Diary and Spine are paper prints, with their own integrated Letterboxd credit.
function printDots(c,x,y,r){
  ['#ff8000','#00e054','#40bcf4'].forEach((color,i)=>{
    c.fillStyle=color;c.beginPath();c.arc(x+r+i*r*1.24,y,r,0,Math.PI*2);c.fill();
  });
}
// Fit the ink (including its side bearings) rather than stretching the whole
// line box. This keeps the rotated title inside its column on mobile fonts.
function printLabel(c,text,x,y,width,height){
  if(!text)return;
  const m=c.measureText(text),w=m.actualBoundingBoxLeft+m.actualBoundingBoxRight;
  const h=m.actualBoundingBoxAscent+m.actualBoundingBoxDescent;
  if(!(w>0&&h>0))return;
  c.save();c.translate(x,y);c.scale(width/w,height/h);
  c.textAlign='left';c.fillText(text,m.actualBoundingBoxLeft,m.actualBoundingBoxAscent);c.restore();
}

let paperGrain;
function diaryPaper(c){
  const page=c.createLinearGradient(0,0,850,1610);
  page.addColorStop(0,'#ede6d8');page.addColorStop(.35,'#f7f2e7');page.addColorStop(1,'#f5efe2');
  c.fillStyle=page;c.fillRect(0,0,W,H);
  const fold=c.createLinearGradient(0,0,155,0);
  fold.addColorStop(0,'#6a51334a');fold.addColorStop(.28,'#846e4b12');
  fold.addColorStop(.55,'#ffffff44');fold.addColorStop(1,'#ffffff00');
  c.fillStyle=fold;c.fillRect(0,0,155,H);
  c.fillStyle='#3d271310';
  for(let x=10;x<=25;x+=5)c.fillRect(x,0,1.2,H);
  // Generate a small deterministic tile once, including for rail thumbnails.
  if(!paperGrain){
    paperGrain=document.createElement('canvas');
    paperGrain.width=paperGrain.height=192;
    const p=paperGrain.getContext('2d'),tile=p.createImageData(192,192);
    let seed=18;
    for(let i=0;i<tile.data.length;i+=4){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const value=(seed>>>24)-128;
      tile.data[i]=tile.data[i+1]=tile.data[i+2]=value>0?255:40;
      tile.data[i+3]=Math.abs(value)*.075;
    }
    p.putImageData(tile,0,0);
  }
  c.fillStyle=c.createPattern(paperGrain,'repeat');c.fillRect(0,0,W,H);

  const scale=c.canvas.width/W;
  c.save();c.translate(142,-12);c.rotate(.008);
  c.beginPath();c.moveTo(0,0);c.lineTo(79,0);c.lineTo(79,189);
  c.lineTo(40,155);c.lineTo(0,189);c.closePath();
  const silk=c.createLinearGradient(0,0,79,0);
  silk.addColorStop(0,'#a3321b');silk.addColorStop(.35,'#de4c2b');silk.addColorStop(1,'#aa3019');
  c.shadowColor='#37230e54';c.shadowBlur=8*scale;c.shadowOffsetX=4*scale;c.shadowOffsetY=5*scale;
  c.fillStyle=silk;c.fill();c.clip();c.shadowColor='transparent';
  c.beginPath();
  for(let y=0;y<206;y+=2.3){c.moveTo(0,y);c.lineTo(80,y-14)}
  c.strokeStyle='#45140232';c.lineWidth=.85;c.stroke();
  c.restore();
}
// Poster offsets live in 1080 × 1920 Story coordinates, relative to each
// template's original center. Keep the entire print inside the canvas.
const defaultPlacement={x:0,y:0,zoom:1};
function posterLimits(box){
  return Math.floor(100*Math.min(3,W/box.w,H/box.h))/100;
}
function fitPlacement(box,pose){
  const zoom=Math.max(.25,Math.min(posterLimits(box),pose.zoom));
  const dx=box.w*zoom/2,dy=box.h*zoom/2;
  return {zoom,x:Math.max(dx-box.x,Math.min(W-dx-box.x,pose.x)),
    y:Math.max(dy-box.y,Math.min(H-dy-box.y,pose.y))};
}
function posterLayer(c,D,x,y,w,h,paint){
  if(!D.placement&&!D.onPoster)return paint();
  const box={x:x+w/2,y:y+h/2,w,h};
  const pose=D.placement?fitPlacement(box,D.placement):defaultPlacement;
  D.onPoster?.(box,pose);
  if(!D.placement)return paint();
  c.save();
  c.translate(box.x+pose.x,box.y+pose.y);
  c.scale(pose.zoom,pose.zoom);
  c.translate(-box.x,-box.y);
  paint();
  c.restore();
}
function diaryPrint(c,D){
  const scale=c.canvas.width/W;
  c.save();c.translate(796,503);c.rotate(.091);
  c.fillStyle='#fffef6';
  for(const [color,blur,x,y] of [['#4129164a',25,7,17],['#2d150c4a',5,1,3]]){
    c.shadowColor=color;c.shadowBlur=blur*scale;c.shadowOffsetX=x*scale;c.shadowOffsetY=y*scale;
    c.fillRect(-181,-265.5,362,531);
  }
  c.shadowColor='transparent';
  posterBox(c,D,-169,-253.5,338,507,0,0);
  c.translate(-4,-261.5);c.rotate(-.21);
  c.beginPath();c.moveTo(-114,-35);
  for(let j=0;j<=28;j++)c.lineTo(114+(j*7%5),-35+j*2.5);
  for(let j=28;j>=0;j--)c.lineTo(-114-(j*3%5),-35+j*2.5);
  c.closePath();c.fillStyle='rgba(222,201,158,.8)';c.fill();
  c.clip();c.globalAlpha=.7;c.fillStyle=c.createPattern(paperGrain,'repeat');c.fillRect(-120,-35,240,70);
  c.restore();
}
function diaryDate(c,value){
  const day=new Date(value+'T00:00:00Z');
  c.fillStyle='#27251f';c.textAlign='left';
  if(!Number.isFinite(day.getTime())||day.toISOString().slice(0,10)!==value){
    c.font='124px '+NS;c.fillText('Film',115,464);c.fillText('diary',115,594);
    return;
  }
  const date=day.getUTCDate(),weekday=(day.getUTCDay()+6)%7;
  const month=day.toLocaleDateString('en-US',{month:'long',timeZone:'UTC'});
  const label=day.toLocaleDateString('en-US',{weekday:'long',timeZone:'UTC'}).toUpperCase();
  c.font='303px Baskerville,Georgia,serif';
  printLabel(c,String(date),117,268,date<10?144:266,202);
  c.font='89px Baskerville,Georgia,serif';c.fillText(month,116,581,449);
  c.fillStyle='#766c5e';c.font='500 28px '+IN;
  c.save();c.letterSpacing='3.4px';c.fillText(label+'   /   '+day.getUTCFullYear(),122,642,437);c.restore();
  // Work in UTC so crossing a month or a daylight-saving boundary cannot move the circle.
  c.textAlign='center';
  for(let i=0;i<7;i++){
    const x=139+i*63,number=new Date(day.getTime()+(i-weekday)*86400000).getUTCDate();
    c.font='500 20px '+IN;c.fillStyle='#766c5e';c.fillText('MTWTFSS'[i],x,731);
    c.font=(i===weekday?'700':'400')+' 29px '+IN;
    if(i===weekday)c.fillStyle='#cc4027';
    c.fillText(String(number),x,777);
  }
  c.save();c.translate(139+weekday*63,764);c.beginPath();
  c.moveTo(22,-28);c.bezierCurveTo(4,-31,-28,-23,-28,0);
  c.bezierCurveTo(-28,30,25,37,30,0);c.bezierCurveTo(34,-25,5,-34,-14,-23);
  c.strokeStyle='#cd4026db';c.lineWidth=4.3;c.lineCap='round';c.stroke();c.restore();
}

// Pagination and drawing must agree on the number of title and review lines.
function diaryReviewBox(c,D){
  let size=fit(c,D.title,NS,'400',[135,116,98,90],880,1);
  if(size===90)size=fit(c,D.title,NS,'400',[90,82,74,65,56,48],880,2);
  c.font=size+'px '+NS;
  const titles=lines(c,D.title,880);
  if(titles.length>2)titles.splice(1,titles.length-1,oneLine(c,titles[1]+'…',880));
  const extra=titles.length===2?56:0;
  const start=1182+extra+(ratingWidth(D,24)?90:0);
  return {titles,size,extra,start,bottom:1560,width:857,spacing:1.32,sizes:RV.sz([72,64,56,50,44,40])};
}
function diaryNotes(c,D,box){
  const {width,start,bottom,spacing,sizes}=box;
  const f=D.split||fitBox(c,D.review,RV.fam,'400',sizes,width,start,bottom,spacing);
  const short=f.rows.length<=3&&!D.split;
  const lh=short?Math.min(132,(bottom-start)/2):f.lh;
  c.font='400 '+f.s+'px '+RV.fam;c.textAlign='left';
  for(let i=0;start+i*lh<=bottom+.01;i++){
    const y=start+i*lh;
    c.fillStyle='#99a6a875';c.fillRect(113,y+f.s*.28,879,1.8);
    if(!f.rows[i])continue;
    c.fillStyle='#213a58';c.fillText(f.rows[i],121,y);
  }
  if(short&&D.review&&RV.fam===RVF.hand.fam){
    const last=f.rows.at(-1),w=c.measureText(last).width;
    if(w<175)return;
    const x=121+w,y=start+(f.rows.length-1)*lh+f.s*.37;
    c.beginPath();c.moveTo(x-158,y);c.quadraticCurveTo(x-80,y-11,x-7,y-8);
    c.moveTo(x-88,y+4);c.lineTo(x-18,y-2);
    c.lineWidth=3;c.lineCap='round';c.strokeStyle='#213a58d0';c.stroke();
  }
}
X.diary=function(c,D){
  const ink='#27251f',muted='#766c5e';
  c.save();diaryPaper(c);diaryDate(c,D.date);
  // Include the tilted paper border and tape in the movable layer.
  posterLayer(c,D,591,191,410,624,()=>diaryPrint(c,D));
  c.fillStyle='#92887882';c.fillRect(115,855,880,1.7);
  const box=diaryReviewBox(c,D),{titles,size,extra}=box;
  c.fillStyle=ink;c.textAlign='left';
  c.font=size+'px '+NS;c.letterSpacing=(-.036*size)+'px';
  titles.forEach((row,i)=>c.fillText(row,110,1021+extra-(titles.length-1-i)*size,880));
  c.letterSpacing='0px';
  const icons=ratingWidth(D,24),metaY=1107+extra-(icons?0:29);
  const available=875-icons-(icons?30:0);
  const text=sub(D),suffix=D.dir&&D.year?', '+D.year:'';
  const metaSize=fit(c,text,NS,'italic 400',[46,42,38,34],available,1);
  c.font='italic 400 '+metaSize+'px '+NS;c.fillStyle=muted;
  const credit=suffix?oneLine(c,D.dir,available-c.measureText(suffix).width)+suffix:text;
  c.fillText(oneLine(c,credit,available),117,metaY);
  starRow(c,D,994-icons,metaY-17,24,'left');
  diaryNotes(c,D,box);
  printDots(c,116,1652,13.65);
  c.fillStyle=ink;c.font='700 32px '+IN;
  const handle=oneLine(c,'@'+D.user,D.split?378:552);
  c.fillText(handle,196,1662);
  const after=196+c.measureText(handle).width+14;
  c.font='400 32px '+IN;c.fillText('on Letterboxd',after,1662);
  if(D.split){
    c.textAlign='right';c.font='600 30px '+IN;c.fillStyle=muted;
    c.fillText(D.split.index+'  /  '+D.split.total,993,1662);
  }
  c.restore();
};

function verticalTitle(c,title,x,y,length,thickness=130){
  c.save();c.translate(x,y+length);c.rotate(-Math.PI/2);
  c.textAlign='left';c.font='700 188px "DIN Condensed","Arial Narrow",'+IN;
  const text=title.toUpperCase().trim().replace(/\s+/g,' ');
  const m=c.measureText(text),height=m.actualBoundingBoxAscent+m.actualBoundingBoxDescent||140;
  // Compare all word boundaries. A hyphenated word can straddle the midpoint
  // and defeat a fixed half-width wrap, leaving a very compressed single line.
  let rows=[text];
  if(m.width/height>12){
    const pair=balancedPair(c,text.split(' '),Infinity);
    if(pair)rows=pair;
    if(!pair||rows.some(row=>c.measureText(row).width>25*height)){
      rows=lines(c,text,Math.max(22*height,m.width/4));
    }
  }
  // Use a common size and baseline for the entire spine. Scale both axes
  // together when space is tight so lettering keeps its natural proportions.
  const metrics=rows.map(row=>c.measureText(row));
  const ascent=Math.max(...metrics.map(m=>m.actualBoundingBoxAscent));
  const descent=Math.max(...metrics.map(m=>m.actualBoundingBoxDescent));
  const widths=metrics.map(m=>m.actualBoundingBoxLeft+m.actualBoundingBoxRight);
  const gap=thickness*(rows.length>2 ? .045 : .08),ink=ascent+descent;
  const longest=Math.max(...widths);
  const scale=Math.min((thickness-gap*(rows.length-1))/(rows.length*ink),length/longest);
  if(Number.isFinite(scale)&&scale>0){
    const step=ink*scale+gap,top=(thickness-rows.length*step+gap)/2;
    rows.forEach((row,i)=>{
      const width=widths[i]*scale;
      c.save();c.translate((length-width)/2,top+i*step);c.scale(scale,scale);
      c.fillText(row,metrics[i].actualBoundingBoxLeft,ascent);
      c.restore();
    });
  }
  c.restore();
}
// Hang the opening mark beside the first line. One uniform scale keeps both
// curves intact even when the phone substitutes a different review font.
function spineQuote(c,x,baseline,size,color){
  const cap=c.measureText('H').actualBoundingBoxAscent||size*.74;
  const scale=size/30;
  c.save();
  c.translate(x-8-24*scale,baseline-cap);
  c.scale(scale,scale);
  c.fillStyle=color;
  for(let i=0;i<2;i++){
    c.beginPath();
    c.moveTo(10,0);
    c.bezierCurveTo(4,2,0,7,0,13);
    c.bezierCurveTo(0,17,2,19,5.5,19);
    c.bezierCurveTo(8.5,19,10.5,17,10.5,14);
    c.bezierCurveTo(10.5,11,8.3,9,5,9);
    c.quadraticCurveTo(6,5,11,2);
    c.closePath();c.fill();c.translate(13,0);
  }
  c.restore();
}
// A folded sleeve with a curved binding. Keep the whole case in one editable
// layer so its highlights, shadow and lettering travel with the artwork.
function spineCase(c,D){
  const w=762,h=966,fold=118;
  const unit=c.canvas.width/W*(D.placement?.zoom||1);
  function wash(x,y,width,height,stops,dx=width,dy=0){
    const gradient=c.createLinearGradient(x,y,x+dx,y+dy);
    for(const [at,color] of stops)gradient.addColorStop(at,color);
    c.fillStyle=gradient;c.fillRect(x,y,width,height);
  }
  c.save();c.translate(-w/2,-h/2);
  c.save();
  for(const [blur,offset,color] of [[62,42,'#100c0b50'],[18,14,'#0906034d'],[4,3,'#120b0866']]){
    c.shadowColor=color;c.shadowBlur=blur*unit;
    c.shadowOffsetY=offset*unit;c.shadowOffsetX=offset*.5*unit;
    c.fillStyle='#151516';rr(c,1,1,w-2,h-2,14);c.fill();
  }
  c.restore();
  rr(c,0,0,w,h,13);c.clip();
  c.fillStyle='#1c1c1e';c.fillRect(0,0,w,h);
  posterBox(c,D,fold,0,w-fold,h,0,0);
  // Echo the artwork in the cloth beneath the spine lettering.
  if(D.poster){
    c.save();c.globalAlpha=.17;cover(c,D.poster,0,0,fold,h);c.restore();
  }
  printDots(c,24,65,15.5);
  c.fillStyle='#fffaf1';
  verticalTitle(c,D.title,D.dir?14:23,140,h-280,D.dir?56:72);
  if(D.dir){
    c.save();c.translate(102,h/2);c.rotate(-Math.PI/2);
    c.font='italic 28px '+NS;c.textAlign='center';
    c.fillText(oneLine(c,D.dir,h-280),0,0);c.restore();
  }
  if(D.year){
    c.fillStyle='#fffcf5';c.font='600 28px '+MO;c.textAlign='center';
    c.fillText(D.year,fold/2,h-50);
  }
  wash(0,0,fold,h,[[0,'#000b'],[.035,'#ffffff25'],[.11,'#ffffff3d'],[.22,'#ffffff0c'],[.45,'#fff0'],[.85,'#0002'],[.97,'#0009'],[1,'#0005']]);
  wash(fold,0,28,h,[[0,'#0008'],[.07,'#ffffff42'],[.2,'#0002'],[.52,'#ffffff26'],[1,'#fff0']]);
  wash(0,0,w,h,[[0,'#ffffff22'],[.26,'#ffffff04'],[.48,'#fff0'],[.86,'#00000008'],[1,'#0000001f']],w,h*.42);
  wash(w-10,0,10,h,[[0,'#0000'],[.63,'#ffffff26'],[.95,'#0009']]);
  wash(0,0,w,8,[[0,'#0006'],[.22,'#ffffff66'],[1,'#fff0']],0,8);
  wash(0,h-9,w,9,[[0,'#0000'],[1,'#0009']],0,9);
  c.restore();
}
X.vertical=function(c,D){
  const dark=D.spineDark,ink=dark?'#faf8f3':'#19191a';
  const left=155,right=W-left,width=right-left;
  const cy=D.review?810:855;
  c.save();
  const light=c.createLinearGradient(0,0,W,H*.72);
  light.addColorStop(0,dark?'#474649':'#fffefa');
  light.addColorStop(.48,dark?'#27272a':'#edece7');
  light.addColorStop(1,dark?'#151517':'#d9d8d4');
  c.fillStyle=light;c.fillRect(0,0,W,H);
  // Use the rotated case's bounds for the handle, snap guides and pinch limits.
  const angle=-.098,cs=Math.cos(angle),sn=Math.abs(Math.sin(angle));
  const w=762*cs+966*sn,h=966*cs+762*sn;
  posterLayer(c,D,(W-w)/2,cy-h/2,w,h,()=>{
    c.save();c.translate(W/2,cy);c.rotate(angle);spineCase(c,D);c.restore();
  });
  const y=cy+634;
  c.fillStyle=ink;c.textAlign='left';
  const icons=ratingWidth(D,21),offset=D.avatar?82:0;
  if(D.avatar)circ(c,D.avatar,left+32,y,32);
  c.font='700 35px '+IN;
  c.fillText(oneLine(c,'@'+D.user,width-offset-icons-22),left+offset,y+12);
  starRow(c,D,right-icons,y,21,'left');
  if(D.review){
    const x=left+35,start=y+93,space=right-x;
    const sizes=RV.sz([29,27,25,23]).map(s=>Math.max(21,s));
    const f=fitBox(c,D.review,RV.fam,RV.st('italic 400'),sizes,space,start,1720,1.42);
    c.font=RV.st('italic 400')+' '+f.s+'px '+RV.fam;c.fillStyle=ink;
    const pair=f.rows.length===2&&!D.review.includes('\n')&&balancedPair(c,D.review.split(/\s+/),space,true);
    if(pair)pair.forEach((line,i)=>c.fillText(line,x,start+i*f.lh));
    else para(c,D.review,x,start,space,f.lh,f.n);
    if(!/^["“«「]/.test(D.review))spineQuote(c,x,start,f.s,dark?'#ff8457':'#d84b24');
  }
  c.restore();
};
X.quote=function(c,D){bgImage(c,D,0,0,W,H);c.fillStyle='rgba(0,0,0,.2)';c.fillRect(0,0,W,H);fade(c,640,1560,'0,0,0',0,.93);c.textAlign='center';
 if(D.review){var s=fit(c,D.review,RV.fam,RV.st('400'),RV.sz([88,76,64,54]),900,5),lh=s*1.32,n=Math.min(5,lines(c,D.review,900).length);c.fillStyle='#f6f3ee';c.font=RV.st('400')+' '+s+'px '+RV.fam;c.shadowColor='rgba(0,0,0,.5)';c.shadowBlur=22;para(c,D.review,W/2,1265-(n-1)*lh,900,lh,5);c.shadowColor='transparent';c.shadowBlur=0}
 starRow(c,D,W/2,1385,28,'center');titleLine(c,D,1502,[54,46,40],'#fff');subLine(c,D,1568,42,'rgba(255,255,255,.88)');
 byline(c,D,W/2,1648,'#fff',29,false)};
function cardArt(c,D,w,h,bottom){
  const x=(W-w)/2,y=bottom-h;
  bgImage(c,D,0,0,W,H);
  c.fillStyle='rgba(0,0,0,.3)';c.fillRect(0,0,W,H);
  // Bring in a neutral scrim just behind the type, keeping the still visible.
  const shade=c.createLinearGradient(0,bottom-340,0,H);
  for(const [at,alpha] of [[0,0],[.16,.08],[.34,.47],[.52,.65],[.8,.67],[1,.56]]){
    shade.addColorStop(at,'rgba(12,11,10,'+alpha+')');
  }
  c.fillStyle=shade;c.fillRect(0,0,W,H);
  posterLayer(c,D,x,y,w,h,()=>{
    posterBox(c,D,x,y,w,h,14,60);
    c.strokeStyle='rgba(255,255,255,.22)';c.lineWidth=2;rr(c,x,y,w,h,14);c.stroke();
  });
}
function cardReviewBox(){
  return {start:1256,bottom:1516,width:864,spacing:1.3,sizes:RV.sz([54,50,46,42,40])};
}
// Fit a short reaction on one line, or balance the two lines around the center.
// Let the normal review renderer handle longer posts and intentional line breaks.
function balancedPair(c,words,width,preferPause=false){
  let rows,delta=Infinity;
  for(let i=1;i<words.length;i++){
    const a=words.slice(0,i).join(' '),b=words.slice(i).join(' ');
    const left=c.measureText(a).width,right=c.measureText(b).width;
    if(left>width)break;
    if(preferPause&&right<=width&&Math.min(left,right)>width*.45&&/[,.!?…]$/.test(a))return [a,b];
    if(right<=width&&Math.abs(left-right)<delta){
      delta=Math.abs(left-right);rows=[a,b];
    }
  }
  return rows;
}
function cardQuote(c,text,width){
  if(text.includes('\n'))return;
  const quote=/^["“«「]/.test(text)?text:'“'+text+'”';
  const sizes=RV.sz([60,56,52]);
  for(const size of sizes){
    c.font=RV.st('italic 400')+' '+size+'px '+RV.fam;
    if(c.measureText(quote).width<=width)return {rows:[quote],lh:0};
  }
  const words=quote.split(/\s+/);
  if(words.length<2||c.measureText(quote).width>width*2+sizes[2])return;
  for(const size of sizes){
    c.font=RV.st('italic 400')+' '+size+'px '+RV.fam;
    const rows=balancedPair(c,words,width);
    if(rows)return {rows,lh:size*1.2};
  }
}
X.cardreview=function(c,D){
  if(!D.review){
    cardArt(c,D,458,679,1099);
    titleLine(c,D,1200,[56,48,42],'#fff');subLine(c,D,1262,44,'rgba(255,255,255,.9)');
    starRow(c,D,W/2,1348,26,'center');byline(c,D,W/2,1446,'#fff',29,false);
    return;
  }
  const {start,bottom,width,spacing,sizes}=cardReviewBox();
  let layout=!D.split&&cardQuote(c,D.review,width);
  if(!layout){
    const f=D.split||fitBox(c,D.review,RV.fam,RV.st('400'),sizes,width,start,bottom,spacing);
    c.font=RV.st('400')+' '+f.s+'px '+RV.fam;
    layout={rows:f.rows,lh:f.lh};
  }
  const {rows,lh}=layout,reviewFont=c.font;
  // Reserve room for the story header and reply bar on the 1080 x 1920 export.
  const span=(rows.length-1)*lh,first=Math.min(1448-span/2,bottom-span);
  const rated=D.rating||D.liked||D.rewatch,details=sub(D);
  const titleY=first-116-(rated?84:0)-(details?60:0);
  const posterBottom=titleY-90;
  const w=Math.min(458,Math.floor((posterBottom-336)/1.5));
  cardArt(c,D,w,Math.round(w*1.5),posterBottom);
  c.save();
  c.shadowColor='rgba(0,0,0,.45)';c.shadowBlur=12;c.shadowOffsetY=3;
  titleLine(c,D,titleY,[56,48,42],'#fff');
  if(details)subLine(c,D,titleY+60,40,'rgba(255,255,255,.88)');
  if(rated)starRow(c,D,W/2,first-116,26,'center');
  c.font=reviewFont;c.fillStyle='#fffaf3';c.textAlign='center';
  rows.forEach((row,i)=>c.fillText(row,W/2,first+i*lh));

  const creditY=first+span+94;
  c.font='600 32px '+IN;
  const handle=oneLine(c,'@'+D.user,720);
  const handleX=W/2+(D.avatar?36:0); // 56px portrait plus a 16px gap
  if(D.avatar)circ(c,D.avatar,handleX-c.measureText(handle).width/2-44,creditY,28,null);
  c.fillStyle='#fff';c.fillText(handle,handleX,creditY+11);
  const footer=creditY+66;
  lbx(c,W/2,footer,'rgba(255,255,255,.75)',24,'center');
  if(D.split){
    c.textAlign='right';c.font='600 28px '+IN;
    c.fillText(D.split.index+'  /  '+D.split.total,972,footer);
  }
  c.restore();
};
function bdStyle(P){return function(c,D){c.fillStyle='#040507';c.fillRect(0,0,W,H);bgImage(c,D,0,0,W,P.h);fade(c,P.f0,P.f1,'4,5,7',0,1);
 starRow(c,D,W/2,P.sy,P.R,'center');titleLine(c,D,P.ty,[P.ts,52,44],'#fff');subLine(c,D,P.ty+P.sd,P.ss,'rgba(255,255,255,.9)');
 byline(c,D,W/2,P.ay,'#fff',P.bs,false)}}
X.backdrop=bdStyle({h:backdropHeights.backdrop,f0:620,f1:1190,sy:1375,R:46,ty:1522,ts:66,sd:72,ss:48,ay:1678,bs:31});
X.backdrop2=bdStyle({h:backdropHeights.backdrop2,f0:720,f1:1300,sy:1420,R:27,ty:1530,ts:60,sd:66,ss:46,ay:1676,bs:30});
function circ(c,im,x,y,r,ring){c.save();c.beginPath();c.arc(x,y,r,0,7);c.clip();if(im)cover(c,im,x-r,y-r,2*r,2*r);else{c.fillStyle='#3a3f48';c.fillRect(x-r,y-r,2*r,2*r)}c.restore();if(ring){c.strokeStyle=ring;c.lineWidth=4;c.beginPath();c.arc(x,y,r+7,0,7);c.stroke()}}
function pbox(c,im,ttl,x,y,w,h,r,sh){c.save();if(sh){c.shadowColor='rgba(0,0,0,.45)';c.shadowBlur=sh;c.shadowOffsetY=sh/3}c.fillStyle='#262a30';rr(c,x,y,w,h,r);c.fill();c.shadowColor='transparent';c.clip();if(im)cover(c,im,x,y,w,h);else{var hh=hue(ttl||'x'),g=c.createLinearGradient(x,y,x+w,y+h);g.addColorStop(0,'hsl('+hh+',45%,36%)');g.addColorStop(1,'hsl('+((hh+50)%360)+',50%,16%)');c.fillStyle=g;c.fillRect(x,y,w,h);c.fillStyle='rgba(255,255,255,.8)';c.font='700 '+(w*.4)+'px '+NS;c.textAlign='center';c.fillText((ttl||'').charAt(0).toUpperCase(),x+w/2,y+h/2+w*.14)}c.restore()}
function statRow(c,D,y,ink,mu,sz){var a=D.stats.filter(function(s){return s[0]});if(!a.length)return;c.textAlign='center';var gap=a.length>2?300:340;a.forEach(function(s,i){var x=W/2+(i-(a.length-1)/2)*gap;c.fillStyle=ink;c.font='700 '+sz+'px '+IN;c.fillText(s[0],x,y);c.fillStyle=mu;c.font='600 24px '+IN;c.fillText(s[1].toUpperCase(),x,y+46)})}
X.editorial=function(c,D){
  const ink='#1d1b19',muted='#776e63',rule='#cfc6b7';
  const user=D.user.replace(/^@+/,'')||'you',handle='@'+user;
  const count=Math.min(4,D.items.length),hasStats=D.stats.some(s=>s[0]);
  c.fillStyle='#f2ede3';c.fillRect(0,0,W,H);
  const line=y=>{c.fillStyle=rule;c.fillRect(83,y,914,2)};
  const portrait=(x,y,r)=>{
    if(D.avatar)circ(c,D.avatar,x,y,r,rule);
    else{
      c.save();c.fillStyle='#e3dacb';c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
      c.textAlign='center';c.textBaseline='middle';c.fillStyle=ink;c.font='700 '+r*1.08+'px '+NS;
      c.fillText(Array.from(user)[0].toUpperCase(),x,y+r*.06,r*1.5);c.restore();
    }
  };
  // A profile without public films gets a portrait layout instead of empty covers.
  portrait(count?903:540,count?268:747,count?84:188);
  c.textAlign=count?'left':'center';
  if(count){
    c.fillStyle=muted;c.font='600 28px '+IN;
    const heading=count<4&&D.label==='FOUR FAVORITES'?'FAVORITE FILMS':D.label;
    c.fillText(oneLine(c,heading,694),83,222);
    line(409);
  }
  const width=count?694:914;
  c.fillStyle=ink;c.font='700 126px '+NS;
  const size=Math.max(36,Math.min(126,Math.floor(126*width/c.measureText(handle).width)));
  c.font='700 '+size+'px '+NS;
  c.fillText(handle,count?83:540,(count?304:1060)+size*.3,width);

  // Preserve the full 2:3 artwork and center incomplete rows.
  const center=hasStats?978:1035,gap=24;
  const w=count===1?604:count===2?445:hasStats?340:376,h=w*1.5;
  for(let i=0;i<count;i++){
    const row=Math.floor(i/2),cols=Math.min(2,count-row*2);
    const x=(W-cols*w-(cols-1)*gap)/2+(i%2)*(w+gap);
    const y=center-h/2+(count>2?(row-.5)*(h+gap):0);
    if(D.favs[i])pbox(c,D.favs[i],D.items[i],x,y,w,h,9,12);
    else{
      c.save();c.fillStyle='#171717';rr(c,x,y,w,h,9);c.fill();
      c.fillStyle='#f2ede3';c.textAlign='center';
      const size=fit(c,D.items[i],NS,'700',[52,44,36,30],w-44,4);
      c.font='700 '+size+'px '+NS;
      const rows=Math.min(4,lines(c,D.items[i],w-44).length);
      para(c,D.items[i],x+w/2,y+h/2+size*(.35-(rows-1)*.53),w-44,size*1.06,4);
      c.restore();
    }
  }
  if(hasStats){
    line(count?1546:1200);
    statRow(c,D,count?1631:1310,ink,muted,57);
  }
};
var IT='"Inter Tight",Inter,system-ui,-apple-system,"Segoe UI",Arial,sans-serif';
function mon(d){var M=['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'],p=/^\d{4}-\d{2}-\d{2}$/.test(d)?d.split('-'):null;return p?p[2]+' '+M[+p[1]-1]+' '+p[0]:''}
// Blur only the artwork. Reuse it for the strip, edits and full-size exports.
const ticketBackgrounds=new WeakMap();
function ticketBackground(im,crop){
  const cached=ticketBackgrounds.get(im);
  if(cached&&cached.crop===crop)return cached.layer;
  const layer=document.createElement('canvas'),w=layer.width=W/4,h=layer.height=H/4;
  const pen=layer.getContext('2d');
  pen.fillStyle='#14161b';pen.fillRect(0,0,w,h);
  pen.imageSmoothingQuality='high';
  cover(pen,im,0,0,w,h,crop);
  const pixels=pen.getImageData(0,0,w,h),rgba=pixels.data;
  const a=new Float32Array(w*h),b=new Float32Array(w*h);
  // Three sliding box blurs approximate a Gaussian without relying on canvas
  // filter support. Extend the outer pixels so the edges never fade to black.
  const radius=10,span=2*radius+1;
  function pass(src,dst,length,rows,step,stride){
    for(let row=0;row<rows;row++){
      const start=row*stride,end=start+(length-1)*step;
      let sum=src[start]*(radius+1);
      for(let i=1;i<=radius;i++)sum+=src[start+i*step];
      for(let i=start;i<=end;i+=step){
        dst[i]=sum/span;
        const next=i+(radius+1)*step,prev=i-radius*step;
        sum+=src[next>end?end:next]-src[prev<start?start:prev];
      }
    }
  }
  for(let channel=0;channel<3;channel++){
    for(let i=0;i<a.length;i++)a[i]=rgba[4*i+channel];
    for(let round=0;round<3;round++){
      pass(a,b,w,h,1,w);
      pass(b,a,h,w,w,1);
    }
    for(let i=0;i<a.length;i++)rgba[4*i+channel]=a[i];
  }
  pen.putImageData(pixels,0,0);
  ticketBackgrounds.set(im,{crop,layer});
  return layer;
}
var MO="'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace";
X.ticket=function(c,D){
 const im=D.bg||D.poster;
 if(im){
   c.save();c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
   c.drawImage(ticketBackground(im,D.crop),0,0,W,H);c.restore();
 }else{c.fillStyle='#14161b';c.fillRect(0,0,W,H)}
 c.fillStyle='rgba(0,0,0,.58)';c.fillRect(0,0,W,H);fade(c,1000,1900,'0,0,0',0,.5);
 var x=120,y=340,w=840,h=1240,py=1060,ink='#1d1b19',mu='#7d7364',t=document.createElement('canvas');t.width=W;t.height=H;var tc=t.getContext('2d');tc.fillStyle='#f1e9d8';rr(tc,x,y,w,h,26);tc.fill();tc.globalCompositeOperation='destination-out';tc.beginPath();tc.arc(x,py,36,0,7);tc.arc(x+w,py,36,0,7);tc.fill();
 c.save();c.shadowColor='rgba(0,0,0,.6)';c.shadowBlur=70;c.shadowOffsetY=30;c.drawImage(t,0,0);c.restore();
 c.save();c.setLineDash([12,14]);c.strokeStyle='#c9bfa9';c.lineWidth=3;c.beginPath();c.moveTo(x+60,py);c.lineTo(x+w-60,py);c.stroke();c.restore();
 c.textAlign='left';c.fillStyle=mu;c.font='600 26px '+IN;c.fillText('ADMIT ONE',x+60,y+92);c.textAlign='right';c.fillText(mon(D.date),x+w-60,y+92);c.textAlign='left';
 var s=fit(c,D.title,NS,'700',[92,78,64],w-120,3);c.fillStyle=ink;c.font='700 '+s+'px '+NS;var yb=para(c,D.title,x+60,y+210,w-120,s*1.06,3);
 c.fillStyle=mu;c.font='italic 400 40px '+NS;c.fillText(oneLine(c,sub(D),w-120),x+60,yb+64);
 var sy=yb+142;starRow(c,D,x+60,sy,30,'left');
 if(D.review){var f=fitBox(c,D.review,RV.fam,RV.st('italic 400'),RV.sz([40,36,32,28]),w-120,sy+92,py-70,1.38);c.fillStyle=ink;c.font=RV.st('italic 400')+' '+f.s+'px '+RV.fam;para(c,D.review,x+60,sy+92,w-120,f.lh,f.n)}
 byline(c,D,x+60,py+110,ink,28,true);
 var sd=0,str=D.title+D.user;for(var i=0;i<str.length;i++)sd=(sd*31+str.charCodeAt(i))>>>0;function rnd(){sd=(sd*1664525+1013904223)>>>0;return sd/4294967296}
 c.fillStyle=ink;var bx=x+w-60-300;while(bx<x+w-60){var bw=2+Math.floor(rnd()*5);if(bx+bw>x+w-60)break;c.fillRect(bx,py+70,bw,130);bx+=bw+2+Math.floor(rnd()*5)}};
X.poster=function(c,D){var im=D.poster||D.bg;if(im)drawBackdrop(c,im,0,0,W,H,D.poster?D.placement:D.crop,D.refine);else{c.fillStyle='#14161b';c.fillRect(0,0,W,H)}
 fade(c,700,1560,'0,0,0',0,.94);var tg=c.createLinearGradient(0,0,0,360);tg.addColorStop(0,'rgba(0,0,0,.55)');tg.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=tg;c.fillRect(0,0,W,360);
 circ(c,D.avatar,123,170,40,'rgba(255,255,255,.3)');c.textAlign='left';c.fillStyle='#fff';c.font='600 30px '+IN;c.fillText(D.user?'@'+D.user:'',187,181);
 var s=fit(c,D.title,IT,'800',[150,126,104,88,72],914,3),L=Math.min(3,lines(c,D.title,914).length),lh=s*.96;c.fillStyle='#fff';c.font='800 '+s+'px '+IT;para(c,D.title,83,1500-(L-1)*lh,914,lh,3);
 starRow(c,D,83,1600,30,'left');c.font='500 36px '+IN;c.fillStyle='rgba(255,255,255,.78)';c.textAlign='left';c.fillText(oneLine(c,sub(D),914),83,1696)};
X.duotone=function(c,D){bgImage(c,D,0,0,W,H);c.save();c.globalCompositeOperation='saturation';c.fillStyle='#808080';c.fillRect(0,0,W,H);
 var P=pal(D.poster||D.bg);c.globalCompositeOperation='multiply';var g=c.createLinearGradient(0,0,W,H);g.addColorStop(0,P.a);g.addColorStop(1,P.b);c.fillStyle=g;c.fillRect(0,0,W,H);
 c.globalCompositeOperation='screen';c.fillStyle=P.d;c.fillRect(0,0,W,H);c.restore();
 c.fillStyle='rgba(0,0,0,.26)';c.fillRect(0,0,W,H);fade(c,760,1700,'4,6,14',0,.85);c.textAlign='center';
 if(D.review){var s=fit(c,D.review,RV.fam,RV.st('italic 400'),RV.sz([92,80,68,58]),880,5),lh=s*1.2,n=Math.min(5,lines(c,D.review,880).length);c.fillStyle='#fff';c.font=RV.st('italic 400')+' '+s+'px '+RV.fam;para(c,D.review,W/2,1180-(n-1)*lh,880,lh,5)}else titleLine(c,D,1180,[100,84,70],'#fff');
 starRow(c,D,W/2,1330,30,'center');var cap=D.review?[D.title,D.year].filter(Boolean).join(', '):sub(D);c.textAlign='center';c.font='600 32px '+IN;c.fillStyle='rgba(255,255,255,.85)';c.fillText(oneLine(c,cap.toUpperCase(),900),W/2,1438);
 byline(c,D,W/2,1570,'#fff',28,false)};
X.score=function(c,D){
  const left=83,right=W-left,width=right-left,ink='#f9f6f0',muted='#b6b5b5';
  // Lift very dark custom colors just enough to keep the digits legible.
  const tint=/^#[0-9a-f]{6}$/i.test(accent)?accent:'#ff8047';
  const rgb=tint.slice(1).match(/../g).map(hex=>parseInt(hex,16));
  const light=rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;
  const lift=Math.max(0,(130-light)/(256-light));
  const color='rgb('+rgb.map(channel=>Math.round(channel+(255-channel)*lift)).join(',')+')';
  c.fillStyle='#101012';c.fillRect(0,0,W,H);
  const noArt=!D.bg&&!D.poster;
  if(noArt){
    // Frame the score like a film countdown when no artwork is available.
    c.save();c.translate(W/2,653);
    c.strokeStyle='#ffffff29';c.lineWidth=3;
    for(const r of [396,424]){
      c.beginPath();c.arc(0,0,r,0,2*Math.PI);c.stroke();
    }
    for(let i=0;i<60;i++){
      c.rotate(Math.PI/30);
      c.fillStyle=i%5===0?color:'#ffffff44';
      c.fillRect(-2,-462,4,i%5===0?28:10);
    }
    c.restore();
  }else{
    bgImage(c,D,0,0,W,backdropHeights.score);
    fade(c,480,backdropHeights.score,'16,16,18',0,1);
  }
  const glow=c.createRadialGradient(155,810,0,155,810,690);
  glow.addColorStop(0,tint+'27');glow.addColorStop(1,tint+'00');
  c.fillStyle=glow;c.fillRect(0,0,W,H);
  const art=!!D.poster;
  if(art)posterLayer(c,D,721,675,276,414,()=>{
    posterBox(c,D,721,675,276,414,14,46);
    c.strokeStyle='#ffffff33';c.lineWidth=2;rr(c,721,675,276,414,14);c.stroke();
  });
  c.textAlign='left';
  const room=noArt||art?570:width;
  const baseline=noArt?730:985;
  if(D.rating){
    // Keep whole and half scores on the same baseline, including narrow fonts.
    const value=D.rating.toFixed(1);
    const style=size=>'800 '+size+'px '+IT;
    const max=art?380:474;
    c.font=style(max);
    const size=Math.min(max,Math.floor(max*room/c.measureText(value).width));
    c.font=style(size);
    c.fillStyle=color;
    const metrics=c.measureText(value);
    let x=noArt?(W-metrics.width+size*.07)/2:left+(metrics.actualBoundingBoxLeft||0);
    for(const digit of value){
      c.fillText(digit,x,baseline);
      x+=c.measureText(digit).width-size*.035;
    }
    starRow(c,D,noArt?W/2:left,baseline+(noArt?105:75),30,noArt?'center':'left');
  }else{
    const label=D.rewatch?'Rewatched':D.liked?'Liked':'Watched';
    c.save();
    if(noArt)c.textAlign='center';
    c.fillStyle=color;c.font='italic 400 136px '+NS;
    c.fillText(label,noArt?W/2:left,noArt?690:975,room);
    starRow(c,D,noArt?W/2:left,noArt?812:1055,30,noArt?'center':'left');
    c.restore();
  }
  c.fillStyle='#ffffff33';c.fillRect(left,1153,width,2);
  const titleSize=fit(c,D.title,IT,'700',[94,84,74,66,56],width,2);
  c.fillStyle=ink;c.font='700 '+titleSize+'px '+IT;
  const bottom=para(c,D.title,left,1200+titleSize*.8,width,titleSize*1.05,2);
  const meta=[D.year,D.dir].filter(Boolean).join('   ·   ');
  if(meta){
    c.fillStyle=muted;c.font='500 35px '+IN;c.fillText(oneLine(c,meta,width),left,bottom+58);
  }
  if(D.review){
    const y=bottom+(meta?148:90);
    const f=fitBox(c,D.review,RV.fam,RV.st('italic 400'),RV.sz([60,54,48,42,38]),width,y,1590,1.24);
    c.font=RV.st('italic 400')+' '+f.s+'px '+RV.fam;c.fillStyle=ink;
    para(c,D.review,left,y,width,f.lh,f.n);
  }
  const nameX=D.avatar?left+82:left;
  if(D.avatar)circ(c,D.avatar,left+30,1690,30,null);
  c.fillStyle=muted;c.font='600 31px '+IN;
  c.fillText(oneLine(c,'@'+D.user,right-nameX-304),nameX,1701);
  lbx(c,right,1701,muted,28,'right');
};
function rgb2hsl(r,g,b){r/=255;g/=255;b/=255;var mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2,h=0,s=0,d=mx-mn;if(d){s=l>.5?d/(2-mx-mn):d/(mx+mn);h=mx===r?(g-b)/d+(g<b?6:0):mx===g?(b-r)/d+2:(r-g)/d+4;h*=60}return[h,s,l]}
function pal(im){var def={a:'#33d6c7',b:'#ff8a3d',d:'rgba(12,26,64,.45)'};if(!im)return def;try{var t=document.createElement('canvas');t.width=32;t.height=48;var g=t.getContext('2d');g.drawImage(im,0,0,32,48);var p=g.getImageData(0,0,32,48).data,B={};
 for(var i=0;i<p.length;i+=4){var q=rgb2hsl(p[i],p[i+1],p[i+2]);if(q[2]<.1||q[2]>.94)continue;var k=(p[i]>>5)+','+(p[i+1]>>5)+','+(p[i+2]>>5),o=B[k]||(B[k]={w:0,x:0,y:0,s:0}),w=.2+q[1];o.w+=w;o.x+=Math.cos(q[0]*Math.PI/180)*w;o.y+=Math.sin(q[0]*Math.PI/180)*w;o.s+=q[1]*w}
 var L=Object.keys(B).map(function(k){var o=B[k];return{w:o.w,h:(Math.atan2(o.y,o.x)*180/Math.PI+360)%360,s:o.s/o.w}}).sort(function(a,b){return b.w-a.w});if(!L.length)return def;
 var A=L[0],C=null;for(var j=1;j<L.length;j++){var dh=Math.abs(L[j].h-A.h);dh=Math.min(dh,360-dh);if(dh>=45&&L[j].w>=A.w*.12){C=L[j];break}}
 var ha=Math.round(A.h),hb=Math.round(C?C.h:(A.h+40)%360);return{a:'hsl('+ha+','+Math.round(Math.max(.55,A.s)*100)+'%,50%)',b:'hsl('+hb+','+Math.round(Math.max(.55,C?C.s:A.s)*100)+'%,60%)',d:'hsla('+ha+',55%,22%,.5)'}}catch(e){return def}}
X.sticker=function(c,D){bgImage(c,D,0,0,W,H);c.fillStyle='rgba(0,0,0,.32)';c.fillRect(0,0,W,H);c.textAlign='center';
 var cw=780,x=(W-cw)/2,y0=520,L=[],lh=0,f;
 if(D.review){f=fitBox(c,D.review,RV.fam,RV.st('400'),RV.sz([54,48,44,40,36]),cw-120,952,1380,1.34);c.font=RV.st('400')+' '+f.s+'px '+RV.fam;L=lines(c,D.review,cw-120);if(L.length>f.n){clipped=true;L=L.slice(0,f.n);L[f.n-1]=L[f.n-1].replace(/\s*\S*$/,'')+'…'}lh=f.lh}
 var bot=L.length?952+(L.length-1)*lh+72:910,by=bot+78+73,dy=(H-(by+46-377))/2-377;c.save();c.translate(0,dy);
 c.save();c.shadowColor='rgba(0,0,0,.55)';c.shadowBlur=60;c.shadowOffsetY=24;c.fillStyle='rgba(18,22,27,.95)';rr(c,x,y0,cw,bot-y0,44);c.fill();c.restore();
 c.strokeStyle='rgba(255,255,255,.09)';c.lineWidth=2;rr(c,x,y0,cw,bot-y0,44);c.stroke();
 // The inset shifts with review length. Place the poster in Story coordinates.
 c.translate(0,-dy);
 posterLayer(c,D,445,377+dy,190,285,()=>pbox(c,D.poster,D.title,445,377+dy,190,285,12,30));
 c.translate(0,dy);c.textAlign='center';
 var ts=fit(c,D.title,IN,'700',[56,48,42,36],700,1);c.font='700 '+ts+'px '+IN;c.fillStyle='#fff';c.fillText(oneLine(c,D.title,700),W/2,744);
 starRow(c,D,W/2,806,28,'center');c.fillStyle='rgba(255,255,255,.12)';c.fillRect(x+50,866,cw-100,2);
 if(L.length){c.font=RV.st('400')+' '+f.s+'px '+RV.fam;c.fillStyle='#f1eee8';c.textAlign='center';L.forEach(function(t,i){c.fillText(t,W/2,952+i*lh)})}
 byline(c,D,W/2,bot+78,'#fff',29,false);lbx(c,W/2,by+46,'rgba(255,255,255,.62)',24,'center');c.restore()};
function lbx(c,x,y,col,sz,al){var r=sz*.4,sp=r*1.15,gap=sz*.4;c.font='500 '+sz+'px '+IN;var tw=c.measureText('on Letterboxd').width,mw=2*r+2*sp,tot=mw+gap+tw,x0=al==='center'?x-tot/2:(al==='right'?x-tot:x),cy=y-sz*.32;
 [['#ff8000',0],['#00e054',1],['#40bcf4',2]].forEach(function(o){c.fillStyle=o[0];c.beginPath();c.arc(x0+r+o[1]*sp,cy,r,0,7);c.fill()});
 c.textAlign='left';c.fillStyle=col;c.fillText('on Letterboxd',x0+mw+gap,y)}
var LB={quote:[540,1767,'center','rgba(255,255,255,.62)'],backdrop:[540,1800,'center','rgba(255,255,255,.62)'],backdrop2:[540,1797,'center','rgba(255,255,255,.62)'],ticket:[180,1287,'left','#7d7364'],poster:[997,181,'right','rgba(255,255,255,.7)'],duotone:[540,1687,'center','rgba(255,255,255,.62)'],editorial:[540,1763,'center','#776e63']};
Object.keys(LB).forEach(function(k){var f=X[k],o=LB[k];X[k]=function(c,D){f(c,D);c.save();c.shadowColor='transparent';lbx(c,o[0],o[1],o[3],24,o[2]);c.restore()}});
var RVF={hand:{fam:'"Bradley Hand","Segoe Print","Comic Sans MS",cursive',k:1,it:0},serif:{fam:NS,k:1,it:1},sans:{fam:IN,k:.9,it:0},mono:{fam:MO,k:.74,it:0}},RV={fam:NS,st:function(s){return s},sz:function(a){return a}};
function setRV(k,style){
  var f=RVF[k];
  const modern=k==='sans'&&(style==='acid'||style==='lucent');
  RV.fam=modern?'"DM Sans",'+IN:f.fam;
  RV.spacing=modern?(style==='acid'?'-2.5px':'-1.7px'):'0px';
  RV.st=function(s){return f.it?s:s.replace('italic ','')};RV.sz=function(a){return a.map(function(x){return Math.round(x*f.k)})}}

// Collection follows Editorial's paper, typography, margins and poster treatment.
X.collection=function(c,D){
  const ink='#1d1b19', muted='#776e63', rule='#cfc6b7', left=83, right=997;
  const count=D.items.length;
  const art=D.favs.slice(0,Math.min(4,count)).filter(Boolean);
  const line=y=>{c.fillStyle=rule;c.fillRect(left,Math.round(y),right-left,2)};
  c.fillStyle='#f2ede3';c.fillRect(0,0,W,H);
  c.textAlign='left';c.font='600 28px '+IN;c.fillStyle=muted;
  c.fillText('A FILM LIST',left,189);
  c.textAlign='right';
  if(count)c.fillText(count+(count===1?' FILM':' FILMS'),right,189);
  line(221);
  c.textAlign='left';c.fillStyle=ink;
  const titleSize=fit(c,D.title,NS,'700',[108,100,92,84,76,66,56,48],914,2);
  c.font='700 '+titleSize+'px '+NS;
  const last=para(c,D.title,left,248+titleSize*.93,914,titleSize*1.01,2);
  c.font='italic 400 44px '+NS;c.fillStyle=muted;
  c.fillText(oneLine(c,'@'+D.user,914),left,last+61);
  const headEnd=last+64;
  // Keep all ten rows legible. Smaller lists can spend more space on artwork.
  const bottom=1648;
  const room=bottom-headEnd;
  let top=headEnd+Math.max(86,Math.min(195,room-count*123));
  if(art.length){
    const area=Math.min(count>5?550:665,room-Math.max(1,count)*74);
    const w=Math.min(298,(area-95)/1.56);
    const stride=art.length>1?Math.min(w*.96,(868-w)/(art.length-1)):0;
    for(let i=0;i<art.length;i++){
      const pos=i-(art.length-1)/2;
      const tilt=art.length>1?pos/((art.length-1)/2):0;
      c.save();
      c.translate(W/2+pos*stride,headEnd+area*.48+tilt*tilt*20);
      c.rotate(tilt*.096);
      pbox(c,art[i],'',-w/2,-w*.75,w,w*1.5,7,27);
      c.restore();
    }
    top=headEnd+area;
  }
  if(count){
    const step=Math.min((bottom-top)/count,art.length?147:198);
    if(!art.length&&count<5)top+=(bottom-top-step*count)*.35;
    const size=Math.min(art.length?59:74,Math.floor(step*.57));
    D.items.forEach((entry,i)=>{
      const row=top+i*step;
      const year=entry.match(/\s+\(((?:18|19|20)\d{2})\)\s*$/);
      const name=year?entry.slice(0,year.index):entry;
      line(row);
      const baseline=row+step*.5+size*.32;
      c.textAlign='left';c.fillStyle=muted;
      c.font='500 '+Math.min(35,Math.round(size*.73))+'px '+MO;
      c.fillText(String(i+1).padStart(2,'0'),left,baseline-2);
      if(year){
        c.textAlign='right';c.font='italic 400 '+Math.min(42,size-3)+'px '+NS;
        c.fillText(year[1],right,baseline);
      }
      c.textAlign='left';c.fillStyle=ink;
      const max=year?716:826;
      const fs=fit(c,name,NS,'500',[size,Math.max(36,size-6),36],max,1);
      c.font='500 '+fs+'px '+NS;
      c.fillText(oneLine(c,name,max),left+88,row+step*.5+fs*.32);
    });
    line(top+count*step);
  }
  lbx(c,left,1741,muted,31,'left');
};
function ranked(c,D,paper){
  const ink=paper?'#26211c':'#f6f1e7',muted=paper?'#746f66':'#adabb0';
  c.fillStyle=paper?'#f1ecdf':'#15151b';c.fillRect(0,0,W,H);
  c.fillStyle=ink;c.textAlign='left';c.font='700 90px '+(paper?NS:IT);
  para(c,D.title,84,233,910,102,2);
  c.font='500 36px '+IN;c.fillStyle=muted;
  c.fillText(oneLine(c,'A list by @'+D.user,900),84,422);
  D.items.slice(0,10).forEach((name,i)=>{
    const y=556+i*116;
    c.fillStyle=paper?'#d4cdbd':'#373639';c.fillRect(84,y-74,912,2);
    c.fillStyle=accent||(paper?'#a44328':'#ff814e');c.font='500 35px '+MO;
    c.fillText(String(i+1).padStart(2,'0'),84,y);
    c.fillStyle=ink;c.font='600 48px '+(paper?NS:IN);
    c.fillText(oneLine(c,name,795),191,y);
  });
  lbx(c,84,1752,muted,31,'left');
}
X.ranked=(c,D)=>ranked(c,D,false);
X.paper=(c,D)=>ranked(c,D,true);

// Profiles and diary stories share the same photo crop and single-handle treatment.
function memberPhoto(c,D,x,y,r,ring){
  if(D.avatar)return circ(c,D.avatar,x,y,r,ring);
  c.save();c.fillStyle='#35383c';c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
  c.textAlign='center';c.textBaseline='middle';c.fillStyle='#fbf6ee';c.font='700 '+r+'px '+NS;
  c.fillText(Array.from(D.user)[0].toUpperCase(),x,y,r*1.5);c.restore();
}
function memberName(c,D,x,y,size,width,family,align='center'){
  const text='@'+D.user;
  c.textAlign=align;c.font='700 '+size+'px '+family;
  const fitted=Math.min(size,Math.floor(size*width/c.measureText(text).width));
  c.font='700 '+Math.max(38,fitted)+'px '+family;
  c.fillText(text,x,y+Math.max(38,fitted)*.31,width);
}
function spaced(c,text,x,y,color,size=25,spacing=4,align='center',width=900){
  c.save();c.fillStyle=color;c.font='600 '+size+'px '+IN;c.textAlign=align;
  c.letterSpacing=spacing+'px';c.fillText(text.toUpperCase(),x,y,width);c.restore();
}
function profileLabel(D){
  return D.items.length<4&&D.label==='FOUR FAVORITES'?'Favorite films':D.label;
}
function filmPanel(c,img,title,x,y,w,h,r=8){
  if(img)return pbox(c,img,title,x,y,w,h,r,0);
  c.save();c.fillStyle='#282b2f';rr(c,x,y,w,h,r);c.fill();
  c.fillStyle='#f5eee0';c.textAlign='center';
  const size=fit(c,title,NS,'700',[48,40,32,26,22],w-28,4);
  c.font='700 '+size+'px '+NS;
  const n=Math.min(4,lines(c,title,w-28).length);
  para(c,title,x+w/2,y+h/2+size*(.34-(n-1)*.54),w-28,size*1.08,4);
  c.restore();
}
// Marquee: four widescreen exposures, cropped toward faces in the upper artwork.
X.marquee=function(c,D){
  const n=D.items.length,stats=D.stats.some(s=>s[0]),ink='#f8f4ee',amber='#ffa85d';
  c.fillStyle='#0e0f10';c.fillRect(0,0,W,H);
  if(n){
    spaced(c,profileLabel(D),85,231,ink,28,5,'left',750);
    spaced(c,'01 — 0'+n,995,231,amber,23,2,'right');
    const gap=13,h=Math.min(560,((stats?956:1080)-gap*(n-1))/n);
    const top=280+((stats?956:1080)-n*h-gap*(n-1))/2;
    for(let i=0;i<n;i++){
      const y=top+i*(h+gap),art=D.stills[i]||D.favs[i];
      if(art){
        c.save();rr(c,82,y,916,h,5);c.clip();
        cover(c,art,82,y,916,h,{x:.5,y:D.stills[i] ? .34 : .19,zoom:1});
        const g=c.createLinearGradient(0,y,0,y+h);
        g.addColorStop(0,'#04040400');g.addColorStop(.47,'#04040412');g.addColorStop(1,'#030303da');
        c.fillStyle=g;c.fillRect(82,y,916,h);
        c.textAlign='left';c.font='500 31px '+IN;c.fillStyle=ink;
        c.fillText(oneLine(c,D.items[i],837),116,y+h-27);c.restore();
      }else filmPanel(c,null,D.items[i],82,y,916,h);
      c.save();c.translate(57,y+h/2);c.rotate(-Math.PI/2);
      c.font='500 20px '+MO;c.fillStyle=amber;c.textAlign='center';c.fillText('0'+(i+1),0,0);c.restore();
      for(const edge of [y+14,y+h-26]){
        c.fillStyle='#515052';rr(c,1018,edge,22,13,3);c.fill();
      }
    }
  }
  const y=n?(stats?1370:1522):852;
  memberPhoto(c,D,n?169:540,y,n?86:210);
  c.fillStyle=ink;memberName(c,D,n?295:540,n?y-22:y+328,107,n?700:930,IT,n?'left':'center');
  lbx(c,n?299:540,n?y+64:y+449,'#c5c1b9',26,n?'left':'center');
  statRow(c,D,n?1590:1510,ink,amber,55);
};
function storyWatches(logs,style,month){
  return style==='lastfour'?logs.slice(0,4):logs.filter(e=>e.date.slice(0,7)===month);
}
function monthName(month){
  return ['January','February','March','April','May','June','July','August','September','October','November','December'][Number(month.slice(5))-1]||'';
}
function recapByline(c,D,y,ink){
  memberPhoto(c,D,137,y,53);
  c.fillStyle=ink;memberName(c,D,221,y,48,470,IN,'left');
  lbx(c,996,y+10,ink,27,'right');
}
X.lastfour=function(c,D){
  const logs=storyWatches(D.logs,'lastfour'),ink='#211d1b';
  c.fillStyle='#f4f0e8';c.fillRect(0,0,W,H);
  c.fillStyle=ink;c.textAlign='left';c.font='700 124px '+NS;
  c.fillText('Last four',80,311);
  spaced(c,'Watched',995,307,'#736459',25,4,'right');
  c.fillStyle='#bfb6ab';c.fillRect(83,359,914,2);
  logs.forEach((film,i)=>{
    const x=144+412*(i%2),y=405+600*Math.floor(i/2);
    filmPanel(c,D.favs[i],film.title,x,y,380,510);
    starRow(c,film,x,y+557,Math.min(17,252/(ratingWidth(film,1)||1)),'left');
    c.fillStyle='#625a52';c.font='500 24px '+MO;c.textAlign='right';
    c.fillText(mon(film.date).slice(0,6),x+380,y+565);
  });
  c.fillStyle='#bfb6ab';c.fillRect(83,1615,914,2);
  recapByline(c,D,1719,ink);
};
X.monthly=function(c,D){
  const logs=storyWatches(D.logs,'monthly',D.month),n=Math.min(10,logs.length);
  const rewatches=logs.filter(e=>e.rewatch).length;
  const ink='#f8f5e8',muted='#b0c9bd';
  const g=c.createLinearGradient(0,0,0,H);
  g.addColorStop(0,'#24473e');g.addColorStop(.67,'#102521');g.addColorStop(1,'#0a1816');
  c.fillStyle=g;c.fillRect(0,0,W,H);
  spaced(c,'Monthly recap',84,232,muted,26,5,'left');
  spaced(c,D.month.slice(0,4),996,232,muted,26,5,'right');
  c.fillStyle=ink;c.font='italic 400 192px '+NS;c.textAlign='center';
  c.fillText(monthName(D.month),540,459,940);
  const columns=n>3?Math.ceil(n/2):Math.max(1,n),gap=16;
  const w=Math.min(n<=3?415:208,(920-(columns-1)*gap)/columns),h=1.5*w;
  const rows=Math.ceil(n/columns),pitch=h+73;
  for(let i=0;i<n;i++){
    const row=Math.floor(i/columns),count=Math.min(columns,n-row*columns);
    const x=540-(count*w+(count-1)*gap)/2+(i%columns)*(w+gap);
    const y=892-pitch*rows/2+row*pitch;
    const film=logs[i];
    filmPanel(c,D.favs[i],film.title,x,y,w,h);
    starRow(c,film,x+w/2,y+h+30,Math.min(14,w/18),'center');
  }
  const label=D.fromFile?(logs.length>10?'10 latest watches':'Diary entries'):'Recent diary entries';
  spaced(c,label,540,1326,muted,22,4);
  c.fillStyle='#d1f9e444';c.fillRect(84,1376,912,2);
  statRow(c,{stats:[[String(logs.length),'Watches'],[String(rewatches),'Rewatches']]},1498,ink,muted,80);
  recapByline(c,D,1695,ink);
};

// Film layouts in the studio's 1080 × 1920 coordinate system.
// Keep pagination and drawing on the same type scale, including user fonts.
const reviewDesigns=(()=>{
  const names={prism:'Prism',palette:'Palette',replay:'Replay',acid:'Acid',lucent:'Lucent',jewel:'Jewel',silver:'Silver',ripple:'Ripple'};
  const ivory='#fbf4e8',ink='#181718',serif='Georgia,"Times New Roman",serif';
  const specs={
    jewel:    [824,1390,1515,1.2,[60,55,46,41]],
    silver:   [848,1372,1534,1.15,[78,64,53,44]],
    ripple:   [812,1415,1535,1.17,[60,51,46,39]],
    prism:    [810,1390,1530,1.19,[54,49,43,38]],
    palette:  [885,1341,1496,1.15,[65,57,49,42]],
    replay:   [864,1356,1517,1.17,[60,53,47,41]],
    acid:     [940,1486,1602,1.14,[68,58,49,42]],
    lucent:   [890,1522,1622,1.13,[57,51,46,40]],
  };
  function box(key){
    const [width,start,bottom,spacing,sizes]=specs[key];
    const weight=key==='silver'?'italic 400':key==='acid'?'700':'400';
    return {width,start,bottom,spacing,sizes:RV.sz(sizes),weight};
  }
  function group(c,x,y,a,fn){
    c.save();c.translate(x,y);c.rotate(a);fn();c.restore();
  }
  function fill(c,color,x=0,y=0,w=W,h=H){c.fillStyle=color;c.fillRect(x,y,w,h)}
  function circle(c,x,y,r,color,width=0){
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);
    if(width){c.lineWidth=width;c.strokeStyle=color;c.stroke()}
    else{c.fillStyle=color;c.fill()}
  }
  function text(c,t,x,y,size,color,max,align='left',face=IN,weight='400',track=-.028){
    if(!t)return;
    c.save();c.fillStyle=color;c.textAlign=align;
    c.font=weight+' '+size+'px '+face;c.letterSpacing=(size*track)+'px';
    c.fillText(oneLine(c,t,max),x,y);c.restore();
  }
  function title(c,t,x,y,w,h,face,color,weight='700',align='left',track=-.055){
    c.save();c.textAlign=align;c.fillStyle=color;
    // Reduce the whole title before wrapping. Keep even very long titles inside the allotted height.
    for(let s=h;s>=28;s-=2){
      c.font=weight+' '+s+'px '+face;c.letterSpacing=(s*track)+'px';
      if(c.measureText(t).width<=w){c.fillText(t,x,y);c.restore();return}
      if(s>h*.49&&s>=30)continue;
      const rows=lines(c,t,w),count=Math.floor(h/s);
      if(rows.length>count&&s>=30)continue;
      if(rows.length>count)rows[count-1]=oneLine(c,rows[count-1]+'…',w);
      const shown=rows.slice(0,count);
      shown.forEach((line,i)=>c.fillText(line,x,y-(shown.length-1-i)*s));
      c.restore();return;
    }
    c.restore();
  }
  function review(c,d,key,x,align,color){
    if(!d.review)return;
    c.save();c.letterSpacing=RV.spacing||'0px';
    const b=box(key),f=d.split||fitBox(c,d.review,RV.fam,RV.st(b.weight),b.sizes,b.width,b.start,b.bottom,b.spacing);
    let rows=f.rows;
    if(!d.split&&rows.length===2&&d.review.length<200&&!d.review.includes('\n')){
      // Balance short two-line reviews instead of leaving a single word alone.
      const words=d.review.split(/\s+/);
      let best=Infinity;
      for(let i=1;i<words.length;i++){
        const pair=[words.slice(0,i).join(' '),words.slice(i).join(' ')];
        const widest=Math.max(...pair.map(t=>c.measureText(t).width));
        if(widest<best&&widest<=b.width){best=widest;rows=pair}
      }
    }
    const y=(b.start+b.bottom-(rows.length-1)*f.lh)/2;
    c.textAlign=align;c.fillStyle=color;
    c.font=RV.st(b.weight)+' '+f.s+'px '+RV.fam;
    rows.forEach((row,i)=>c.fillText(row,x,y+i*f.lh,b.width));c.restore();
  }
  function credit(c,d,x,y,w,color){
    const pad=d.avatar?74:0;
    if(d.avatar)circ(c,d.avatar,x+28,y-11,28);
    text(c,'@'+(d.user||'you'),x+pad,y,34,color,w-275-pad);
    c.save();lbx(c,x+w,y,color,29,'right');c.restore();
    if(d.split)text(c,d.split.index+' / '+d.split.total,540,Math.max(1716,y+52),28,color,240,'center',MO);
  }
  function backdrop(c,d,x,y,w,h){
    bgImage(c,{...d,bg:d.bg||d.poster},x,y,w,h);
  }
  function shadow(c,size,y,opacity=.36){
    c.shadowColor='rgba(0,0,0,'+opacity+')';c.shadowBlur=size*c.getTransform().a;c.shadowOffsetY=y*c.getTransform().a;
  }
  function rounded(c,x,y,w,h,r,color){
    rr(c,x,y,w,h,r);c.fillStyle=color;c.fill();
  }
  function linear(c,x1,y1,x2,y2,stops){
    const g=c.createLinearGradient(x1,y1,x2,y2);
    for(const [p,col] of stops)g.addColorStop(p,col);
    return g;
  }
  // Pixel access can be restricted on mobile. Keep the story usable in that case.
  function samplePixels(im,sx,sy,sw,sh,w,h){
    const sample=document.createElement('canvas');sample.width=w;sample.height=h;
    const pen=sample.getContext('2d');
    if(!pen)return null;
    smoothImages(pen);
    pen.drawImage(im,sx,sy,sw,sh,0,0,w,h);
    try{return pen.getImageData(0,0,w,h).data}
    catch{return null}
  }
  // Sample the visible scene, then split clusters along their largest channel range.
  const palettesByImage=new WeakMap();
  const defaultPalette=['#202631','#425b73','#729bb4','#e5aa80','#ebe6d6'];
  function swatches(im,crop){
    if(!im)return defaultPalette;
    const cached=palettesByImage.get(im);
    if(cached&&cached.crop===crop)return cached.colors;
    const height=backdropHeights.palette;
    const {scale,sx,sy}=sceneWindow(im,crop,height);
    const bytes=samplePixels(im,sx,sy,W/scale,height/scale,60,42);
    if(!bytes)return defaultPalette;
    let bins=[[]];
    for(let i=0;i<bytes.length;i+=4)bins[0].push([bytes[i],bytes[i+1],bytes[i+2]]);
    while(bins.length<6){
      let best=-1,axis=0,which=0;
      bins.forEach((bin,index)=>{
        if(bin.length<2)return;
        for(let k=0;k<3;k++){
          let lo=255,hi=0;
          for(const px of bin){lo=Math.min(lo,px[k]);hi=Math.max(hi,px[k])}
          const score=(hi-lo)*Math.pow(bin.length,.24);
          if(score>best){best=score;which=index;axis=k}
        }
      });
      const sorted=bins[which].sort((a,b)=>a[axis]-b[axis]);
      const midpoint=(sorted[0][axis]+sorted.at(-1)[axis])/2;
      const cut=sorted.findIndex(px=>px[axis]>midpoint);
      bins.push(sorted.splice(cut>0?cut:Math.floor(sorted.length/2)));
    }
    const light=rgb=>rgb[0]*.3+rgb[1]*.59+rgb[2]*.11;
    // Pick an actual pixel near each cluster centre to preserve vivid colours.
    const colors=bins.map(bin=>{
      const mean=[0,1,2].map(k=>bin.reduce((sum,p)=>sum+p[k],0)/bin.length);
      const distance=px=>px.reduce((total,v,i)=>total+(v-mean[i])**2,0);
      return bin.reduce((best,p)=>distance(p)<distance(best)?p:best);
    })
      .sort((a,b)=>light(a)-light(b)).map(rgb=>'rgb('+rgb+')');
    palettesByImage.set(im,{crop,colors});
    return colors;
  }
  X.palette=(c,d)=>{
    fill(c,'#f1efe9');
    const im=d.bg||d.poster;
    const colors=swatches(im,d.crop);
    const length=888;
    title(c,d.title,94,365,length,141,IN,ink,'700','left',-.065);
    text(c,sub(d),98,431,37,ink,Math.min(565,860-ratingWidth(d,23)));
    starRow(c,d,982-ratingWidth(d,23),417,23,'left');
    backdrop(c,d,96,494,length,622);
    colors.forEach((color,i)=>{
      const w=length/colors.length;
      fill(c,color,96+i*w,1136,w,99);
    });
    review(c,d,'palette',98,'left',ink);
    fill(c,'#28251d66',96,1558,length,2);
    credit(c,d,96,1649,length,ink);
  };

  // Use the visible part of the still for every effect, including during a pinch.
  function sceneWindow(im,crop,height){
    const {zoom,x,y}=crop||centeredCrop;
    const scale=zoom/nativeZoom(im,W,height);
    return {scale,sx:(im.width-W/scale)*x,sy:(im.height-height/scale)*y};
  }

  X.prism=(c,d)=>{
    fill(c,'#0b0b12');
    const im=d.bg||d.poster;
    backdrop(c,d,0,0,W,1170);
    // Stretch a sliver of the scene into optical flutes. Keep the face area sharp.
    if(im){
      const {scale,sx,sy}=sceneWindow(im,d.crop,1170);
      const period=36;
      for(let x=0;x<W;x+=period){
        const start=sx+(x+9)/scale;
        c.drawImage(im,start,sy+817/scale,18/scale,295/scale,x,992,period,928);
        fill(c,linear(c,x,0,x+period,0,[[0,'#03021973'],[.18,'#03021910'],[.71,'#ffffff06'],[.94,'#ffffff38'],[1,'#ffffff0a']]),x,992,period,928);
      }
    }
    fill(c,linear(c,0,0,0,H,[[0,'#00041492'],[.29,'#03041400'],[.4,'#03030e00'],[.51,'#0a071687'],[.66,'#0c081ab0'],[1,'#090612ee']]));
    c.save();shadow(c,22,5,.44);
    title(c,d.title,540,1094,925,209,serif,ivory,'italic 400','center',-.06);
    text(c,sub(d),540,1182,41,ivory,880,'center',IN,'400',-.035);
    starRow(c,d,540,1287,32,'center');
    review(c,d,'prism',540,'center',ivory);
    c.restore();
    credit(c,d,88,1651,904,ivory);
  };

  X.replay=(c,d)=>{
    const shade='#10100f',black='#0f1011';
    fill(c,shade);
    const glow=c.createRadialGradient(540,790,190,540,800,790);
    glow.addColorStop(0,'#92674f99');glow.addColorStop(1,'#35241300');fill(c,glow);
    text(c,mon(d.date),89,246,30,'#dad8ce',540,'left',MO,'400',.035);
    starRow(c,d,990-ratingWidth(d,26),234,26,'left');
    title(c,d.title,82,421,916,140,IN,ivory,'700','left',-.058);
    text(c,sub(d),88,493,39,'#d9d2c9',898);
    group(c,540,920,0,()=>{
      const metal=linear(c,-410,-350,433,340,[[0,'#dbd8c9'],[.19,'#999890'],[.57,'#676661'],[.8,'#aeaba0'],[1,'#595853']]);
      c.save();shadow(c,72,45,.74);rounded(c,-461,-336,922,699,36,'#0b0908');c.restore();
      for(const x of [-406,272])rounded(c,x,342,132,42,9,'#191714');
      rounded(c,-462,-333,924,697,36,'#494641');
      rounded(c,-462,-349,924,691,32,metal);
      rounded(c,-451,-337,902,665,25,'#262623');
      rounded(c,-441,-327,735,646,18,'#47463f');
      rounded(c,-436,-322,725,636,17,'#211f1c');
      const housing=linear(c,0,-300,0,297,[[0,'#070606'],[.5,'#121212'],[1,'#514e46']]);
      rounded(c,-416,-302,684,595,90,housing);
      c.save();c.beginPath();c.moveTo(-373,-233);
      c.bezierCurveTo(-337,-285,186,-287,222,-233);
      c.bezierCurveTo(256,-181,255,174,222,228);
      c.bezierCurveTo(185,275,-332,279,-373,228);
      c.bezierCurveTo(-406,175,-408,-185,-373,-233);c.closePath();c.clip();
      backdrop(c,d,-407,-281,665,562);
      for(let y=-281;y<281;y+=5)fill(c,'#06061830',-407,y,668,1.45);
      const glass=c.createRadialGradient(-70,-24,105,-70,0,379);
      glass.addColorStop(0,'#90ffe209');glass.addColorStop(.67,'#080a1024');glass.addColorStop(1,'#050810cf');
      fill(c,glass,-407,-285,670,570);
      const sheen=linear(c,-380,-282,-210,90,[[0,'#fff9dc69'],[.55,'#ffffff08'],[.56,'#ffffff00'],[1,'#ffffff00']]);
      fill(c,sheen,-407,-285,670,570);c.restore();
      rounded(c,306,-321,135,636,13,'#171614');
      const dial=linear(c,316,0,431,0,[[0,'#59574b'],[.49,'#cbc7b8'],[1,'#484742']]);
      for(const y of [-236,-96]){
        circle(c,374,y,58,'#24231e');
        for(let i=0;i<22;i++)group(c,374,y,i*.26-2.75,()=>fill(c,'#bebbad',-1,-53,2,i%4?5:9));
        circle(c,374,y,42,dial);circle(c,374,y,37,'#393832');
        group(c,374,y,y===-236?.86:-.6,()=>{
          rounded(c,-11,-37,22,74,7,dial);
          fill(c,'#ffefb6',-2,-35,4,12);
        });
      }
      for(let y=15;y<228;y+=10){
        fill(c,'#48453f',323,y,101,5);fill(c,'#050507',323,y+4,101,5);
      }
      circle(c,348,271,8,'#fc6034');
      rounded(c,377,260,37,22,4,'#88837a');
    });
    review(c,d,'replay',88,'left',ivory);
    credit(c,d,88,1653,904,'#d8d3c9');
  };

  // One small, repeatable grain tile keeps the preview and export in register.
  let grain;
  function filmGrain(c,amount){
    if(!grain){
      const tile=document.createElement('canvas');tile.width=tile.height=223;
      const pen=tile.getContext('2d');
      if(!pen)return;
      const pixels=pen.createImageData(223,223);
      let seed=47;
      for(let i=0;i<pixels.data.length;i+=4){
        seed=(Math.imul(1664525,seed)+1013904223)>>>0;
        const v=seed>>>24;
        pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=v;
        pixels.data[i+3]=255;
      }
      pen.putImageData(pixels,0,0);grain=tile;
    }
    c.save();c.globalAlpha=amount;fill(c,c.createPattern(grain,'repeat'));c.restore();
  }
  // Keep one full-size effect and one small preview per style. Neither text
  // edits nor paging should trigger another pixel pass over the same crop.
  const effects=new Map();
  function layer(width,height){
    const cv=document.createElement('canvas');
    cv.width=width;cv.height=height;
    return cv;
  }
  function effect(c,d,key,paint){
    const full=c.canvas.width>=W,slot=key+(full?'Full':'Preview');
    const im=d.bg||d.poster,cache=effects.get(slot);
    if(cache&&cache.im===im&&cache.crop===d.crop&&(im||cache.title===d.title))return cache;
    const scale=full?1:.25;
    const canvas=cache?.canvas||layer(W*scale,H*scale);
    const p=canvas.getContext('2d',{willReadFrequently:true});
    if(!p)return null;
    p.save();p.scale(scale,scale);
    let colors;
    try{
      colors=paint(p,d,scale);
    }catch(error){
      // Some browsers restrict canvas readback. Keep a legible fallback.
      if(error.name!=='SecurityError'&&error.name!=='InvalidStateError')throw error;
      colors=null;
    }finally{p.restore()}
    const result={im,crop:d.crop,title:d.title,canvas,colors};
    effects.set(slot,result);
    return result;
  }

  const {min,max,round,exp}=Math;
  const clamp=(x,a=0,b=1)=>max(a,min(b,x));
  const mix=(a,b,f)=>a*(1-f)+b*f;
  const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
  function hueRGB(h,s,l){
    const a=s*min(l,1-l);
    return [0,8,4].map(n=>{
        let k=(n+(h+720)/30)%12;
        return round(255*(l-a*max(-1,min(k-3,9-k,1))));
    });
  }
  function rgb(v){return 'rgb('+v.join(',')+')'}
  function luma(v){
    const [r,g,b]=v.map(x=>x<10.32?x/3294.6:Math.pow((x/255+.055)/1.055,2.4));
    return .2126*r+.7152*g+.0722*b
  }
  function inks(image){
    const hist=new Float32Array(36);let lightness=0,count=0;
    for(let i=0;i<image.length;i+=4*23){
        const r=image[i]/255,g=image[i+1]/255,b=image[i+2]/255;
        const hi=max(r,g,b),lo=min(r,g,b),spread=hi-lo;
        lightness+=.30*r+.59*g+.11*b;count++;if(spread<.075)continue;
        const h=hi===r?(g-b)/spread:hi===g?(b-r)/spread+2:(r-g)/spread+4;
        const n=round(6*h+36)%36;
        const w=spread**1.45*hi;
        for(let j=-2;j<=2;j++)hist[(n+j+36)%36]+=w*(3-Math.abs(j))
    }
    const peak=max(...hist),h=peak?hist.indexOf(peak)*10:235;
    // Bias ink toward the darker hue family and let the brighter dye carry the paper.
    const paperHue=h>=162&&h<305?h-181+85*smooth((.34-lightness/count)/.16)-18*exp(-(((h-210)/28)**2)):h;
    const inkHue=h>=162&&h<305?h: h>36&&h<162?h+154:h-28;
    let paper=hueRGB(paperHue,.99,.565),ink=hueRGB(inkHue,.84,.325);
    for(let k=0;k<24&&(luma(paper)+.05)/(luma(ink)+.05)<6.6;k++){
        ink=hueRGB(inkHue,.84,.32-.007*k);
        paper=hueRGB(paperHue,.98,.575+.008*k);
    }
    return {paper,ink,peak:h};
  }

  function printPlate(c,d,scale){
    const sw=W*scale,sh=round(958*scale);
    backdrop(c,d,0,0,W,958);
    const b=c.getImageData(0,0,sw,sh),v=b.data;
    const {ink,paper}=inks(v);
    // Normalize the exposure using percentiles before screening the print.
    const hist=new Uint32Array(256);
    for(let i=0;i<v.length;i+=4){
      const lum=round(.26*v[i]+.62*v[i+1]+.12*v[i+2]);
      hist[lum]++;v[i]=lum;
    }
    function cut(f){
      let n=sw*sh*f;
      for(let j=0;j<256;j++){n-=hist[j];if(n<=0)return j}
      return 255;
    }
    const lo=cut(.045),hi=max(lo+40,cut(.94));
    const phase=new Float32Array(4096);
    for(let i=0;i<phase.length;i++)phase[i]=Math.cos(Math.PI*2*i/4096);
    let seed=3413;
    const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296};
    for(let y=0,i=0;y<sh;y++){
      const t=smooth((y/scale-154)/151),u=smooth((sh-y)/scale/172);
      for(let x=0;x<sw;x++,i+=4){
        const key=clamp((v[i]-lo)/(hi-lo));
        const light=(1-(1-key)*t)*u;
        const mesh=phase[(x*620+y*284)&4095]+phase[(y*620-x*284)&4095];
        const f=scale===1?.27*light+.73*clamp((light-.5+.246*mesh)*6+.5):light;
        const speck=(random()-.5)*18;
        for(let k=0;k<3;k++)v[i+k]=mix(ink[k],paper[k],f)+speck;
      }
    }
    const dark=rgb(ink),light=rgb(paper);
    fill(c,light,0,0,W,540);fill(c,dark,0,540,W,H-540);
    c.putImageData(b,0,round(431*scale));
    return {light,dark};
  }

  function printTitle(c,value,color){
    const name=value.toUpperCase(),face='Oswald,"Arial Narrow",'+IN;
    c.save();c.font='700 344px '+face;c.letterSpacing='-3px';c.fillStyle=color;
    const m=c.measureText(name),width=m.actualBoundingBoxRight+m.actualBoundingBoxLeft;
    const sx=min(1.6,946/width),sy=min(1.55,300/m.actualBoundingBoxAscent);
    if(!width||!m.actualBoundingBoxAscent||sx<sy*.54){
      c.restore();
      title(c,name,540,542,946,286,face,color,'700','center',-.012);
      return;
    }
    c.translate((W-width*sx)/2+m.actualBoundingBoxLeft*sx,551);
    c.scale(sx,sy);c.fillText(name,0,0);c.restore();
  }
  X.acid=(c,d)=>{
    const art=effect(c,d,'acid',printPlate);
    const {light,dark}=art?.colors||{dark:'#311390',light:'#c4ff33'};
    if(art?.colors)c.drawImage(art.canvas,0,0,W,H);
    else{
      fill(c,dark);fill(c,light,0,0,W,600);backdrop(c,d,0,600,W,700);
    }
    text(c,(d.dir||'').toUpperCase(),67,208,34,dark,720,'left',IN,'700',-.024);
    text(c,d.year,1012,208,34,dark,180,'right',IN,'700',-.024);
    printTitle(c,d.title,dark);
    starRow(c,d,70,1390,31,'left');
    review(c,d,'acid',68,'left',light);
    credit(c,d,71,1684,938,light);
  };

  // Bend the still along the surface normal. Only the narrow band at the
  // crest needs per-channel refraction. Deeper pixels use the blurred scene.
  function glass(c,d,scale){
    const w=W*scale,h=H*scale;
    backdrop(c,d,0,0,W,1260);
    c.save();c.translate(0,2520);c.scale(1,-1);
    c.drawImage(c.canvas,0,0,w,1260*scale,0,0,W,1260);c.restore();
    const soft=layer(96,170),p=soft.getContext('2d');
    if(!p)return null;
    smoothImages(p);p.drawImage(c.canvas,0,0,96,170);
    const a=c.getImageData(0,0,w,h),pixels=a.data;
    // Upscale the defocused reflection in the same buffer to limit memory on phones.
    if('filter' in c){
      c.save();c.filter='blur('+5*scale+'px)';
      c.drawImage(soft,-10/scale,-12/scale,116/scale,194/scale);c.restore();
      p.drawImage(c.canvas,0,0,96,170,0,0,96,170);
    }else{
      const small=layer(14,24),ctx=small.getContext('2d');
      if(ctx){smoothImages(ctx);ctx.drawImage(soft,0,0,14,24);p.drawImage(small,0,0,96,170)}
    }
    smoothImages(c);c.drawImage(soft,0,0,W,H);
    const frost=c.getImageData(0,0,w,h).data;
    const edge=x=>1015+81*Math.sin(.0052*x-.86)+20*Math.sin(.009*x+.45);
    const spot=(z,r)=>exp(-z*z/(r*r));
    const tint=[15,12,31];
    // Copy the sharp part around the wave only. The rest is shaded in place.
    const start=640*scale,sharp=pixels.slice(4*w*start,4*w*1280*scale);
    for(let x=0;x<w;x++){
      const u=x/scale,wave=edge(u),s=(edge(u+1)-edge(u-1))*.5;
      const spec=.61+.39*Math.cos(.005*u+.2)**4,normal=1/Math.sqrt(1+s*s);
      for(let y=0;y<h;y++){
        const i=4*(x+y*w),z=(y/scale-wave)*normal;
        if(z<0){
          const shade=1-.29*smooth(1-y/scale/400)-(z<-90?0:.15*spot(z,27));
          for(let j=0;j<3;j++)pixels[i+j]*=shade;
        }else if(z>100){
          const transmission=.61-.36*smooth(z/400);
          for(let j=0;j<3;j++)pixels[i+j]=frost[i+j]*transmission+tint[j];
        }else{
          const drift=164*exp(-z/38)-35*spot(z-68,45);
          const focus=smooth((z-13)/86),depth=.39+.36*smooth(z/400);
          const gleam=spot(z-2,2.1)*.89+spot(z-6,6)*.21+spot(z-20,6)*.34*spec+
            spot(z-43,16)*.17+spot(z-54,1.45)*.29*spec;
          const shade=.49*spot(z-12,5)+.24*spot(z-30,8);
          for(let j=0;j<3;j++){
            const delta=drift*scale*(1+.035*(j-1));
            const px=clamp(round(x+s*delta),0,w-1),py=clamp(round(y-delta),start,1280*scale-1);
            const k=4*(px+w*py)+j;
            const val=mix(sharp[k-4*w*start],frost[k],focus)*(1-depth*smooth(z/96)-shade)+tint[j]*smooth(z/100);
            pixels[i+j]=mix(val,255,gleam*spec);
          }
        }
      }
    }
    c.putImageData(a,0,0);
    return true;
  }
  X.lucent=(c,d)=>{
    const art=effect(c,d,'lucent',glass),white='#fffdf9';
    if(art?.colors)c.drawImage(art.canvas,0,0,W,H);
    else{fill(c,'#17152b');backdrop(c,d,0,0,W,1080)}
    title(c,d.title,540,1284,900,176,'"Cormorant Garamond",'+serif,white,'400','center',-.034);
    text(c,[d.dir,d.year].filter(Boolean).join('   ·   '),540,1357,36,'#fffcfae8',870,'center',IN,'400',-.008);
    starRow(c,d,540,1450,29,'center');
    review(c,d,'lucent',540,'center',white);
    credit(c,d,99,1705,882,'#ffffffdd');
  };

  // Diffraction bands fan out from a point behind the clear case.
  function spectrum(c,tone){
    const x=450,y=664;
    fill(c,tone);
    const sheen=typeof c.createConicGradient==='function'
      ?c.createConicGradient(0,x,y):c.createLinearGradient(0,0,W,H);
    const stops=[[0,'#8293b8'],[.028,'#dbdcf7'],[.047,'#f9fcff'],[.083,'#bac3dc'],
      [.126,'#eff8ff'],[.135,'#9af5ff'],[.149,'#a4aaff'],[.164,'#eeaafc'],
      [.181,'#ffbbba'],[.195,'#ffe6b0'],[.204,'#ebffe1'],[.214,'#f9ffff'],
      [.265,'#a7b2d5'],[.293,'#f9fcff'],[.307,'#b6c9e8'],[.34,'#8895c3'],
      [.389,'#ecf4ff'],[.44,'#fbffff'],[.445,'#baccf3'],[.5,'#8293b8']];
    for(const offset of [0,.5]){
      for(const [at,color] of stops)sheen.addColorStop(offset+at,color);
    }
    c.save();c.globalAlpha=.75;fill(c,sheen);c.restore();
    const light=c.createRadialGradient(x,y,300,x,y,1260);
    light.addColorStop(0,'#ffffff00');light.addColorStop(.4,'#ffffff0a');
    light.addColorStop(.66,'#f0f6ff7d');light.addColorStop(1,'#fcfcff12');
    fill(c,light);
    for(let r=416;r<1390;r+=9)circle(c,x,y,r,'#f5ffff47',1);
    filmGrain(c,.04);
  }

  // Clear jewel box with a ribbed hinge, polished bevels and a folded sleeve.
  X.jewel=(c,d)=>{
    const tone=/^#[0-9a-f]{6}$/i.test(accent)?accent:'#b9cce1';
    const navy='#111932';
    spectrum(c,tone);
    group(c,535,703,-.108,()=>{
      const plastic=linear(c,-432,-371,426,362,[[0,'#fafcff'],[.17,'#647080'],[.35,'#f7fcff'],
        [.63,'#93a1b1'],[.81,'#ffffff'],[1,'#758294']]);
      const glint=linear(c,-430,0,430,0,[[0,'#576273'],[.13,'#ffffff'],[.58,'#8390a1'],[.9,'#ffffff'],[1,'#606674']]);
      c.save();shadow(c,67,65,.38);rounded(c,-426,-375,852,760,12,'#142037');c.restore();
      c.save();shadow(c,19,14,.42);rounded(c,-431,-378,862,766,10,'#455367');c.restore();
      rounded(c,-431,-380,862,771,10,plastic);
      rounded(c,-429,-376,858,761,8,'#526071');
      rounded(c,-431,-389,862,770,10,glint);
      rounded(c,-427,-385,854,762,9,'#677483');
      rounded(c,-425,-382,850,756,8,plastic);
      // Fine moulded ridges run along the hinge and both lips.
      rounded(c,-419,-375,67,743,5,'#293448');
      for(let i=0;i<12;i++){
        fill(c,'#d8e5f3',-416+i*5,-372,2,735);
        fill(c,'#8697a9',-414+i*5,-372,1,735);
      }
      for(const y of [-375,352]){
        fill(c,'#506076',-342,y,760,16);
        for(let i=0;i<151;i++)fill(c,'#e9f5ffbc',-340+i*5,y+1,2,14);
        fill(c,glint,-342,y+6,760,3);
      }
      for(const y of [-364,312]){
        rounded(c,-418,y,59,44,5,plastic);
        rounded(c,-414,y+4,51,36,4,'#293349b3');
        fill(c,'#fff9',-413,y+7,49,3);
      }
      fill(c,'#162030',-351,-357,770,709);
      backdrop(c,d,-343,-352,754,699);
      fill(c,linear(c,0,-352,0,347,[[0,'#070815dc'],[.21,'#09092585'],[.38,'#0d102a0a'],[.58,'#090b1900'],[1,'#030618dc']]),-343,-352,754,699);
      c.save();shadow(c,14,3,.6);
      title(c,d.title,29,-187,646,136,serif,'#fff7e3','italic 400','center',-.054);
      c.restore();
      text(c,d.dir,-304,302,30,'#fffdf8',521,'left',IN,'500',-.022);
      text(c,d.year,374,302,28,'#fffdf8',130,'right',MO,'400',.012);
      for(const y of [-350,327]){
        for(const x of [-300,310]){
          rounded(c,x,y,63,17,7,'#02091d55');
          rounded(c,x+2,y,59,14,6,'#cad7ee55');
          fill(c,'#faffffb0',x+8,y+3,47,2);
        }
      }
      fill(c,linear(c,-391,-395,374,355,[[0,'#ffffff57'],[.308,'#ffffff12'],[.316,'#ffffff00'],
        [.68,'#ffffff00'],[.74,'#ffffff0c'],[1,'#ffffff38']]),-350,-380,770,751);
      fill(c,'#ffffffcd',-350,-379,4,748);
      fill(c,'#ffffff99',415,-378,4,751);
      fill(c,glint,-423,-385,846,4);
    });
    starRow(c,d,540,1276,33,'center');
    review(c,d,'jewel',540,'center',navy);
    credit(c,d,105,1658,870,navy);
  };

  X.silver=(c,d)=>{
    const im=d.bg||d.poster;
    const wide=im&&backdropHeight('silver',im)!==H;
    if(wide){
      // Preserve subjects near the edges of a widescreen still.
      fill(c,'#1c1c1c');
      backdrop(c,d,0,454,W,815);
      fill(c,linear(c,0,454,0,1269,[[0,'#1c1c1c'],[.26,'#1c1c1c00'],[.72,'#1c1c1c00'],[1,'#1c1c1c']]),0,454,W,815);
    }else backdrop(c,d,0,0,W,H);
    c.save();c.globalCompositeOperation='saturation';fill(c,'#777');c.restore();
    fill(c,linear(c,0,0,0,H,[[0,'#060608db'],[.195,'#10101594'],[.38,'#0b0b1306'],[.55,'#0909090a'],[.735,'#07080acc'],[1,'#030406f9']]));
    const white='#f8f7f2';
    text(c,(d.dir||'').toUpperCase(),74,226,34,white,743,'left',IN,'400',.11);
    text(c,d.year,1006,226,34,white,173,'right',IN,'400',.11);
    fill(c,'#ffffffb8',74,257,932,2);
    title(c,d.title,540,482,949,215,serif,white,'400','center',-.069);
    starRow(c,d,78,1239,34,'left');
    if(d.review){
      c.save();shadow(c,12,3,.5);review(c,d,'silver',76,'left',white);c.restore();
    }else text(c,mon(d.date),78,1417,35,white,858,'left',MO);
    credit(c,d,80,1657,920,white);
  };

  // Sample a strip of sky above the image and reflect the same scene below it.
  // Reuse one surface while swiping or pinching, even with many backdrops loaded.
  let reflection;
  function water(im,crop){
    if(reflection?.im===im&&reflection.crop===crop)return reflection;
    const surface=reflection?.surface||document.createElement('canvas');
    if(surface.width!==W)surface.width=W;
    if(surface.height!==720)surface.height=720;
    const p=surface.getContext('2d'),{scale,sx:x,sy}=sceneWindow(im,crop,690);
    const rgb=samplePixels(im,x,sy,W/scale,64/scale,1,1)||[7,14,27];
    const tint='rgba('+rgb[0]+','+rgb[1]+','+rgb[2]+',';
    reflection={im,crop,surface:p?surface:null,tint};
    if(!p)return reflection;
    p.clearRect(0,0,W,720);
    const bottom=sy+690/scale;
    for(let y=0;y<720;){
      const t=y/720;
      const h=1+Math.floor(4*t+Math.abs(Math.sin(y*.237))*2);
      const shift=Math.sin(y*391.57)*.51+Math.sin(y*.48)*.24+Math.cos(y*.13)*.25;
      const drift=(3+79*t)*shift;
      const row=Math.max(0,Math.min(682,y*.9+shift*(3+42*t)));
      const pad=4+83*t;
      p.drawImage(im,x,bottom-(row+5)/scale,W/scale,5/scale,drift-pad,y,W+2*pad,h);
      y+=h;
    }
    return reflection;
  }
  X.ripple=(c,d)=>{
    const im=d.bg||d.poster;
    const night='#070e1b';
    fill(c,night);
    if(im){
      const {surface,tint}=water(im,d.crop);
      fill(c,tint+'1)',0,0,W,400);
      backdrop(c,d,0,397,W,690);
      fill(c,linear(c,0,397,0,565,[[0,tint+'1)'],[1,tint+'0)']]),0,397,W,168);
      if(surface)c.drawImage(surface,0,1087);
    }else backdrop(c,d,0,0,W,1087);
    fill(c,linear(c,0,0,0,H,[[0,'#060b1aee'],[.23,'#10152ab8'],[.36,'#151d3b00'],[.555,'#13122a00'],[.57,'#0b0e2b4d'],[.68,'#040e22c0'],[.9,night]]));
    fill(c,'#eff3ff45',0,1086,W,1.2);
    title(c,d.title,540,360,933,171,serif,ivory,'italic 400','center',-.06);
    text(c,sub(d),540,446,38,'#f5eee8',883,'center',IN,'400',.013);
    starRow(c,d,540,1312,28,'center');
    review(c,d,'ripple',540,'center',ivory);
    credit(c,d,97,1660,886,'#ced8e3');
  };

  return {names,box};
})();
