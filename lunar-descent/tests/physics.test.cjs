const test=require('node:test'),assert=require('node:assert/strict');
const P=require('../physics.js');
function walk(m,actions,n=120,s=P.newState(m)){for(let i=0;i<n&&!s.result;i++)P.step(s,m,typeof actions==='function'?actions(s,i):actions);return s;}
test('Moon gravity is integrated at 120 Hz, with no fuel consumed during coast',()=>{
 const m=P.MISSIONS[0],s=walk(m,{});
 assert.ok(Math.abs(s.vy-(m.start[3]-P.G))<1e-10);
 assert.equal(s.fuel,m.fuel);assert.equal(s.x,m.start[0]);
});
test('Thrust spends propellant and accelerates away from the surface',()=>{
 const m=P.MISSIONS[0],s=walk(m,{thrust:1});
 assert.ok(Math.abs(s.fuel-(m.fuel-P.FLOW))<1e-8);
 assert.ok(s.vy>m.start[3]);assert.ok(s.power>.99);
});
test('Tilt changes lateral momentum; release actively stabilises attitude',()=>{
 const m=P.MISSIONS[0],s=walk(m,{turn:1,thrust:1},84);
 assert.ok(s.a>0&&s.vx>0);
 walk(m,{},240,s);assert.ok(Math.abs(s.a)<P.DEG*3);
});
test('Fuel cannot be negative or create thrust after exhaustion',()=>{
 const m=P.MISSIONS[0],s=P.newState(m);s.fuel=.01;
 P.step(s,m,{thrust:1});assert.equal(s.fuel,0);assert.ok(s.power<1);
 P.step(s,m,{thrust:1});assert.equal(s.power,0);
});
test('High-speed surface contact is solid; outside pad is rejected',()=>{
 const m=P.MISSIONS[0],s=P.newState(m);s.x=88;s.y=P.heightAt(m,s.x)+11;s.vy=-P.MAX_SPEED;
 walk(m,{},30,s);assert.equal(s.result.ok,false);assert.match(s.result.reason,/Outside/);
 assert.ok(P.clearance(s,m)>-1e-8);
});
test('Excessive impact velocity and angular drift are rejected',()=>{
 const m=P.MISSIONS[0],s=P.newState(m);s.y=m.pad[2]+10.2;s.vy=-12;
 walk(m,{},30,s);assert.equal(s.result.ok,false);assert.match(s.result.reason,/Descent velocity/);
 const a=P.newState(m);a.y=m.pad[2]+10.1;a.a=.3;a.vy=-2;
 walk(m,{},3,a);assert.equal(a.result.ok,false);assert.match(a.result.reason,/attitude/);
});
test('A completed impact cannot consume fuel or simulate extra movement',()=>{
 const m=P.MISSIONS[0],s=walk(m,{},4500);assert.equal(s.result.ok,false);
 const copy=JSON.stringify(s);P.step(s,m,{turn:1,thrust:1});assert.equal(JSON.stringify(s),copy);
});
test('30Hz and 144Hz frames reach identical fixed-step state',()=>{
 const m=P.MISSIONS[0];
 function displayRate(rate){
  let acc=0,steps=0,s=P.newState(m);
  for(let frame=0;frame<rate*4;frame++){
   acc+=1/rate;
   while(acc+1e-10>=P.DT){P.step(s,m,{thrust:steps%80<20?1:0,turn:steps%160<80?.2:-.2});steps++;acc-=P.DT}
  }
  assert.equal(steps,480);return s;
 }
 assert.deepEqual(displayRate(30),displayRate(144));
});
// A 10 Hz discrete controller uses only the same binary thrust and turn actions offered to a human.
// This exercises actual terrain and touchdown criteria, not a teleport or separate landing rule.
for(const m of P.MISSIONS)test(m.name+' is landable with keyboard-equivalent inputs',()=>{
 const s=P.newState(m);let action={turn:0,thrust:0},fraction=0;
 for(let i=0;i<120*90&&!s.result;i++){
  const altitude=Math.max(0,P.clearance(s,m)),mid=(m.pad[0]+m.pad[1])/2;
  const targetVx=P.clamp((mid-s.x)*.23,-7,7)*(altitude<20?.6:1);
  const ax=P.clamp((targetVx-s.vx)*.9,-2,2);
  const desiredVy=-P.clamp(Math.sqrt(1.7*altitude),2.5,8);
  const ay=P.clamp((desiredVy-s.vy)*.65+P.G,.15,4.5);
  const targetAngle=P.clamp(Math.atan2(ax,ay),-55*P.DEG,55*P.DEG);
  const power=P.clamp(Math.hypot(ax,ay)/(P.THRUST/(P.DRY+s.fuel)),0,1);
  if(i%12===0){action.turn=altitude<8||Math.abs(targetAngle-s.a)<.10?0:targetAngle>s.a?1:-1;fraction+=power;action.thrust=fraction>=.5?1:0;if(action.thrust)fraction-=1}
  P.step(s,m,action);
 }
 assert.equal(s.result?.ok,true,s.result?.reason);assert.ok(s.fuel>0);
 assert.ok(Math.abs(s.vx)<=P.LIMITS.horizontal&&s.vy>=-P.LIMITS.vertical);
});
