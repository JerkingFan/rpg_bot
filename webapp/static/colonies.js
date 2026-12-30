import * as T from 'three';

export function globe(kind,radius){
 const map=document.createElement('canvas');map.width=768;map.height=384;
 const c=map.getContext('2d'), pixels=c.createImageData(768,384);
 const colors=[[0x11548a,0x3780ad,0x549584,0xb7b28a,0xe6f4ff],
 [0x45495f,0x787589,0x9796a9,0xcac9d3,0xe4e4ef],
 [0x6a2c30,0x99422d,0xc0603a,0xf19253,0xffddb4]][kind];
 for(let y=0;y<384;y++)for(let x=0;x<768;x++){
  const u=x*Math.PI/384,v=y*Math.PI/384;
  let a=0;
  for(let j=1;j<=32;j*=2)a+=Math.sin(u*j*3+Math.sin(v*j*7)+kind)*Math.cos(v*j*5+Math.cos(u*j*6))/Math.sqrt(j);
  const clouds=Math.sin(6*u+Math.sin(v*18))*Math.cos(v*24+1.4*Math.sin(u*4+a));
  const col=colors[Math.abs(v-Math.PI/2)>1.38||(!kind&&clouds>.75)?4:a<-.55?0:a<.14?1:a<.63?2:3];
  const k=4*(y*768+x),d=1+Math.random()*.09;
  for(let j=0;j<3;j++)pixels.data[k+j]=((col>>(16-j*8))&255)*d;
  pixels.data[k+3]=255
 }
 c.putImageData(pixels,0,0);
 const tex=new T.CanvasTexture(map);tex.colorSpace=T.SRGBColorSpace;
 const g=new T.Mesh(new T.SphereGeometry(radius,56,36),new T.MeshStandardMaterial({map:tex,roughness:.93}));
 const halo=new T.Mesh(g.geometry,new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,
 vertexShader:'varying float edge;void main(){vec4 p=modelViewMatrix*vec4(position,1.);edge=pow(1.-max(0.,dot(normalize(normalMatrix*normal),normalize(-p.xyz))),3.);gl_Position=projectionMatrix*p;}',
 fragmentShader:'varying float edge;void main(){gl_FragColor=vec4(.38,.76,1.,edge*.72);}'}));
 halo.scale.setScalar(1.015);g.add(halo);return g
}
function sky(world,kind){
 const points=[];
 for(let i=0;i<3200;i++){
  const a=i*2.39996,y=i/1600-1,r=Math.sqrt(1-y*y);
  points.push(155*r*Math.sin(a),155*y,155*r*Math.cos(a))
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
 world.add(new T.Points(geo,new T.PointsMaterial({color:'#e4eeff',size:.35,fog:false})));
 world.background=new T.Color(kind===2?'#351632':'#060b26');
 world.add(new T.HemisphereLight(kind===2?'#ffd3b8':'#d6ecff','#645481',1.45));
 const key=new T.DirectionalLight('#fff0dd',3);key.position.set(-80,55,26);world.add(key)
}
export function settlements({box,orb,cyl,ring,glow,group,board,inst}){
 const worlds=[],ice=glow('#55ffe6'),fire=glow('#ffb242'),white='#edf3ff',ink='#192741';
  function outpost(id){
  const scene=new T.Scene(),hot=id===12,neon=hot?glow('#ff825c'):glow('#50ffbf'),stone=hot?'#403655':'#257981',ground=group(scene),walls=[],levels=[];
  sky(scene,hot?2:1);
  scene.fog=new T.FogExp2(hot?'#932f42':'#143a58',.009);
  const planet=globe(hot?2:0,26);planet.position.set(6,23,-96);scene.add(planet);
  const band=ring(scene,neon,6,23,-96,35,.54);band.rotation.set(.21,.16,.3);
  box(ground,stone,0,-.55,0,240,1,240);
  for(let i=0;i<42;i++){
   const a=i*2.39,r=56+i%17,h=7+Math.sin(i)*5;
   const mount=group(ground,Math.cos(a)*r,0,Math.sin(a)*r);
   cyl(mount,ink,0,h*.45,0,8,h,8);
   cyl(mount,neon,0,h*.9,0,8.3,.24,8.3);
   orb(mount,stone,0,h*.94,0,8.2,5,8.2)
  }
  for(const a of [-22,0,22]){
   for(const axis of [0,1]){
    const road=group(ground);road.rotation.y=axis*Math.PI/2;
    box(road,ink,a,.02,0,9,.09,80);
    for(const s of [-1,1])box(road,neon,a+s*4.25,.075,0,.1,.036,80)
   }
  }
  for(let x of [-33,-11,11,33])for(let z of [-33,-11,11,33]){
   const g=group(ground,x,0,z);walls.push({x,z,r:6.5});
   const lvl=Math.max(Math.abs(x),Math.abs(z))>20?2+(x+z+66)/22%3:1;
   cyl(g,ink,0,.39,0,12,.78,12);
   ring(g,neon,0,.83,0,5.75,.066);
   const house=group(scene,x,0,z);levels.push({house,lvl});
   if(hot){
    for(let i=0;i<5;i++){
     const deck=group(house);deck.rotation.y=.27*i;
     box(deck,i%2?stone:white,0,2+i*2.1,0,8-i*.8,1.9,8-i*.8);
     box(deck,neon,0,3+i*2.1,0,8.1-i*.8,.12,8.1-i*.8)
    }
   }else{
    cyl(house,white,0,2.1,0,10,2.6,10);
    orb(house,'#44c4bd',0,3.4,0,10.4,9.3,10.4);
    for(let a=0;a<3;a++)ring(house,white,0,3.5,0,5.21,.085).rotation.set(0,a*Math.PI/3,0);
    ring(house,neon,0,3.48,0,5.2,.15)
   }
   inst(house)
  }
  for(const x of [-4,4]){
   box(ground,white,x,3,20,.46,6,.46);
   box(ground,neon,x,3,20.28,.24,6,.1)
  }
  board(ground,hot?'БАЗАЛЬТ':'АВРОРА',0,6.1,20,8.5,1.65,'#09162c',hot?'#ff996a':'#61ffda');
  ring(ground,neon,0,.13,20,3.1,.12);
  inst(ground);
  return {scene,planet,walls,levels}
 }
 function grow(sites){
  for(const id of [11,12]){
   if(!worlds[id])continue;
   const local=sites.filter(b=>b.body===id);
   const tier=Math.min(4,Math.max(1,...local.map(b=>b.level))+Math.floor(local.reduce((n,b)=>n+b.people,0)/45));
   for(const {house,lvl} of worlds[id].levels)house.visible=tier>=lvl
  }
 }


 function make(id){if(id>=11)return outpost(id);
  const scene=new T.Scene(),mars=id===2,accent=mars?fire:ice,dark=mars?'#582f42':'#344065';
  sky(scene,id);
  const planet=globe(mars?1:0,mars?12:26);planet.position.set(mars?-37:28,34,-101);scene.add(planet);
  const terrain=group(scene),walls=[];
  box(terrain,mars?'#ac563b':'#717199',0,-.4,0,250,.72,250);
  for(let j=0;j<44;j++){
   const a=j*2.4,r=60+14*Math.sin(j),h=10+Math.cos(j*2.34)*7;
   orb(terrain,mars?'#773842':'#49547a',Math.cos(a)*r,-2,Math.sin(a)*r,24,h,21)
  }
  for(const x of [-22,0,22]){
   box(terrain,ink,x,0,0,8,.08,78);
   box(terrain,ink,0,.005,x,79,.08,8);
   for(const s of [-1,1]){
    box(terrain,accent,x+s*3.86,.06,0,.11,.05,79);
    box(terrain,accent,0,.065,x+s*3.86,79,.05,.11)
   }
  }
  for(let x of [-33,-11,11,33])for(let z of [-33,-11,11,33]){
   const h=7+Math.abs(Math.sin(x*.2+z*.13))*14;
   walls.push({x,z,r:6.5});
   if(mars){
    for(let i=0;i<4;i++){
     let shelf=group(terrain,x,0,z);shelf.rotation.y=i*.16;
     box(shelf,i%2?dark:ink,0,h*(i+.5)/4,0,10-i,h/4,10-i);
     box(shelf,accent,0,h*(i+1)/4,0,10.16-i,.14,10.16-i);
     for(const side of [-1,1])box(shelf,white,side*(4-i*.5),h*(i+.5)/4,0,.33,h/4,10.3-i)
    }
    for(let i=-1;i<2;i++)cyl(terrain,white,x+i*2,h+1,z,.46,4,.46)
   }else{
    cyl(terrain,dark,x,h*.32,z,11,h*.64,11);
    for(let j=0;j<5;j++)cyl(terrain,j%2?white:accent,x,1+h*.136*j,z,11.3,.24,11.3);
    orb(terrain,'#88acd5',x,h*.64,z,10.8,9,10.8);
    ring(terrain,ice,x,h*.64+.12,z,5.55,.13)
   }
  }
  for(let j=0;j<2;j++){
   const x=j?(mars?22:-22):0,z=j?-22:20;
   for(const s of [-1,1]){
    box(terrain,white,x+3.3*s,3,z,.43,6,.47);
    box(terrain,accent,x+3*s,3,z,.1,6,.55)
   }
   board(terrain,j?(mars?'РУДНИК':'ЛЕДНИК'):(mars?'АРЕС':'СЕЛЕНА'),x,6.1,z,7.5,1.6,'#111831',mars?'#ffb67c':'#70fff0');
   ring(terrain,accent,x,.15,z,2.7,.08)
  }
  const station=group(terrain,0,0,-33);
  for(let i=0;i<3;i++)ring(station,accent,0,13,0,7+i,.15).rotation.set(.4+i*.5,i*.45,.45);
  orb(station,white,0,13,0,5,5,5);
  for(let i=0;i<14;i++){
   const a=group(station);a.rotation.y=i*.449;
   box(a,dark,0,4,4,.5,8,1).rotation.x=.32
  }
  walls.push({x:0,z:-33,r:6});
  inst(terrain);terrain.traverse(o=>o.castShadow=false);
  return {scene,walls,planet}
 }
 let flight;
 function voyage(id){
  if(!flight){
   const scene=new T.Scene(),ship=group(scene),jets=[];
   sky(scene,0);
   box(ship,white,0,0,0,1.5,.9,5);orb(ship,'#528ab9',0,.35,-.65,1.36,1.22,2.85);
   for(let s of [-1,1]){
    box(ship,ink,s*1.6,0,.45,3,.26,2.1).rotation.y=-s*.34;
    box(ship,white,s*2.47,.62,1,.29,1.5,1.8).rotation.z=-s*.35;
    box(ship,fire,s*1.25,0,1.4,.74,.72,2.5);
    jets.push(orb(ship,ice,s*1.25,0,3.2,.42,.42,2))
   }
   for(let s of [-1,1]){
    box(ship,ink,s*.72,.35,.34,.15,.28,3.8);
    box(ship,ice,s*2.6,.65,1,.04,.14,1.9);
    box(ship,ink,s*1.25,0,2.38,.86,.84,.42);
    cyl(ship,white,s*1.25,0,2.67,.76,.31,.76).rotation.x=Math.PI/2;
    box(ship,ice,s*1.25,.4,1.38,.15,.06,1.36)
   }
   const gates=Array.from({length:3},(_,i)=>{
    const g=group(scene);ring(g,ice,0,0,0,3.5,.095).rotation.x=0;
    ring(g,white,0,0,0,3.8,.03).rotation.x=0;
    for(let j=0;j<12;j++){
     const a=group(g);a.rotation.z=Math.PI*j/6;
     box(a,fire,0,3.7,0,.38,.55,.28)
    }
    return g
   });
   flight={scene,ship,jets,planets:[],gates}
  }
  const f=flight;
  f.planet?.removeFromParent();f.planet=f.planets[id]??=globe(id,19);
  f.scene.add(f.planet);return f.scene
 }
 function animate(t,cam,pilot){
  const f=flight;f.planet.position.set(17-10*t,6,-82+t*52);f.planet.rotation.y=t*.45;
  f.ship.rotation.z=(pilot.x-f.ship.position.x)*-.14;
  f.ship.position.x+=(pilot.x-f.ship.position.x)*.21;
  f.ship.position.y+=(pilot.y-f.ship.position.y)*.21;
  f.gates.forEach((g,i)=>{
   const x=[-3.1,3.1,-1.8][i],y=[1.6,-1.5,-1][i],z=(t-.32-i*.28)*78;
   g.position.set(x,y,z);g.rotation.z=t*3;g.visible=z<6;
   if(z>=0&&pilot.passed===i){
    pilot.passed++;
    if(Math.hypot(f.ship.position.x-x,f.ship.position.y-y)<2.9)pilot.points++
   }
  });
  for(const jet of f.jets)jet.scale.z=2+Math.sin(t*95)*.48;
  cam.position.set(0,2.7,11);cam.lookAt(0,0,-3)
 }
 return {grow,get:id=>worlds[id]??=make(id),voyage,animate}
}
