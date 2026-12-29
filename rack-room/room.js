/* Rack Room presentation and input. No network, ads, music, or imported assets. */
"use strict";
(()=>{
const P=globalThis.RackPhysics,{W,H,R,LEFT,RIGHT,TOP,BOTTOM,STEP,POCKETS}=P;
const MAX_SHOTS=24,KEY="sii_rack_room_best_v1",$=id=>document.getElementById(id);
const canvas=$("table"),ctx=canvas.getContext("2d"),menu=$("menu"),power=$("power"),status=$("status");
const bg=document.createElement("canvas");bg.width=W;bg.height=H;const bc=bg.getContext("2d");
let balls=P.rack(),shots=MAX_SHOTS,angle=0,mode="title",inShot=false,scratch=false,dirty=true,previous=0,accum=0,portrait=false,view={s:1,ox:0,oy:0,dpr:1},activePointer=null;
let best=null;try{const parsed=Number(localStorage.getItem(KEY));if(Number.isInteger(parsed)&&parsed>0&&parsed<=MAX_SHOTS)best=parsed;}catch{}
let sinkMarks=[];const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
const round=(c,x,y,w,h,r)=>{c.beginPath();c.roundRect(x,y,w,h,r);};
function texture(){
  let grad=bc.createLinearGradient(0,0,0,H);grad.addColorStop(0,"#62503d");grad.addColorStop(.04,"#2c211b");grad.addColorStop(.52,"#35271d");grad.addColorStop(1,"#1a1511");
  bc.save();bc.shadowColor="#0009";bc.shadowBlur=15;bc.shadowOffsetY=8;round(bc,15,8,W-30,H-16,28);bc.fillStyle=grad;bc.fill();bc.restore();
  round(bc,21,14,W-42,H-28,23);bc.save();bc.clip();
  let seed=9123;const rand=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
  for(let i=0;i<330;i++){const y=rand()*H;bc.strokeStyle=i%2?"rgba(229,181,117,.05)":"rgba(7,3,0,.13)";bc.lineWidth=.5+rand()*1.5;bc.beginPath();bc.moveTo(0,y);bc.bezierCurveTo(220,y+rand()*6,710,y-rand()*8,W,y+rand()*4);bc.stroke();}
  bc.restore();bc.strokeStyle="#aa895c";bc.lineWidth=2;round(bc,26,19,W-52,H-38,17);bc.stroke();
  grad=bc.createLinearGradient(LEFT,TOP,RIGHT,BOTTOM);grad.addColorStop(0,"#35684e");grad.addColorStop(.5,"#244e3c");grad.addColorStop(1,"#163c2f");
  round(bc,LEFT-11,TOP-11,RIGHT-LEFT+22,BOTTOM-TOP+22,18);bc.fillStyle=grad;bc.fill();
  bc.save();round(bc,LEFT,TOP,RIGHT-LEFT,BOTTOM-TOP,12);bc.clip();
  for(let i=0;i<24000;i++){const x=LEFT+rand()*(RIGHT-LEFT),y=TOP+rand()*(BOTTOM-TOP);bc.fillStyle=i%3?"rgba(220,235,210,.04)":"rgba(0,0,0,.075)";bc.fillRect(x,y,1.4,.7);}
  bc.restore();
  bc.fillStyle="#37634b";bc.strokeStyle="#739478";bc.lineWidth=1;
  const rail=(x1,y1,x2,y2,vertical=false)=>{
    const g=bc.createLinearGradient(x1,y1,vertical?x1+11:x1,vertical?y1:y1+11);
    g.addColorStop(0,"#213f2d");g.addColorStop(.5,"#446e52");g.addColorStop(1,"#203e2b");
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
function ballDraw(b,x,y){
  ctx.save();ctx.translate(x,y);ctx.beginPath();ctx.ellipse(2,4,R+1,R*.88,0,0,Math.PI*2);ctx.fillStyle="#07150b72";ctx.fill();
  ctx.beginPath();ctx.arc(0,0,R,0,Math.PI*2);
  const g=ctx.createRadialGradient(-3.5,-4.5,.2,0,0,R);
  g.addColorStop(0,b.num===0?"#ffffff":b.color);g.addColorStop(.61,b.color);g.addColorStop(1,"#0c1511");
  ctx.fillStyle=g;ctx.fill();ctx.save();ctx.clip();
  if(b.num===9){ctx.fillStyle="#ded9c7";ctx.fillRect(-R,-R,2*R,R*.62);ctx.fillRect(-R,R*.38,2*R,R*.62);}
  const gl=ctx.createRadialGradient(-3.7,-4.5,.1,-3.7,-4.5,7);gl.addColorStop(0,"#fff8");gl.addColorStop(1,"#fff0");ctx.fillStyle=gl;ctx.fillRect(-R,-R,2*R,2*R);
  ctx.restore();
  if(b.num){ctx.fillStyle="#f0eadd";ctx.beginPath();ctx.arc(1,1,4.9,0,Math.PI*2);ctx.fill();if(portrait)ctx.rotate(-Math.PI/2);
    ctx.fillStyle="#202622";ctx.textAlign="center";ctx.textBaseline="middle";ctx.font="bold 7px Arial";ctx.fillText(String(b.num),portrait?-1:1,portrait?1:1.4);}
  ctx.restore();
}
function draw(alpha){
  dirty=false;
  ctx.setTransform(view.dpr,0,0,view.dpr,0,0);ctx.clearRect(0,0,canvas.width/view.dpr,canvas.height/view.dpr);
  ctx.translate(view.ox,view.oy);ctx.scale(view.s,view.s);
  if(portrait){ctx.translate(H,0);ctx.rotate(Math.PI/2);}
  ctx.drawImage(bg,0,0);
  const c=balls[0];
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
  balls=P.rack();shots=MAX_SHOTS;angle=0;inShot=false;scratch=false;sinkMarks=[];power.value="85";$("power-value").textContent="85%";
  status.textContent="Aim the cue, then strike to break the rack.";resume();
}
function fire(){
  if(mode!=="playing"||inShot||shots<=0||!P.shoot(balls,angle,Number(power.value)))return;
  shots--;inShot=true;scratch=false;status.textContent="Balls in motion";activePointer=null;hud();
}
function event(e){
  if(e.type!=="pocket")return;
  if(!reduced)sinkMarks.push({x:e.x,y:e.y,age:.35});
  if(e.num===0){scratch=true;shots=Math.max(0,shots-1);status.textContent="Scratch · extra shot deducted";}
  else if(!scratch)status.textContent="Ball "+e.num+" potted";
  hud();
}
function finish(){
  inShot=false;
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
