// Rack Room deterministic physics checks. Run: node rack-room/physics.test.cjs
"use strict";
const assert=require("node:assert/strict");require("./physics.js");
const P=globalThis.RackPhysics,close=(a,b,t=.00001)=>assert.ok(Math.abs(a-b)<t,a+" != "+b);
let checks=0;function test(name,fn){fn();console.log("PASS",name);checks++;}
const settle=(b)=>{let i=0;while(P.moving(b)&&i++<1500)P.step(b);assert.ok(i<1500,"shot settles");};
test("rack has ten separated balls, all object balls unique",()=>{
  const b=P.rack();assert.equal(b.length,10);assert.equal(new Set(b.map(a=>a.num)).size,10);
  b.forEach((a,i)=>b.slice(i+1).forEach(c=>assert.ok(Math.hypot(a.x-c.x,a.y-c.y)>=P.R*2)));
});
test("equal mass impulses conserve axial momentum and lose energy",()=>{
  const a=P.makeBall(0,300,260),b=P.makeBall(1,321,260);a.vx=100;
  P.collide(a,b);close(a.vx,3);close(b.vx,97);close(a.vx+b.vx,100);
  assert.ok(a.vx**2+b.vx**2<10000);close(Math.hypot(b.x-a.x,b.y-a.y),22);
});
test("separating overlaps never add velocity or re-bounce",()=>{
  const a=P.makeBall(0,300,260),b=P.makeBall(1,321,260);a.vx=-30;b.vx=20;
  P.collide(a,b);assert.equal(a.vx,-30);assert.equal(b.vx,20);
});
test("fast rail bounce cannot cross playable bounds",()=>{
  const b=P.makeBall(0,P.LEFT+P.R+1,260);b.vx=-P.MAX_SPEED;P.step([b]);
  assert.ok(b.x>=P.LEFT+P.R);assert.ok(b.vx>0&&b.vx<P.MAX_SPEED);
});
test("all six pocket centers capture once without re-emitting",()=>{
  for(const [x,y] of P.POCKETS){let b=P.makeBall(1,x,y),count=0;P.step([b],e=>{if(e.type==="pocket")count++});
  P.step([b],()=>count++);assert.ok(b.down);assert.equal(count,1);}
});
test("scratch respot does not overlap occupied head spot",()=>{
  const c=P.makeBall(0,310,260),b=P.makeBall(1,310,260);c.down=true;assert.ok(P.respot([c,b]));
  assert.equal(c.down,false);assert.ok(Math.hypot(c.x-b.x,c.y-b.y)>P.R*2);
});
test("rolling resistance settles and shooting rejected during motion",()=>{
  const b=P.rack();assert.ok(P.shoot(b,.1,100));assert.equal(P.shoot(b,.2,50),false);settle(b);
  assert.ok(P.shoot(b,0,20));settle(b);
});
test("aim guide identifies apex ball at precise impact distance",()=>{
  const b=P.rack(),r=P.ray(b,0);assert.equal(r.target.num,1);close(r.x,b[1].x-P.R*2);
});
test("full precision rack is solvable within 24 shots, no scratch",()=>{
 const b=P.rack(),solution=[[0,100],[-.17335207925446872,53.46577980808463],[-1.223367068670676,42.94573916239419],[-2.8718443027786043,56.19546353349515],[2.009959649494699,83.6589892404296],[2.7594538022999,41.5855319956916],[.04616372661513592,66.28732197992035],[-.22517564963374098,80],[2.771648231477646,72.56426079677033]];
 for(const [a,p] of solution){assert.ok(P.shoot(b,a,p));settle(b);assert.ok(!b[0].down);}
 assert.equal(b.filter(x=>x.num&&x.down).length,9);
});
console.log(checks+" deterministic checks passed.");

