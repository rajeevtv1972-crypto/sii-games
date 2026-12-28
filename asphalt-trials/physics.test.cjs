/* Run: node --test asphalt-trials/physics.test.cjs */
const {test}=require('node:test');
const assert=require('node:assert/strict');
const P=require('./physics.js');
test('throttle and brake change speed',()=>{
 const c=P.create();for(let i=0;i<240;i++)P.update(c,{throttle:1});assert(c.speed>100);let speed=c.speed;
 for(let i=0;i<60;i++)P.update(c,{brake:1});assert(c.speed<speed-40);
});
test('steering affects heading',()=>{
 const d=P.create(),e=P.create();for(let i=0;i<120;i++){P.update(d,{throttle:1,steer:.5});P.update(e,{throttle:1});}assert(Math.abs(P.angle(d.a-e.a))>.1);
});
test('gravel reduces acceleration',()=>{
 const x=P.at(100),n=[-Math.sin(x.a),Math.cos(x.a)],off=P.create(),on=P.create();
 Object.assign(off,{x:x.x+n[0]*66,y:x.y+n[1]*66,a:x.a});Object.assign(on,{x:x.x,y:x.y,a:x.a});
 for(let i=0;i<60;i++){P.update(off,{throttle:1});P.update(on,{throttle:1});}assert(on.speed>off.speed+10);
});
test('guardrail contains maximum-speed outward collision',()=>{
 const x=P.at(100),n=[-Math.sin(x.a),Math.cos(x.a)],c=P.create();
 Object.assign(c,{started:true,x:x.x+n[0]*74.9,y:x.y+n[1]*74.9,a:x.a+Math.PI/2,vx:n[0]*280,vy:n[1]*280});
 P.update(c,{});assert(P.nearest(c.x,c.y).d<=P.SHOULDER-10+.001);assert(c.impact>0);
});
test('fixed simulation steps independent of grouping',()=>{
 const a=P.create(),b=P.create();for(let i=0;i<120;i++)P.update(a,{throttle:1,steer:.1});
 for(let i=0;i<30;i++)for(let j=0;j<4;j++)P.update(b,{throttle:1,steer:.1});assert.deepEqual(a,b);
});
test('two ordered laps complete and elapsed time freezes',()=>{
 const sim=P.create(),seen=[];for(let i=0;i<120*100&&!sim.done;i++){
   const n=P.nearest(sim.x,sim.y),ahead=P.at(n.s+70),delta=P.angle(Math.atan2(ahead.y-sim.y,ahead.x-sim.x)-sim.a);
   P.update(sim,{throttle:Math.abs(delta)<.6?1:.4,steer:P.clamp(delta*2.8,-1,1)});if(seen.at(-1)!==sim.gate)seen.push(sim.gate);
 }
 assert(sim.done);assert.equal(sim.laps.length,2);assert.equal(seen.join(','),'1,2,3,4,5,6,7,0,1,2,3,4,5,6,7,0,1');
 const old=sim.time;P.update(sim,{throttle:1});assert.equal(sim.time,old);
});
test('reverse gate crossing is not counted',()=>{
 const c=P.create(),g=P.gates[1];Object.assign(c,{started:true,x:g.x+Math.cos(g.a)*.5,y:g.y+Math.sin(g.a)*.5,a:g.a+Math.PI,vx:-170*Math.cos(g.a),vy:-170*Math.sin(g.a)});
 P.update(c,{});assert.equal(c.gate,1);
});
test('armed timer stays at zero until gas or brake crosses threshold',()=>{
 const c=P.create(),before={...c};
 for(let i=0;i<1200;i++)P.update(c,{steer:1,handbrake:true,throttle:.08});
 assert.deepEqual(c,before);assert(!c.started);
 P.update(c,{brake:1});assert(c.started);assert.equal(c.time,P.STEP);
 P.update(c,{});assert.equal(c.time,2*P.STEP);
 const tap=P.create();assert(P.begin(tap,{throttle:1}));assert.equal(tap.time,0);
 P.update(tap,{});assert.equal(tap.time,P.STEP);
 assert.equal(P.create().started,false);
});
for(const m of P.MAPS)test('complete ordered gates and two laps on '+m.name,()=>{
 const track=P.circuit(m.id),sim=track.create(),seen=[];
 for(let i=0;i<120*100&&!sim.done;i++){
  const n=track.nearest(sim.x,sim.y),ahead=track.at(n.s+70),delta=P.angle(Math.atan2(ahead.y-sim.y,ahead.x-sim.x)-sim.a);
  track.update(sim,{throttle:Math.abs(delta)<.6?1:.4,steer:P.clamp(delta*2.8,-1,1)});
  assert(track.nearest(sim.x,sim.y).d<=track.SHOULDER-10+.001);
  if(seen.at(-1)!==sim.gate)seen.push(sim.gate);
 }
 assert(sim.done);assert(sim.time<m.medals[0]);assert.equal(sim.laps.length,2);
 assert.equal(seen.join(','),'1,2,3,4,5,6,7,0,1,2,3,4,5,6,7,0,1');
});
test('lap count defaults to two and rejects invalid choices',()=>{
 for(const n of [undefined,null,0,11,2.5,'3',NaN])assert.equal(P.circuit('forest',n).LAP_COUNT,2);
 for(let n=1;n<=10;n++)assert.equal(P.circuit('forest',n).LAP_COUNT,n);
});
for(const n of [1,3,5,10])test('finishes exactly '+n+' selected laps',()=>{
 const track=P.circuit('quarry',n),sim=track.create();
 for(let i=0;i<120*400&&!sim.done;i++){
  const nearest=track.nearest(sim.x,sim.y),ahead=track.at(nearest.s+70),delta=P.angle(Math.atan2(ahead.y-sim.y,ahead.x-sim.x)-sim.a);
  track.update(sim,{throttle:Math.abs(delta)<.6?1:.4,steer:P.clamp(delta*2.8,-1,1)});
  assert(sim.laps.length<=n);
  if(sim.laps.length<n)assert(!sim.done);
 }
 assert(sim.done);assert.equal(sim.lap,n);assert.equal(sim.laps.length,n);
 assert(Math.abs(sim.laps.reduce((a,b)=>a+b,0)-sim.time)<1e-7);
 const t=sim.time;track.update(sim,{throttle:1});assert.equal(sim.time,t);
 assert.equal(track.create().laps.length,0);assert.equal(track.create().time,0);
});
