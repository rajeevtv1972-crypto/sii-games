/* Original Rack Room physics. Fixed 120 Hz step, bounded speed, equal-mass normal
   impulses, rolling resistance and lower-restitution rail contacts. World units: canvas px. */
(function(root){
"use strict";
const W=1000,H=520,R=11,LEFT=65,RIGHT=935,TOP=55,BOTTOM=465,STEP=1/120,MAX_SPEED=840,POCKET_R=23;
const POCKETS=[[LEFT,TOP],[W/2,TOP],[RIGHT,TOP],[LEFT,BOTTOM],[W/2,BOTTOM],[RIGHT,BOTTOM]];
const COLORS=["#f0ece0","#cfa838","#2857a4","#b63c37","#563784","#d17b32","#24835c","#8e3833","#15191c","#d1ae38"];
const makeBall=(num,x,y)=>({num,x,y,px:x,py:y,vx:0,vy:0,down:false,color:COLORS[num]});
const clamp=(n,l,h)=>Math.max(l,Math.min(h,n));
function rack(){
  const order=[1,2,3,4,9,5,6,7,8], balls=[makeBall(0,310,260)];let i=0;
  for(let row=0;row<5;row++){
    const count=[1,2,3,2,1][row];
    for(let j=0;j<count;j++)balls.push(makeBall(order[i++],660+row*Math.sqrt(3)*(R+.13),260+(j-(count-1)/2)*(R+.13)*2));
  }
  return balls;
}
function sink(b,onEvent){
  for(const p of POCKETS){
    if(Math.hypot(b.x-p[0],b.y-p[1])<=POCKET_R){b.down=true;b.vx=b.vy=0;onEvent({type:"pocket",num:b.num,x:p[0],y:p[1]});return true;}
  }
  return false;
}
function rails(b,onEvent){
  let hit=0;
  if(b.x<LEFT+R){b.x=LEFT+R;if(b.vx<0){hit=Math.max(hit,-b.vx);b.vx=-b.vx*.79;}}
  if(b.x>RIGHT-R){b.x=RIGHT-R;if(b.vx>0){hit=Math.max(hit,b.vx);b.vx=-b.vx*.79;}}
  if(b.y<TOP+R){b.y=TOP+R;if(b.vy<0){hit=Math.max(hit,-b.vy);b.vy=-b.vy*.79;}}
  if(b.y>BOTTOM-R){b.y=BOTTOM-R;if(b.vy>0){hit=Math.max(hit,b.vy);b.vy=-b.vy*.79;}}
  if(hit>20)onEvent({type:"rail",speed:hit,x:b.x,y:b.y});
}
function collide(a,b,onEvent=()=>{}){
  let dx=b.x-a.x,dy=b.y-a.y,dist=Math.hypot(dx,dy);
  if(dist>=2*R)return;
  if(dist<1e-7){dx=1;dy=0;dist=0;}
  const nx=dist?dx/dist:1,ny=dist?dy/dist:0,overlap=(2*R-dist)/2;
  a.x-=nx*overlap;a.y-=ny*overlap;b.x+=nx*overlap;b.y+=ny*overlap;
  const rel=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
  if(rel>=0)return;
  const impulse=-(1+.94)*rel/2;
  a.vx-=impulse*nx;a.vy-=impulse*ny;b.vx+=impulse*nx;b.vy+=impulse*ny;
  if(-rel>20)onEvent({type:"collision",speed:-rel,x:(a.x+b.x)/2,y:(a.y+b.y)/2});
}
function step(balls,onEvent=()=>{}){
  for(const b of balls){
    if(b.down)continue;
    b.px=b.x;b.py=b.y;
    const speed=Math.hypot(b.vx,b.vy);
    if(speed){
      const next=Math.max(0,Math.min(MAX_SPEED,speed)*Math.exp(-.38*STEP)-25*STEP), factor=next/speed;
      b.vx*=factor;b.vy*=factor;
      if(next<2)b.vx=b.vy=0;
      b.x+=b.vx*STEP;b.y+=b.vy*STEP;
    }
    if(!sink(b,onEvent))rails(b,onEvent);
  }
  // Three short position/velocity solve passes allow packed clusters to settle
  // without any single frame's contact iterations becoming unbounded.
  for(let i=0;i<3;i++){
    for(let j=0;j<balls.length;j++)if(!balls[j].down)
      for(let k=j+1;k<balls.length;k++)if(!balls[k].down)collide(balls[j],balls[k],onEvent);
    for(const b of balls)if(!b.down&&!sink(b,onEvent))rails(b,onEvent);
  }
}
const moving=balls=>balls.some(b=>!b.down&&Math.hypot(b.vx,b.vy)>0);
function shoot(balls,angle,power){
  const c=balls[0];if(c.down||moving(balls)||!Number.isFinite(angle)||!Number.isFinite(power))return false;
  const speed=MAX_SPEED*clamp(power,0,100)/100;
  if(speed<3)return false;
  c.vx=Math.cos(angle)*speed;c.vy=Math.sin(angle)*speed;return true;
}
function respot(balls){
  const cue=balls[0],candidates=[[310,260]];
  for(let x=LEFT+R+9;x<RIGHT-R-9;x+=26)for(let y=TOP+R+9;y<BOTTOM-R-9;y+=26)candidates.push([x,y]);
  for(const [x,y] of candidates){
    if(POCKETS.some(p=>Math.hypot(x-p[0],y-p[1])<POCKET_R+R))continue;
    if(balls.some(b=>b.num&&!b.down&&Math.hypot(x-b.x,y-b.y)<2*R+1))continue;
    Object.assign(cue,{x,y,px:x,py:y,vx:0,vy:0,down:false});return true;
  }
  return false;
}
function ray(balls,angle){
  const c=balls[0],ux=Math.cos(angle),uy=Math.sin(angle);
  let distance=Math.min(ux>1e-8?(RIGHT-R-c.x)/ux:ux< -1e-8?(LEFT+R-c.x)/ux:Infinity,uy>1e-8?(BOTTOM-R-c.y)/uy:uy< -1e-8?(TOP+R-c.y)/uy:Infinity);
  let target=null;
  for(const b of balls){
    if(!b.num||b.down)continue;
    const dx=b.x-c.x,dy=b.y-c.y,t=dx*ux+dy*uy,perp=dx*dx+dy*dy-t*t;
    if(t<=0||perp>4*R*R)continue;
    const hit=t-Math.sqrt(Math.max(0,4*R*R-perp));
    if(hit>=0&&hit<distance){distance=hit;target=b;}
  }
  distance=Math.max(0,distance);return {distance,target,x:c.x+ux*distance,y:c.y+uy*distance};
}
root.RackPhysics={W,H,R,LEFT,RIGHT,TOP,BOTTOM,STEP,MAX_SPEED,POCKET_R,POCKETS,COLORS,makeBall,rack,step,moving,shoot,respot,ray,collide};
})(globalThis);
