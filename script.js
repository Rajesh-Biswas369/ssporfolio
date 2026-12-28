(()=>{
'use strict';
const $=s=>document.querySelector(s), art=$('#art'),screen=art.getContext('2d'),pulse=$('#pulse'),pen=pulse.getContext('2d');
const still=document.createElement('canvas'),layer=still.getContext('2d');let ctx=screen,cacheKey='';
const mobile=matchMedia('(max-aspect-ratio:4/5),(max-width:720px) and (orientation:portrait)');
const sections=[...document.querySelectorAll('section')],nav=[...document.querySelectorAll('nav a')],pause=$('#pause');
const reduce=matchMedia('(prefers-reduced-motion:reduce)');
let stopped=reduce.matches, seed=1208, w,h,ratio,midX,midY,size,centres,scroll=0,chapter=0,clock=0,frame=0,last=0,dirty=true,active=-1;
const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
const TAU=2*Math.PI, sin=Math.sin,cos=Math.cos,clamp=x=>Math.max(0,Math.min(1,x)),mix=(a,b,t)=>a+(b-a)*t, smooth=x=>(x=clamp(x),x*x*(3-2*x));
const data=atob(window.PORTRAIT_DATA),particles=[],sky=[];
const chars='.,:;!+x=<>•*#%&@Sahusmit0123456789';
const palette=['#693637','#8b4841','#a25447','#bd5e4b','#d97055','#f98965','#ffa17b','#ffb089','#ffc097','#ffcca7','#ffdbbb','#ffe3cb','#ffebd7','#fff1df','#fff8ed','#fffbf4'];
let atlas,unit;
function makeAtlas(){
 atlas=document.createElement('canvas');unit=32;atlas.width=unit*chars.length;atlas.height=unit*16;
 const a=atlas.getContext('2d');a.font='bold 25px monospace';a.textAlign='center';a.textBaseline='middle';
 palette.forEach((color,row)=>{a.fillStyle=color;for(let i=0;i<chars.length;i++)a.fillText(chars[i],i*unit+16,row*unit+17)});
}
makeAtlas();
function book(){
 // Layer the curved leaves from spine to fore-edge.
 const side=rand()<.5?-1:1,u=rand(),v=rand(),leaf=rand(),angle=.15;
 let x=side*(.445*u*(.86+.21*v)),y=(v-.52)*.49-.115*sin(u*2.6)-.018*u,b;
 if(leaf<.28){
  let thickness=rand();if(rand()<.54){x=side*.445*(.86+.21*v);y+=.08*thickness+.115*(sin(u*2.6)-sin(2.6))+.018*(u-1)}
  else{y+=(1-v)*.49+.08*thickness;x=side*.445*u*1.07}
  b=thickness>.94?.95:.2+.3*cos(thickness*32)+.22*u;
 }else if(leaf<.80){
  let line=Math.floor(v*19)/19;y+=(line-v)*.49;
  b=u<.07||u>.95||line<.08||line>.91?.1:.49+.2*rand()+.2*sin(u*3.5);
  if((Math.floor(line*19)%5===4&&u>.7)||rand()<.12)b=.07;
 }else if(leaf<.94){
  let edge=rand()<.5?0:1;y+=(edge-v)*.49;x=side*.445*u*(.86+.21*edge);b=.9;
 }else{x*=.022;y+=.115*sin(u*2.6);b=.6}
 return [x*cos(angle)-y*sin(angle),x*sin(angle)+y*cos(angle),clamp(b)];
}
function globe(){
 const a=rand()*TAU,ring=rand(),z=rand()*2-1,rad=Math.sqrt(1-z*z);
 let x=cos(a)*rad*.318,y=z*.318,b=.2+.72*(sin(a)*rad*.5+.5);
 if(ring<.38){
  let c=Math.floor(rand()*3),r=.44+c*.028,tilt=-.48+c*.37;
  x=cos(a)*r;y=sin(a)*r*.33;
  let px=x*cos(tilt)-y*sin(tilt);y=x*sin(tilt)+y*cos(tilt);x=px;
  if(sin(a)<0&&Math.hypot(x,y)<.318)b=0;else b=.72+.22*sin(a);
 }else if(ring<.46){
  x=.32*cos(a);y=.32*sin(a);b=.68+.25*rand();
 }else{
  b*=.5+.5*Math.pow(Math.abs(cos(z*23)),6);if(sin(a)<0)b*=.4;
 }
 return [x,y,b];
}
for(let n=0;n<204*191;n++){
 let a=data.charCodeAt(n*2+1)/255;if(a<.02)continue;
 const v=data.charCodeAt(n*2)/255,x=(n%204+.5)/204,y=(Math.floor(n/204)+.5)/191;
 const b=book(),g=globe(),r=rand(),s=rand(),k=rand();
 const fade=smooth(x/.21)*smooth((1-x)/.18)*smooth((1-y)/.22);
 const dissolve=Math.max(1-fade,(1-v)*.16)*.29;
 let loss=rand()<dissolve;
 const dx=loss?(rand()-.43)*.55*(1-fade+.22):0,dy=loss?(rand()-.6)*.34*(1-fade+.2):0;
 let alpha=loss?rand()*.48:Math.sqrt(fade)*a*(.55+.45*v);
 const lum=clamp(.045+v*.92);
 const sx=x-.5+dx,sy=(y-.5)*1.46+dy;
 const face=x>.32&&x<.7&&y<.49&&y>.1;
 const sym=v>.46?12+Math.floor(s*5):Math.floor(4+v*17+s*5);
 particles.push({x:sx,y:sy,b,g,l:lum,a:alpha,r,s,k,sym,dx:(rand()-.5)*.63,dy:(rand()-.5)*.65,scatter:loss,face});
}
for(let i=0;i<1380;i++)sky.push([rand(),rand(),rand(),rand(),Math.floor(rand()*chars.length)]);
let cursor={x:-200,y:-200,amp:0,target:0};
function resize(){
 w=innerWidth;h=$('#stage').clientHeight;ratio=Math.max(1.5,Math.min(2,devicePixelRatio||1));art.width=w*ratio;art.height=h*ratio;still.width=art.width;still.height=art.height;cacheKey="";
 centres=sections.map(s=>s.offsetTop+s.offsetHeight/2);

 dirty=true;
}
function measure(){
 scroll=scrollY;
 const isMobile=mobile.matches, focus=scroll+h/2;
 let i=0;while(i<2&&focus>centres[i+1])i++;
 let progress=clamp((focus-centres[i])/(centres[i+1]-centres[i]));
 if(scroll<2)progress=0;
 if(scroll>=document.documentElement.scrollHeight-h-2){i=2;progress=1}
 chapter=i+(stopped?Math.round(progress):smooth((progress-.14)/.72));
 const current=Math.round(chapter);
 if(current!==active){
  active=current;nav.forEach((a,k)=>k===current?a.setAttribute('aria-current','location'):a.removeAttribute('aria-current'));
  $('#next').href='#'+sections[(active+1)%4].id;$('#hint').textContent=['Scroll to explore','Tutoring','Connect','Back to top'][active];
 }
 sections.forEach((section,k)=>{
  const copy=section.firstElementChild,dist=(centres[k]-focus)/h;
  const opacity=1-smooth((Math.abs(dist)-.24)/.33);
  copy.style.opacity=stopped?'1':opacity;
  copy.style.pointerEvents=stopped||opacity>.35?"auto":"none";
  copy.style.transform=stopped?'none':'translateY('+(-dist*(isMobile?h*.81:32))+'px)';
 });
 const ed=Math.max(0,1-Math.abs(chapter-1));
 const first=Math.abs(chapter-1.5)>.5?Math.abs(chapter-1.5)-.5:0;
 if(isMobile){
  size=mix(Math.min(w*.78,h*.36),Math.min(w*.84,h*.34),ed);
  midX=w*.5;midY=h*(.31-.065*ed)+10;
 }else{
  size=mix(Math.min(w*.425,h*.68),Math.min(w*.53,h*.725),first);
  midX=w*(.741+.005*first);midY=h*(.50+.075*first);
 }
}
function sprite(id,tone,x,y,side,alpha){
 if(alpha<.028||x< -side||x>w+side||y< -side||y>h+side)return;
 ctx.globalAlpha=clamp(alpha);ctx.drawImage(atlas,id*unit,Math.floor(clamp(tone)*15)*unit,32,32,x-side*.5,y-side*.5,side,side);
}
function heartbeat(time){
 pen.clearRect(0,0,600,180);
 const points=[[0,94],[100,94],[121,92],[133,87],[146,79],[157,82],[171,92],[202,94],[214,107],[231,21],[250,158],[268,72],[282,94],[318,94],[335,91],[353,78],[368,75],[384,83],[401,92],[423,94],[598,94]];
 const grad=pen.createLinearGradient(0,0,600,0);grad.addColorStop(0,'#ff896300');grad.addColorStop(.28,'#ff9573');grad.addColorStop(.62,'#ff9573');grad.addColorStop(1,'#ff896300');
 pen.lineWidth=3.5;pen.lineJoin='round';pen.strokeStyle=grad;pen.beginPath();for(const [x,y] of points)pen.lineTo(x,y);pen.stroke();
 let sx=stopped?299:80+(time*.27%430);let j=points.findIndex(p=>p[0]>sx),from=points[j-1],to=points[j];const sy=mix(from[1],to[1],(sx-from[0])/(to[0]-from[0]));
 pen.shadowBlur=19;pen.shadowColor='#ff7543';pen.fillStyle='#ffc4a4';pen.beginPath();pen.arc(sx,sy,5,0,TAU);pen.fill();pen.shadowBlur=0;
}
function render(){
 ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h);
 const time=clock*.001,m=mobile.matches;
 const part=Math.min(2,Math.floor(chapter)),p=chapter-part,storm=4*p*(1-p),home=part===0?1-p:part===2?p:0;
 const fs=size/204, dsize=fs*2.46;
 const drift=sin(time*.65)*2;
 const band=m?h*.60:h;
 for(const [x,y,r,s,id] of sky){
  let xx=(x*w+sin(time*.21+s*30)*9), yy=(y*band+cos(time*.26+r*31)*12);
  const a=(m?.65*smooth((h*(.52-.12*Math.max(0,1-Math.abs(chapter-1)))-yy)/66):smooth((x-.34)/.35))*(.55+.45*sin(time*.66+s*47));
  sprite(id,s*.78,xx,yy,4+10*r,.035+r*r*.48*a);
 }
 const canCache=storm===0&&cursor.amp<.02;
 const key=String(chapter);
 const tilting=canCache?0:(1-home)*sin(time*.35)*.025;
 if(canCache&&cacheKey===key){
  ctx.globalAlpha=1;ctx.drawImage(still,0,drift,w,h);
  if(chapter<.9)heartbeat(clock);
  return;
 }
 if(canCache){ctx=layer;ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h);cacheKey=key}
 const rad=m?45:82;
 for(let pi=0;pi<particles.length;pi+=storm>.22?2:1){
  const a=particles[pi];
  let x=a.x,y=a.y,b=a.l,opacity=a.a,sz=dsize;
  const book=a.b,sphere=a.g;
  if(home<1){
   let ix=part===2?sphere[0]:part===1?mix(book[0],sphere[0],p):book[0];
   let iy=part===2?sphere[1]:part===1?mix(book[1],sphere[1],p):book[1];
   let ib=part===2?sphere[2]:part===1?mix(book[2],sphere[2],p):book[2];
   x=mix(ix,a.x,home)+storm*a.dx;y=mix(iy,a.y,home)+storm*a.dy;
   b=mix(ib,b,home);opacity=mix(ib*(.42+a.k*.5),opacity,home)*(1-.55*storm);
   sz*=1+(1-home)*.44;
  }
  if(a.scatter){x+=.016*sin(time*.5+a.s*50);y+=.02*sin(time*.6+a.r*51);sz*=1+a.r*.75}
  let xx=midX+size*(x-y*tilting), yy=midY+size*(y+x*tilting)+(canCache?0:drift);
  if(cursor.amp>.01){
   const dx=xx-cursor.x,dy=yy-cursor.y,d2=dx*dx+dy*dy;
   if(d2<rad*rad){const d=Math.sqrt(d2),v=(1-d/rad)**2*cursor.amp*rad*.55/(d||1);xx+=dx*v;yy+=dy*v}
  }
  if(m)opacity*=smooth((yy-47)/42)*smooth((h*(.527-.1*Math.max(0,1-Math.abs(chapter-1)))-yy)/50);
  else opacity*=smooth((yy-27)/75)*smooth((h-yy)/100)*smooth((xx/w-.416)/.105);
  const glyph=chapter>2.65?16+Math.floor(a.s*8):chapter>1.65?24+Math.floor(a.s*10):a.sym;
  sprite(glyph,b,xx,yy,sz,opacity);
 }
 if(canCache){ctx=screen;ctx.globalAlpha=1;ctx.drawImage(still,0,drift,w,h)}
 ctx.globalAlpha=1;
 if(chapter<.9)heartbeat(clock);
}
function loop(t){
 const elapsed=t-last;last=t;
 if(!stopped)clock+=Math.min(elapsed,65);
 if(dirty||(!stopped&&t-frame>=40)){
  if(dirty)measure();frame=t;dirty=false;
  cursor.amp+=(cursor.target-cursor.amp)*.27;render();
 }
 requestAnimationFrame(loop);
}
function state(){
 const label=stopped?'Play animation':'Pause animation';pause.title=label;pause.setAttribute('aria-label',label);
 document.body.classList.toggle('rest',stopped);
 if(stopped){cursor.amp=cursor.target=0}
 dirty=true;
}
pause.onclick=()=>{stopped=!stopped;state()};
reduce.onchange=e=>{stopped=e.matches;state()};
addEventListener('pointermove',e=>{if(stopped)return;cursor.x=e.clientX;cursor.y=e.clientY;cursor.target=mobile.matches?+(e.clientY<h*.52):+(e.clientX>w*.48)},{passive:true});
for(let e of ['pointerleave','pointercancel','pointerup','blur'])addEventListener(e,()=>cursor.target=0);
addEventListener('scroll',()=>dirty=true,{passive:true});addEventListener('resize',resize);
document.fonts.ready.then(resize);resize();state();requestAnimationFrame(loop);
})();
