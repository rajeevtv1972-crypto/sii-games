"use strict";
window.SoloGames=(()=>{
 const W=900,H=506,AQUA="#63ffdf",PINK="#ff83cf",ACID="#d7ff71";
 const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
 function text(ctx,t,x,y,size=24,c="#f7f4ff",align="center"){
  ctx.fillStyle=c;ctx.font="850 "+size+"px system-ui";ctx.textAlign=align;ctx.textBaseline="middle";ctx.fillText(t,x,y);
 }
 function box(ctx,x,y,w,h,r,c){ctx.fillStyle=c;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill()}
 function disc(ctx,x,y,r,c){ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()}
 function grad(ctx,x0,y0,x1,y1,stops){
  const g=ctx.createLinearGradient(x0,y0,x1,y1);
  stops.forEach(([pos,c])=>g.addColorStop(pos,c));return g;
 }
 function panel(ctx,title,sub){
  box(ctx,190,201,520,111,19,"#0e1435ef");
  text(ctx,title,450,238,36,ACID);text(ctx,sub,450,275,23,"#ddd8f8");
 }
 function best(key){
  const id="playtogether.best."+key;
  let value=0;
  try{value=Math.max(0,Number(localStorage.getItem(id))||0)}catch{}
  return {get value(){return value},record(score){try{value=Math.max(value,Number(localStorage.getItem(id))||0)}catch{}if(score<=value)return;value=score;try{localStorage.setItem(id,String(value))}catch{}}};
 }
 function stack(ctx){
  const record=best("skyline-stack"),colors=[AQUA,"#71a9ff","#aa81ff",PINK,"#ffb577",ACID];
  const sky=grad(ctx,0,0,120,H,[[0,"#10204f"],[.64,"#502064"],[1,"#8b386a"]]);
  const base={x:310,w:280};
  const state={score:0,over:false,ready:true,levels:[base],moving:{x:75,w:280,dx:1},note:"",noteTime:0,chip:null,clock:0};
  let actionWasDown=false;
  function update(d,held){
   if(state.over)return;
   state.clock+=d;state.noteTime-=d;
   if(state.chip){
    state.chip.dy+=.45*d;state.chip.y+=state.chip.dy*d;
    if(state.chip.y>H+40)state.chip=null;
   }
   const trigger=held("space")||held("w")||held("arrowup"),edge=trigger&&!actionWasDown;
   actionWasDown=trigger;
   if(state.ready){
    if(edge)state.ready=false;
    return;
   }
   const b=state.moving,v=(5.1+Math.min(10,state.score*.57))*d;
   if(!edge){
    b.x+=b.dx*v;
    if(b.x<62||b.x>838-b.w){b.x=clamp(b.x,62,838-b.w);b.dx=-b.dx}
    return;
   }
   const last=state.levels.at(-1),delta=b.x-last.x,perfect=Math.abs(delta)<=14;
   const x=perfect?last.x:Math.max(last.x,b.x),w=perfect?last.w:Math.min(last.x+last.w,b.x+b.w)-x;
   if(w<8){state.over=true;record.record(state.score);return}
   if(!perfect){state.chip={x:delta<0?b.x:x+w,w:last.w-w,y:0,dy:-1,color:colors[state.score%colors.length]}}
   state.levels.push({x,w});if(state.levels.length>9)state.levels.shift();
   state.score++;record.record(state.score);
   state.note=perfect?"PERFECT!":"FLOOR "+state.score;state.noteTime=33;
   state.moving={x:state.score%2?838-w:62,w,dx:state.score%2?-1:1};
  }
  function block(x,y,w,i){
   const c=colors[(i+colors.length)%colors.length];
   box(ctx,x,y+5,w,38,6,"#181a4fdb");box(ctx,x,y,w,35,6,c);
   if(w>16)box(ctx,x+4,y+3,w-8,5,2,"#ffffff94");
   if(w>37)for(let wx=x+12;wx<x+w-13;wx+=23)box(ctx,wx,y+16,8,9,1,"#292d652f");
  }
  function draw(){
   ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);
   disc(ctx,695,206,91,"#ffbc9849");disc(ctx,695,206,64,"#ffe2a782");
   for(let i=0;i<48;i++)disc(ctx,(i*177+49)%W,(i*121+61)%333,i%5===0?2:1,"#ffe1ff88");
   for(let i=0;i<18;i++){
    const x=i*53,h=64+((i*149)%133);box(ctx,x,H-h,48,h,3,i%2?"#211b4e":"#2e2358");
    for(let j=9;j<h-5;j+=21)for(let k=8;k<40;k+=13)if((i+j+k)%3)box(ctx,x+k,H-h+j,5,8,1,i%3?"#f7ac8e4f":"#9addeb66");
   }
   const topY=304,n=state.levels.length;
   state.levels.forEach((b,i)=>{
    const y=topY+(n-1-i)*40;if(y<H+36)block(b.x,y,b.w,state.score-(n-1-i));
   });
   const last=state.levels.at(-1),movingY=topY-40;
   ctx.fillStyle="#c2ffc14d";ctx.fillRect(last.x,147,2,movingY-148);ctx.fillRect(last.x+last.w,147,2,movingY-148);
   box(ctx,62,movingY+34,776,2,1,"#edc9ff4a");
   const b=state.moving;
   if(!state.over)block(b.x,movingY,b.w,state.score+1);else box(ctx,b.x,movingY,b.w,35,6,"#ff818d85");
   if(state.chip)box(ctx,state.chip.x,movingY+state.chip.y,state.chip.w,35,5,state.chip.color+"9a");
   box(ctx,24,22,852,63,11,"#111634db");
   text(ctx,"SKYLINE STACK",46,53,31,ACID,"left");text(ctx,"FLOORS "+state.score,537,53,28,"#fff");text(ctx,"BEST "+record.value,852,53,26,AQUA,"right");
   if(state.noteTime>0&&!state.over)text(ctx,state.note,450,123,33,state.note==="PERFECT!"?ACID:"#f8dbff");
   if(state.ready)panel(ctx,"BUILD THE SKYLINE","Tap Drop to start");
   if(state.over)panel(ctx,"TOWER COMPLETE","Floors "+state.score+" · Restart to try again");
  }
  const status=()=>state.ready?"Tap Drop or press Space to start.":state.over?"Tower complete · "+state.score+(state.score===1?" floor · Best ":" floors · Best ")+record.value:state.score+(state.score===1?" floor · Best ":" floors · Best ")+record.value+(state.noteTime>0&&state.note==="PERFECT!"?" · Perfect!":"");
  return {state,update,draw,status};
 }
 function prism(ctx){
  const record=best("prism-breaker"),palette=["#ff80b8","#feaa75","#fbe77f","#71f7ca","#70bcff","#b598ff"];
  const bg=grad(ctx,42,0,890,H,[[0,"#201846"],[.6,"#164969"],[1,"#322553"]]);
  const state={p:450,ball:{x:450,y:430,vx:3.1,vy:-6.1},score:0,lives:3,level:1,over:false,win:false,wait:40,staged:true,tiles:[],sparks:[]};
  const paddleY=449,half=70,r=10;
  function tiles(){
   const n=state.level+3;
   state.tiles=[];
   for(let row=0;row<n;row++)for(let col=0;col<9;col++){
    if(state.level===2&&row===2&&[0,4,8].includes(col))continue;
    if(state.level===3&&(row===0&&col%2===0||row===5&&(col===0||col===8)))continue;
    state.tiles.push({x:54+col*89,y:99+row*37,w:80,h:29,hue:row,hp:state.level===3&&row<2?2:1});
   }
  }
  function stage(){
   state.staged=true;state.wait=0;Object.assign(state.ball,{x:state.p,y:430,vx:(state.lives%2?1:-1)*(3.25+state.level*.18),vy:-(6.65+state.level*.45)});
  }
  function sparks(t){
   for(let i=0;i<7;i++)state.sparks.push({x:t.x+40,y:t.y+15,dx:Math.cos(i*.897)*(3+i%3),dy:Math.sin(i*.897)*4,life:15,color:palette[t.hue]});
  }
  function update(dt,held){
   if(state.over)return;
   const dir=Number(held("d")||held("arrowright"))-Number(held("a")||held("arrowleft"));
   state.p=clamp(state.p+dir*9.3*dt,23+half,877-half);
   for(const s of state.sparks){s.x+=s.dx*dt;s.y+=s.dy*dt;s.life-=dt}
   state.sparks=state.sparks.filter(s=>s.life>0);
   const ball=state.ball;
   if(state.staged){
    state.wait-=dt;ball.x=state.p;
    if(state.wait<=0&&(dir||held("space")))state.staged=false;
    return;
   }
   // Run short substeps so a fast rebound cannot skip through a brick or paddle.
   let left=dt;
   while(left>0&&!state.over&&!state.staged){
    const d=Math.min(left,.6);left-=d;
    const ox=ball.x,oy=ball.y;
    ball.x+=ball.vx*d;ball.y+=ball.vy*d;
    if(ball.x<=23+r||ball.x>=877-r){
     ball.x=clamp(ball.x,23+r,877-r);ball.vx=ball.x<450?Math.abs(ball.vx):-Math.abs(ball.vx);
    }
    if(ball.y<77+r){ball.y=77+r;ball.vy=Math.abs(ball.vy)}
    if(ball.vy>0&&oy+r<=paddleY&&ball.y+r>=paddleY&&Math.abs(ball.x-state.p)<=half+r){
     const offset=clamp((ball.x-state.p)/half,-1,1),speed=Math.min(11.9,Math.hypot(ball.vx,ball.vy)*1.014);
     ball.y=paddleY-r;ball.vx=(Math.abs(offset)<.08?(ball.vx<0?-.14:.14):offset)*speed*.91;
     ball.vy=-Math.sqrt(speed*speed-ball.vx*ball.vx);
    }
    const target=state.tiles.find(t=>t.hp&&ball.x+r>t.x&&ball.x-r<t.x+t.w&&ball.y+r>t.y&&ball.y-r<t.y+t.h);
    if(target){
     target.hp--;if(!target.hp){state.score+=10;record.record(state.score);sparks(target)}
     if((oy<=target.y-r&&ball.vy>0)||(oy>=target.y+target.h+r&&ball.vy<0))ball.vy=-ball.vy;
     else if(ox<=target.x-r||ox>=target.x+target.w+r)ball.vx=-ball.vx;
     else ball.vy=-ball.vy;
     ball.x=ox;ball.y=oy;
     if(state.tiles.every(t=>!t.hp)){
      if(state.level===3){state.win=true;state.over=true}
      else{state.level++;tiles();stage()}
     }
    }
    if(ball.y>H+r&&!state.over&&!state.staged){
     state.lives--;
     if(!state.lives)state.over=true;
     else stage();
    }
   }
  }
  tiles();stage();
  function draw(){
   ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
   for(let i=0;i<64;i++)disc(ctx,29+(i*113%839),84+(i*79%420),i%4===0?1.8:.8,"#d0d5ff45");
   box(ctx,23,76,854,419,9,"#121b4091");
   box(ctx,23,76,854,3,1,"#b58cff90");
   box(ctx,24,18,852,48,9,"#161633e8");
   text(ctx,"PRISM BREAKER",43,42,27,ACID,"left");
   text(ctx,"LEVEL "+state.level+"/3",456,42,26,"#fff");
   text(ctx,"SCORE "+state.score+" · LIVES "+state.lives,857,42,24,AQUA,"right");
   for(const t of state.tiles)if(t.hp){
    const c=palette[t.hue];
    box(ctx,t.x,t.y+3,t.w,t.h,5,c+"39");
    box(ctx,t.x,t.y,t.w,t.h,5,c);box(ctx,t.x+6,t.y+3,t.w-12,4,2,"#fff8");
    if(t.hp>1){box(ctx,t.x+30,t.y+11,21,11,2,"#26265086");text(ctx,"2",t.x+40,t.y+16,13,"#fff")}
   }
   for(const s of state.sparks)disc(ctx,s.x,s.y,s.life/5,s.color);
   box(ctx,state.p-half-7,paddleY-7,2*half+14,31,13,"#77ffe946");
   box(ctx,state.p-half,paddleY,2*half,17,8,AQUA);
   disc(ctx,state.ball.x,state.ball.y,18,"#fdffad69");disc(ctx,state.ball.x,state.ball.y,r,"#f9ffe5");
   if(state.over)panel(ctx,state.win?"ALL PRISMS CLEARED":"OUT OF BALLS","Score "+state.score+" · Restart to play again");
   else if(state.staged)text(ctx,"MOVE TO SERVE",450,382,34,"#fff5cf");
  }
  const status=()=>state.over?(state.win?"All three levels cleared!":"Out of balls.")+" · Score "+state.score+" · Best "+record.value:"Level "+state.level+"/3 · "+state.lives+" lives · Score "+state.score+(state.staged?" · Move to serve":"");
  return {state,update,draw,status};
 }
 return {create:(id,ctx)=>id==="stack"?stack(ctx):prism(ctx)};
})();
