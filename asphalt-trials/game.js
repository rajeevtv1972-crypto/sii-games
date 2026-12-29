(() => {
'use strict';
const A=globalThis.AsphaltPhysics,{W,H,STEP,angle,clamp}=A;
let P=A.circuit(),{ROAD,SHOULDER,pts,gates}=P;
const $=id=>document.getElementById(id),track=$('track'),ctx=track.getContext('2d'),mini=$('minimap').getContext('2d');
const controls=$('controls'),overlay=$('overlay'),pause=$('pause'),primary=$('primary'),restart=$('restart');
if(window.parent!==window)$('games-link').hidden=true;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let car=P.create(),state='menu',inputKeys=new Set(),touches=new Map(),acc=0,last=0,prev={...car},lastHud=0,lastGate=car.gate,lastLap=car.lap;
let sceneDirty=true,visualPedal={throttle:0,brake:0},camZoom=0,gradeCache=null;
let tireMarks=[],particles=[],lastMark=0,markPoint=null,camX=car.x,camY=car.y;
const BEST_KEY='sii_asphalt_trials_best_v1';let best=Infinity;
function bestKey(){return BEST_KEY+(P.map.id==='forest'?'':'_'+P.map.id)+(P.LAP_COUNT===A.DEFAULT_LAPS?'':'_laps_'+P.LAP_COUNT);}
function readBest(){best=Infinity;try{const n=Number(localStorage.getItem(bestKey()));if(n>0&&Number.isFinite(n))best=n;}catch{}}
readBest();
const fmt=t=>{const cs=Math.floor(t*100+1e-7);return String(Math.floor(cs/6000)).padStart(2,'0')+':'+String(Math.floor(cs/100)%60).padStart(2,'0')+'.'+String(cs%100).padStart(2,'0');};
const medalTargets=()=>P.map.medals.map(t=>Math.round(t*P.LAP_COUNT/A.DEFAULT_LAPS));
const medal=t=>{const [gold,silver,bronze]=medalTargets();return t<=gold?'GOLD':t<=silver?'SILVER':t<=bronze?'BRONZE':'FINISHER';};
const lapLabel=()=>P.LAP_COUNT+' '+(P.LAP_COUNT===1?'lap':'laps');
const keyActions={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'throttle',KeyW:'throttle',ArrowDown:'brake',KeyS:'brake',Space:'handbrake'};
const actionButtons=[...controls.querySelectorAll('[data-action]')];
function resetInputs(){inputKeys.clear();touches.clear();visualPedal={throttle:0,brake:0};actionButtons.forEach(b=>b.classList.remove('active'));}
const pedal=value=>Number(value)>=A.PEDAL_THRESHOLD?Number(value):0;
function readInput(){
 const active=new Set([...inputKeys].map(k=>keyActions[k]).filter(Boolean));for(const a of touches.values())active.add(a);
 let steer=Number(active.has('right'))-Number(active.has('left')),throttle=Number(active.has('throttle')),brake=Number(active.has('brake')),handbrake=active.has('handbrake');
 let pad=null;try{pad=[...navigator.getGamepads()].find(p=>p&&p.connected);}catch{}
 if(pad){let x=pad.axes[0]||0;if(Math.abs(x)>.15&&steer===0)steer=Math.sign(x)*(Math.abs(x)-.15)/.85;throttle=Math.max(throttle,pedal(pad.buttons[7]?.value),Number(!!pad.buttons[0]?.pressed));brake=Math.max(brake,pedal(pad.buttons[6]?.value),Number(!!pad.buttons[1]?.pressed));handbrake=handbrake||!!pad.buttons[2]?.pressed;}
 for(const b of actionButtons)b.classList.toggle('active',active.has(b.dataset.action));
 return {steer,throttle,brake,handbrake};
}
function updateHud(){
 $('elapsed').textContent=fmt(car.time);$('lap').textContent=car.lap+' / '+P.LAP_COUNT;
 $('checkpoint').textContent=(car.done?8:(car.gate===0?7:car.gate-1))+' / 8';$('speed').textContent=Math.round(car.speed*.9);
 $('best').textContent=Number.isFinite(best)?fmt(best):'—';$('surface').textContent=car.surface;
 $('warning').hidden=!car.wrongWay||state!=='play';
 $('ready-banner').hidden=state!=='play'||car.started;
 $('elapsed').classList.toggle('armed',state==='play'&&!car.started);
}
function show(next,focus=true){
 state=next;overlay.dataset.state=next;sceneDirty=true;resetInputs();acc=0;last=0;controls.inert=next!=='play';track.inert=next!=='play';pause.disabled=next!=='play';overlay.hidden=next==='play';
 updateHud();
 if(next==='play'){track.focus({preventScroll:true});return;}
 $('warning').hidden=true;const intro=next==='menu',finished=next==='finish';
 $('eyebrow').textContent=intro?P.map.name.toUpperCase()+' · DRY ASPHALT':finished?'OFFICIAL RESULT · '+lapLabel().toUpperCase():'RACE SUSPENDED';
 $('menu-title').textContent=intro?'Time trial.':finished?medal(car.time)+' · '+fmt(car.time):'Race paused.';
 $('menu-copy').textContent=intro?lapLabel()+'. Eight checkpoints per lap. Gas or brake starts the clock.':finished?'Personal best: '+fmt(best)+' · Fastest lap: '+fmt(Math.min(...car.laps)):(car.started?'Elapsed '+fmt(car.time)+'. Continue from the same position or start a new attempt.':'Timer is still armed. Press gas or brake after resuming.');
 primary.innerHTML=(intro?'Start race':finished?'Race again':'Resume race')+' <span aria-hidden="true">↗</span>';
 restart.hidden=next!=='paused';$('choose-map').hidden=intro;$('circuit-options').hidden=!intro;$('medals').hidden=!intro;$('controls-hint').hidden=next==='finish';$('race-results').hidden=!finished;
 if(finished){const list=$('lap-splits');list.replaceChildren(...car.laps.map((t,i)=>{const li=document.createElement('li'),label=document.createElement('span'),time=document.createElement('strong');label.textContent='Lap '+(i+1);time.textContent=fmt(t);li.append(label,time);return li}));}
 if(focus)primary.focus({preventScroll:true});
}
function resetRace(){car=P.create();prev={...car};lastGate=car.gate;lastLap=car.lap;tireMarks=[];particles=[];markPoint=null;lastMark=0;camX=car.x;camY=car.y;camZoom=0;updateHud();}
function start(){resetRace();show('play');}
function trigger(action){
 if(state!=='play'||car.started||!['throttle','brake'].includes(action))return;
 // Latch the first physical press even when released before the next animation frame.
 if(P.begin(car,{[action]:1})){acc=0;last=performance.now();updateHud();}
}
let sceneReady=false;
function selectCircuit(id,laps=P.LAP_COUNT){
 const changed=id!==P.map.id;
 P=A.circuit(id,laps);({ROAD,SHOULDER,pts,gates}=P);readBest();
 $('map-select').value=P.map.id;$('lap-select').value=String(P.LAP_COUNT);$('circuit-label').textContent='SII MOTORSPORT / 0'+(A.MAPS.findIndex(m=>m.id===P.map.id)+1);
 $('circuit-details').textContent=P.map.subtitle+'  •  '+lapLabel()+' best: '+(Number.isFinite(best)?fmt(best):'—');
 [...$('medals').querySelectorAll('span')].forEach((el,i)=>el.textContent='≤ '+medalTargets()[i]+' s');
 if(changed||!sceneReady){scenery();sceneReady=true;}resetRace();
}
$('map-select').addEventListener('change',()=>{if(state==='menu'){selectCircuit($('map-select').value);show('menu',false);}});
$('lap-select').addEventListener('change',()=>{if(state==='menu'){selectCircuit(P.map.id,Number($('lap-select').value));show('menu',false);}});
$('choose-map').addEventListener('click',()=>{selectCircuit(P.map.id);show('menu');});
function finish(){if(car.time<best){best=car.time;try{localStorage.setItem(bestKey(),String(best));}catch{}}updateHud();show('finish');}
primary.addEventListener('click',()=>state==='paused'?show('play'):start());restart.addEventListener('click',start);pause.addEventListener('click',()=>state==='play'&&show('paused'));
document.addEventListener('keydown',e=>{
 if(!e.repeat&&(e.code==='KeyP'||e.code==='Escape')){
  if(state==='play'){e.preventDefault();show('paused');}else if(state==='paused'){e.preventDefault();show('play');}return;
 }
 if(state==='play'&&keyActions[e.code]){e.preventDefault();inputKeys.add(e.code);trigger(keyActions[e.code]);}
 if(state!=='play'&&e.code==='Tab'){const items=[...($('circuit-options').hidden?[]:[$('map-select'),$('lap-select')]),primary,...(restart.hidden?[]:[restart]),...($('choose-map').hidden?[]:[$('choose-map')])],i=items.indexOf(document.activeElement);e.preventDefault();items[(i+(e.shiftKey?items.length-1:1))%items.length].focus();}
});
document.addEventListener('keyup',e=>{if(keyActions[e.code]&&state==='play')e.preventDefault();inputKeys.delete(e.code);});
for(const b of actionButtons){
 b.addEventListener('pointerdown',e=>{if(state!=='play')return;e.preventDefault();try{b.setPointerCapture(e.pointerId);}catch{}touches.set(e.pointerId,b.dataset.action);b.classList.add('active');trigger(b.dataset.action);});
 for(const evt of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(evt,e=>{touches.delete(e.pointerId);b.classList.toggle('active',[...touches.values()].includes(b.dataset.action));});
 b.addEventListener('contextmenu',e=>e.preventDefault());
}
window.addEventListener('blur',()=>{resetInputs();if(state==='play')show('paused');});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='play')show('paused');});
track.addEventListener('pointerdown',()=>{if(state==='play')track.focus({preventScroll:true});});
// Original procedural scene: static raster cache, no runtime downloads or external imagery.
let seed=4167;function rand(){seed=(Math.imul(seed,1664525)+1013904223)|0;return(seed>>>0)/4294967296;}
let background=document.createElement('canvas');background.width=W*1.5;background.height=H*1.5;
let b=background.getContext('2d');b.scale(1.5,1.5);
function routePath(c){c.beginPath();c.moveTo(...pts[0]);for(let i=1;i<pts.length;i++)c.lineTo(...pts[i]);c.closePath();}
function stroke(c,width,color){routePath(c);c.lineJoin='round';c.lineCap='round';c.strokeStyle=color;c.lineWidth=width;c.stroke();}
function round(c,x,y,w,h,r){c.beginPath();c.roundRect(x,y,w,h,r);}
function fillRound(c,x,y,w,h,r,color){round(c,x,y,w,h,r);c.fillStyle=color;c.fill();}
function rect(c,x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h);}
function circle(c,x,y,r,color){c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill();}
function line(c,x,y,xx,yy,w,color){c.beginPath();c.moveTo(x,y);c.lineTo(xx,yy);c.lineWidth=w;c.strokeStyle=color;c.stroke();}
const palettes={
 forest:{ground:['#364738','#5c694e','#2a3b31'],patch:['#7c8c5b','#283e30','#707649','#a0a16b'],dirt:'#81735b',rail:'#a4a9a1',shadow:'#152720',dust:'#bbb7a0'},
 desert:{ground:['#7a5945','#ad815a','#71503b'],patch:['#c89968','#684835','#926344','#e1b47a'],dirt:'#a88763',rail:'#c9baa2',shadow:'#432b21',dust:'#d9b78a'},
 coast:{ground:['#61736b','#87938b','#536861'],patch:['#839a91','#3e605e','#9da99d','#a9a28c'],dirt:'#9b9481',rail:'#d3d7cc',shadow:'#263d3a',dust:'#c4c8b9'}
};
function poly(c,x,y,rx,ry,n,phase,color,rough=.18){
 c.beginPath();for(let i=0;i<n;i++){const a=phase+i*Math.PI*2/n,v=1+rough*(rand()-.5)*2,xx=x+Math.cos(a)*rx*v,yy=y+Math.sin(a)*ry*v;if(i)c.lineTo(xx,yy);else c.moveTo(xx,yy);}c.closePath();c.fillStyle=color;c.fill();
}
function texture(c,w,h,opacity,mode='source-over'){
 // Fine texture tile; generated once per scene, no large per-frame pixel operations.
 const noise=document.createElement('canvas');noise.width=noise.height=192;
 const nc=noise.getContext('2d'),data=nc.createImageData(192,192);
 for(let i=0;i<data.data.length;i+=4){const shade=rand()<.5?8:240;data.data[i]=shade;data.data[i+1]=shade;data.data[i+2]=shade;data.data[i+3]=Math.round(rand()*opacity);}
 nc.putImageData(data,0,0);c.save();c.globalCompositeOperation=mode;c.fillStyle=c.createPattern(noise,'repeat');c.fillRect(0,0,w,h);c.restore();
}
function foliage(x,y,r){
 b.save();b.translate(x,y);
 // Soft cast shadow with overlaid dense needles and sunlit irregular crown edges.
 const shadow=b.createRadialGradient(r*.30,r*.38,r*.18,r*.30,r*.38,r*1.45);shadow.addColorStop(0,'#111f16b5');shadow.addColorStop(1,'#18291c00');circle(b,r*.30,r*.38,r*1.45,shadow);
 poly(b,0,0,r,r*.94,18,.12,'#263f2b',.16);
 for(let i=0;i<12;i++){const a=rand()*6.283,d=rand()*r*.5,size=r*(.27+rand()*.35);poly(b,Math.cos(a)*d,Math.sin(a)*d,size,size*.84,12,a,['#314f32','#395636','#466641','#516d43'][Math.floor(rand()*4)],.26);}
 for(let i=0;i<64;i++){let a=rand()*6.283,d=Math.sqrt(rand())*r*.83;rect(b,Math.cos(a)*d,Math.sin(a)*d,.8+rand()*1.2,1,rand()<.6?'#a3b27b44':'#14251b48');}
 poly(b,-r*.18,-r*.27,r*.31,r*.24,14,.4,'#82936166',.22);
 b.restore();
}
function outcrop(x,y,r){
 b.save();b.translate(x,y);poly(b,r*.26,r*.35,r*1.08,r*.73,11,.1,'#49302997',.19);
 poly(b,0,0,r,r*.72,12,.15,'#624636',.19);poly(b,-r*.06,-r*.14,r*.92,r*.62,12,.04,'#a78360',.16);
 poly(b,-r*.15,-r*.22,r*.69,r*.43,12,.12,'#ba9770',.18);
 for(let i=0;i<6;i++){const yy=-r*.36+i*r*.14;line(b,-r*.55+rand()*r*.22,yy,r*.48+rand()*r*.17,yy-r*.10,1.4,'#6b4b37a6');}
 poly(b,-r*.26,-r*.31,r*.32,r*.16,8,.1,'#dcba88aa',.16);b.restore();
}
function container(x,y,w,h,color){
 rect(b,x+4,y+6,w,h,'#18292877');rect(b,x,y,w,h,'#202f32');rect(b,x+1,y+1,w-2,h-2,color);
 for(let u=x+4;u<x+w-3;u+=4)line(b,u,y+2,u,y+h-2,1,'#15272a50');line(b,x+2,y+2,x+w-2,y+2,1,'#e6e8cf88');
 rect(b,x+w-4,y+3,2,h-6,'#222f3290');
}
function structure(x,y,w,h,coast=false){
 rect(b,x+6,y+9,w,h,'#101c1b66');rect(b,x,y,w,h,'#49514c');rect(b,x+2,y+2,w-4,h-4,coast?'#bec3b8':'#a2a49a');
 rect(b,x+4,y+3,w-8,h*.31,'#d0d1c4');
 for(let j=0;j<Math.floor(h/6);j++)line(b,x+3,y+6+j*6,x+w-3,y+6+j*6,1,'#5c6258aa');
 rect(b,x+w*.17,y+h*.37,w*.29,h*.27,'#6e797a');rect(b,x+w*.18,y+h*.39,w*.26,1.5,'#d7e1deaa');
}
// Roughness-inspired micro relief and broad directional daylight are raster-cached.
const lightRig={
 forest:{sun:[-.65,-.76],highlight:'#f9dc9826',shade:'#173f4240',grade:['#f3d6a2','#285766']},
 desert:{sun:[-.83,-.55],highlight:'#ffd98c38',shade:'#59363545',grade:['#ffd39c','#61495d']},
 coast:{sun:[-.47,-.88],highlight:'#eef2cb26',shade:'#1d4a6240',grade:['#e9d4aa','#246079']}
};
function scenery(){
 gradeCache=null;
 seed=P.map.seed;const palette=palettes[P.map.terrain],terrain=P.map.terrain;
 b.setTransform(1.5,0,0,1.5,0,0);b.globalAlpha=1;
 let ground=b.createLinearGradient(0,0,W,H);ground.addColorStop(0,palette.ground[0]);ground.addColorStop(.48,palette.ground[1]);ground.addColorStop(1,palette.ground[2]);rect(b,0,0,W,H,ground);
 // Broad layered terrain colour variation and ground grain.
 for(let i=0;i<220;i++){let x=rand()*W,y=rand()*H,r=15+rand()*85,gradient=b.createRadialGradient(x,y,1,x,y,r);gradient.addColorStop(0,palette.patch[i%4]+'70');gradient.addColorStop(1,palette.patch[i%4]+'00');circle(b,x,y,r,gradient);}
 texture(b,W,H,35);
 for(let i=0;i<13000;i++){let x=rand()*W,y=rand()*H,s=.6+rand()*2.8;rect(b,x,y,s,.5+rand()*1.7,rand()<.5?'#e1e0b41a':'#17271f28');}
 if(terrain==='coast'){
   // Distinct arrival basin along the lower edge, kept outside the racing corridor.
   const coastY=746,water=b.createLinearGradient(0,coastY,0,H+90);water.addColorStop(0,'#315a62');water.addColorStop(1,'#20404f');
   rect(b,0,coastY,W,H-coastY,water);
   for(let i=0;i<120;i++){const x=rand()*W,y=coastY+rand()*(H-coastY);line(b,x,y,x+3+rand()*24,y,1,'#a8d3cb40');}
   rect(b,0,coastY-5,W,7,'#b1b1a0');rect(b,0,coastY-2,W,2,'#434c47');
   // An inset marina basin gives the harbor its own landmark, seen from the full circuit and phones.
   const bx=310,by=256,bw=407,bh=160,basin=b.createLinearGradient(bx,by,bx+bw,by+bh);basin.addColorStop(0,'#557c80');basin.addColorStop(.45,'#2b5660');basin.addColorStop(1,'#1c3a49');
   fillRound(b,bx-9,by-9,bw+18,bh+18,8,'#455b57');fillRound(b,bx-5,by-5,bw+10,bh+10,5,'#c5c6b0');fillRound(b,bx,by,bw,bh,3,basin);
   for(let i=0;i<360;i++){const x=bx+2+rand()*(bw-12),y=by+2+rand()*(bh-4);line(b,x,y,x+3+rand()*9,y,1,'#8dc5c745');}
   for(let i=0;i<4;i++){const dx=bx+44+i*85;rect(b,dx+2,by,10,bh*.62,'#101e2888');rect(b,dx,by,8,bh*.62,'#b2b19e');for(let j=5;j<bh*.6;j+=7)line(b,dx,by+j,dx+8,by+j,1,'#536466aa');}
   for(let i=0;i<4;i++){const x=bx+57+i*85,y=by+55+(i%2)*25;
     // Original small moored service vessels and deck fittings.
     fillRound(b,x+3,y+3,11,37,4,'#0e2a388c');fillRound(b,x,y,11,37,5,'#d9d9c8');fillRound(b,x+2,y+8,7,15,2,'#567779');
     rect(b,x+2,y+9,7,2,'#d3e4df');rect(b,x+2,y+26,7,1.5,'#88664b');line(b,x,y+2,x-13,y-3,1,'#d5d7bd99');
   }
   for(let i=0;i<28;i++)rect(b,i*43,coastY-10,5,7,'#566867');
 }
 // Road embankment and recessed granular shoulder.
 stroke(b,2*SHOULDER+15,palette.shadow+'78');stroke(b,2*SHOULDER+7,palette.shadow+'c4');
 stroke(b,2*SHOULDER+3,palette.rail);stroke(b,2*SHOULDER-1,'#414946');
 stroke(b,2*SHOULDER-6,palette.dirt);stroke(b,2*(ROAD+6),'#a19c8b');stroke(b,2*(ROAD+1),'#6a6c66');stroke(b,2*ROAD,'#33383b');
 // Finer asphalt grain follows the spline; central racing grooves, patch joints and road edges.
 const sun=lightRig[terrain].sun;
 for(let i=0;i<16000;i++){
  let p=P.at(rand()*P.length),off=(rand()-.5)*(ROAD*2-8),x=p.x-Math.sin(p.a)*off,y=p.y+Math.cos(p.a)*off;
  const size=.5+rand()*1.5;
  rect(b,x-sun[0]*.5,y-sun[1]*.5,size,.6,'#11182049');
  rect(b,x+sun[0]*.45,y+sun[1]*.45,size*.78,.48,'#b9bfbb35');
 }
 // Pitted aggregate, weathered repair strips and low-gloss binder.
 for(let i=0;i<360;i++){
  const p=P.at(rand()*P.length),off=(rand()-.5)*(ROAD*2-16),x=p.x-Math.sin(p.a)*off,y=p.y+Math.cos(p.a)*off,w=3+rand()*12;
  b.save();b.translate(x,y);b.rotate(p.a);rect(b,-w/2,-.5,w,1.1,'#171e2550');rect(b,-w/2,-1.1,w,.55,'#adb2a71e');b.restore();
 }
 for(let i=0;i<4200;i++){let p=P.at(rand()*P.length),side=rand()<.5?-1:1,off=(ROAD+7+rand()*(SHOULDER-ROAD-13))*side,x=p.x-Math.sin(p.a)*off,y=p.y+Math.cos(p.a)*off;if(P.nearest(x,y).d>ROAD+6)rect(b,x,y,.6+rand()*2,.7,rand()<.5?'#d0c4a34a':'#3e362d75');}
 for(let s=0;s<P.length;s+=12){let p=P.at(s);for(const side of [-1,1]){let ux=-Math.sin(p.a)*side,uy=Math.cos(p.a)*side;
   const kx=p.x+ux*(ROAD+2),ky=p.y+uy*(ROAD+2);
   // Concave portions of the original technical circuit do not draw stray kerbs across adjacent asphalt.
   if(P.nearest(kx,ky).d>=ROAD-2){
    b.save();b.translate(kx,ky);b.rotate(p.a);rect(b,-6,-3,12,6,Math.floor(s/12)%2?'#d5cdb6':'#a14d3f');rect(b,-6,-3,12,1,'#e5d3b755');rect(b,-6,2,12,1,'#181d2050');b.restore();
   }
   let rx=p.x+ux*(SHOULDER-3),ry=p.y+uy*(SHOULDER-3);
   if(Math.floor(s/12)%4===0&&P.nearest(rx,ry).d>=SHOULDER-6){circle(b,rx+1.5,ry+2,3,'#232c2980');circle(b,rx,ry,2.4,'#404a46');circle(b,rx-.5,ry-.5,1,'#d0d2bc');}
   let off=side*ROAD*.49, gx=p.x-Math.sin(p.a)*off,gy=p.y+Math.cos(p.a)*off;
   let q=P.at(s+12),qx=q.x-Math.sin(q.a)*off,qy=q.y+Math.cos(q.a)*off;
   if(rand()<.78)line(b,gx,gy,qx,qy,1.4+(rand()*.7),'#141b2148');
 }}
 // Secondary scenery by circuit, all outside the guardrail.
 for(let i=0;i<190;i++){let x=rand()*W,y=rand()*H,r=9+rand()*24;
   if(P.nearest(x,y).d<SHOULDER+r+8)continue;
   if(terrain==='coast'&&x>275-r&&x<738+r&&y>235-r&&y<438+r)continue;
   if(terrain==='desert'&&x>365-r&&x<667+r&&y>245-r&&y<450+r)continue;
   if(terrain==='forest')foliage(x,y,r);
   else if(terrain==='desert'){if(i%3)outcrop(x,y,r*.89);else poly(b,x,y,r*.35,r*.25,11,.2,'#777451',.4);}
   else if(i%3===0&&y<706)foliage(x,y,r*.76);
 }
 if(terrain==='forest'){
   for(let i=0;i<4;i++){let x=410+i*42,y=15;if(P.nearest(x+17,y+17).d>SHOULDER+20)structure(x,y,35,32);}
 }else if(terrain==='desert'){
   for(let y=260;y<430;y+=32)for(let x=380;x<650;x+=56){if(P.nearest(x+25,y+10).d>SHOULDER+30&&rand()>.3)container(x,y,46,19,['#705344','#847569','#a88f67'][Math.floor(rand()*3)]);}
   for(let i=0;i<8;i++){let x=rand()*W,y=rand()*H;if(P.nearest(x,y).d>SHOULDER+54)outcrop(x,y,44);}
 }else{
   for(let y=442;y<553;y+=34)for(let x=270;x<680;x+=65){if(P.nearest(x+23,y+10).d>SHOULDER+32)container(x,y,53,22,['#9b604d','#45636b','#b8b3a4','#657c73'][Math.floor(rand()*4)]);}
   for(let i=0;i<5;i++){let x=274+i*78,y=38;if(P.nearest(x+20,y+13).d>SHOULDER+26)structure(x,y,64,27,true);}
 }
 // Checker grid, braking reference lines and map direction markers.
 let g=gates[0],sq=ROAD/8;b.save();b.translate(g.x,g.y);b.rotate(g.a);for(let row=0;row<16;row++)for(let col=0;col<2;col++)rect(b,-sq+sq*col,-ROAD+sq*row,sq,sq,(row+col)%2?'#30363a':'#ece9dd');b.restore();
 for(let i=0;i<9;i++){let p=P.at(P.length*(i+.39)/9);b.save();b.translate(p.x,p.y);b.rotate(p.a);b.beginPath();b.moveTo(13,0);b.lineTo(-7,8);b.lineTo(-4,0);b.lineTo(-7,-8);b.closePath();b.fillStyle='#e6e3d65a';b.fill();b.restore();}
 // Gentle top-left daylight and lower-right vignette.
 const rig=lightRig[terrain],light=b.createLinearGradient(0,0,W,H);
 light.addColorStop(0,rig.highlight);light.addColorStop(.50,'#00000000');light.addColorStop(1,rig.shade);rect(b,0,0,W,H,light);
}
function resize(){
 const r=track.getBoundingClientRect(),d=Math.min(2,window.devicePixelRatio||1),w=Math.max(1,Math.round(r.width*d)),h=Math.max(1,Math.round(r.height*d));
 if(track.width!==w||track.height!==h){track.width=w;track.height=h;sceneDirty=true;camZoom=0;gradeCache=null;}
}
if(typeof ResizeObserver==='function')new ResizeObserver(resize).observe(track);else window.addEventListener('resize',resize);
resize();
function carArt(c,x,y,a){
 const rig=lightRig[P.map.terrain],sun=rig.sun, sx=-sun[0],sy=-sun[1];
 // A moving, world-space cast/contact shadow: direction stays fixed as the car steers.
 c.save();c.translate(x+sx*8,y+sy*8);c.rotate(a);
 const shadow=c.createRadialGradient(0,0,5,0,0,34);shadow.addColorStop(0,'#080e15b8');shadow.addColorStop(.4,'#10191d86');shadow.addColorStop(1,'#10191d00');
 c.scale(1,.62);circle(c,0,0,34,shadow);c.restore();
 c.save();c.translate(x,y);c.rotate(a);
 // Headlight pool and brake reflections follow the real steering/pedal input.
 c.globalCompositeOperation='screen';
 const beam=c.createRadialGradient(19,0,3,39,0,50);beam.addColorStop(0,'#f9e4bd4a');beam.addColorStop(.6,'#f9d89b17');beam.addColorStop(1,'#ffdb9700');
 c.save();c.scale(1,.64);circle(c,39,0,50,beam);c.restore();
 if(visualPedal.brake>.04){
  const brake=c.createRadialGradient(-19,0,2,-24,0,30);brake.addColorStop(0,'#ff473f70');brake.addColorStop(1,'#ff433000');
  c.save();c.scale(1,.64);circle(c,-24,0,30,brake);c.restore();
 }
 c.globalCompositeOperation='source-over';
 fillRound(c,-19,-12,43,25,7,'#0b120f80');
 for(const tx of [-13,12])for(const ty of [-10,8]){fillRound(c,tx-4,ty-3,9,6,2,'#111518');for(let i=0;i<3;i++)line(c,tx-3+i*3,ty-2,tx-3+i*3,ty+2,.55,'#747a7755');}
 // Directional, multi-lobe paint/clearcoat reflection (Canvas approximation of PBR).
 const lx=sun[0]*Math.cos(a)+sun[1]*Math.sin(a),ly=-sun[0]*Math.sin(a)+sun[1]*Math.cos(a);
 const metal=c.createLinearGradient(lx*22,ly*22,-lx*22,-ly*22);
 metal.addColorStop(0,'#fff0b7');metal.addColorStop(.21,'#efb66d');metal.addColorStop(.38,'#d68743');metal.addColorStop(.6,'#9a482c');metal.addColorStop(.83,'#643a30');metal.addColorStop(1,'#b86d3d');
 fillRound(c,-21,-10,42,20,5,metal);
 round(c,-21,-10,42,20,5);c.lineWidth=.65;c.strokeStyle='#56372b';c.stroke();
 rect(c,-17,-9,30,1.2,'#fff2b6a0');rect(c,-17,8,30,1,'#502b2366');
 fillRound(c,-9,-8.5,22,17,4,'#292e30');
 fillRound(c,-4,-6.8,11,13.6,2,'#5d6a6b');
 // Glass back and windshield, roof, doors, bonnet vents.
 c.fillStyle='#a6b9b5';c.beginPath();c.moveTo(8,-7.3);c.lineTo(13,-6);c.lineTo(13,6);c.lineTo(8,7.3);c.closePath();c.fill();
 c.fillStyle='#83918f';c.beginPath();c.moveTo(-9,-5.5);c.lineTo(-5,-7);c.lineTo(-5,7);c.lineTo(-9,5.5);c.closePath();c.fill();
 rect(c,-20,-8,2.2,5,visualPedal.brake>.04?'#ffb19a':'#a93430');rect(c,-20,3,2.2,5,visualPedal.brake>.04?'#ffb19a':'#a93430');
 rect(c,17,-8,2.9,5,'#fff8df');rect(c,17,3,2.9,5,'#fff8df');
 rect(c,14,-1.6,6,3.2,'#e6d9ba');rect(c,15,-.55,5,1.1,'#4c362d');
 rect(c,15,-5.5,4,1.6,'#3c332b');rect(c,15,4,4,1.6,'#3c332b');
 c.fillStyle='#eee9d8';c.font='bold 5px system-ui';c.textAlign='center';c.fillText('27',1,2);rect(c,-17,-7,3,14,'#c38b48');rect(c,-22,-9,2.5,18,'#323b3c');
 line(c,4,-8.5,4,8.5,.65,'#d0b28a66');line(c,14,-8,14,8,.7,'#513a26');
 c.save();round(c,-21,-10,42,20,5);c.clip();
 const gloss=c.createLinearGradient(0,ly*12,0,-ly*12||1);gloss.addColorStop(0,'#fff8d23b');gloss.addColorStop(.35,'#fff4da0b');gloss.addColorStop(.52,'#fff6ca00');gloss.addColorStop(1,'#1d334a25');
 c.globalCompositeOperation='screen';rect(c,-21,-10,42,20,gloss);c.restore();
 c.restore();
}
function gateArt(c,index){
 if(car.done)return;const p=gates[index];c.save();c.translate(p.x,p.y);c.rotate(p.a);
 rect(c,-8,-ROAD,16,ROAD*2,'#e8ad4d30');c.setLineDash([7,6]);line(c,0,-ROAD,0,ROAD,3,'#ffcb72');c.setLineDash([]);
 for(const side of [-1,1]){
 const yy=side*(ROAD+6),glow=c.createRadialGradient(0,yy,1,0,yy,26);
 glow.addColorStop(0,'#ffc56875');glow.addColorStop(1,'#ffc56800');circle(c,0,yy,26,glow);
 circle(c,3,yy+4,8,'#1720218c');circle(c,0,yy,7,'#202724');circle(c,0,yy,4,'#e9ae51');circle(c,-.8,yy-1,1.7,'#fff1b2');
 }c.restore();
 c.save();c.translate(p.x-Math.sin(p.a)*(ROAD+16),p.y+Math.cos(p.a)*(ROAD+16));const label=index===0?'FINISH':'CP '+index;fillRound(c,-19,-7,38,14,3,'#10201bee');c.font='bold 8px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillStyle='#ffd081';c.fillText(label,0,0);c.restore();
}
function drawMini(){
 mini.setTransform(1,0,0,1,0,0);mini.clearRect(0,0,136,98);mini.save();mini.translate(3,3);mini.scale(130/W,92/H);
 stroke(mini,2*ROAD+10,'#748781');stroke(mini,2*ROAD-10,'#273332');
 for(let i=0;i<gates.length;i++){let g=gates[i],passed=i>0&&(car.gate===0||i<car.gate);circle(mini,g.x,g.y,i===car.gate?26:14,i===car.gate?'#ffd084':passed?'#abd1ad':'#8a9792');}
 mini.save();mini.translate(car.x,car.y);mini.rotate(car.a);mini.beginPath();mini.moveTo(30,0);mini.lineTo(-20,22);mini.lineTo(-15,0);mini.lineTo(-20,-22);mini.closePath();mini.fillStyle='#f4f4e7';mini.fill();mini.restore();mini.restore();
}
function grade(c,w,h){
 // Two low-cost post passes over the rendered scene only; HUD and minimap stay neutral.
 const rig=lightRig[P.map.terrain];
 if(!gradeCache||gradeCache.w!==w||gradeCache.h!==h){
  const split=c.createLinearGradient(w*.14,0,w*.9,h);
  split.addColorStop(0,rig.grade[0]+'22');split.addColorStop(.47,'#00000000');split.addColorStop(1,rig.grade[1]+'30');
  const vignette=c.createRadialGradient(w*.5,h*.49,Math.min(w,h)*.26,w*.5,h*.49,Math.hypot(w,h)*.53);
  vignette.addColorStop(0,'#00000000');vignette.addColorStop(.69,'#08142109');vignette.addColorStop(1,'#08141d53');
  gradeCache={w,h,split,vignette};
 }
 c.save();rect(c,0,0,w,h,gradeCache.split);rect(c,0,0,w,h,gradeCache.vignette);c.restore();
}
function draw(alpha,dt){
 let d=track.width/Math.max(1,track.getBoundingClientRect().width),cw=track.width/d,ch=track.height/d;
 ctx.setTransform(d,0,0,d,0,0);rect(ctx,0,0,cw,ch,palettes[P.map.terrain].ground[2]);
 // Desktop circuit overview, phone follow camera with interpolation and limited look-ahead.
 let full=Math.min(cw/W,ch/H),baseZoom=state==='menu'?full:Math.max(full,Math.min(1.6,cw<650?Math.max(cw/430,ch/560):cw/920));
 const overview=cw>=850&&ch>=580;
 if(overview)baseZoom=full;
 // Ease slightly out at high speed; never crop the desktop overview aggressively.
 const speedZoom=state==='play'&&!reduced.matches?(overview?1+.065*(1-clamp(car.speed/A.MAX_SPEED,0,1)):1+.105*(1-clamp(car.speed/A.MAX_SPEED,0,1))):1;
 const targetZoom=baseZoom*speedZoom;
 if(!camZoom||state==='menu'||reduced.matches)camZoom=targetZoom;
 else camZoom+=(targetZoom-camZoom)*(1-Math.exp(-Math.max(dt,1/120)*3.6));
 const zoom=Math.max(full,camZoom);
 let x=prev.x+(car.x-prev.x)*alpha,y=prev.y+(car.y-prev.y)*alpha,a=prev.a+angle(car.a-prev.a)*alpha;
 const look=state==='play'&&!reduced.matches?Math.min(car.speed*.24,50):0;
 const driftX=state==='play'&&!reduced.matches?clamp(car.vx*.045,-12,12):0,driftY=state==='play'&&!reduced.matches?clamp(car.vy*.045,-12,12):0;
 const targetX=x+Math.cos(a)*look+driftX,targetY=y+Math.sin(a)*look+driftY;
 if(state==='menu'){camX=W/2;camY=H/2;}else {let q=1-Math.exp(-Math.max(dt,1/120)*9);camX+=(targetX-camX)*q;camY+=(targetY-camY)*q;}
 let cx=zoom*W<=cw?W/2:clamp(camX,cw/zoom/2,W-cw/zoom/2),cy=zoom*H<=ch?H/2:clamp(camY,ch/zoom/2,H-ch/zoom/2);
 const gravel=state==='play'&&car.surface==='GRAVEL'?Math.min(1,car.speed/130)*.65:0;
 const shake=reduced.matches?0:car.impact*car.impact*2.6+gravel;
 ctx.save();ctx.translate(cw/2+Math.sin(car.time*65)*shake,ch/2+Math.cos(car.time*83)*shake);ctx.scale(zoom,zoom);ctx.translate(-cx,-cy);
 ctx.drawImage(background,0,0,W,H);
 for(const m of tireMarks){ctx.globalAlpha=Math.max(0,.4-(car.time-m.t)*.004);line(ctx,m.x,m.y,m.xx,m.yy,2.3,'#101514');}
 ctx.globalAlpha=1;gateArt(ctx,car.gate);
 for(const p of particles){ctx.globalAlpha=clamp(p.life,0,1)*.34;circle(ctx,p.x,p.y,p.r,palettes[P.map.terrain].dust);}
 ctx.globalAlpha=1;carArt(ctx,x,y,a);ctx.restore();
 grade(ctx,cw,ch);drawMini();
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
 const dt=last?Math.max(0,Math.min(.1,(t-last)/1000)):0;last=t;
 if(state==='play'){
   const input=readInput();visualPedal=input;
   if(!car.started){acc=0;if(P.begin(car,input))updateHud();}
   if(car.started)acc+=dt;
   for(let steps=0;acc>=STEP&&steps<12;steps++){
    prev={...car};P.update(car,input);stepFx(STEP,input);acc-=STEP;
    if(car.gate!==lastGate||car.lap!==lastLap){lastGate=car.gate;lastLap=car.lap;updateHud();}
    if(car.done){finish();break;}
   }
   if(t-lastHud>=75){updateHud();lastHud=t;}
 }
 if(state==='play'||sceneDirty){draw(state==='play'?clamp(acc/STEP,0,1):1,dt);sceneDirty=false;}requestAnimationFrame(frame);
}
selectCircuit('forest');$('map-select').disabled=false;$('lap-select').disabled=false;primary.disabled=false;show('menu');requestAnimationFrame(frame);
})();