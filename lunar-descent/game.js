/* Lunar Descent — original procedural Canvas artwork & flight interface. */
(() => {
'use strict';
const P=window.LunarPhysics;
const $=id=>document.getElementById(id);
const canvas=$('flight'), ctx=canvas.getContext('2d'), stage=$('stage'), overlay=$('overlay');
const missionSelect=$('mission-select'), primary=$('primary'), secondary=$('secondary'), controls=[...document.querySelectorAll('[data-act]')];
const keys=new Set(), touches=new Map(), reduce=matchMedia('(prefers-reduced-motion: reduce)');
const bindings={left:['ArrowLeft','KeyA'],right:['ArrowRight','KeyD'],thrust:['ArrowUp','Space','KeyW']};
let mode='menu', missionId=0, mission=P.MISSIONS[missionId], ship=P.newState(mission), prev={...ship};
let art=null, earthArt=null, gradeCache=null, cw=1,ch=1,dpr=1,camX=230,camScale=0,accumulator=0,last=performance.now(),lastHud=0,impact=0,frameTime=0,sceneDirty=true;
const colors=['#777b80','#85858b','#9b9ca3'];
const lightRigs=[
 {sun:.52,grade:'#405b7b',warm:'#ddcba3'},
 {sun:.68,grade:'#3f4d69',warm:'#e3caa2'},
 {sun:.75,grade:'#3b577b',warm:'#c9dbdf'}
];
const randFactory=seed=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
const random=randFactory(584119);
const stars=Array.from({length:165},()=>[random(),random(),.15+random()*.6,.25+random()*.65]);
if(window.top!==window.self)$('games-link').hidden=true;
function polygon(g,pts,fill,stroke,width=.5) {
  g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();
  if(fill){g.fillStyle=fill;g.fill()} if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke()}
}
function line(g,x,y,x2,y2,color,width=.6){g.beginPath();g.moveTo(x,y);g.lineTo(x2,y2);g.strokeStyle=color;g.lineWidth=width;g.stroke()}
const Y=y=>P.H-y;
function rebuildArt(){
 const rng=randFactory(28046+missionId*10993);
 const layer=document.createElement('canvas'); layer.width=P.W*3;layer.height=P.H*3;
 const g=layer.getContext('2d');g.scale(3,3);
 // An original, layered lunar vista: far terrain, regolith, angular boulders and impact craters.
 for(let k=0;k<3;k++){
   const fill=g.createLinearGradient(0,110,0,P.H);fill.addColorStop(0,['#2b3139','#3d444b','#555960'][k]);fill.addColorStop(1,['#191e24','#272b32','#404349'][k]);
   const points=[[0,P.H]];let base=65+k*6;
   for(let x=0;x<=P.W;x+=12){const v=base+18*Math.sin(x*.017+k*1.7)+10*Math.sin(x*.054+k)+rng()*13;points.push([x,Y(v)])}
   points.push([P.W,P.H]);polygon(g,points,fill);
   // Angular ridges get slope lighting without turning the distant skyline into colliders.
   for(let i=1;i<points.length-2;i++){
     const [x0,y0]=points[i],[x1,y1]=points[i+1],dx=x1-x0,dy=y1-y0;
     if(!dx)continue;
     const incidence=Math.max(0,Math.min(1,.5-dy/dx*.32));
     polygon(g,[[x0,y0],[x1,y1],[x1-3,y1+24+k*8],[x0+3,y0+32+k*7]],
       incidence>.48?'rgba(193,205,216,'+(incidence*.06)+')':'rgba(11,17,30,'+((1-incidence)*.105)+')');
   }
 }
 const ground=[[0,P.H],...mission.terrain.map(([x,y])=>[x,Y(y)]),[P.W,P.H]];
 const gravel=g.createLinearGradient(0,125,0,P.H);gravel.addColorStop(0,colors[missionId]);gravel.addColorStop(.6,'#72757c');gravel.addColorStop(1,'#363e48');
 polygon(g,ground,gravel);g.save();
 polygon(g,ground,null);g.clip();
 // Directional relief for the faceted regolith: slope-dependent response, broad soft
 // deposits, compact mineral highlights, and rough aggregate (cached at mission load).
 for(let i=1;i<mission.terrain.length;i++){
  const [x0,y0]=mission.terrain[i-1],[x1,y1]=mission.terrain[i];
  const slope=(y1-y0)/(x1-x0),incidence=Math.max(0,Math.min(1,.48+slope*.62));
  const f=g.createLinearGradient(x0,Y(y0),x0,Y(y0)+42);
  f.addColorStop(0,incidence>.48?'rgba(221,219,205,'+(incidence*.28)+')':'rgba(25,37,58,'+((1-incidence)*.34)+')');
  f.addColorStop(1,'#00000000');
  polygon(g,[[x0,Y(y0)],[x1,Y(y1)],[x1,P.H],[x0,P.H]],f);
 }
 for(let i=0;i<145;i++){
  const x=rng()*P.W,top=Y(P.heightAt(mission,x)),y=top+rng()*(P.H-top),r=2+rng()*13;
  const f=g.createRadialGradient(x-r*.2,y-r*.2,0,x,y,r);
  f.addColorStop(0,i%2?'#c5c5b535':'#18243348');f.addColorStop(1,'#00000000');
  g.fillStyle=f;g.fillRect(x-r,y-r,r*2,r*2);
 }
 for(let i=0;i<70;i++){
  const x=rng()*P.W,y=Y(P.heightAt(mission,x))+(rng()*.75+.03)*Math.max(6,P.heightAt(mission,x));
  const w=4+rng()*25,h=2+rng()*8;
  polygon(g,[[x-w*.6,y],[x-w*.3,y-h],[x+w*.2,y-h*(.4+rng()*.5)],[x+w*.6,y+h],[x+w*.25,y+h*.7]],rng()<.5?'#d2d6dc12':'#090d1450');
 }
 for(let i=0;i<48;i++){
   const x=rng()*P.W, y=Y(P.heightAt(mission,x))+6+rng()*Math.max(1,P.heightAt(mission,x)-5);
   const r=1+rng()*8, ratio=.23+rng()*.14;
   g.save();g.translate(x,y);g.scale(1,ratio);
   const crater=g.createRadialGradient(-r*.2,-r*.15,r*.05,0,0,r);crater.addColorStop(0,'#383b40');crater.addColorStop(.68,'#34373b');crater.addColorStop(.88,'#777a7b');crater.addColorStop(1,'#bcb9b23b');
   g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.fillStyle=crater;g.fill();
   g.lineWidth=.8;g.beginPath();g.arc(0,0,r*.94,-Math.PI*.1,Math.PI*.91);g.strokeStyle='#b4b6b35e';g.stroke();
   g.restore();
 }
 for(let i=0;i<3200;i++){
   const x=rng()*P.W, top=Y(P.heightAt(mission,x)), y=top+rng()*(P.H-top);
   const v=rng(),w=.18+rng()*.6,h=.13+rng()*.34;
   g.fillStyle='#19233048';g.fillRect(x+.25,y+.25,w,h);
   g.fillStyle=v>.55?'#ebeadb66':'#8d989f29';g.fillRect(x,y,w*.85,h*.8);
 }
 g.restore();
 g.beginPath();mission.terrain.forEach(([x,y],i)=>i?g.lineTo(x,Y(y)):g.moveTo(x,Y(y)));g.strokeStyle='#b6b7ba';g.lineWidth=.42;g.stroke();
 // Flush, structurally reinforced landing strip; amber approach marker.
 const [l,r,h]=mission.pad, yy=Y(h);
 g.fillStyle='#33383b';g.fillRect(l,yy,r-l,2.4);g.fillStyle='#d6cba5';g.fillRect(l,yy-.38,r-l,.45);
 for(let x=l+4;x<r-4;x+=6)g.fillRect(x,yy+.65,3,.65);
 for(const x of [l,r]) {
  g.fillStyle='#1d2327';g.fillRect(x-.55,yy-4,1.1,4.0);g.fillStyle='#f6d58c';g.fillRect(x-.95,yy-4.3,1.9,1);
 }
 art=layer;gradeCache=null;sceneDirty=true;
}
function fit(){
 const rect=stage.getBoundingClientRect();
 cw=Math.max(1,canvas.clientWidth||rect.width);ch=Math.max(1,canvas.clientHeight||rect.height);
 dpr=Math.min(devicePixelRatio||1,2);
 const w=Math.round(cw*dpr),h=Math.round(ch*dpr);
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;camScale=0;gradeCache=null;sceneDirty=true;}
}
function scaleView(dt){
 const narrow=cw/ch<1.05;
 const overview=!narrow&&ch>=380;
 const baseScale=Math.min(cw/(narrow?205:overview?P.W:290),Math.max(.5,(ch-8)/(narrow?180:overview?240:160)));
 const alt=Math.max(0,P.clearance(ship,mission));
 // Ease toward a closer landing view only when near the surface, but keep both
 // the pilot and target framed. No zoom or delayed motion in reduced-motion mode.
 const zoom=mode==='playing'&&!reduce.matches?1+.16*(1-P.clamp(alt/44,0,1)):1;
 const separation=Math.abs(ship.x-(mission.pad[0]+mission.pad[1])/2)+58;
 const desiredScale=Math.min(baseScale*zoom,cw/Math.min(P.W,separation),(ch-9)/Math.max(110,ship.y+28));
 if(!camScale||reduce.matches||mode==='menu')camScale=desiredScale;
 else camScale+=(desiredScale-camScale)*(1-Math.exp(-Math.max(0,dt)*4.2));
 const scale=Math.min(camScale,cw/Math.min(P.W,separation),(ch-9)/Math.max(110,ship.y+28));
 const visible=cw/scale;
 const target=(mission.pad[0]+mission.pad[1])/2;
 const lead=mode==='playing'&&!reduce.matches?P.clamp(ship.vx*.75,-15,15):0;
 const desired=visible>=P.W?P.W/2:P.clamp(ship.x*.58+target*.42+lead,visible/2,P.W-visible/2);
 camX=reduce.matches?desired:camX+(desired-camX)*(1-Math.exp(-Math.max(dt,0)*7.5));
 if(visible>=P.W)camX=P.W/2;else {
  camX=P.clamp(camX,visible/2,P.W-visible/2);
  // Prevent an extreme fast drift from leaving the landing view during smoothing.
  camX=P.clamp(camX,ship.x-visible*.40,ship.x+visible*.40);
  camX=P.clamp(camX,visible/2,P.W-visible/2);
 }
 return {scale,ox:cw/2-camX*scale,base:ch-5};
}
function planet(g,x,y,r){
 const ball=g.createRadialGradient(x-r*.35,y-r*.38,r*.04,x,y,r);
 ball.addColorStop(0,'#b6d8e6');ball.addColorStop(.36,'#4b7c9b');ball.addColorStop(.72,'#22475c');ball.addColorStop(1,'#0b1520');
 g.save();g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.clip();g.fillStyle=ball;g.fillRect(x-r,y-r,r*2,r*2);
 const rng=randFactory(922);for(let i=0;i<22;i++){
 const u=x+(rng()-.5)*r*1.8,v=y+(rng()-.5)*r*1.7;
 g.beginPath();g.ellipse(u,v,r*(.08+rng()*.22),r*(.02+rng()*.08),rng()*2,0,Math.PI*2);g.fillStyle=i%3===0?'#9cb5a574':'#e2edf462';g.fill();
 }
 const shade=g.createLinearGradient(x-r,y,x+r,y);shade.addColorStop(.24,'#0000');shade.addColorStop(1,'#010509da');g.fillStyle=shade;g.fillRect(x-r,y-r,r*2,r*2);g.restore();
 g.beginPath();g.arc(x,y,r,Math.PI*.9,Math.PI*1.85);g.strokeStyle='#b0ced67d';g.lineWidth=.7;g.stroke();
}
function lander(g,power,phase,attitude){
 // Lander profile: dull aluminium hull, faceted gold insulation, braced wide legs.
 if(power>0){
  const L=(10+power*18)*(1+(reduce.matches?0:.085*Math.sin(phase*42)));
  const glow=g.createRadialGradient(0,8,1,0,17,24);
  glow.addColorStop(0,'#ffdda67f');glow.addColorStop(.34,'#f2a66b43');glow.addColorStop(1,'#7997bb00');
  g.save();g.globalCompositeOperation='screen';g.scale(.58,1);g.fillStyle=glow;g.fillRect(-24,-7,48,49);g.restore();
  const plume=g.createLinearGradient(0,7,0,7+L);plume.addColorStop(0,'#fefbe7');plume.addColorStop(.22,'#f8d3a6b0');plume.addColorStop(.6,'#8bb8e138');plume.addColorStop(1,'#8bb8e100');
  polygon(g,[[-2.6,7],[2.6,7],[3.2+power*1.6,12],[1.7,L+7],[-1.5,L+7],[-3.5,12]],plume);
 }
 for(const side of [-1,1]){
  line(g,side*5,2,side*9,9,'#20262b',1.8);
  line(g,side*5,1.8,side*9,9,'#bac2c7',.95);
  line(g,side*6,5,side*8.7,9,'#a0a6a9',.55);
  line(g,side*5,5,side*9,8.8,'#40474b',.5);
  g.fillStyle='#b7b9b4';g.fillRect(side*9-2,9.1,4,.9);
 }
 polygon(g,[[-7,-1],[-5,-6],[5,-6],[7,-1],[6,4],[-6,4]],'#252b30','#12181b',.8);
 // Rotating hull highlights and foil response to fixed sunlight.
 const lx=-Math.cos(attitude)-Math.sin(attitude)*.65,ly=Math.sin(attitude)-Math.cos(attitude)*.65;
 const gold=g.createLinearGradient(lx*7,ly*7,-lx*7,-ly*7);
 gold.addColorStop(0,'#ffedb4');gold.addColorStop(.23,'#a58742');gold.addColorStop(.42,'#f2dca1');gold.addColorStop(.63,'#c0a05d');gold.addColorStop(1,'#594723');
 polygon(g,[[-7,-1],[-6,-2],[6,-2],[7,-1],[6.3,4],[-6.3,4]],gold,'#151b20',.5);
 for(let x=-5;x<=5;x+=2.5){line(g,x,-1.6,x+.5,3.7,'#ecd3a56e',.28);line(g,x+.5,-1.6,x,3.7,'#3f311fa0',.22)}
 const steel=g.createLinearGradient(lx*9,ly*9-4,-lx*9,-ly*9-4);
 steel.addColorStop(0,'#f9f8eb');steel.addColorStop(.24,'#a5b3bd');steel.addColorStop(.39,'#e1e9e9');steel.addColorStop(.66,'#78858e');steel.addColorStop(1,'#2a3745');
 polygon(g,[[-4,-8],[-6,-5],[-5,-.5],[5,-.5],[6,-5],[4,-8]],steel,'#141c21',.7);
 polygon(g,[[-3.8,-6.2],[-.6,-6.2],[-.9,-3.1],[-4.4,-3.1]],'#142d3a','#c0ccd0',.35);
 polygon(g,[[.6,-6.2],[3.8,-6.2],[4.4,-3.1],[.9,-3.1]],'#152b39','#bdc5c9',.35);
 line(g,-4.8,-5.5,-4.0,-7.1,'#eaf0f1',.5);line(g,0,-7.7,0,-1,'#c1c4c6',.3);
 g.fillStyle='#20262b';g.fillRect(-2.2,4,4.4,3.1);polygon(g,[[-2.0,5],[2,5],[3,7.15],[-3,7.15]],'#747c7f','#161b1f',.4);
 for(let i=-1.5;i<=1.5;i+=1)line(g,i,5.2,i*1.4,7,'#b2b5b2',.2);
 line(g,-3.4,-8,-5,-12,'#c0c5c7',.6);line(g,-5,-12,-7.2,-12.7,'#dbe1e3',.45);
 g.fillStyle='#d4d9d5';g.fillRect(3,-1.5,2.7,1.2);
 g.fillStyle='#ffede0';g.fillRect(-6.5,-.5,.9,.7);g.fillStyle='#f4d19c';g.fillRect(5.7,-.5,.9,.7);
 if(power>.01){const reflection=g.createLinearGradient(0,1,0,7);reflection.addColorStop(0,'#ffc88c00');reflection.addColorStop(1,'#ffc88c85');polygon(g,[[-6.3,1],[6.3,1],[5.9,4],[-5.9,4]],reflection);}
}
function staticEarth(){
 if(earthArt)return earthArt;
 earthArt=document.createElement('canvas');earthArt.width=earthArt.height=128;
 const g=earthArt.getContext('2d');
 planet(g,64,64,46);
 return earthArt;
}
function grade(g){
 if(!gradeCache){
  const rig=lightRigs[missionId],split=g.createLinearGradient(0,0,cw,ch);
  split.addColorStop(0,rig.grade+'24');split.addColorStop(.55,'#00000000');split.addColorStop(1,rig.warm+'15');
  const vignette=g.createRadialGradient(cw*.50,ch*.47,Math.min(cw,ch)*.30,cw*.50,ch*.47,Math.hypot(cw,ch)*.56);
  vignette.addColorStop(0,'#00000000');vignette.addColorStop(1,'#060b183f');
  gradeCache={split,vignette};
 }
 g.fillStyle=gradeCache.split;g.fillRect(0,0,cw,ch);
 g.fillStyle=gradeCache.vignette;g.fillRect(0,0,cw,ch);
}
function render(alpha,now,dt){
 ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,cw,ch);
 const sky=ctx.createLinearGradient(0,0,0,ch);sky.addColorStop(0,'#070b10');sky.addColorStop(.72,'#101820');sky.addColorStop(1,'#252b30');
 ctx.fillStyle=sky;ctx.fillRect(0,0,cw,ch);
 for(const [x,y,r,o] of stars){ctx.globalAlpha=o;ctx.fillStyle='#ced9e3';ctx.fillRect(x*cw,y*ch*.75,r,r)}ctx.globalAlpha=1;
 const v=scaleView(dt),s=v.scale;let ox=v.ox,base=v.base;
 if(!reduce.matches&&impact>0){ox+=Math.sin(now*41)*impact*impact*5;base+=Math.sin(now*34)*impact*impact*3}
 const sx=x=>ox+x*s, sy=y=>base-y*s;
 const er=Math.max(12,s*13)*128/46;ctx.drawImage(staticEarth(),cw*.17-er/2,Math.max(26,sy(208))-er/2,er,er);
 if(art){ctx.drawImage(art,ox,base-P.H*s,P.W*s,P.H*s);ctx.fillStyle='#363e48';ctx.fillRect(ox,base,P.W*s,ch-base)}
 const [l,r,ph]=mission.pad,mid=(l+r)/2;
 // Mark the target with technical symbology, not a giant cartoon arrow.
 const markerY=sy(ph+5);
 ctx.strokeStyle='#e7c7839c';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(sx(l),markerY-7);ctx.lineTo(sx(l),markerY);ctx.lineTo(sx(l)+8,markerY);ctx.moveTo(sx(r)-8,markerY);ctx.lineTo(sx(r),markerY);ctx.lineTo(sx(r),markerY-7);ctx.stroke();
 ctx.textAlign='center';ctx.font='600 '+Math.max(9,Math.min(13,s*5))+'px ui-monospace, monospace';ctx.fillStyle='#f3d8a0';ctx.fillText('LZ / '+String(missionId+1).padStart(2,'0'),sx(mid),markerY-7);
 const t=mode==='playing'?alpha:1;
 const x=prev.x+(ship.x-prev.x)*t,y=prev.y+(ship.y-prev.y)*t,a=prev.a+(ship.a-prev.a)*t;
 const alt=P.clearance(ship,mission);
 // Contact-shadow and exhaust driven dust; decorative only, no force is applied.
 const px=sx(x),ground=sy(P.heightAt(mission,x));
 // Project soft, directional shadows and engine light onto the actual terrain silhouette.
 // This is a view-only effect: flight contacts remain the physics engine's own.
 ctx.save();
 ctx.beginPath();ctx.moveTo(sx(0),ch);for(const [tx,ty] of mission.terrain)ctx.lineTo(sx(tx),sy(ty));ctx.lineTo(sx(P.W),ch);ctx.closePath();ctx.clip();
 const rig=lightRigs[missionId],shadowX=P.clamp(x+Math.max(0,alt)*rig.sun,0,P.W);
 const shadowY=sy(P.heightAt(mission,shadowX));
 if(alt<115){
   const radius=Math.max(5,s*(10+alt*.10)),dark=Math.max(.04,.46-alt*.0038);
   ctx.save();ctx.translate(sx(shadowX),shadowY+2);ctx.scale(1,.25);
   const shadow=ctx.createRadialGradient(0,0,radius*.16,0,0,radius);
   shadow.addColorStop(0,'rgba(8,16,25,'+dark+')');shadow.addColorStop(1,'#101c2b00');
   ctx.fillStyle=shadow;ctx.fillRect(-radius,-radius,radius*2,radius*2);ctx.restore();
 }
 if(ship.power>0&&alt<70){
   const angleLimit=P.clamp(a,-.65,.65),spotX=P.clamp(x-Math.sin(angleLimit)*Math.max(0,alt),0,P.W),spotY=sy(P.heightAt(mission,spotX));
   const radius=Math.max(12,s*(15+alt*.27)),intensity=P.clamp((1-alt/70)*ship.power,0,1);
   ctx.globalCompositeOperation='screen';
   const glow=ctx.createRadialGradient(sx(spotX),spotY,1,sx(spotX),spotY,radius);
   glow.addColorStop(0,'rgba(255,205,132,'+(.56*intensity)+')');glow.addColorStop(.36,'rgba(255,174,95,'+(.23*intensity)+')');glow.addColorStop(1,'#e99c6800');
   ctx.fillStyle=glow;ctx.fillRect(sx(spotX)-radius,spotY-radius,radius*2,radius*2);
   ctx.globalCompositeOperation='source-over';
 }
 ctx.restore();
 if(ship.power>0&&alt<24&&!reduce.matches) {
   ctx.globalAlpha=Math.max(.02,(24-alt)/24)*.32*ship.power;
   const rng=randFactory(1822);
   for(let i=0;i<28;i++) {
     const q=(rng()+now*.35)%1;const dir=i%2?1:-1;
     const dx=(6+q*29)*dir*s,dy=rng()*3*s;
     ctx.fillStyle='#d3cbb5';ctx.fillRect(px+dx,ground-dy-q*2.5,s*(.5+q*.4),s*.42);
   }
   ctx.globalAlpha=1;
 }
 // A dotted vector displays actual horizontal drift and descent direction.
 if(mode==='playing'&&Math.hypot(ship.vx,ship.vy)>1.5) {
  ctx.setLineDash([4,4]);ctx.strokeStyle='#a8c6d594';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(px,sy(y));ctx.lineTo(sx(x+ship.vx*1.3),sy(y+ship.vy*1.3));ctx.stroke();ctx.setLineDash([]);
 }
 ctx.save();ctx.translate(px,sy(y));ctx.scale(s,s);ctx.rotate(a);lander(ctx,ship.power,now,a);ctx.restore();
 if(impact>0&&!reduce.matches){
  ctx.globalAlpha=Math.min(.8,impact);const rng=randFactory(5454);
  for(let i=0;i<24;i++){const dx=(rng()-.5)*55*s*(1-impact),dy=(7+rng()*14)*s*(1-impact);ctx.fillStyle=i%4===0?'#e0b76d':'#b8b2a6';ctx.fillRect(px+dx,sy(y)-dy,s*.7,s*.5)}ctx.globalAlpha=1;
 }
 grade(ctx);
}
function setText(id,str){const el=$(id);if(el.textContent!==str)el.textContent=str;}
function gauge(id,val,ok){const el=$(id);setText(id,val);el.classList.toggle('safe',ok);el.classList.toggle('warning',!ok);}
const signed=n=>(n<-.05?'−':n>.05?'+':'')+Math.abs(n).toFixed(1);
function updateHUD(){
 const fuel=Math.max(0,ship.fuel/mission.fuel),alt=Math.max(0,P.clearance(ship,mission));
 setText('fuel',Math.ceil(ship.fuel)+' kg');$('fuel-bar').style.width=(fuel*100).toFixed(2)+'%';$('fuel-bar').classList.toggle('low',fuel<.2);
 setText('alt',Math.ceil(alt)+' m');
 gauge('vertical',signed(ship.vy)+' m/s',ship.vy>=-P.LIMITS.vertical&&ship.vy<=.5);
 gauge('drift',signed(ship.vx)+' m/s',Math.abs(ship.vx)<=P.LIMITS.horizontal);
 gauge('angle',Math.round(ship.a/P.DEG)+'°',Math.abs(ship.a)<=P.LIMITS.tilt);
 setText('mission-tag',mission.tag.toUpperCase());
 const mins=Math.floor(ship.elapsed/60),secs=Math.floor(ship.elapsed%60);
 setText('clock','T+'+String(mins).padStart(2,'0')+':'+String(secs).padStart(2,'0'));
 const offset=(mission.pad[0]+mission.pad[1])/2-ship.x;
 setText('offset',Math.abs(offset)<2?'ON TARGET':Math.abs(Math.round(offset))+' m '+(offset>0?'→':'←'));
 let guidance='Landing zone · marked in amber';
 if(ship.result)guidance=ship.result.reason;
 else if(ship.fuel<=0)guidance='CAUTION · propellant exhausted';
 else if(alt<30&&ship.vy<-6)guidance='CAUTION · fire engine to brake';
 else if(alt<25&&Math.abs(ship.vx)>4)guidance='CAUTION · correct lateral drift';
 else if(alt<20&&Math.abs(ship.a)>P.LIMITS.tilt)guidance='CAUTION · level attitude';
 else if(alt<20&&P.feet(ship).every(([x])=>x>=mission.pad[0]+1&&x<=mission.pad[1]-1))guidance='Touchdown corridor · steady';
 setText('guidance',guidance);
}
function input(){
 const held=act=>bindings[act].some(code=>keys.has(code))||[...touches.values()].includes(act);
 let turn=(held('right')?1:0)-(held('left')?1:0),power=held('thrust')?1:0;
 try{
  const pad=[...(navigator.getGamepads?.()||[])].find(x=>x&&x.connected);
  if(pad){
   const ax=pad.axes[0]||0;
   if(!turn)turn=Math.abs(ax)>.18?Math.sign(ax)*(Math.abs(ax)-.18)/.82:0;
   power=Math.max(power,pad.buttons[0]?.value||0,pad.buttons[7]?.value||0);
  }
 }catch{}
 for(const c of controls){const on=c.dataset.act==='thrust'?power>.02:c.dataset.act==='left'?turn<-.02:turn>.02;c.classList.toggle('active',on);}
 return {turn,thrust:power};
}
function clearInput(){keys.clear();touches.clear();controls.forEach(b=>b.classList.remove('active'));}
function showDialog(kicker,title,detail,pLabel,sLabel,menu){
 setText('dialog-kicker',kicker);setText('dialog-title',title);setText('dialog-text',detail);
 primary.textContent=pLabel;secondary.hidden=!sLabel;if(sLabel)secondary.textContent=sLabel;
 missionSelect.hidden=!menu;$('mission-label').hidden=!menu;$('mission-note').hidden=!menu;$('checklist').hidden=!menu;
 sceneDirty=true;overlay.hidden=false;canvas.inert=true;$('pause').inert=true;$('restart').inert=true;
 controls.forEach(b=>b.inert=true);
 primary.focus({preventScroll:true});
}
function hideDialog(){
 sceneDirty=true;overlay.hidden=true;canvas.inert=false;$('pause').inert=false;$('restart').inert=false;controls.forEach(b=>b.inert=false);
 canvas.focus({preventScroll:true});
}
function loadMission(id){
 missionId=P.clamp(Number(id)||0,0,P.MISSIONS.length-1);
 mission=P.MISSIONS[missionId];ship=P.newState(mission);prev={...ship};accumulator=0;impact=0;camScale=0;sceneDirty=true;camX=(ship.x+(mission.pad[0]+mission.pad[1])/2)/2;
 missionSelect.value=String(id);setText('mission-note',mission.detail+'  •  '+mission.difficulty);rebuildArt();updateHUD();
}
function menu(){
 mode='menu';clearInput();loadMission(missionId);$('restart').disabled=true;$('pause').disabled=true;
 showDialog('FLIGHT SIMULATION','Prepare for descent.','Touch down gently on the designated landing pad. Hold the main engine to brake; tilt to correct drift. Release the tilt control to level the craft.','Begin descent',null,true);
}
function begin(){
 mode='playing';clearInput();loadMission(missionId);$('restart').disabled=false;$('pause').disabled=false;hideDialog();
}
function pause(){
 if(mode!=='playing')return;mode='paused';ship.power=0;accumulator=0;clearInput();
 showDialog('FLIGHT HOLD','Descent paused.','Physics and propellant consumption are suspended. Resume when you are ready.','Resume flight','Restart mission',false);updateHUD();
}
function resume(){
 if(mode!=='paused')return;mode='playing';accumulator=0;prev={...ship};clearInput();hideDialog();
}
function end(result){
 mode='result';clearInput();$('pause').disabled=true;
 if(result.ok){
   showDialog('MISSION COMPLETE','Touchdown confirmed.',Math.ceil(ship.fuel)+' kg propellant remaining · '+ship.elapsed.toFixed(1)+' s flight time. '+(missionId===P.MISSIONS.length-1?'All landing sites are available to replay.':'Proceed to the next landing site.'),missionId===P.MISSIONS.length-1?'Fly again':'Next mission','Choose mission',false);
 }else{
   impact=1;showDialog('FLIGHT TERMINATED','Hard landing.',result.reason+'. Keep descent speed below 6 m/s, lateral drift within 4 m/s and attitude within ±12° at touchdown.','Retry mission','Choose mission',false);
 }
 updateHUD();
}
function tick(now){
 const delta=Math.min(.1,Math.max(0,(now-last)/1000));last=now;frameTime+=delta;
 if(mode==='playing'){
   accumulator+=delta;const actions=input();
   let n=0;
   while(accumulator+1e-9>=P.DT&&n<12&&mode==='playing'){
     prev={...ship};const result=P.step(ship,mission,actions);accumulator=Math.max(0,accumulator-P.DT);n++;
     if(result){prev={...ship};end(result);}
   }
   if(n>=12)accumulator=Math.min(accumulator,P.DT);
   if(now-lastHud>80){updateHUD();lastHud=now;}
 }
 const wasImpact=impact>0;impact=Math.max(0,impact-delta*1.8);
 if(mode==='playing'||sceneDirty||wasImpact){
   render(P.clamp(accumulator/P.DT,0,1),frameTime,delta);sceneDirty=false;
 }
 requestAnimationFrame(tick);
}
missionSelect.addEventListener('change',()=>{if(mode==='menu')loadMission(Number(missionSelect.value));});
primary.addEventListener('click',()=>{
 if(mode==='menu'){missionId=Number(missionSelect.value);begin()}
 else if(mode==='paused')resume();
 else if(mode==='result'){if(ship.result.ok&&missionId<P.MISSIONS.length-1)missionId++;begin();}
});
secondary.addEventListener('click',()=>{if(mode==='paused')begin();else menu();});
$('pause').addEventListener('click',pause);$('restart').addEventListener('click',()=>{if(mode!=='menu')begin()});
const actionCodes=new Set(Object.values(bindings).flat());
window.addEventListener('keydown',e=>{
 if(e.code==='Tab'&&!overlay.hidden){
  const nodes=[...overlay.querySelectorAll('button:not([hidden]), select:not([hidden])')].filter(el=>!el.disabled);
  if(!nodes.length)return;
  const idx=nodes.indexOf(document.activeElement);
  if(e.shiftKey&&idx<=0){e.preventDefault();nodes[nodes.length-1].focus();}
  else if(!e.shiftKey&&(idx<0||idx===nodes.length-1)){e.preventDefault();nodes[0].focus();}
  return;
 }
 if((e.code==='Escape'||e.code==='KeyP')&&!e.repeat){
  if(mode==='playing'){e.preventDefault();pause();}else if(mode==='paused'){e.preventDefault();resume();}
  return;
 }
 if(mode==='playing'&&actionCodes.has(e.code)){e.preventDefault();keys.add(e.code)}
 if(mode==='playing'&&e.code==='KeyR'&&!e.repeat){e.preventDefault();begin()}
});
window.addEventListener('keyup',e=>{if(actionCodes.has(e.code)){keys.delete(e.code);if(mode==='playing')e.preventDefault()}});
controls.forEach(btn=>{
 btn.addEventListener('pointerdown',e=>{
   if(mode!=='playing'||(e.pointerType==='mouse'&&e.button!==0))return;
   e.preventDefault();touches.set(e.pointerId,btn.dataset.act);
   try{btn.setPointerCapture(e.pointerId)}catch{}
 });
 for(const event of ['pointerup','pointercancel','lostpointercapture'])btn.addEventListener(event,e=>touches.delete(e.pointerId));
 btn.addEventListener('contextmenu',e=>e.preventDefault());
});
window.addEventListener('blur',()=>{if(mode==='playing')pause();else clearInput()});
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(mode==='playing')pause();else clearInput()}});
new ResizeObserver(fit).observe(stage);window.addEventListener('resize',fit);
fit();primary.disabled=false;menu();requestAnimationFrame(tick);
})();
