/* Rack Room presentation and input. No network, ads, music, or imported assets. */
"use strict";
(()=>{
const P=globalThis.RackPhysics,{W,H,R,LEFT,RIGHT,TOP,BOTTOM,STEP,POCKETS}=P;
const MAX_SHOTS=24,KEY="sii_rack_room_best_v1",$=id=>document.getElementById(id);
const canvas=$("table"),ctx=canvas.getContext("2d"),menu=$("menu"),power=$("power"),status=$("status");
const bg=document.createElement("canvas");bg.width=W;bg.height=H;const bc=bg.getContext("2d");
let balls=P.rack(),shots=MAX_SHOTS,angle=0,mode="title",inShot=false,scratch=false,dirty=true,previous=0,accum=0,portrait=false,view={s:1,ox:0,oy:0,dpr:1},activePointer=null;
let best=null;try{const parsed=Number(localStorage.getItem(KEY));if(Number.isInteger(parsed)&&parsed>0&&parsed<=MAX_SHOTS)best=parsed;}catch{}
let sinkMarks=[];
const motionPreference=matchMedia("(prefers-reduced-motion: reduce)");
let reduced=motionPreference.matches;
const lamp={x:490,y:120},camera={energy:0,phase:0,ax:0,ay:0};
motionPreference.addEventListener("change",()=>{reduced=motionPreference.matches;camera.energy=0;dirty=true;});
function impact(amount,dir=angle){if(!reduced){camera.energy=Math.min(1,Math.max(camera.energy,amount));camera.ax=Math.cos(dir);camera.ay=Math.sin(dir);}}

const round=(c,x,y,w,h,r)=>{c.beginPath();c.roundRect(x,y,w,h,r);};
function texture(){
  let grad=bc.createLinearGradient(0,0,0,H);grad.addColorStop(0,"#62503d");grad.addColorStop(.04,"#2c211b");grad.addColorStop(.52,"#35271d");grad.addColorStop(1,"#1a1511");
  bc.save();bc.shadowColor="#0009";bc.shadowBlur=15;bc.shadowOffsetY=8;round(bc,15,8,W-30,H-16,28);bc.fillStyle=grad;bc.fill();bc.restore();
  round(bc,21,14,W-42,H-28,23);bc.save();bc.clip();
  let seed=9123;const rand=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
  for(let i=0;i<330;i++){const y=rand()*H;bc.strokeStyle=i%2?"rgba(229,181,117,.05)":"rgba(7,3,0,.13)";bc.lineWidth=.5+rand()*1.5;bc.beginPath();bc.moveTo(0,y);bc.bezierCurveTo(220,y+rand()*6,710,y-rand()*8,W,y+rand()*4);bc.stroke();}
  // Anisotropic oak pores, tiny glancing highlights, and a polished edge. Baked once.
  for(let i=0;i<1100;i++){const x=rand()*W,y=rand()*H;bc.fillStyle=i%3?"#12090327":"#d2ad7638";bc.fillRect(x,y,1+rand()*19,.35+rand()*.6);}
  bc.restore();bc.strokeStyle="#aa895c";bc.lineWidth=2;round(bc,26,19,W-52,H-38,17);bc.stroke();
  grad=bc.createLinearGradient(LEFT,TOP,RIGHT,BOTTOM);grad.addColorStop(0,"#43815c");grad.addColorStop(.48,"#2a6042");grad.addColorStop(1,"#1b4733");
  round(bc,LEFT-11,TOP-11,RIGHT-LEFT+22,BOTTOM-TOP+22,18);bc.fillStyle=grad;bc.fill();
  bc.save();round(bc,LEFT,TOP,RIGHT-LEFT,BOTTOM-TOP,12);bc.clip();
  for(let i=0;i<36000;i++){const x=LEFT+rand()*(RIGHT-LEFT),y=TOP+rand()*(BOTTOM-TOP);bc.fillStyle=i%3?"rgba(231,255,217,.085)":"rgba(0,0,0,.11)";bc.fillRect(x,y,.6+rand()*2,.45+rand()*.7);}
  const nap=bc.createLinearGradient(0,TOP,RIGHT,BOTTOM);nap.addColorStop(0,"#bbd8a91c");nap.addColorStop(.5,"#091a1110");nap.addColorStop(1,"#c4d8a929");bc.fillStyle=nap;bc.fillRect(LEFT,TOP,RIGHT-LEFT,BOTTOM-TOP);
  // Subtle occlusion on the felt under each cushion.
  for(const [x,y,w,h,ex,ey] of [[LEFT,TOP,RIGHT-LEFT,24,0,24],[LEFT,BOTTOM-24,RIGHT-LEFT,24,0,-24],[LEFT,TOP,22,BOTTOM-TOP,22,0],[RIGHT-22,TOP,22,BOTTOM-TOP,-22,0]]){
    const startX=x+(ex<0?w:0),startY=y+(ey<0?h:0),g=bc.createLinearGradient(startX,startY,startX+ex,startY+ey);
    g.addColorStop(0,"#04150d66");g.addColorStop(1,"#04150d00");bc.fillStyle=g;bc.fillRect(x,y,w,h);
  }
  bc.restore();
  bc.fillStyle="#37634b";bc.strokeStyle="#739478";bc.lineWidth=1;
  const rail=(x1,y1,x2,y2,vertical=false)=>{
    const g=bc.createLinearGradient(x1,y1,vertical?x1+11:x1,vertical?y1:y1+11);
    g.addColorStop(0,"#1b3c29");g.addColorStop(.24,"#739575");g.addColorStop(.52,"#426d4c");g.addColorStop(1,"#173927");
    bc.fillStyle=g;round(bc,x1,y1,x2-x1,y2-y1,3);bc.fill();
    bc.strokeStyle="#73947866";bc.stroke();
  };
  rail(LEFT+26,TOP-12,W/2-27,TOP);rail(W/2+27,TOP-12,RIGHT-26,TOP);
  rail(LEFT+26,BOTTOM,W/2-27,BOTTOM+12);rail(W/2+27,BOTTOM,RIGHT-26,BOTTOM+12);
  rail(LEFT-12,TOP+26,LEFT,BOTTOM-26,true);rail(RIGHT,TOP+26,RIGHT+12,BOTTOM-26,true);
  for(const [x,y] of POCKETS){
    bc.beginPath();bc.arc(x,y,27,0,Math.PI*2);bc.fillStyle="#927b54";bc.fill();
    bc.beginPath();bc.arc(x,y,25,0,Math.PI*2);const p=bc.createRadialGradient(x-7,y-6,3,x,y,25);
    p.addColorStop(0,"#242822");p.addColorStop(.6,"#080e0c");p.addColorStop(1,"#030605");bc.fillStyle=p;bc.fill();
    bc.strokeStyle="#060807";bc.lineWidth=2;bc.stroke();
  }
  bc.fillStyle="#d4c49e";for(let i=1;i<8;i++)if(i!==4){let x=LEFT+(RIGHT-LEFT)*i/8;for(const y of [32,H-32]){bc.save();bc.translate(x,y);bc.rotate(Math.PI/4);bc.fillRect(-3,-3,6,6);bc.restore();}}
  for(let i=1;i<=3;i++)for(const x of [41,W-41]){let y=TOP+(BOTTOM-TOP)*i/4;bc.save();bc.translate(x,y);bc.rotate(Math.PI/4);bc.fillRect(-3,-3,6,6);bc.restore();}
  bc.fillStyle="#c7b58c";bc.font="10px Georgia";bc.textAlign="center";bc.fillText("RACK ROOM  /  SII",W/2,H-18);
  bc.strokeStyle="#b7c9ad32";bc.lineWidth=1;bc.setLineDash([4,8]);bc.beginPath();bc.moveTo(310,TOP+13);bc.lineTo(310,BOTTOM-13);bc.stroke();bc.setLineDash([]);
  bc.fillStyle="#c9d6be77";for(const x of [310,660]){bc.beginPath();bc.arc(x,260,2.3,0,Math.PI*2);bc.fill();}
}
function resize(){
  const rect=canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2);
  if(!rect.width||!rect.height)return;canvas.width=Math.max(1,Math.round(rect.width*dpr));canvas.height=Math.max(1,Math.round(rect.height*dpr));
  portrait=innerHeight>=innerWidth&&rect.height>rect.width*.8;
  const logicalW=portrait?H:W,logicalH=portrait?W:H,s=Math.min(rect.width/logicalW,rect.height/logicalH);
  view={s,ox:(rect.width-logicalW*s)/2,oy:(rect.height-logicalH*s)/2,dpr};dirty=true;
}
function lightCloth(){
  ctx.save();round(ctx,LEFT,TOP,RIGHT-LEFT,BOTTOM-TOP,12);ctx.clip();
  // Lighting is computed in table coordinates every rendered frame.
  let g=ctx.createRadialGradient(lamp.x,lamp.y+60,18,lamp.x,lamp.y+60,410);
  g.addColorStop(0,"#ffe7a62c");g.addColorStop(.43,"#d7e4ac13");g.addColorStop(1,"#152c2700");ctx.fillStyle=g;ctx.fillRect(LEFT,TOP,RIGHT-LEFT,BOTTOM-TOP);
  g=ctx.createRadialGradient(730,410,10,730,410,380);g.addColorStop(0,"#78ddd014");g.addColorStop(1,"#78ddd000");ctx.fillStyle=g;ctx.fillRect(LEFT,TOP,RIGHT-LEFT,BOTTOM-TOP);
  ctx.restore();
}
function ballShadow(x,y){
  // Contact and directional soft shadow projected away from the overhead pool.
  const dx=x-lamp.x,dy=y-lamp.y,dist=Math.hypot(dx,dy)||1;
  const stretch=3+Math.min(7,dist*.018),sx=dx/dist*stretch,sy=dy/dist*stretch;
  ctx.save();ctx.translate(x+sx,y+sy);ctx.rotate(Math.atan2(dy,dx));ctx.scale(1.5,.85);
  const g=ctx.createRadialGradient(0,0,1,0,0,R+6);g.addColorStop(0,"#0210098c");g.addColorStop(.54,"#02100970");g.addColorStop(1,"#02100900");
  ctx.fillStyle=g;ctx.fillRect(-R-6,-R-6,2*(R+6),2*(R+6));ctx.restore();
  ctx.beginPath();ctx.ellipse(x,y+1,R*.9,R*.86,0,0,Math.PI*2);ctx.fillStyle="#020d0851";ctx.fill();
}
function ballDraw(b,x,y){
  ctx.save();ctx.translate(x,y);
  const dx=lamp.x-x,dy=lamp.y-y,d=Math.hypot(dx,dy)||1,hx=dx/d*R*.48,hy=dy/d*R*.48;
  ctx.beginPath();ctx.arc(0,0,R,0,Math.PI*2);
  const g=ctx.createRadialGradient(hx,hy,.2,0,0,R);
  g.addColorStop(0,b.num===0?"#ffffff":b.color);g.addColorStop(.55,b.color);g.addColorStop(.88,"#182c22");g.addColorStop(1,"#14211c");
  ctx.fillStyle=g;ctx.fill();ctx.save();ctx.clip();
  if(b.num===9){ctx.fillStyle="#ded9c7";ctx.fillRect(-R,-R,2*R,R*.62);ctx.fillRect(-R,R*.38,2*R,R*.62);}
  const gl=ctx.createRadialGradient(hx,hy,.15,hx,hy,7.4);gl.addColorStop(0,"#fffce9d9");gl.addColorStop(.4,"#fffce960");gl.addColorStop(1,"#fffce900");ctx.fillStyle=gl;ctx.fillRect(-R,-R,2*R,2*R);
  // Glazed resin catches both overhead softbox reflection and green felt bounce.
  ctx.beginPath();ctx.ellipse(hx,hy,2.4,1.15,Math.atan2(dy,dx)+Math.PI/2,0,Math.PI*2);ctx.fillStyle="#fff9dfb8";ctx.fill();
  const bounce=ctx.createLinearGradient(0,-R,0,R);bounce.addColorStop(0,"#061c1900");bounce.addColorStop(.7,"#061c1900");bounce.addColorStop(1,"#9ce1b744");ctx.fillStyle=bounce;ctx.fillRect(-R,-R,2*R,2*R);
  ctx.restore();
  if(b.num){ctx.fillStyle="#f0eadd";ctx.beginPath();ctx.arc(1,1,4.9,0,Math.PI*2);ctx.fill();if(portrait)ctx.rotate(-Math.PI/2);
    ctx.fillStyle="#202622";ctx.textAlign="center";ctx.textBaseline="middle";ctx.font="bold 7px Arial";ctx.fillText(String(b.num),portrait?-1:1,portrait?1:1.4);}
  ctx.restore();
}
function gradeTable(){
  // Final color grade after materials and moving objects, without tinting the HUD.
  ctx.save();round(ctx,15,8,W-30,H-16,28);ctx.clip();
  let grade=ctx.createLinearGradient(0,0,W,H);grade.addColorStop(0,"#ffe3a910");grade.addColorStop(.48,"#c9d9ad00");grade.addColorStop(1,"#153e4925");ctx.fillStyle=grade;ctx.fillRect(0,0,W,H);
  const v=ctx.createRadialGradient(W*.5,H*.48,H*.36,W*.5,H*.5,W*.58);v.addColorStop(0,"#030d1300");v.addColorStop(.73,"#030d1310");v.addColorStop(1,"#030d1352");ctx.fillStyle=v;ctx.fillRect(0,0,W,H);ctx.restore();
}
function draw(alpha){
  dirty=false;
  ctx.setTransform(view.dpr,0,0,view.dpr,0,0);ctx.clearRect(0,0,canvas.width/view.dpr,canvas.height/view.dpr);
  ctx.translate(view.ox,view.oy);ctx.scale(view.s,view.s);
  if(portrait){ctx.translate(H,0);ctx.rotate(Math.PI/2);}
  // Tiny damped impact camera travels only while aiming is disabled (never alters aim conversion).
  if(inShot&&mode==="playing"&&!reduced&&camera.energy>.01){const recoil=Math.sin(camera.phase*21)*camera.energy*2.8;ctx.translate(camera.ax*recoil,camera.ay*recoil);}
  ctx.drawImage(bg,0,0);lightCloth();
  const c=balls[0];
  ctx.save();round(ctx,LEFT,TOP,RIGHT-LEFT,BOTTOM-TOP,12);ctx.clip();
  for(const b of balls)if(!b.down)ballShadow(inShot?b.px+(b.x-b.px)*alpha:b.x,inShot?b.py+(b.y-b.py)*alpha:b.y);
  ctx.restore();
  if(mode==="playing"&&!inShot&&!c.down){
    const r=P.ray(balls,angle);
    ctx.save();ctx.lineWidth=1.5;ctx.setLineDash([7,8]);ctx.strokeStyle="#f6f1cbaf";ctx.beginPath();ctx.moveTo(c.x,c.y);ctx.lineTo(r.x,r.y);ctx.stroke();ctx.setLineDash([]);
    ctx.strokeStyle="#f6f1cbaf";ctx.beginPath();ctx.arc(r.x,r.y,R,0,Math.PI*2);ctx.stroke();
    if(r.target){const dx=r.target.x-r.x,dy=r.target.y-r.y,dist=Math.hypot(dx,dy);if(dist>1){ctx.strokeStyle="#8bd3b2bd";ctx.beginPath();ctx.moveTo(r.target.x,r.target.y);ctx.lineTo(r.target.x+dx/dist*70,r.target.y+dy/dist*70);ctx.stroke();}}
    ctx.translate(c.x,c.y);ctx.rotate(angle);const behind=R+10+Number(power.value)*.25;
    ctx.shadowColor="#0006";ctx.shadowBlur=4;ctx.shadowOffsetY=3;let cue=ctx.createLinearGradient(0,-4,0,4);cue.addColorStop(0,"#eed5a4");cue.addColorStop(.45,"#b98b55");cue.addColorStop(1,"#71532f");
    ctx.fillStyle=cue;ctx.beginPath();ctx.moveTo(-behind,-2.1);ctx.lineTo(-behind-240,-4.8);ctx.lineTo(-behind-240,4.8);ctx.lineTo(-behind,2.1);ctx.closePath();ctx.fill();ctx.shadowBlur=0;
    ctx.fillStyle="#40392b";ctx.fillRect(-behind-240,-4.8,72,9.6);ctx.fillStyle="#e2cbb2";ctx.fillRect(-behind-9,-2,6,4);ctx.fillStyle="#6e937e";ctx.fillRect(-behind-3,-2,3,4);ctx.restore();
  }
  for(const b of balls)if(!b.down)ballDraw(b,inShot?b.px+(b.x-b.px)*alpha:b.x,inShot?b.py+(b.y-b.py)*alpha:b.y);
  if(!reduced)for(const mark of sinkMarks){ctx.strokeStyle="rgba(221,193,133,"+(mark.age/.35*.75)+")";ctx.lineWidth=2;ctx.beginPath();ctx.arc(mark.x,mark.y,25+(1-mark.age/.35)*10,0,Math.PI*2);ctx.stroke();}
  gradeTable();
}
function hud(){
  const count=balls.filter(b=>b.num&&b.down).length;
  $("potted").innerHTML=count+"<em>/9</em>";$("shots").textContent=String(shots);$("best").textContent=best===null?"—":String(best);
  const enabled=mode==="playing"&&!inShot&&shots>0;
  for(const id of ["left","right","power","strike"])$(id).disabled=!enabled;
  $("pause").disabled=mode!=="playing";
  dirty=true;
}
function showMenu(next){
  mode=next;activePointer=null;accum=0;
  const titles={title:"Rack Room",paused:"Break in play",won:"Table cleared",lost:"End of rack"};
  $("menu-title").textContent=titles[next];
  $("menu-kicker").textContent=next==="title"?"SINGLE PLAYER · 09-BALL PRECISION":next==="won"?"COMPLETE / SOLO CHALLENGE":"RACK ROOM / 09-BALL";
  if(next==="title")$("menu-copy").textContent="Clear the table in 24 shots or fewer. Pot balls in any order. A scratch costs an extra shot. Steady your aim and make every shot count.";
  if(next==="paused")$("menu-copy").textContent="Your rack is paused. Resume the same shot or start over.";
  if(next==="won")$("menu-copy").textContent="All nine balls are down. You cleared the rack using "+(MAX_SHOTS-shots)+" shots including scratch penalties. Aim for a lower total next time.";
  if(next==="lost")$("menu-copy").textContent="You potted "+balls.filter(b=>b.num&&b.down).length+" of nine balls. Try a softer shot for better control near the pockets.";
  $("menu-primary").textContent=next==="title"?"Start game":next==="paused"?"Resume game":"Play again";
  $("restart").hidden=next!=="paused";hud();
  if(!menu.open)menu.showModal();$("menu-primary").focus();
}
function resume(){
  mode="playing";menu.close();previous=0;accum=0;hud();canvas.focus({preventScroll:true});
}
function start(){
  balls=P.rack();shots=MAX_SHOTS;angle=0;inShot=false;scratch=false;sinkMarks=[];camera.energy=0;lamp.x=490;lamp.y=120;power.value="85";$("power-value").textContent="85%";
  status.textContent="Aim the cue, then strike to break the rack.";resume();
}
function fire(){
  if(mode!=="playing"||inShot||shots<=0||!P.shoot(balls,angle,Number(power.value)))return;
  impact(.6*Number(power.value)/100);shots--;inShot=true;scratch=false;status.textContent="Balls in motion";activePointer=null;hud();
}
function event(e){
  if(e.type==="rail"||e.type==="collision"){if(e.speed>180)impact(Math.min(.5,e.speed/1500),Math.atan2(e.y-lamp.y,e.x-lamp.x));return;}
  if(e.type!=="pocket")return;
  impact(.32,Math.atan2(e.y-lamp.y,e.x-lamp.x));
  if(!reduced)sinkMarks.push({x:e.x,y:e.y,age:.35});
  if(e.num===0){scratch=true;shots=Math.max(0,shots-1);status.textContent="Scratch · extra shot deducted";}
  else if(!scratch)status.textContent="Ball "+e.num+" potted";
  hud();
}
function finish(){
  inShot=false;camera.energy=0;
  if(scratch)P.respot(balls);
  const cleared=balls.filter(b=>b.num).every(b=>b.down);
  if(cleared){const score=MAX_SHOTS-shots;if(best===null||score<best){best=score;try{localStorage.setItem(KEY,String(best));}catch{}}status.textContent="Rack cleared";showMenu("won");return;}
  if(shots===0){status.textContent="No shots remaining";showMenu("lost");return;}
  status.textContent=scratch?"Cue respotted · aim your next shot":"Table settled · aim your next shot";scratch=false;hud();
}
function frame(ts){
  const dt=previous?Math.min(.1,(ts-previous)/1000):0;previous=ts;
  if(mode==="playing"){
    if(inShot){
      camera.phase+=dt;camera.energy*=Math.exp(-dt*11);
      const target=balls[0].down?{x:W*.5,y:H*.5}:balls[0],ease=1-Math.exp(-dt*2.3);
      lamp.x+=(Math.max(205,Math.min(795,target.x*.54+W*.23))-lamp.x)*ease;
      lamp.y+=(Math.max(90,Math.min(255,target.y*.35+45))-lamp.y)*ease;

      accum=Math.min(accum+dt,12*STEP);
      while(accum>=STEP&&mode==="playing"&&inShot){P.step(balls,event);accum-=STEP;if(!P.moving(balls)){accum=0;finish();}}
      dirty=true;
    }
    if(sinkMarks.length){sinkMarks=sinkMarks.filter(mark=>(mark.age-=dt)>0);dirty=true;}
  }
  if(dirty)draw(inShot?Math.max(0,Math.min(1,accum/STEP)):1);
  requestAnimationFrame(frame);
}
function aim(e){
  if(mode!=="playing"||inShot)return;
  const rect=canvas.getBoundingClientRect(),rx=(e.clientX-rect.left-view.ox)/view.s,ry=(e.clientY-rect.top-view.oy)/view.s;
  const x=portrait?ry:rx,y=portrait?H-rx:ry,c=balls[0];
  if(Math.hypot(x-c.x,y-c.y)>R){angle=Math.atan2(y-c.y,x-c.x);dirty=true;}
}
function nudge(dir){if(mode!=="playing"||inShot)return;angle+=dir*Math.PI/180;dirty=true;}
canvas.addEventListener("pointerdown",e=>{if(mode!=="playing"||inShot||activePointer!==null)return;activePointer=e.pointerId;canvas.setPointerCapture(e.pointerId);canvas.focus({preventScroll:true});aim(e);});
canvas.addEventListener("pointermove",e=>{if(activePointer===e.pointerId||activePointer===null&&e.pointerType==="mouse")aim(e);});
for(const type of ["pointerup","pointercancel","lostpointercapture"])canvas.addEventListener(type,e=>{if(activePointer===e.pointerId){if(type==="pointerup")aim(e);activePointer=null;}});
$("left").addEventListener("click",()=>nudge(-1));$("right").addEventListener("click",()=>nudge(1));
power.addEventListener("input",()=>{$("power-value").textContent=power.value+"%";dirty=true;});
$("strike").addEventListener("click",fire);$("pause").addEventListener("click",()=>showMenu("paused"));
$("menu-primary").addEventListener("click",()=>mode==="paused"?resume():start());$("restart").addEventListener("click",start);
menu.addEventListener("cancel",e=>{e.preventDefault();if(mode==="paused")resume();});
document.addEventListener("keydown",e=>{
  if(mode!=="playing")return;
  if(e.key==="Escape"||e.key.toLowerCase()==="p"){if(!e.repeat){e.preventDefault();showMenu("paused");}return;}
  if(e.target.closest("input, button, a"))return;
  if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();nudge(e.key==="ArrowLeft"?-1:1);}
  if(e.code==="Space"){e.preventDefault();if(!e.repeat)fire();}
});
function pauseOnInterruption(){if(mode==="playing")showMenu("paused");}
window.addEventListener("blur",pauseOnInterruption);
document.addEventListener("visibilitychange",()=>{if(document.hidden)pauseOnInterruption();});
if(window.top===window.self)$("home").hidden=false;
texture();new ResizeObserver(resize).observe(canvas);resize();showMenu("title");requestAnimationFrame(frame);
})();
