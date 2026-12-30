// Roads, parcels and collision boxes belong to the persistent city.
// District layers are disposable visual detail. Travel never writes to the economy.
import * as T from 'three';

const stops=[
 ['Сердце','Площадь и арена',0,22,'#60fff1'],
 ['Сакура','Парк и забег',-53,-36,'#ff93c4'],
 ['Полюс','Северные башни',0,-57,'#9cc8ff'],
 ['Вольт','Восточный технопарк',34,-21,'#ffbb58'],
 ['Атриум','Западный квартал',-34,12,'#b19aff'],
 ['Ривьера','Порт и колесо',34,68,'#71e2ff'],
 ['Спектр','Клубы и игры',-5,64,'#ff79ad'],
 ['Верфь','Завод и компании',27,18,'#99ffc5']
];
const district=(x,z)=>z>54?(x>3?5:6):z<=-35?(x<-32?1:x>=32?3:2):x<-28?4:x>28&&z<0?3:x>14?7:0;
const el=id=>document.getElementById(id);
export function buildCity({city,group,box,orb,cyl,ring,glow,inst,board,solids,release,closeChart,notify,setScale,canRide,cam,arrive}){
 const ink='#102238',glass='#355d80',white='#eaf4fb',light=glow('#70faff'),amber=glow('#ffb550');
 const layers=[],lights=stops.map(s=>glow(s[4]));
 // Neighbourhood batches are created on approach, at most one per frame.
 function decorate(index){
  const [name,,x,z,color]=stops[index],neon=lights[index],g=group(city);
  for(const b of solids){
   if(b.w<9||b.w>14||b.d<9||b.d>14||b.h<8||district(b.x,b.z)!==index)continue;
   if(Math.abs(b.x)<30&&b.z>=-24)continue;
   const roof=group(g,b.x,b.h,b.z),h=3+Math.abs(b.x%5);
   box(roof,ink,0,.4,0,b.w+.4,.86,b.d+.4);
   box(roof,neon,0,.84,0,b.w+.48,.12,b.d+.48);
   for(let j=0;j<4;j++){
    const r=group(roof);r.rotation.y=j*Math.PI/2;
    const d=(j%2?b.w:b.d)/2;
    for(let i=-1;i<=1;i++)box(r,neon,i*3,-b.h*.44,d+.06,.095,b.h*.83,.09);
    if(index===4||index===2)for(let f=0;f<3;f++)box(r,white,0,-1-f*2.7,d,8,.28,1);
   }
   if(index===3||index===7){
    for(let i=-1;i<=1;i++){
     cyl(roof,glass,i*3,h/2,0,2,h,2);
     for(const y of [1,h-.5,h])cyl(roof,amber,i*3,y,0,2.1,.2,2.1)
    }
   }else{
    for(let j=0;j<4;j++){
     let r=group(roof);r.rotation.y=j*.19;
     box(r,glass,0,1.3+j*1.65,0,8-j,1.62,8-j);
     box(r,neon,0,2.1+j*1.65,0,8.1-j,.13,8.1-j)
    }
    cyl(roof,ink,0,10,0,.35,7,.35);orb(roof,neon,0,13.6,0,.65,.65,.65)
   }
  }
  if(index===2){
   // The northern observatory bridges the road, clear of the parcel strips.
   const lab=group(g,0,0,-72);
   for(let s of [-1,1]){
    box(lab,glass,s*7,8,0,2,17,5).rotation.z=s*.19;
    box(lab,neon,s*7,8,2.52,.23,17,.14).rotation.z=s*.19
   }
   for(let j=0;j<7;j++){
    const r=22-Math.abs(j-2)*2.1;
    cyl(lab,j%2?white:ink,0,15+j*.7,0,r,.76,r);
    cyl(lab,neon,0,15.4+j*.7,0,r+.12,.09,r+.12)
   }
   orb(lab,glass,0,19,0,11,8,11);
   for(let j=0;j<3;j++)ring(lab,neon,0,24,0,5+j*.7,.11).rotation.set(.46,j,1.1*j)
  }
  if(index===4||index===3){
   // Repeated portals mark the two cross-city boulevards.
   for(let j=0;j<5;j++){
    const arch=group(g,x,0,z-8-j*5);
    for(let s of [-1,1]){
     box(arch,ink,s*5.4,4,0,.54,8.4,.74).rotation.z=s*.2;
     box(arch,neon,s*5.4,4,.4,.18,8.4,.08).rotation.z=s*.2;
     box(arch,glass,s*3,9,0,6.8,.72,.72).rotation.z=-s*.32;
     box(arch,neon,s*3,9,.4,6.8,.15,.08).rotation.z=-s*.32
    }
    if(index===3)orb(arch,amber,0,8.5,0,.9,1.7,.9)
   }
  }
  if(index===1){
   for(let j=0;j<13;j++){
    if(j===3||j===4)continue;
    const a=j*2*Math.PI/13,X=-53+Math.cos(a)*14,Z=-53+Math.sin(a)*14;
    cyl(g,'#674058',X,2,Z,.49,4,.49);
    for(let i=0;i<8;i++)orb(g,i%2?'#ff88b4':'#ffc5d4',X+Math.cos(i*2)*1.4,4.7+Math.sin(i*4)*.8,Z+Math.sin(i*2)*1.4,3.2,2.65,3);
    orb(g,neon,X,2.7,Z+.88,.5,.92,.5)
   }
  }
  if(index===5||index===6){
   for(let i=0;i<12;i++){
    const X=(index===5?1:-1)*(i*5.7+3);
    const m=group(g,X,0,80);m.rotation.z=(index===5?1:-1)*.27;
    const h=7+4*Math.sin(i*.65);
    box(m,glass,0,h*.5,0,.45,h,.5);box(m,neon,0,h*.5,.29,.17,h,.14);
    orb(m,neon,0,h,0,.6,.6,.6)
   }
  }
  // Floating arrival beacons leave the existing land grid unobstructed.
  const pad=group(g,x,.095,z);
  for(let i=0;i<24;i++){
   let r=group(pad);r.rotation.y=i*Math.PI/12;
   box(r,i%3?neon:white,0,0,2.65,.48,.025,i%3?.07:.32)
  }
  const sign=group(pad,0,index===0?8.2:5.8,-3.1);
  if(index===5){sign.position.set(3.1,7,0);sign.rotation.y=-Math.PI/2}
  if(index===6){sign.position.set(-2.2,7,-2.2);sign.rotation.y=Math.PI/4}
  if(index===7)sign.position.set(1,7,-3.1)
  board(sign,name.toUpperCase(),0,0,0,6,1.12,'#0c182b',color);
  box(sign,neon,0,-.61,0,6,.05,.11);
  inst(g);g.traverse(m=>{m.castShadow=false});return g
 }
 const taxi=group(city),fans=[];
 box(taxi,ink,0,0,0,3.8,.74,5);box(taxi,white,0,.46,0,3.6,.24,4.8);
 orb(taxi,glass,0,.73,0,3.22,2.4,4.4);
 for(const side of [-1,1]){
  box(taxi,light,side*1.91,.1,0,.09,.13,4.81);
  box(taxi,amber,side*.95,.18,2.53,1.52,.18,.1);
  for(const end of [-1,1]){
   const f=group(taxi,side*2.4,.15,end*1.56);
   ring(f,white,0,0,0,.86,.14);ring(f,light,0,-.14,0,.79,.08);
   fans.push(box(f,glass,0,0,0,.24,.1,1.54))
  }
 }
 taxi.visible=false;
 const deck=group(city);
 box(deck,ink,0,.15,0,1.98,.16,.68);
 for(let i of [-1,1]){
  box(deck,light,0,.14,i*.35,1.98,.09,.08);
  box(deck,white,i*.99,.2,0,.38,.16,.71).rotation.z=i*.33;
  cyl(deck,light,i*.81,.076,0,.42,.09,.42)
 }
 let ride=false,trip=null,elapsed=0,avg=20,scale=1,period=0,previous=-1;
 const bar=el('mobility'),menu=el('air'),panel=el('flight'),toggle=el('boardRide');
 function active(){return ride&&!trip&&canRide()}
 function switchRide(on){
  ride=on;toggle.dataset.on=String(on);toggle.textContent=on?'Сойти':'Ховерборд'
 }
 toggle.onclick=()=>{release();switchRide(!ride)};
 el('airClose').onclick=()=>menu.close();
 el('flyBtn').onclick=()=>{
  if(!canRide())return;
  release();el('flightList').replaceChildren();
  stops.forEach(([name,desc,x,z,c],i)=>{
   const b=document.createElement('button');b.style.setProperty('--t',c);
   b.textContent='0'+(i+1)+'   '+name;
   const detail=document.createElement('span');detail.textContent=desc;b.append(detail);
   b.onclick=()=>{menu.close();if(!canRide())return;
    const from=deck.position.clone().setY(0),to=new T.Vector3(x,0,z);
    if(from.distanceTo(to)<4)return notify('Ты уже здесь');
    for(let radius=0;radius<14;radius++){
     let clear=false;
     for(let j=0;j<16;j++){
      to.set(x+radius*Math.cos(j*.393),0,z+radius*Math.sin(j*.393));
      if(!solids.some(b=>Math.abs(to.x-b.x)<b.w/2+1&&Math.abs(to.z-b.z)<b.d/2+1)){clear=true;break}
     }
     if(clear)break;
     if(radius===13)return notify('Площадка занята')
    }
    release();closeChart();switchRide(false);trip={from,to,name,index:i,time:0,duration:4+from.distanceTo(to)/41};
    panel.hidden=false;bar.hidden=true;panel.querySelector('span').textContent='↑ '+name;taxi.visible=true
   };el('flightList').append(b)
  });menu.showModal()
 };
 function land(ok=true){
  if(!trip)return;
  taxi.visible=false;panel.hidden=true;
  const {to,index}=trip;trip=null;
  if(ok){release();arrive(to,index===5?-Math.PI/2:index===6?.84:0)}
 }
 panel.querySelector('button').onclick=()=>land();
 window.addEventListener('keydown',e=>{if(menu.open||trip){e.stopImmediatePropagation();if(trip&&e.code==='Escape')land()}},true);
 function travel(dt){
  if(!trip)return false;
  const {from,to,duration,name}=trip;
  const t=(trip.time+=dt)/duration;
  if(t>=1){land();return false}
  const k=T.MathUtils.smoothstep(t,.19,.81),a=Math.atan2(from.x-to.x,from.z-to.z);
  taxi.position.lerpVectors(from,to,k);taxi.position.y=2+53*T.MathUtils.smoothstep(Math.min(t,1-t),0,.29);
  taxi.rotation.y=a;taxi.rotation.z=.085*Math.sin(t*2*Math.PI);
  fans.forEach(f=>f.rotation.y+=dt*45);
  cam.position.copy(taxi.position).add(new T.Vector3(3,5,12).applyAxisAngle(new T.Vector3(0,1,0),a));
  cam.lookAt(taxi.position.x,taxi.position.y-2,taxi.position.z);
  city.userData.sky.position.copy(cam.position);
  panel.querySelector('span').textContent=name+'  ·  '+Math.floor(t*100)+'%';
  return true
 }
 function follow(hero){
  deck.visible=active()&&hero.visible;
  deck.position.copy(hero.position);deck.rotation.y=hero.rotation.y
 }
 function frame(ms,quality,outside,hero,paused){
  if(ms>0&&ms<220&&!paused&&!document.hidden){
   avg+=.06*(ms-avg);period+=ms;
   if(period>2800){
    period=0;
    const next=Math.min(1,Math.max(.66,scale+(avg>34?-.12:avg<21?.06:0)));
    if(Math.abs(next-scale)>.01)setScale(scale=next)
   }
  }
  if(!canRide()){if(trip)land(false);if(ride)switchRide(false)}
  bar.hidden=!canRide()||!!trip;
  if(!active())deck.visible=false;
  if(!outside)return;
  const p=hero.position;
  elapsed+=ms;
  const id=district(p.x,p.z);
  if(id!==previous){previous=id;el('ward').textContent=stops[id][0].toUpperCase();el('ward').style.color=stops[id][4]}
  if(elapsed<120)return;
  elapsed=0;
  let loaded=false;
  for(let i=0;i<stops.length;i++){
   const distance=Math.hypot(stops[i][2]-cam.position.x,stops[i][3]-cam.position.z);
   if(!layers[i]&&!loaded&&(i===id||distance<[47,72,114][quality])){layers[i]=decorate(i);loaded=true}
   if(layers[i])layers[i].visible=i===id||distance<[54,83,130][quality]
  }
 }
 function paint(ctx){
  for(const [,,x,z,c] of stops){
   ctx.strokeStyle=c;ctx.lineWidth=.42;ctx.beginPath();ctx.arc(x,z,2.3,0,Math.PI*2);ctx.stroke()
  }
 }
 function remote(g,on){
  if(on&&!g.userData.deck)g.userData.deck=box(g,'#60fff1',0,.12,0,2.25,.18,.72);
  if(g.userData.deck)g.userData.deck.visible=!!on
 }
 return {frame,travel,remote,paint,active,follow,flying:()=>!!trip}
}
