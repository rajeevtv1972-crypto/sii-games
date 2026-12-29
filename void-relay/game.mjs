import {WIDTH, HEIGHT, STEP, DURATION, DASH_COOLDOWN, createGame, step} from './core.mjs';

const $=id=>document.getElementById(id);
const root=$('game-root'), canvas=$('canvas'), ctx=canvas.getContext('2d',{alpha:false});
const overlay=$('overlay'), menuScreen=$('menu-screen'), pauseScreen=$('pause-screen'), resultScreen=$('result-screen');
const buttons={start:$('start'),pause:$('pause'),resume:$('resume'),restart:$('restart'),dash:$('dash')};
const KEY='sii_void_relay_v1';
const motionQuery=matchMedia('(prefers-reduced-motion: reduce)');
function readPrefs(){try{const x=JSON.parse(localStorage.getItem(KEY)||'{}');return {best:Number.isSafeInteger(x?.best)&&x.best>=0?x.best:0,sound:x?.sound!==false,reduced:typeof x?.reduced==='boolean'?x.reduced:motionQuery.matches};}catch{return {best:0,sound:true,reduced:motionQuery.matches};}}
let prefs=readPrefs();
function savePrefs(){try{const current=readPrefs();prefs.best=Math.max(current.best,prefs.best);localStorage.setItem(KEY,JSON.stringify(prefs));}catch{/* Local storage can be unavailable. */}}
window.addEventListener('storage',e=>{if(e.key===KEY){prefs.best=Math.max(prefs.best,readPrefs().best);updateHUD();}});
let game=createGame(1,'standard'),screen='menu',last=0,acc=0,dirty=true,priorX=game.player.x,priorY=game.player.y;
let dashPending=false,joyPointer=null,joyX=0,joyY=0,padDash=false,padStart=false,padBack=false,padNeutral=true;
let waveBanner=0,trauma=0,flash=0,trailTimer=0,dashKick=0,cameraX=0,cameraY=0;
const keys=new Set(), particles=[], hudCache={};
const actions={left:['KeyA','ArrowLeft'],right:['KeyD','ArrowRight'],up:['KeyW','ArrowUp'],down:['KeyS','ArrowDown']};
const motionCodes=new Set(Object.values(actions).flat());
function status(s){if($('status').textContent!==s)$('status').textContent=s;}
function cachedText(id,value){const s=String(value);if(hudCache[id]!==s){hudCache[id]=s;$(id).textContent=s;}}
function cachedPercent(id,value){const n=Math.round(Math.max(0,Math.min(100,value)));if(hudCache[id]!==n){hudCache[id]=n;$(id).style.width=n+'%';}}
function timeLabel(t){const seconds=Math.max(0,Math.ceil(t));return String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');}
function updateHUD(){
  cachedText('timer',timeLabel(DURATION-game.time));
  cachedText('wave','WAVE '+String(game.wave).padStart(2,'0'));
  cachedPercent('timer-fill',100*(1-game.time/DURATION));
  cachedText('score',game.score.toLocaleString('en-IN'));
  cachedText('best',prefs.best.toLocaleString('en-IN'));
  cachedText('kills',game.kills+' THREATS');
  cachedText('collected',game.collected+' SHARDS');
  const healthKey=game.hp+'/'+game.maxHp;
  if(hudCache.hearts!==healthKey){
    hudCache.hearts=healthKey;
    const health=$('hearts');
    while(health.children.length<game.maxHp)health.append(document.createElement('i'));
    while(health.children.length>game.maxHp)health.lastElementChild.remove();
    for(let i=0;i<health.children.length;i++)health.children[i].classList.toggle('empty',i>=game.hp);
    health.setAttribute('aria-valuemax',game.maxHp);health.setAttribute('aria-valuenow',game.hp);
    cachedText('hp-label',game.hp+' / '+game.maxHp+' SHIELDS');
  }
  cachedText('level','LV '+String(game.level).padStart(2,'0'));
  cachedText('core-state',game.pulseReady<.12?'READY':Math.max(0,game.pulseReady).toFixed(1)+'s');
  cachedPercent('charge-fill',game.level>=5?100:(game.nextLevel>0?100*game.charge/game.nextLevel:0));
  cachedText('charge-label',game.level>=5?'MAX CORE LEVEL':Math.floor(game.charge)+' / '+game.nextLevel+' ENERGY');
  const cooldown=Math.max(0,game.player.dashCooldown);
  cachedPercent('dash-fill',100*(1-cooldown/DASH_COOLDOWN));
  cachedText('dash-state',cooldown>.01?cooldown.toFixed(1)+'s':'READY');
  buttons.dash.classList.toggle('cooldown',cooldown>.01);
}
function setSettings(){
  root.classList.toggle('reduced',prefs.reduced);
  $('sound').setAttribute('aria-pressed',String(prefs.sound));$('sound-label').textContent=prefs.sound?'On':'Off';
  $('motion').setAttribute('aria-pressed',String(prefs.reduced));$('motion-label').textContent=prefs.reduced?'Reduced':'Full';
  if(prefs.reduced){particles.length=0;trauma=0;flash=0;dashKick=0;cameraX=cameraY=0;}dirty=true;
}
function clearInputs(){
  keys.clear();dashPending=false;joyX=joyY=0;padNeutral=true;
  if(joyPointer!==null&&$('joystick').hasPointerCapture(joyPointer))try{$('joystick').releasePointerCapture(joyPointer);}catch{}
  joyPointer=null;setStick(0,0);
}
function setScreen(next){
  screen=next;root.dataset.state=next;
  overlay.hidden=next==='running';
  overlay.dataset.screen=next;
  overlay.setAttribute('role',next==='paused'?'dialog':'region');
  if(next==='paused')overlay.setAttribute('aria-modal','true');else overlay.removeAttribute('aria-modal');
  overlay.setAttribute('aria-label',next==='menu'?'Mission briefing':next==='paused'?'Pause menu':'Mission result');
  menuScreen.hidden=next!=='menu';pauseScreen.hidden=next!=='paused';resultScreen.hidden=next!=='won'&&next!=='lost';
  buttons.pause.disabled=next!=='running';buttons.dash.disabled=next!=='running';
  clearInputs();acc=0;last=0;cameraX=cameraY=dashKick=0;dirty=true;
  if(next!=='running')$('wave-banner').hidden=true;
  const target=({menu:buttons.start,running:canvas,paused:buttons.resume,won:buttons.restart,lost:buttons.restart})[next];
  target?.focus({preventScroll:true});
}
let audioCtx=null,voiceCount=0;
function initAudio(){
  if(!prefs.sound)return;
  try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return;audioCtx||=new C();if(audioCtx.state==='suspended')audioCtx.resume().catch(()=>{});}catch{/* Sound is optional. */}
}
function tone(event){
  if(!prefs.sound||!audioCtx||audioCtx.state!=='running'||voiceCount>=7)return;
  const table={pulse:[180,63,.10,'sine',.035],dash:[430,190,.12,'triangle',.05],hit:[110,44,.18,'triangle',.07],pickup:[620,930,.075,'sine',.035],kill:[220,120,.065,'triangle',.022],level:[440,880,.25,'sine',.05],wave:[220,330,.24,'triangle',.03],won:[520,1040,.27,'sine',.05],lost:[160,60,.35,'triangle',.035]};
  const p=table[event];if(!p)return;
  try{const now=audioCtx.currentTime,o=audioCtx.createOscillator(),v=audioCtx.createGain();o.type=p[3];o.frequency.setValueAtTime(p[0],now);o.frequency.exponentialRampToValueAtTime(p[1],now+p[2]);v.gain.setValueAtTime(.001,now);v.gain.exponentialRampToValueAtTime(p[4],now+.009);v.gain.exponentialRampToValueAtTime(.001,now+p[2]);o.connect(v);v.connect(audioCtx.destination);voiceCount++;o.onended=()=>{voiceCount--;o.disconnect();v.disconnect();};o.start(now);o.stop(now+p[2]+.01);}catch{/* Muted or blocked audio should never stop play. */}
}
function newSeed(){if(globalThis.crypto?.getRandomValues)return crypto.getRandomValues(new Uint32Array(1))[0];return (Date.now()>>>0);}
function launch(){
  prefs.best=Math.max(prefs.best,readPrefs().best);game=createGame(newSeed(),'standard');priorX=game.player.x;priorY=game.player.y;
  particles.length=0;trauma=flash=trailTimer=waveBanner=0;initAudio();setScreen('running');status('Stay mobile. Gather energy shards.');updateHUD();
}
function toMenu(){game=createGame(1,'standard');priorX=game.player.x;priorY=game.player.y;particles.length=0;waveBanner=flash=trauma=trailTimer=0;setScreen('menu');updateHUD();}
function pause(){if(screen==='running'){setScreen('paused');status('Mission paused.');}}
function resume(){if(screen==='paused'){initAudio();priorX=game.player.x;priorY=game.player.y;setScreen('running');status('Relay resumed.');}}
function finish(){
  if(screen!=='running'||!['won','lost'].includes(game.status))return;
  const won=game.status==='won';const newBest=game.score>Math.max(prefs.best,readPrefs().best);
  prefs.best=Math.max(prefs.best,game.score);savePrefs();
  $('result-tag').textContent=won?'SIGNAL SECURED / MISSION COMPLETE':'SIGNAL LOST / MISSION ENDED';
  const title=$('result-title');title.textContent='Relay ';const highlight=document.createElement('span');highlight.textContent=won?'secured.':'lost.';title.append(highlight);
  $('result-score').textContent=game.score.toLocaleString('en-IN');$('result-record').textContent=newBest?'NEW PERSONAL BEST':'PERSONAL BEST '+prefs.best.toLocaleString('en-IN');
  $('result-time').textContent=Math.round(game.time)+'s';$('result-kills').textContent=game.kills;$('result-level').textContent=String(game.level).padStart(2,'0');
  setScreen(game.status);updateHUD();
}
buttons.start.addEventListener('click',launch);buttons.pause.addEventListener('click',pause);buttons.resume.addEventListener('click',resume);buttons.restart.addEventListener('click',launch);
$('restart-paused').addEventListener('click',launch);$('menu-paused').addEventListener('click',toMenu);$('menu').addEventListener('click',toMenu);
$('sound').addEventListener('click',()=>{prefs.sound=!prefs.sound;savePrefs();setSettings();if(prefs.sound){initAudio();tone('pickup');}});
$('motion').addEventListener('click',()=>{prefs.reduced=!prefs.reduced;savePrefs();setSettings();});
buttons.dash.addEventListener('click',()=>{if(screen==='running')dashPending=true;});
window.addEventListener('blur',()=>{clearInputs();pause();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){clearInputs();pause();}});
document.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(screen==='paused'&&e.code==='Tab'){const nodes=[...pauseScreen.querySelectorAll('button:not(:disabled)')];const idx=nodes.indexOf(document.activeElement);if(e.shiftKey&&idx<=0){e.preventDefault();nodes.at(-1).focus();}else if(!e.shiftKey&&(idx===-1||idx===nodes.length-1)){e.preventDefault();nodes[0].focus();}return;}
  if(e.code==='Escape'||e.code==='KeyP'){if(screen==='running'||screen==='paused'){e.preventDefault();if(!e.repeat)(screen==='running'?pause:resume)();}return;}
  if(screen!=='running')return;
  if(motionCodes.has(e.code)){e.preventDefault();keys.add(e.code);}
  if(e.code==='Space'&&!/^(BUTTON|A|INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName||'')){e.preventDefault();if(!e.repeat)dashPending=true;}
});
document.addEventListener('keyup',e=>keys.delete(e.code));
const joystick=$('joystick');
function setStick(x,y){joystick.style.setProperty('--knob-x',x+'px');joystick.style.setProperty('--knob-y',y+'px');}
function joyMove(e){const r=joystick.getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2,max=r.width*.28,mag=Math.hypot(dx,dy),scale=mag>max?max/mag:1;joyX=dx*scale/max;joyY=dy*scale/max;setStick(dx*scale,dy*scale);}
joystick.addEventListener('pointerdown',e=>{if(screen!=='running'||joyPointer!==null)return;e.preventDefault();joyPointer=e.pointerId;try{joystick.setPointerCapture(e.pointerId);}catch{}joyMove(e);});
joystick.addEventListener('pointermove',e=>{if(joyPointer===e.pointerId)joyMove(e);});
function joyEnd(e){if(joyPointer!==e.pointerId)return;joyPointer=null;joyX=joyY=0;setStick(0,0);}
joystick.addEventListener('pointerup',joyEnd);joystick.addEventListener('pointercancel',joyEnd);joystick.addEventListener('lostpointercapture',joyEnd);
function gamepad(){
  let p;try{p=Array.from(navigator.getGamepads?.()||[]).find(Boolean);}catch{}
  const a=!!p?.buttons?.[0]?.pressed,start=!!p?.buttons?.[9]?.pressed,back=!!p?.buttons?.[1]?.pressed;
  let x=p?.axes?.[0]||0,y=p?.axes?.[1]||0;
  if(p?.buttons?.[14]?.pressed)x=-1;if(p?.buttons?.[15]?.pressed)x=1;if(p?.buttons?.[12]?.pressed)y=-1;if(p?.buttons?.[13]?.pressed)y=1;
  const mag=Math.hypot(x,y),scaled=Math.min(1,Math.max(0,(mag-.18)/.82));
  x=mag?x/mag*scaled:0;y=mag?y/mag*scaled:0;
  if(padNeutral){if(!a&&!start&&!back&&scaled<.01)padNeutral=false;x=y=0;}
  else{
    if(a&&!padDash){if(screen==='running')dashPending=true;else if(screen==='menu'||screen==='won'||screen==='lost')launch();else if(screen==='paused')resume();}
    if(start&&!padStart){if(screen==='running')pause();else if(screen==='paused')resume();}
    if(back&&!padBack&&screen==='paused')toMenu();
  }
  padDash=a;padStart=start;padBack=back;
  return [x,y];
}
function action(name){return actions[name].some(code=>keys.has(code));}
function input(pad){
  let x=Number(action('right'))-Number(action('left')),y=Number(action('down'))-Number(action('up'));
  if(Math.hypot(joyX,joyY)>Math.hypot(x,y)){x=joyX;y=joyY;}if(Math.hypot(...pad)>Math.hypot(x,y)){[x,y]=pad;}
  const mag=Math.hypot(x,y);if(mag>1){x/=mag;y/=mag;}
  const dash=dashPending;dashPending=false;return {x,y,dash};
}
// Render-only material/lighting helpers. Canvas 2D approximates metallic BRDF cues
// with a brushed microtexture, directional specular gradient, and contact shadows.
// Texture, light-falloff sprites and color grade are baked once; no GPU readback,
// per-frame texture allocations, extra render targets, or physics changes.
function surface(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
const TAU=Math.PI*2;
const grain=surface(96,96),gctx=grain.getContext('2d');
let noiseSeed=0x52b4c819;
function noise(){noiseSeed=(Math.imul(noiseSeed,1664525)+1013904223)>>>0;return noiseSeed/4294967296;}
for(let y=0;y<96;y++){
  const light=noise()>.5;
  gctx.fillStyle=light?'rgba(196,222,232,.075)':'rgba(0,6,14,.10)';
  gctx.fillRect(0,y,96,1);
}
for(let i=0;i<520;i++){
  gctx.fillStyle=noise()>.55?'rgba(232,242,250,.12)':'rgba(3,7,13,.16)';
  gctx.fillRect(Math.floor(noise()*96),Math.floor(noise()*96),1+Math.floor(noise()*5),1);
}
const bodyGrain=ctx.createPattern(grain,'repeat');
function finishMaterial(){if(bodyGrain){ctx.fillStyle=bodyGrain;ctx.fill();}}
function metal(top,mid,bottom,r,angle,shine){
  const dx=Math.cos(angle)*r,dy=Math.sin(angle)*r;
  const m=ctx.createLinearGradient(dx,dy,-dx,-dy);
  m.addColorStop(0,top);m.addColorStop(.18,mid);m.addColorStop(.44,shine);m.addColorStop(.62,mid);m.addColorStop(1,bottom);
  return m;
}
function lightSprite(rgb){const light=surface(128,128),c=light.getContext('2d'),g=c.createRadialGradient(64,64,0,64,64,64);
  g.addColorStop(0,'rgba('+rgb+',.60)');g.addColorStop(.28,'rgba('+rgb+',.23)');g.addColorStop(.62,'rgba('+rgb+',.07)');g.addColorStop(1,'rgba('+rgb+',0)');c.fillStyle=g;c.fillRect(0,0,128,128);return light;
}
const lights={reactor:lightSprite('75,199,182'),chaser:lightSprite('210,86,68'),runner:lightSprite('233,151,53'),brute:lightSprite('172,99,211'),shard:lightSprite('103,232,187')};
function lamp(sprite,x,y,r,alpha){ctx.globalAlpha=alpha;ctx.drawImage(sprite,x-r,y-r,r*2,r*2);}
function illumination(px,py){
  ctx.save();ctx.globalCompositeOperation='lighter';
  lamp(lights.reactor,px,py,194+(game.player.dashRemaining>0?34:0),.78);
  if(!prefs.reduced){
    // Cap the secondary lights regardless of entity count to keep phones responsive.
    let emitters=0;for(const e of game.enemies){if(e.warn<=0&&emitters++<12)lamp(lights[e.kind]||lights.chaser,e.x,e.y,e.r*3.8,.48);}
    let shards=0;for(const shard of game.shards){if(shards++>=10)break;lamp(lights.shard,shard.x,shard.y,24,.50);}
    for(const pulse of game.pulses||[]){const ttl=Math.max(0,Math.min(1,pulse.ttl/(pulse.maxTtl||.34)));lamp(lights.reactor,pulse.x,pulse.y,Math.max(16,pulse.r),ttl*.19);}
  }
  ctx.restore();
}
function contactShadow(x,y,r,lx,ly,cast=true){
  // Real-time, light-directed projection on the arena plane + dense local contact.
  // The shape is an ellipse approximation, not a 3D shadow map.
  const vx=x-lx,vy=y-ly,dist=Math.hypot(vx,vy),angle=dist>1?Math.atan2(vy,vx):Math.PI/4;
  const reach=cast?Math.max(0,1-dist/230):0,length=3+reach*r*1.02,ux=Math.cos(angle),uy=Math.sin(angle);
  ctx.fillStyle='rgba(1,5,10,.22)';ctx.beginPath();ctx.ellipse(x+ux*length,y+uy*length,r*(1.08+.65*reach),r*.68,angle,0,TAU);ctx.fill();
  ctx.fillStyle='rgba(0,4,9,.30)';ctx.beginPath();ctx.ellipse(x+1,y+2,r*1.03,r*.78,0,0,TAU);ctx.fill();
}
const grade=surface(WIDTH,HEIGHT),gc=grade.getContext('2d');
const split=gc.createLinearGradient(0,0,WIDTH,HEIGHT);
split.addColorStop(0,'rgba(58,122,137,.065)');split.addColorStop(.48,'rgba(0,0,0,0)');split.addColorStop(1,'rgba(136,71,105,.085)');
gc.fillStyle=split;gc.fillRect(0,0,WIDTH,HEIGHT);
const vignette=gc.createRadialGradient(WIDTH/2,HEIGHT/2,145,WIDTH/2,HEIGHT/2,580);
vignette.addColorStop(0,'rgba(8,15,22,0)');vignette.addColorStop(.73,'rgba(8,15,22,.025)');vignette.addColorStop(1,'rgba(8,15,22,.30)');
gc.fillStyle=vignette;gc.fillRect(0,0,WIDTH,HEIGHT);
const bg=surface(WIDTH,HEIGHT);
const b=bg.getContext('2d',{alpha:false});
function background(){
  const grad=b.createRadialGradient(WIDTH/2,HEIGHT/2,80,WIDTH/2,HEIGHT/2,600);grad.addColorStop(0,'#142a35');grad.addColorStop(.6,'#101b28');grad.addColorStop(1,'#070e18');
  b.fillStyle=grad;b.fillRect(0,0,WIDTH,HEIGHT);
  // Anodized plates, beveled joints, recessed fasteners and subtle weathering.
  const tileW=160,tileH=120;
  for(let row=0;row<Math.ceil(HEIGHT/tileH);row++)for(let col=0;col<Math.ceil(WIDTH/tileW);col++){
    const x=col*tileW,y=row*tileH;
    const shade=b.createLinearGradient(x,y,x+tileW,y+tileH);
    shade.addColorStop(0,'rgba(111,159,171,.075)');shade.addColorStop(.35,'rgba(70,121,134,.025)');shade.addColorStop(1,'rgba(0,5,11,.11)');
    b.fillStyle=shade;b.fillRect(x+1,y+1,tileW-2,tileH-2);
    b.fillStyle='rgba(113,164,174,.16)';b.fillRect(x+2,y+2,tileW-4,1);b.fillRect(x+2,y+2,1,tileH-4);
    b.fillStyle='rgba(0,4,10,.42)';b.fillRect(x+2,y+tileH-2,tileW-4,1);b.fillRect(x+tileW-2,y+2,1,tileH-4);
    for(const [dx,dy] of [[9,9],[tileW-9,9],[9,tileH-9],[tileW-9,tileH-9]]){
      b.fillStyle='#07111b';b.beginPath();b.arc(x+dx,y+dy,2.2,0,TAU);b.fill();
      b.strokeStyle='#43616a';b.lineWidth=.8;b.beginPath();b.arc(x+dx,y+dy,1.5,Math.PI,TAU);b.stroke();
    }
  }
  const tile=b.createPattern(grain,'repeat');if(tile){b.globalAlpha=.48;b.fillStyle=tile;b.fillRect(0,0,WIDTH,HEIGHT);b.globalAlpha=1;}
  b.strokeStyle='#3c687421';b.lineWidth=1;
  for(let x=0;x<=WIDTH;x+=32){b.beginPath();b.moveTo(x+.5,0);b.lineTo(x+.5,HEIGHT);b.stroke();}
  for(let y=0;y<=HEIGHT;y+=32){b.beginPath();b.moveTo(0,y+.5);b.lineTo(WIDTH,y+.5);b.stroke();}
  b.strokeStyle='#5b929433';b.lineWidth=1.4;
  for(let x=0;x<=WIDTH;x+=160){b.beginPath();b.moveTo(x+.5,0);b.lineTo(x+.5,HEIGHT);b.stroke();}
  for(let y=0;y<=HEIGHT;y+=120){b.beginPath();b.moveTo(0,y+.5);b.lineTo(WIDTH,y+.5);b.stroke();}
  const cx=WIDTH/2,cy=HEIGHT/2;
  for(const r of [90,180,270]){b.beginPath();b.arc(cx,cy,r,0,Math.PI*2);b.strokeStyle='#4c85852e';b.stroke();}
  b.strokeStyle='#558a8d70';b.setLineDash([4,8]);b.beginPath();b.arc(cx,cy,310,0,Math.PI*2);b.stroke();b.setLineDash([]);
  for(let i=0;i<12;i++){const a=i*Math.PI/6;b.strokeStyle='#80c7bd78';b.lineWidth=2;b.beginPath();b.moveTo(cx+285*Math.cos(a),cy+285*Math.sin(a));b.lineTo(cx+298*Math.cos(a),cy+298*Math.sin(a));b.stroke();}
  b.fillStyle='#09141d';b.fillRect(0,0,WIDTH,12);b.fillRect(0,HEIGHT-12,WIDTH,12);b.fillRect(0,0,12,HEIGHT);b.fillRect(WIDTH-12,0,12,HEIGHT);
  b.strokeStyle='#427e848a';b.lineWidth=2;b.strokeRect(12,12,WIDTH-24,HEIGHT-24);
  for(let x=22;x<WIDTH-12;x+=38){b.fillStyle='#456a715d';b.fillRect(x,4,12,3);b.fillRect(x,HEIGHT-7,12,3);}
  for(let y=24;y<HEIGHT-12;y+=38){b.fillStyle='#456a715d';b.fillRect(4,y,3,12);b.fillRect(WIDTH-7,y,3,12);}
  b.fillStyle='#7db7b72c';b.font='700 13px monospace';b.fillText('R  /  04',24,38);b.textAlign='right';b.fillText('VOID  RELAY',WIDTH-24,38);b.textAlign='left';
}
background();
function resize(){
  const w=canvas.clientWidth;if(w<=0)return;
  const pixel=Math.min(2,devicePixelRatio||1,1920/w);
  const newW=Math.max(1,Math.round(w*pixel));const newH=Math.max(1,Math.round(newW*HEIGHT/WIDTH));
  if(canvas.width!==newW||canvas.height!==newH){canvas.width=newW;canvas.height=newH;dirty=true;}
}
if(window.ResizeObserver)new ResizeObserver(resize).observe(canvas);else window.addEventListener('resize',resize);
function polygon(x,y,r,n,angle=0){
  ctx.beginPath();for(let i=0;i<n;i++){const a=angle+i*Math.PI*2/n,xx=x+Math.cos(a)*r,yy=y+Math.sin(a)*r;if(i)ctx.lineTo(xx,yy);else ctx.moveTo(xx,yy);}ctx.closePath();
}
function circle(x,y,r){ctx.beginPath();ctx.arc(x,y,Math.max(0,r),0,Math.PI*2);}
const enemyStyles={chaser:['#dc685e','#ffb7a2',6],runner:['#e3a056','#ffe1a0',4],brute:['#b879d6','#efd2ff',8]};
function drawEnemy(e){
  const st=enemyStyles[e.kind]||enemyStyles.chaser,r=e.r;
  if(e.warn>0){
    const radius=r+7+e.warn*22;
    ctx.strokeStyle='#f7cf8a';ctx.lineWidth=2;ctx.setLineDash([5,4]);circle(e.x,e.y,radius);ctx.stroke();ctx.setLineDash([]);
    ctx.strokeStyle='#ffc483';ctx.lineWidth=1.7;ctx.beginPath();ctx.moveTo(e.x-r,e.y);ctx.lineTo(e.x+r,e.y);ctx.moveTo(e.x,e.y-r);ctx.lineTo(e.x,e.y+r);ctx.stroke();
    return;
  }
  ctx.save();ctx.translate(e.x,e.y);
  const heading=Math.atan2(game.player.y-e.y,game.player.x-e.x);
  ctx.rotate(heading);
  polygon(0,0,r+5,st[2],Math.PI/st[2]);ctx.fillStyle=st[0]+'22';ctx.fill();
  // Reflect the moving reactor in local coordinates, attenuated by distance.
  const proximity=Math.max(0,1-Math.hypot(game.player.x-e.x,game.player.y-e.y)/260);
  const ambientAngle=-heading-.7,lightAngle=Math.atan2(Math.sin(ambientAngle),Math.cos(ambientAngle))*(1-proximity);
  polygon(0,0,r,st[2],Math.PI/st[2]);ctx.fillStyle=metal('#5e727d','#26313d','#101923',r,lightAngle,'#506470');ctx.fill();finishMaterial();ctx.strokeStyle=st[0];ctx.lineWidth=2.4;ctx.stroke();
  ctx.strokeStyle='rgba(210,238,245,.32)';ctx.lineWidth=.8;polygon(0,0,r*.82,st[2],Math.PI/st[2]);ctx.stroke();
  polygon(0,0,r*.65,st[2],Math.PI/st[2]);ctx.fillStyle=st[0]+'68';ctx.fill();ctx.strokeStyle=st[0]+'77';ctx.lineWidth=1.2;ctx.stroke();
  ctx.fillStyle=st[1];ctx.fillRect(1,-r*.25,r*.60,r*.50);ctx.restore();
  if(e.maxHp>1){ctx.fillStyle='#071014';ctx.fillRect(e.x-r,e.y-r-7,r*2,3);ctx.fillStyle=st[1];ctx.fillRect(e.x-r,e.y-r-7,Math.max(0,r*2*e.hp/e.maxHp),3);}
}
function drawShard(s){
  const r=Math.max(4,s.r||5);
  polygon(s.x,s.y,r+3,4,Math.PI/2);ctx.fillStyle='#78f6d52b';ctx.fill();
  polygon(s.x,s.y,r,4,Math.PI/2);const crystal=ctx.createLinearGradient(s.x-r,s.y-r,s.x+r,s.y+r);crystal.addColorStop(0,'#e6fff5');crystal.addColorStop(.38,'#8af4d3');crystal.addColorStop(1,'#258c88');ctx.fillStyle=crystal;ctx.fill();ctx.strokeStyle='#d4ffef';ctx.lineWidth=1;ctx.stroke();
  ctx.fillStyle='#ecfff6';ctx.fillRect(s.x-1,s.y-r*.55,2,r*.7);
}
function drawPulse(p){
  const pct=Math.max(0,Math.min(1,p.ttl/(p.maxTtl||.3)));
  const r=Math.max(0,p.r*(.22+.78*(1-pct)));
  ctx.globalAlpha=.2*pct;ctx.fillStyle='#8affd030';circle(p.x,p.y,r);ctx.fill();
  ctx.globalAlpha=pct;ctx.strokeStyle='#a5ffda';ctx.lineWidth=2.5;circle(p.x,p.y,r);ctx.stroke();
  ctx.globalAlpha=.45*pct;ctx.strokeStyle='#38afaa';ctx.lineWidth=5;circle(p.x,p.y,Math.max(0,r-6));ctx.stroke();ctx.globalAlpha=1;
}
function drawPlayer(px,py){
  const p=game.player,r=p.r,heading=Number.isFinite(p.heading)?p.heading:Math.atan2(p.vy,p.vx);
  const range=110+16*(game.level-1);
  if(screen==='running'){
    ctx.strokeStyle='#87e6cb42';ctx.lineWidth=1.5;ctx.setLineDash([3,7]);circle(px,py,range);ctx.stroke();ctx.setLineDash([]);
    ctx.strokeStyle='#87e6cb98';ctx.lineWidth=2;ctx.beginPath();ctx.arc(px,py,range,-Math.PI/2,-Math.PI/2+Math.PI*2*Math.max(0,Math.min(1,1-game.pulseReady/.85)));ctx.stroke();
  }
  const glow=ctx.createRadialGradient(px,py,2,px,py,r+22);glow.addColorStop(0,'#72ffd838');glow.addColorStop(1,'#72ffd800');ctx.fillStyle=glow;circle(px,py,r+22);ctx.fill();
  if(p.invuln>0){ctx.strokeStyle='#d9fff0';ctx.lineWidth=2;ctx.setLineDash([4,4]);circle(px,py,r+5);ctx.stroke();ctx.setLineDash([]);}
  ctx.save();ctx.translate(px,py);ctx.rotate(heading);
  ctx.fillStyle=metal('#a3bac1','#37545e','#14232e',r*1.3,-heading-.8,'#7c98a3');ctx.strokeStyle='#8aecca';ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(r*1.12,0);ctx.lineTo(-r*.48,-r*.90);ctx.lineTo(-r*1.02,-r*.45);ctx.lineTo(-r*.67,0);ctx.lineTo(-r*1.02,r*.45);ctx.lineTo(-r*.48,r*.90);ctx.closePath();ctx.fill();finishMaterial();ctx.stroke();
  ctx.strokeStyle='rgba(230,255,246,.56)';ctx.lineWidth=.8;ctx.beginPath();ctx.moveTo(r*.94,0);ctx.lineTo(-r*.46,-r*.73);ctx.lineTo(-r*.89,-r*.39);ctx.stroke();
  ctx.fillStyle='#51e9c1';ctx.beginPath();ctx.moveTo(r*.65,0);ctx.lineTo(-r*.27,-r*.43);ctx.lineTo(-r*.27,r*.43);ctx.closePath();ctx.fill();
  ctx.fillStyle='#e6fff4';ctx.fillRect(-r*.3,-2,r*.38,4);
  if(p.dashRemaining>0){ctx.strokeStyle='#c0ffdd';ctx.lineWidth=3;ctx.globalAlpha=.8;ctx.beginPath();ctx.moveTo(-r*.8,0);ctx.lineTo(-r*2.9,0);ctx.stroke();}
  ctx.restore();
}
function emit(x,y,color,count,speed=100){
  if(prefs.reduced)return;
  for(let i=0;i<count&&particles.length<160;i++){
    const a=Math.random()*Math.PI*2,s=speed*(.25+Math.random()*.75),life=.18+Math.random()*.27;
    particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,ttl:life,life,color,r:1.6+Math.random()*1.6});
  }
}
function feel(e){
  if(e.type==='pulse'){emit(e.x,e.y,'#80e6c8',4,66);tone('pulse');}
  if(e.type==='dash'){emit(e.x,e.y,'#a5ffdd',10,175);trauma=Math.max(trauma,.32);dashKick=prefs.reduced?0:1;tone('dash');}
  if(e.type==='hit'){emit(e.x,e.y,'#ffc0a0',15,150);trauma=Math.max(trauma,.64);flash=.13;tone('hit');status('Shield damaged. Keep moving!');}
  if(e.type==='kill'){emit(e.x,e.y,'#e99182',7,110);tone('kill');}
  if(e.type==='pickup'){emit(e.x,e.y,'#a4ffdd',4,80);tone('pickup');}
  if(e.type==='level'){emit(e.x,e.y,'#c7ffdf',16,135);trauma=Math.max(trauma,.3);tone('level');status('Pulse core upgraded to level '+game.level+'.');}
  if(e.type==='wave'){waveBanner=2.4;$('wave-banner-text').textContent='WAVE '+String(game.wave).padStart(2,'0');$('wave-banner').hidden=false;tone('wave');status('Wave '+game.wave+' incoming.');}
  if(e.type==='won'||e.type==='lost')tone(e.type);
}
function advanceFx(dt){
  for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.x+=p.vx*dt;p.y+=p.vy*dt;p.ttl-=dt;if(p.ttl<=0){particles[i]=particles[particles.length-1];particles.pop();}}
  trauma=Math.max(0,trauma-dt*2);flash=Math.max(0,flash-dt);
  dashKick=Math.max(0,dashKick-dt*4.8);
  // Frame-rate-independent camera recoil/lead is purely visual. Keep the entire
  // arena in view and cap movement to a few world pixels.
  const player=game.player,a=1-Math.exp(-12*dt),strength=prefs.reduced?0:1;
  const targetX=-Math.max(-5,Math.min(5,player.vx*.013))*strength*(.35+dashKick*.65);
  const targetY=-Math.max(-5,Math.min(5,player.vy*.013))*strength*(.35+dashKick*.65);
  cameraX+=(targetX-cameraX)*a;cameraY+=(targetY-cameraY)*a;
  if(Math.abs(cameraX)<.015)cameraX=0;if(Math.abs(cameraY)<.015)cameraY=0;
  if(waveBanner>0){waveBanner-=dt;if(waveBanner<=0)$('wave-banner').hidden=true;}
  trailTimer-=dt;if(!prefs.reduced&&game.player.dashRemaining>0&&trailTimer<=0){trailTimer=.04;emit(game.player.x,game.player.y,'#75d8cb',2,25);}
}
function render(alpha=1){
  const sx=canvas.width/WIDTH,sy=canvas.height/HEIGHT;ctx.setTransform(sx,0,0,sy,0,0);
  ctx.save();ctx.fillStyle='#071018';ctx.fillRect(0,0,WIDTH,HEIGHT);
  const shake=prefs.reduced?0:trauma*trauma*7;
  const p=game.player,x=priorX+(p.x-priorX)*alpha,y=priorY+(p.y-priorY)*alpha;
  ctx.translate((prefs.reduced?0:cameraX)+Math.sin(game.time*101)*shake,(prefs.reduced?0:cameraY)+Math.sin(game.time*73)*shake);
  ctx.drawImage(bg,0,0);
  illumination(x,y);
  contactShadow(x,y,p.r,x-35,y-45,false);
  for(const e of game.enemies)if(e.warn<=0)contactShadow(e.x,e.y,e.r,x,y,!prefs.reduced);
  for(const s of game.shards)contactShadow(s.x,s.y,Math.max(4,s.r||5)*.75,x,y,false);
  for(const p of game.pulses||[])drawPulse(p);
  for(const s of game.shards||[])drawShard(s);
  for(const e of game.enemies||[])drawEnemy(e);
  if(!prefs.reduced){for(const p of particles){ctx.globalAlpha=Math.min(1,p.ttl/p.life);ctx.fillStyle=p.color;ctx.fillRect(p.x-p.r,p.y-p.r,p.r*2,p.r*2);}ctx.globalAlpha=1;}
  drawPlayer(x,y);ctx.restore();
  // Final fixed screen-space color grade (teal shadows, aubergine warmth and
  // optical vignette) stays independent of camera or HUD motion.
  ctx.drawImage(grade,0,0);
  if(flash>0&&!prefs.reduced){ctx.globalAlpha=Math.min(.12,flash);ctx.fillStyle='#ff886e';ctx.fillRect(0,0,WIDTH,HEIGHT);ctx.globalAlpha=1;}
}
function frame(ts){
  let pad=gamepad(),dt=last?Math.min(.12,Math.max(0,(ts-last)/1000)):0;last=ts;
  if(screen==='running'){
    acc+=dt;let steps=0;while(acc>=STEP&&steps<8&&screen==='running'){
      priorX=game.player.x;priorY=game.player.y;
      step(game,input(pad),STEP);
      for(const event of game.events||[])feel(event);
      advanceFx(STEP);acc-=STEP;steps++;
      if(game.status!=='running')finish();
    }
    if(steps>=8)acc=Math.min(STEP,acc);
    updateHUD();render(screen==='running'?Math.max(0,Math.min(1,acc/STEP)):1);dirty=false;
  }else if(dirty){render(1);dirty=false;}
  requestAnimationFrame(frame);
}
buttons.start.disabled=false;$('sound').disabled=false;$('motion').disabled=false;
setSettings();setScreen('menu');updateHUD();resize();requestAnimationFrame(frame);
