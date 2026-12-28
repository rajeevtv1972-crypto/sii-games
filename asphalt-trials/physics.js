/* Asphalt Trials: fixed-rate vehicle dynamics in a 1120×770 world, 1 unit ≈ 0.25 m.
   All distances, velocity, acceleration and time are in world units and seconds. */
(function(root) {
  'use strict';
  const W=1120,H=770,STEP=1/120,MAX_SPEED=285,PEDAL_THRESHOLD=.12,DEFAULT_LAPS=2,MAX_LAPS=10;
  // Keep the original circuit geometry and medal targets intact for historical records.
  const MAPS=[
    {id:'forest',name:'Pine Ridge',subtitle:'Forest circuit · technical bends',terrain:'forest',road:57,shoulder:85,medals:[42,50,65],seed:4167,
     anchors:[[250,168],[475,110],[700,125],[931,230],[955,420],[806,567],[621,548],[530,405],[381,452],[340,650],[153,600],[121,380]]},
    {id:'quarry',name:'Copper Canyon',subtitle:'Desert quarry · sweeping corners',terrain:'desert',road:55,shoulder:80,medals:[39,48,61],seed:9351,
     anchors:[[274,148],[531,129],[803,133],[972,250],[959,455],[819,637],[599,645],[444,519],[232,610],[119,450],[125,269]]},
    {id:'coast',name:'Harbor Run',subtitle:'Coastal circuit · fast straights',terrain:'coast',road:59,shoulder:83,medals:[46,56,72],seed:7184,
     anchors:[[280,145],[860,145],[966,248],[938,408],[773,440],[754,619],[502,646],[198,615],[124,398],[140,234]]}
  ];
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)), angle=(a)=>Math.atan2(Math.sin(a),Math.cos(a));
  function circuit(id='forest',laps=DEFAULT_LAPS){
  const LAP_COUNT=Number.isInteger(laps)&&laps>=1&&laps<=MAX_LAPS?laps:DEFAULT_LAPS;
  const map=MAPS.find(m=>m.id===id)||MAPS[0],{anchors,road:ROAD,shoulder:SHOULDER}=map;
  const pts=[];
  for(let i=0;i<anchors.length;i++){
    const a=anchors[(i+anchors.length-1)%anchors.length], b=anchors[i], c=anchors[(i+1)%anchors.length], d=anchors[(i+2)%anchors.length];
    for(let j=0;j<20;j++){
      const t=j/20,t2=t*t,t3=t2*t;
      pts.push([0,1].map(k=>.5*((2*b[k])+(-a[k]+c[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t2+(-a[k]+3*b[k]-3*c[k]+d[k])*t3)));
    }
  }
  let length=0;
  const segments=pts.map((p,i)=>{let q=pts[(i+1)%pts.length],dx=q[0]-p[0],dy=q[1]-p[1],l=Math.hypot(dx,dy);let s={x:p[0],y:p[1],dx,dy,l,start:length};length+=l;return s;});
  function at(distance){
    let u=((distance%length)+length)%length;
    let s=segments.find(s=>u<=s.start+s.l)||segments[0],f=(u-s.start)/s.l;
    return {x:s.x+s.dx*f,y:s.y+s.dy*f,a:Math.atan2(s.dy,s.dx),s:u};
  }
  function nearest(x,y){
    let best=Infinity,out=null;
    for(const s of segments){
      const f=clamp(((x-s.x)*s.dx+(y-s.y)*s.dy)/(s.l*s.l),0,1),px=s.x+s.dx*f,py=s.y+s.dy*f;
      const d=(x-px)**2+(y-py)**2;
      if(d<best){best=d;out={x:px,y:py,a:Math.atan2(s.dy,s.dx),s:s.start+f*s.l,d:Math.sqrt(best)};}
    }
    return out;
  }
  const gates=Array.from({length:8},(_,i)=>at(length*i/8));
  const START=at(2);
  function create(){
    return {x:START.x,y:START.y,a:START.a,vx:0,vy:0,steer:0,speed:0,slip:0,surface:'ASPHALT',time:0,started:false,lapStart:0,laps:[],gate:1,lap:1,done:false,impact:0,wrongWay:false};
  }
  function begin(c,input){if(!c.done&&!c.started&&Math.max(Number(input.throttle)||0,Number(input.brake)||0)>=PEDAL_THRESHOLD)c.started=true;return c.started;}
  function update(c,input,dt=STEP){
    if(c.done||!begin(c,input))return;
    const oldX=c.x,oldY=c.y;
    c.time+=dt;c.impact=Math.max(0,c.impact-2.5*dt);
    let road=nearest(c.x,c.y),on=road.d<=ROAD-6;
    const throttle=clamp(input.throttle||0,0,1),brake=clamp(input.brake||0,0,1),steer=clamp(input.steer||0,-1,1);
    c.steer+=(steer-c.steer)*(1-Math.exp(-12*dt));
    let ca=Math.cos(c.a),sa=Math.sin(c.a),forward=c.vx*ca+c.vy*sa,lateral=-c.vx*sa+c.vy*ca;
    const grip=(on?1:.82)*(input.handbrake?.42:1);
    const velocityForYaw=clamp(forward<0?forward:Math.max(forward,throttle*38),-85,235);
    c.a=angle(c.a+c.steer*velocityForYaw/66*grip*dt/(1+Math.abs(forward)/430));
    ca=Math.cos(c.a);sa=Math.sin(c.a);
    forward=c.vx*ca+c.vy*sa;lateral=-c.vx*sa+c.vy*ca;
    // Brake pedal first decelerates forward travel; near rest it becomes reverse.
    if(brake>0&&forward>5)forward=Math.max(0,forward-brake*270*dt);
    else if(brake>0&&!throttle)forward-=brake*70*dt;
    forward+=throttle*(on?180:140)*Math.max(.12,1-Math.max(0,forward)/295)*dt;
    if(input.handbrake)forward*=Math.exp(-1.6*dt);
    forward*=Math.exp(-(on?.20:1.65)*dt);
    lateral*=Math.exp(-(on?8.8:4.6)*(input.handbrake?.20:1)*dt);
    forward=clamp(forward,-75,MAX_SPEED);
    c.vx=ca*forward-sa*lateral;c.vy=sa*forward+ca*lateral;
    const v=Math.hypot(c.vx,c.vy);
    if(v>MAX_SPEED){c.vx*=MAX_SPEED/v;c.vy*=MAX_SPEED/v;}
    c.x+=c.vx*dt;c.y+=c.vy*dt;
    road=nearest(c.x,c.y);
    // Broad continuous track guardrail: nearest-point projection resolves overlap and
    // removes outward normal velocity. Max step displacement 2.38 units < car width.
    if(road.d>SHOULDER-10){
      const nx=(c.x-road.x)/road.d,ny=(c.y-road.y)/road.d;
      c.x=road.x+nx*(SHOULDER-10);c.y=road.y+ny*(SHOULDER-10);
      const outward=c.vx*nx+c.vy*ny;
      if(outward>0){c.vx-=1.35*outward*nx;c.vy-=1.35*outward*ny;c.vx*=.82;c.vy*=.82;c.impact=Math.max(c.impact,clamp(outward/110,.12,1));}
    }
    c.speed=Math.hypot(c.vx,c.vy);c.slip=lateral;
    c.surface=road.d<=ROAD-6?'ASPHALT':'GRAVEL';
    c.wrongWay=c.speed>20&&(c.vx*Math.cos(road.a)+c.vy*Math.sin(road.a))<-15;
    const g=gates[c.gate],gx=Math.cos(g.a),gy=Math.sin(g.a);
    const d0=(oldX-g.x)*gx+(oldY-g.y)*gy,d1=(c.x-g.x)*gx+(c.y-g.y)*gy;
    if(d0<=0&&d1>0){
      const f=-d0/(d1-d0),cx=oldX+(c.x-oldX)*f,cy=oldY+(c.y-oldY)*f;
      const lat=Math.abs(-(cx-g.x)*gy+(cy-g.y)*gx);
      if(lat<=ROAD+8){
        if(c.gate===0){c.laps.push(c.time-c.lapStart);c.lapStart=c.time;if(c.lap>=LAP_COUNT)c.done=true;else c.lap++;}
        c.gate=(c.gate+1)%gates.length;
      }
    }
  }
  return {W,H,ROAD,SHOULDER,STEP,MAX_SPEED,pts,length,at,nearest,gates,LAP_COUNT,create,begin,update,angle,clamp,map};
  }
  const api={...circuit(),MAPS,circuit,PEDAL_THRESHOLD,DEFAULT_LAPS,MAX_LAPS};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.AsphaltPhysics=api;
})(typeof globalThis!=='undefined'?globalThis:this);
