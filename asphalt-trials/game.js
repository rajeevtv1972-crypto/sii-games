(() => {
'use strict';
const P=globalThis.AsphaltPhysics,{W,H,ROAD,SHOULDER,STEP,pts,gates,angle,clamp}=P;
const $=id=>document.getElementById(id),track=$('track'),ctx=track.getContext('2d'),mini=$('minimap').getContext('2d');
const controls=$('controls'),overlay=$('overlay'),pause=$('pause'),primary=$('primary'),restart=$('restart');
if(window.parent!==window)$('games-link').hidden=true;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let car=P.create(),state='menu',inputKeys=new Set(),touches=new Map(),acc=0,last=0,prev={...car},lastHud=0,lastGate=car.gate,lastLap=car.lap;
let tireMarks=[],particles=[],lastMark=0,markPoint=null,camX=car.x,camY=car.y;
const BEST_KEY='sii_asphalt_trials_best_v1';let best=Infinity;
try{const n=Number(localStorage.getItem(BEST_KEY));if(n>0&&Number.isFinite(n))best=n;}catch{}
const fmt=t=>{const cs=Math.floor(t*100+1e-7);return String(Math.floor(cs/6000)).padStart(2,'0')+':'+String(Math.floor(cs/100)%60).padStart(2,'0')+'.'+String(cs%100).padStart(2,'0');};
const medal=t=>t<=42?'GOLD':t<=50?'SILVER':t<=65?'BRONZE':'FINISHER';
const keyActions={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'throttle',KeyW:'throttle',ArrowDown:'brake',KeyS:'brake',Space:'handbrake'};
const actionButtons=[...controls.querySelectorAll('[data-action]')];
function resetInputs(){inputKeys.clear();touches.clear();actionButtons.forEach(b=>b.classList.remove('active'));}
function readInput(){
 const active=new Set([...inputKeys].map(k=>keyActions[k]).filter(Boolean));for(const a of touches.values())active.add(a);
 let steer=Number(active.has('right'))-Number(active.has('left')),throttle=Number(active.has('throttle')),brake=Number(active.has('brake')),handbrake=active.has('handbrake');
 let pad=null;try{pad=[...navigator.getGamepads()].find(p=>p&&p.connected);}catch{}
 if(pad){let x=pad.axes[0]||0;if(Math.abs(x)>.15&&steer===0)steer=Math.sign(x)*(Math.abs(x)-.15)/.85;throttle=Math.max(throttle,pad.buttons[7]?.value||0,Number(!!pad.buttons[0]?.pressed));brake=Math.max(brake,pad.buttons[6]?.value||0,Number(!!pad.buttons[1]?.pressed));handbrake=handbrake||!!pad.buttons[2]?.pressed;}
 for(const b of actionButtons)b.classList.toggle('active',active.has(b.dataset.action));
 return {steer,throttle,brake,handbrake};
}
function updateHud(){
 $('elapsed').textContent=fmt(car.time);$('lap').textContent=car.lap+' / '+P.LAP_COUNT;
 $('checkpoint').textContent=(car.done?8:(car.gate===0?7:car.gate-1))+' / 8';$('speed').textContent=Math.round(car.speed*.9);
 $('best').textContent=Number.isFinite(best)?fmt(best):'—';$('surface').textContent=car.surface;
 $('warning').hidden=!car.wrongWay||state!=='play';
}
function show(next){
 state=next;resetInputs();acc=0;last=0;controls.inert=next!=='play';track.inert=next!=='play';pause.disabled=next!=='play';overlay.hidden=next==='play';
 if(next==='play'){track.focus({preventScroll:true});return;}
 $('warning').hidden=true;const intro=next==='menu',finished=next==='finish';
 $('eyebrow').textContent=intro?'CIRCUIT 01 · DRY ASPHALT':finished?'OFFICIAL RESULT · 2 LAPS':'RACE SUSPENDED';
 $('menu-title').textContent=intro?'Time trial.':finished?medal(car.time)+' · '+fmt(car.time):'Race paused.';
 $('menu-copy').textContent=intro?'Two laps. Eight checkpoints per lap. Keep it clean, brake before bends and chase your personal best.':finished?'Lap 1: '+fmt(car.laps[0])+'  ·  Lap 2: '+fmt(car.laps[1])+'  ·  Best: '+fmt(best):'Elapsed '+fmt(car.time)+'. Continue from the same position or start a new attempt.';
 primary.innerHTML=(intro?'Start race':finished?'Race again':'Resume race')+' <span aria-hidden="true">↗</span>';
 restart.hidden=next!=='paused';$('medals').hidden=next==='paused';$('controls-hint').hidden=next==='finish';
 primary.focus({preventScroll:true});
}
function start(){car=P.create();prev={...car};lastGate=car.gate;lastLap=car.lap;tireMarks=[];particles=[];markPoint=null;lastMark=0;camX=car.x;camY=car.y;updateHud();show('play');}
function finish(){if(car.time<best){best=car.time;try{localStorage.setItem(BEST_KEY,String(best));}catch{}}updateHud();show('finish');}
primary.addEventListener('click',()=>state==='paused'?show('play'):start());restart.addEventListener('click',start);pause.addEventListener('click',()=>state==='play'&&show('paused'));
document.addEventListener('keydown',e=>{
 if(!e.repeat&&(e.code==='KeyP'||e.code==='Escape')){
  if(state==='play'){e.preventDefault();show('paused');}else if(state==='paused'){e.preventDefault();show('play');}return;
 }
 if(state==='play'&&keyActions[e.code]){e.preventDefault();inputKeys.add(e.code);}
 if(state!=='play'&&e.code==='Tab'){const items=[primary,...(restart.hidden?[]:[restart])],i=items.indexOf(document.activeElement);e.preventDefault();items[(i+(e.shiftKey?items.length-1:1))%items.length].focus();}
});
document.addEventListener('keyup',e=>{if(keyActions[e.code]&&state==='play')e.preventDefault();inputKeys.delete(e.code);});
for(const b of actionButtons){
 b.addEventListener('pointerdown',e=>{if(state!=='play')return;e.preventDefault();try{b.setPointerCapture(e.pointerId);}catch{}touches.set(e.pointerId,b.dataset.action);b.classList.add('active');});
 for(const evt of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(evt,e=>{touches.delete(e.pointerId);b.classList.toggle('active',[...touches.values()].includes(b.dataset.action));});
 b.addEventListener('contextmenu',e=>e.preventDefault());
}
window.addEventListener('blur',()=>{resetInputs();if(state==='play')show('paused');});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='play')show('paused');});
track.addEventListener('pointerdown',()=>{if(state==='play')track.focus({preventScroll:true});});
// Original procedural scene: static raster cache, no runtime downloads or external imagery.
let seed=4167;function rand(){seed=(Math.imul(seed,1664525)+1013904223)|0;return(seed>>>0)/4294967296;}
let background=document.createElement('canvas');background.width=W;background.height=H;
let b=background.getContext('2d');
function routePath(c){c.beginPath();c.moveTo(...pts[0]);for(let i=1;i<pts.length;i++)c.lineTo(...pts[i]);c.closePath();}
function stroke(c,width,color){routePath(c);c.lineJoin='round';c.lineCap='round';c.strokeStyle=color;c.lineWidth=width;c.stroke();}
function round(c,x,y,w,h,r){c.beginPath();c.roundRect(x,y,w,h,r);}
function fillRound(c,x,y,w,h,r,color){round(c,x,y,w,h,r);c.fillStyle=color;c.fill();}
function rect(c,x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h);}
function circle(c,x,y,r,color){c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill();}
function line(c,x,y,xx,yy,w,color){c.beginPath();c.moveTo(x,y);c.lineTo(xx,yy);c.lineWidth=w;c.strokeStyle=color;c.stroke();}
function scenery(){
 let grass=b.createLinearGradient(0,0,W,H);grass.addColorStop(0,'#35483b');grass.addColorStop(.48,'#53604a');grass.addColorStop(1,'#273a30');rect(b,0,0,W,H,grass);
 for(let i=0;i<18000;i++){let x=rand()*W,y=rand()*H,s=.8+rand()*3.2;rect(b,x,y,s,.7+rand()*1.2,rand()<.5?'#a3a98918':'#17271f28');}
 // Low concrete and striping around the course.
 stroke(b,2*SHOULDER+7,'#17251fc4');stroke(b,2*SHOULDER+3,'#b4b8aa');
 stroke(b,2*SHOULDER-2,'#404943');stroke(b,2*SHOULDER-6,'#918473');
 stroke(b,2*(ROAD+7),'#b8b4a5');stroke(b,2*(ROAD+2),'#5b5d5b');stroke(b,2*ROAD,'#32383c');
 // Directional subtle asphalt grain, clipped to course.
 b.save();routePath(b);b.lineWidth=2*ROAD-5;b.strokeStyle='#33393c';b.stroke();
 for(let i=0;i<10000;i++){let p=P.at(rand()*P.length),off=(rand()-.5)*(ROAD*2-7),x=p.x-Math.sin(p.a)*off,y=p.y+Math.cos(p.a)*off;rect(b,x,y,rand()*2.2+1,.6,rand()<.5?'#90979916':'#10151824');}
 b.restore();
 // Kerbs and sealed verge. Rail locations match physics shoulder; posts show the limit.
 for(let s=0;s<P.length;s+=12){let p=P.at(s);for(const side of [-1,1]){let ux=-Math.sin(p.a)*side,uy=Math.cos(p.a)*side;
   b.save();b.translate(p.x+ux*(ROAD+2),p.y+uy*(ROAD+2));b.rotate(p.a);rect(b,-6,-3,12,6,Math.floor(s/12)%2?'#c9c2aa':'#80534a');b.restore();
   if(Math.floor(s/12)%4===0)circle(b,p.x+ux*(SHOULDER-3),p.y+uy*(SHOULDER-3),3,'#272f2b');
 }}
 // Naturally clustered procedural conifer crowns with soft directional shadows.
 for(let i=0;i<155;i++){let x=rand()*W,y=rand()*H,r=9+rand()*24;
   if(P.nearest(x,y).d<SHOULDER+r+5)continue;
   circle(b,x+6,y+8,r*1.1,'#14241f69');circle(b,x,y,r,'#243e2e');
   for(let j=0;j<6;j++){let a=rand()*6.283,rad=rand()*r*.45;circle(b,x+Math.cos(a)*rad,y+Math.sin(a)*rad,r*(.4+rand()*.35),['#2e4836','#384e38','#465941','#4b6547'][Math.floor(rand()*4)]);}
   circle(b,x-r*.2,y-r*.25,r*.28,'#64735466');
 }
 // Pit and distant grandstand, visual only, outside the rail.
 for(let i=0;i<4;i++){let x=410+i*42,y=15;rect(b,x+4,y+4,35,34,'#14241f99');rect(b,x,y,35,32,'#7a807b');rect(b,x+2,y+2,31,8,'#b0b3a4');for(let j=0;j<4;j++)rect(b,x+4,y+14+j*4,27,1,'#4b534f');}
 // Authentic start line with checker squares.
 let g=gates[0];b.save();b.translate(g.x,g.y);b.rotate(g.a);for(let row=0;row<16;row++)for(let col=0;col<2;col++)rect(b,-7+7*col,-56+7*row,7,7,(row+col)%2?'#263039':'#e9e9df');b.restore();
 for(let i=0;i<7;i++){let p=P.at(P.length*(i+.45)/7);b.save();b.translate(p.x,p.y);b.rotate(p.a);b.beginPath();b.moveTo(12,0);b.lineTo(-6,7);b.lineTo(-3,0);b.lineTo(-6,-7);b.closePath();b.fillStyle='#d4d4ca48';b.fill();b.restore();}
}
scenery();
function resize(){
 const r=track.getBoundingClientRect(),d=Math.min(2,window.devicePixelRatio||1),w=Math.max(1,Math.round(r.width*d)),h=Math.max(1,Math.round(r.height*d));
 if(track.width!==w||track.height!==h){track.width=w;track.height=h;}
}
if(typeof ResizeObserver==='function')new ResizeObserver(resize).observe(track);else window.addEventListener('resize',resize);
resize();
function carArt(c,x,y,a){
 c.save();c.translate(x,y);c.rotate(a);
 fillRound(c,-19,-12,43,25,7,'#0b120fbb');
 for(const tx of [-13,12])for(const ty of [-10,8])fillRound(c,tx-4,ty-3,9,6,2,'#111518');
 const metal=c.createLinearGradient(0,-10,0,10);metal.addColorStop(0,'#ecb66d');metal.addColorStop(.36,'#cb783a');metal.addColorStop(.62,'#a95027');metal.addColorStop(1,'#ecab57');
 fillRound(c,-21,-10,42,20,5,metal);
 fillRound(c,-9,-8.5,22,17,4,'#292e30');
 fillRound(c,-4,-6.8,11,13.6,2,'#5d6a6b');
 // Glass back and windshield, roof, doors, bonnet vents.
 c.fillStyle='#a6b9b5';c.beginPath();c.moveTo(8,-7.3);c.lineTo(13,-6);c.lineTo(13,6);c.lineTo(8,7.3);c.closePath();c.fill();
 c.fillStyle='#83918f';c.beginPath();c.moveTo(-9,-5.5);c.lineTo(-5,-7);c.lineTo(-5,7);c.lineTo(-9,5.5);c.closePath();c.fill();
 rect(c,-20,-8,2.2,5,'#ff6252');rect(c,-20,3,2.2,5,'#ff6252');
 rect(c,17,-8,2.9,5,'#fff8df');rect(c,17,3,2.9,5,'#fff8df');
 rect(c,15,-3,4,6,'#704122');rect(c,-17,-7,3,14,'#c38b48');rect(c,-22,-9,2.5,18,'#323b3c');
 line(c,4,-8.5,4,8.5,.65,'#d0b28a66');line(c,14,-8,14,8,.7,'#513a26');
 c.restore();
}
function gateArt(c,index){
 if(car.done)return;const p=gates[index];c.save();c.translate(p.x,p.y);c.rotate(p.a);
 rect(c,-8,-ROAD,16,ROAD*2,'#e8ad4d30');c.setLineDash([7,6]);line(c,0,-ROAD,0,ROAD,3,'#ffcb72');c.setLineDash([]);
 for(const side of [-1,1]){circle(c,0,side*(ROAD+6),7,'#202724');circle(c,0,side*(ROAD+6),4,'#e9ae51');}c.restore();
}
function drawMini(){
 mini.setTransform(1,0,0,1,0,0);mini.clearRect(0,0,136,98);mini.save();mini.translate(3,3);mini.scale(130/W,92/H);
 stroke(mini,2*ROAD,'#78887b');stroke(mini,2*ROAD-18,'#303a38');let g=gates[car.gate];circle(mini,g.x,g.y,27,'#ffd084');circle(mini,car.x,car.y,25,'#f0f5eb');mini.restore();
}
function draw(alpha,dt){
 let d=track.width/Math.max(1,track.getBoundingClientRect().width),cw=track.width/d,ch=track.height/d;
 ctx.setTransform(d,0,0,d,0,0);rect(ctx,0,0,cw,ch,'#26392e');
 // Desktop circuit overview, phone follow camera with interpolation and limited look-ahead.
 let full=Math.min(cw/W,ch/H),zoom=state==='menu'?full:Math.max(full,Math.min(1.25,cw<650?cw/430:cw/920));
 if(cw>=850&&ch>=580)zoom=full;
 let x=prev.x+(car.x-prev.x)*alpha,y=prev.y+(car.y-prev.y)*alpha,a=prev.a+angle(car.a-prev.a)*alpha;
 const look=state==='play'&&!reduced.matches?Math.min(car.speed*.24,50):0;
 const targetX=x+Math.cos(a)*look,targetY=y+Math.sin(a)*look;
 if(state==='menu'){camX=W/2;camY=H/2;}else {let q=1-Math.exp(-Math.max(dt,1/120)*9);camX+=(targetX-camX)*q;camY+=(targetY-camY)*q;}
 let cx=zoom*W<=cw?W/2:clamp(camX,cw/zoom/2,W-cw/zoom/2),cy=zoom*H<=ch?H/2:clamp(camY,ch/zoom/2,H-ch/zoom/2);
 const shake=reduced.matches?0:car.impact*car.impact*2.6;
 ctx.save();ctx.translate(cw/2+Math.sin(car.time*65)*shake,ch/2+Math.cos(car.time*83)*shake);ctx.scale(zoom,zoom);ctx.translate(-cx,-cy);
 ctx.drawImage(background,0,0);
 for(const m of tireMarks){ctx.globalAlpha=Math.max(0,.4-(car.time-m.t)*.004);line(ctx,m.x,m.y,m.xx,m.yy,2.3,'#101514');}
 ctx.globalAlpha=1;gateArt(ctx,car.gate);
 for(const p of particles){ctx.globalAlpha=clamp(p.life,0,1)*.34;circle(ctx,p.x,p.y,p.r,'#bfb39a');}
 ctx.globalAlpha=1;carArt(ctx,x,y,a);ctx.restore();
 drawMini();
}
function stepFx(dt,input){
 if(car.time-lastMark>.043){
  if(car.speed>50&&(Math.abs(car.slip)>25||input.handbrake)&&car.surface==='ASPHALT'){
    const x=car.x-Math.cos(car.a)*13,y=car.y-Math.sin(car.a)*13,nx=-Math.sin(car.a),ny=Math.cos(car.a);
    let here=[[-8,8].map(s=>x+s*nx),[-8,8].map(s=>y+s*ny)];
    if(markPoint)for(let i=0;i<2;i++)tireMarks.push({x:markPoint[0][i],y:markPoint[1][i],xx:here[0][i],yy:here[1][i],t:car.time});markPoint=here;
  }else markPoint=null;
  if(!reduced.matches&&car.surface==='GRAVEL'&&car.speed>25){particles.push({x:car.x-Math.cos(car.a)*15,y:car.y-Math.sin(car.a)*15,vx:-car.vx*.12+(rand()-.5)*8,vy:-car.vy*.12+(rand()-.5)*8,r:3+rand()*4,life:.8});}
  lastMark=car.time;
 }
 if(tireMarks.length>420)tireMarks.splice(0,tireMarks.length-420);
 for(const p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.r+=dt*7;p.life-=dt;}particles=particles.filter(p=>p.life>0);
}
function frame(t){
 const dt=last?Math.min(.1,(t-last)/1000):0;last=t;
 if(state==='play'){
   acc+=dt;const input=readInput();
   for(let steps=0;acc>=STEP&&steps<12;steps++){
    prev={...car};P.update(car,input);stepFx(STEP,input);acc-=STEP;
    if(car.gate!==lastGate||car.lap!==lastLap){lastGate=car.gate;lastLap=car.lap;updateHud();}
    if(car.done){finish();break;}
   }
   if(t-lastHud>=75){updateHud();lastHud=t;}
 }
 draw(state==='play'?clamp(acc/STEP,0,1):1,dt);requestAnimationFrame(frame);
}
updateHud();primary.disabled=false;show('menu');requestAnimationFrame(frame);
})();