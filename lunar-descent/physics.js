/* Lunar Descent — original deterministic game simulation.
 * Units: metres, seconds, kilograms, Newtons. Canvas coordinates are separate.
 */
(function(root) {
  'use strict';
  const DT = 1 / 120, G = 1.62, W = 460, H = 255;
  const DRY = 820, FLOW = 6, THRUST = 4700, MAX_SPEED = 48;
  const DEG = Math.PI / 180;
  const LIMITS = Object.freeze({ vertical: 6, horizontal: 4, tilt: 12 * DEG, spin: 22 * DEG });
  const MISSIONS = Object.freeze([
    {name:'Mare Tranquillitatis', tag:'01 / Familiarisation', detail:'A broad, level landing strip. Learn to manage the final descent.', difficulty:'Training', pad:[180,280,24], start:[230,120,0,-4], fuel:220, terrain:[[0,35],[25,38],[55,30],[80,42],[112,18],[148,20],[180,24],[280,24],[322,37],[350,23],[384,45],[414,30],[460,40]]},
    {name:'Hadley Rille', tag:'02 / Ridge approach', detail:'Carry your lateral momentum across the ridge, then settle onto the narrow shelf.', difficulty:'Intermediate', pad:[304,371,32], start:[267,153,2.8,-4.5], fuel:205, terrain:[[0,65],[35,48],[82,59],[114,31],[145,22],[170,53],[201,63],[226,38],[253,45],[280,25],[304,32],[371,32],[389,64],[423,52],[460,68]]},
    {name:'Shackleton Basin', tag:'03 / Polar terrain', detail:'An offset landing site between steep ridges. Correct drift early; conserve propellant.', difficulty:'Advanced', pad:[136,190,38], start:[233,170,-3.7,-5.5], fuel:190, terrain:[[0,60],[31,85],[60,54],[91,70],[111,51],[136,38],[190,38],[209,58],[230,25],[259,20],[282,53],[310,74],[338,52],[372,78],[398,38],[430,58],[460,89]]}
  ]);
  const FEET = [[-9,-10],[9,-10]];
  const CONTACTS = [...FEET,[-10,-3],[-6,8],[6,8],[10,-3],[0,-7]];
  function clamp(x,a,b) { return Math.min(b,Math.max(a,x)); }
  function heightAt(m,x) {
    const t=m.terrain;
    if(x<=t[0][0]) return t[0][1];
    for(let i=1;i<t.length;i++) if(x<=t[i][0]){
      const [a,b]=t[i-1],[c,d]=t[i]; return b+(d-b)*(x-a)/(c-a);
    }
    return t[t.length-1][1];
  }
  function point(s,local) {
    const sn=Math.sin(s.a),cs=Math.cos(s.a);
    const [x,y]=local;
    return [s.x + x*cs+y*sn, s.y+y*cs-x*sn];
  }
  function feet(s){ return FEET.map(p=>point(s,p)); }
  function clearance(s,m){return Math.min(...feet(s).map(([x,y])=>y-heightAt(m,x)));}
  function newState(m) {
    const [x,y,vx,vy]=m.start;
    return {x,y,vx,vy,a:0,omega:0,fuel:m.fuel,elapsed:0,power:0,result:null};
  }
  function finish(s,ok,reason){ s.result={ok,reason};s.power=0;return s.result; }
  function classify(s,m) {
    const [left,right]=m.pad, f=feet(s);
    if(!f.every(([x])=>x>=left+1&&x<=right-1)) return 'Outside the marked landing zone';
    if(Math.abs(s.vx)>LIMITS.horizontal) return 'Excessive lateral drift';
    if(s.vy < -LIMITS.vertical || s.vy > 0.5) return 'Descent velocity outside safe limits';
    if(Math.abs(s.a)>LIMITS.tilt || Math.abs(s.omega)>LIMITS.spin) return 'Lander attitude outside safe limits';
    return '';
  }
  function step(s,m,input={},dt=DT) {
    if(s.result) return s.result;
    // Proportional attitude hold with damping simulates an RCS-assisted pilot.
    const turn=clamp(Number(input.turn)||0,-1,1);
    const target=turn*55*DEG;
    s.omega=clamp(s.omega+(target-s.a)*7*dt-s.omega*3.9*dt,-2.5,2.5);
    s.a=clamp(s.a+s.omega*dt,-64*DEG,64*DEG);
    const request=clamp(Number(input.thrust)||0,0,1);
    const fuelUsed=Math.min(s.fuel,FLOW*request*dt);
    s.fuel-=fuelUsed;s.power=fuelUsed/(FLOW*dt);
    const acc=THRUST*s.power/(DRY+s.fuel);
    s.vx+=Math.sin(s.a)*acc*dt;
    s.vy+=(Math.cos(s.a)*acc-G)*dt;
    const speed=Math.hypot(s.vx,s.vy);
    if(speed>MAX_SPEED){s.vx*=MAX_SPEED/speed;s.vy*=MAX_SPEED/speed;}
    s.x+=s.vx*dt;s.y+=s.vy*dt;s.elapsed+=dt;
    if(s.x<10||s.x>W-10||s.y>H+28) return finish(s,false,'Flight envelope exceeded');
    let overlap=0;
    for(const p of CONTACTS){
      const [x,y]=point(s,p);
      overlap=Math.max(overlap,heightAt(m,x)-y);
    }
    if(overlap>0){
      const reason=classify(s,m);
      s.y+=overlap; // solid terrain: place the visual hull at first contact
      return finish(s,!reason,reason||'Soft touchdown confirmed');
    }
    return null;
  }
  const api={DT,G,W,H,DRY,FLOW,THRUST,MAX_SPEED,DEG,LIMITS,MISSIONS,heightAt,point,feet,clearance,newState,classify,step,clamp};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.LunarPhysics=api;
})(globalThis);
