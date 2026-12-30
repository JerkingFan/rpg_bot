import {newNames,newFacts} from './frontier.js?v=34';
import * as T from 'three';
import {globe} from './colonies.js?v=34';
const $=id=>document.getElementById(id);
const names=['Земля','Луна','Марс','Кольца Тефии','Ледяное ядро','Янтарный гигант','Маяк «Зенит»','Белая звезда'];
const facts=[
 'Наклон земной оси определяет смену времён года.',
 'Луна делает оборот вокруг своей оси за то же время, что и вокруг Земли. Поэтому мы видим почти одну сторону.',
 'Красный цвет поверхности Марса связан с оксидами железа.',
 'Кольца состоят из отдельных частиц. Внутренние частицы движутся быстрее внешних.',
 'При нагреве лёд кометы переходит в газ и образует кому. Ионный хвост направлен от звезды.',
 'Полосы гигантов образуют облака и струйные течения разных широт.',
 'Положение космического аппарата можно измерять по задержке радиосигнала.',
 'Звёзды светят благодаря термоядерным реакциям в их недрах.'
];
names.push(...newNames);facts.push(...newFacts);
const V=T.Vector3,cap=T.MathUtils.clamp;
export function explorer(api,save,pioneer){
 const {cam,group,box,orb,cyl,ring,glow,inst}=api;
 const ui=$('voyager'),map=$('sectorMap'),shipPos=new V(),velocity=new V(),forward=new V(),right=new V(),aim=new V();
 let scene,craft,stars,rock,targets,selected=1,yaw=0,pitch=0,cruise=false,t=0,drag,held={},scans=[],motor;
 const fleet=new Map();
 function peers(players,id){
  const active=new Set();
  for(const p of players){
   if(p.id===id||!p.craft)continue;
   active.add(p.id);
   let r=fleet.get(p.id);
   if(!r){
    const model=craft.clone();scene.add(model);model.position.fromArray(p.craft);
    const c=document.createElement('canvas');c.width=256;c.height=56;
    const ctx=c.getContext('2d');ctx.font='bold 31px Arial';ctx.textAlign='center';ctx.fillStyle='#a5ffe9';ctx.fillText(p.name,128,40,246);
    const label=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(c)}));
    label.scale.set(8,1.75,1);scene.add(label);
    r={model,label,to:new V(),rot:new T.Quaternion()};fleet.set(p.id,r)
   }
   r.to.fromArray(p.craft);
   r.rot.setFromEuler(new T.Euler(p.craft[4],p.craft[3],0,'YXZ'))
  }
  for(const [key,r] of fleet)if(!active.has(key)){
   r.model.removeFromParent();r.model.traverse(o=>{if(o.isInstancedMesh)o.dispose()});
   r.label.removeFromParent();r.label.material.map.dispose();r.label.material.dispose();fleet.delete(key)
  }
 }
 const distance=target=>shipPos.distanceTo(target.position)-target.radius;
 function create(bodies){
  scene=new T.Scene();scene.background=new T.Color('#020511');
  const sun=new T.PointLight(0xffdfaa,900000,0,2);sun.position.set(-350,210,390);scene.add(sun);
  const key=new T.DirectionalLight('#fff2d6',2.4);key.position.set(-15,8,2);scene.add(key);
  scene.add(new T.HemisphereLight('#a0beff','#7257a5',1.22));
  const coords=[],colors=[];
  for(let i=0;i<11500;i++){
   const a=i*2.39996323,y=i%3?Math.random()*2-1:.32*Math.sin(a)+.11*(Math.random()+Math.random()-1),
    r=Math.sqrt(1-y*y),l=.35+Math.random()*.85;
   coords.push(2350*r*Math.cos(a),2350*y,2350*r*Math.sin(a));colors.push(l*.85,l*(i%3?.95:.63),l*1.35)
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(coords,3));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  stars=new T.Points(geo,new T.PointsMaterial({vertexColors:true,size:1.75,sizeAttenuation:false}));scene.add(stars);
  const w=768,h=384,c=document.createElement('canvas');c.width=w;c.height=h;
  const ctx=c.getContext('2d');ctx.globalCompositeOperation='lighter';
  for(let j=0;j<800;j++){
   let x=Math.random()*w,y=170+53*Math.sin(6.28*x/w)+42*(Math.random()+Math.random()-1);
   const r=6+Math.random()*42,grad=ctx.createRadialGradient(x,y,0,x,y,r);
   grad.addColorStop(0,j%2?'#392c8812':'#166cb00e');grad.addColorStop(1,'#08093000');ctx.fillStyle=grad;ctx.fillRect(x-r,y-r,2*r,2*r)
  }
  const nebula=new T.Mesh(new T.SphereGeometry(2460,48,32),new T.MeshBasicMaterial({map:new T.CanvasTexture(c),side:T.BackSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
  stars.add(nebula);
  const cyan=glow('#66ffee'),gold=glow('#ffb050'),dark='#17213d',hull='#b0cdec';
  targets=bodies.map(([x,y,z,radius],i)=>{
   const root=group(scene,x,y,z),body=i<6?globe([0,1,2,2,1,2][i],radius):null;
   if(body)root.add(body);
   if(i===3||i===5){
    body.material.color.set(i===3?'#eea579':'#ffaf55');
    for(let j=0;j<24;j++){
     const inner=radius*(1.17+j*.04);
     const band=new T.Mesh(new T.RingGeometry(inner,inner+radius*.035,100),new T.MeshBasicMaterial({color:j%4?'#dda774':'#fff4cc',transparent:true,opacity:.18+.45*Math.sin(j*.6)**2,side:T.DoubleSide}));
     band.rotation.set(1.25,0,.4);root.add(band)
    }
    root.rotation.z=.35
   }
   if(i===4)body.material.color.set('#65d5ff');
   if(i===6){
    cyl(root,hull,0,0,0,8,26,8);
    for(let j=-1;j<2;j++)ring(root,cyan,0,j*6,0,12,1);
    for(let j of [-1,1])box(root,'#4457a8',j*14,0,0,20,.8,10)
   }
   if(i===7){
    orb(root,glow('#fff4d8'),0,0,0,120,120,120);
    const halo=new T.Sprite(new T.SpriteMaterial({map:flare(),transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
    halo.scale.setScalar(490);root.add(halo)
   }
   if(i>=8)pioneer.create(scene,root,i,radius);
   return {root,body,radius,position:root.position}
  });
  rock=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshStandardMaterial({color:'#827e94',flatShading:true}),750);
  const node=new T.Object3D();
  for(let i=0;i<750;i++){
   const a=i*2.4,r=380+90*Math.random();
   node.position.set(Math.sin(a)*r,Math.sin(i*12)*46,Math.cos(a)*r-100);
   node.rotation.set(i,i*5,0);node.scale.set(1+i%4,.8+i%3,.9+i%5);node.updateMatrix();rock.setMatrixAt(i,node.matrix)
  }
  scene.add(rock);
  craft=group(scene);
  box(craft,dark,0,0,0,1.42,.78,4.6);orb(craft,hull,0,0,-1.16,1.64,1.2,4.5);
  orb(craft,'#3873aa',0,.51,-1,1.1,.69,2.1);
  motor=group(craft);
  for(const s of [-1,1]){
   box(craft,hull,1.71*s,.01,.46,3.8,.26,1.35).rotation.y=-s*.49;
   box(craft,dark,1.7*s,0,1.12,3,.32,.7).rotation.y=-s*.34;
   box(craft,cyan,s*3.1,.19,1.18,.15,.11,1.54);
   box(craft,hull,s*1.35,.61,1.52,.17,1.34,1.64).rotation.z=-s*.41;
   box(craft,gold,s*1.59,1.2,1.66,.26,.12,1.45);
   cyl(craft,dark,s*.89,0,1.14,.86,2.51,.86).rotation.x=Math.PI/2;
   ring(craft,cyan,s*.89,0,2.43,.34,.075).rotation.x=0;
   orb(motor,cyan,s*.89,0,2.77,.44,.44,1.46)
  }
  inst(craft)
 }
 function flare(){
  const c=document.createElement('canvas');c.width=c.height=128;
  const g=c.getContext('2d'),v=g.createRadialGradient(64,64,0,64,64,64);
  v.addColorStop(0,'#ffffff');v.addColorStop(.24,'#ffe395cc');v.addColorStop(1,'#ffb04e00');
  g.fillStyle=v;g.fillRect(0,0,128,128);return new T.CanvasTexture(c)
 }
 function choose(i){
  selected=i;cruise=false;
  $('destination32').textContent=names[i]+' ▾';
  $('fact32').hidden=true
 }
 function start(id,bodies,atlas){
  if(!scene)create(bodies);
  peers([],0);scans=atlas||[];choose((id+1)%3);held={};drag=null;
  forward.subVectors(targets[selected].position,targets[id].position).normalize();
  shipPos.copy(targets[id].position).addScaledVector(forward,targets[id].radius+17);
  yaw=Math.atan2(-forward.x,-forward.z);pitch=Math.asin(forward.y);velocity.setScalar(0);
  ui.hidden=true;map.hidden=true;
  api.enter(scene);cam.far=3200;cam.fov=65;cam.updateProjectionMatrix();ui.hidden=false;
  $('fact32').hidden=false;$('fact32').textContent='Курс пальцем или мышью · W/S тяга · A/D вбок · Shift ускорение · пробел тормоз'
 }
 function chart(){
  map.hidden=!map.hidden;if(map.hidden)return;
  held={};drag=null;
  map.replaceChildren();
  const head=document.createElement('div');head.textContent='УЧЕБНЫЙ СЕКТОР · '+scans.length+'/13 · расстояния условны';map.append(head);
  const radar=document.createElement('canvas');radar.width=420;radar.height=282;radar.id='radar32';map.append(radar);
  radar.onclick=e=>{
   const r=radar.getBoundingClientRect();
   const x=(e.clientX-r.left)*420/r.width,y=(e.clientY-r.top)*282/r.height;
   targets.forEach((v,i)=>{if(Math.hypot(x-200-v.position.x*.24,y-174-v.position.z*.24)<16){choose(i);map.hidden=true}})
  };
  targets.forEach((v,i)=>{
   const dock=i<3||(i>=11&&pioneer.developed(i));
   const b=document.createElement('button');b.textContent=(scans.includes(i)?'✓ ':'')+names[i]+' · '+Math.ceil(distance(v))+' ед.'+(dock?' · док':'');
   b.onclick=()=>{choose(i);map.hidden=true};map.append(b)
  })
 }
 $('destination32').onclick=chart;
 $('pilot32').onclick=()=>{cruise=!cruise;held={};drag=null};
 $('recall32').onclick=()=>save('recall',0);
 $('scan32').onclick=()=>save('scan',selected);
 $('action33').onclick=()=>{cruise=false;velocity.setScalar(0);pioneer.open(selected)};
 $('dock32').onclick=()=>save('dock',selected);
 for(const b of ui.querySelectorAll('[data-engine]')){
  b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);held[b.dataset.engine]=true;cruise=false};
  b.onlostpointercapture=()=>{delete held[b.dataset.engine]}
 }
 ui.onpointerdown=e=>{
  if(e.target!==ui)return;
  if(!map.hidden){map.hidden=true;return}
  ui.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,y:e.clientY};cruise=false;$('fact32').hidden=true
 };
 ui.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return;
  yaw-=(e.clientX-drag.x)*.006;pitch=cap(pitch-(e.clientY-drag.y)*.006,-1.54,1.54);
  drag.x=e.clientX;drag.y=e.clientY
 };
 ui.onlostpointercapture=e=>{if(drag?.id===e.pointerId)drag=null};
 window.addEventListener('blur',()=>{held={};drag=null});
 function frame(dt,keys){if($('mining33').open)return;
  t+=dt;
  for(const {model,label,to,rot} of fleet.values()){
   model.position.lerp(to,1-Math.exp(-dt*12));model.quaternion.slerp(rot,1-Math.exp(-dt*12));
   label.position.copy(model.position);label.position.y+=2.9;
   label.visible=model.visible=model.position.distanceTo(shipPos)>4
  }
  if(!map.hidden){
   const ctx=$('radar32').getContext('2d');ctx.fillStyle='#060b1a';ctx.fillRect(0,0,420,282);
   ctx.strokeStyle='#1b2c47';ctx.beginPath();
   for(let j=0;j<420;j+=25){ctx.moveTo(j,0);ctx.lineTo(j,282);ctx.moveTo(0,j);ctx.lineTo(420,j)}ctx.stroke();
   const xy=p=>[cap(200+p.x*.24,6,414),cap(174+p.z*.24,6,276)];
   ctx.strokeStyle='#79f9d3';ctx.beginPath();ctx.moveTo(...xy(shipPos));ctx.lineTo(...xy(targets[selected].position));ctx.stroke();
   targets.forEach(({position:p,radius},i)=>{
    const [x,y]=xy(p);ctx.fillStyle=['#65b6ff','#dedff7','#ee7649','#ffbe82','#71ffff','#e8a451','#d5d3fa','#fffbd3','#efca83','#88faff','#a786ff','#64ffba','#ff9562'][i];
    ctx.beginPath();ctx.arc(x,y,Math.max(4,radius*.18),0,Math.PI*2);ctx.fill();
    ctx.font='bold 12px Arial';
    const dy=({3:-8,6:17,8:-9,12:-12})[i]??(y>165&&y<251?16:-8);
    ctx.fillText(names[i],Math.min(x+10,413-ctx.measureText(names[i]).width),Math.max(14,y+dy))
   });
   for(const r of fleet.values()){ctx.fillStyle='#ff84be';ctx.fillRect(...xy(r.to),5,5)}
   ctx.fillStyle='#7bffb5';ctx.fillRect(...xy(shipPos),7,7)
  }
  const dest=targets[selected],down=k=>!!(held[k]||keys[k]);
  aim.subVectors(dest.position,shipPos).normalize();
  if(cruise){
   for(const o of targets){
    if(o===dest)continue;
    const delta=o.position.clone().sub(shipPos),along=delta.dot(aim);
    if(along<=0||along>Math.min(150,distance(dest)))continue;
    const side=delta.addScaledVector(aim,-along);
    if(side.length()>o.radius+26)continue;
    if(side.length()<.05)side.set(0,1,0);
    aim.addScaledVector(side.normalize(),-Math.min(5,(o.radius+32)/along)).normalize()
   }
  }
  if(down('KeyW')||down('KeyS')||down('KeyA')||down('KeyD')||down('Space'))cruise=false;
  if(cruise){
   const angle=Math.atan2(-aim.x,-aim.z)-yaw;
   yaw+=Math.atan2(Math.sin(angle),Math.cos(angle))*Math.min(1,dt*4);
   pitch+=(Math.asin(aim.y)-pitch)*Math.min(1,dt*4)
  }
  forward.set(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));
  right.set(Math.cos(yaw),0,-Math.sin(yaw));
  if(cruise){
   velocity.lerp(aim.clone().multiplyScalar(cap((distance(dest)-15)*1.3,0,84)),1-Math.exp(-dt*5));
   if(distance(dest)<16){cruise=false;velocity.setScalar(0)}
  }else{
   const acc=down('ShiftLeft')?94:34;
   velocity.addScaledVector(forward,dt*acc*(Number(down('KeyW'))-Number(down('KeyS'))));
   velocity.addScaledVector(right,dt*acc*(Number(down('KeyD'))-Number(down('KeyA'))));
   velocity.multiplyScalar(Math.exp(-dt*(down('Space')?7:.22))).clampLength(0,94)
  }
  shipPos.addScaledVector(velocity,dt);
  for(const obj of targets){
   if(distance(obj)<6){
    shipPos.sub(obj.position).normalize().multiplyScalar(obj.radius+6).add(obj.position);
    velocity.setScalar(0)
   }
   if(obj.body)obj.body.rotation.y=t*.024
  }
  stars.position.copy(shipPos);
  craft.position.copy(shipPos);craft.rotation.set(pitch,yaw,(Number(down('KeyA'))-Number(down('KeyD')))*.36,'YXZ');
  motor.scale.z=1+velocity.length()*.004;
  cam.position.copy(shipPos).addScaledVector(forward,-11).addScaledVector(new V(0,1,0).applyQuaternion(craft.quaternion),2.65);
  cam.lookAt(shipPos.clone().addScaledVector(forward,7));
  const d=distance(dest);
  $('scan32').hidden=d>58;$('dock32').hidden=!(selected<3||selected>=11&&pioneer.developed(selected))||d>35;
  $('action33').hidden=selected<8||d>40;
  $('action33').textContent=selected<11?'Добыча':'Колония';
  pioneer.animate(dt,craft,targets);
  $('pilot32').textContent=cruise?'Ручной режим':'Автопилот';
  $('pilot32').classList.toggle('burn',cruise);
  $('speed32').textContent=Math.ceil(d)+' ед.   /   '+velocity.length().toFixed(0)+' ед/с';
  const dot=$('target32'),point=dest.position.clone().project(cam);
  const ahead=aim.dot(forward)>0;
  dot.style.left=(ahead?cap(50+point.x*50,7,93):aim.dot(right)>0?92:8)+'%';
  dot.style.top=(ahead?cap(50-point.y*50,20,76):48)+'%';
  dot.textContent=ahead?'◇':aim.dot(right)>0?'›':'‹'
 }
 function scanned(i,ids){
  scans=ids;$('fact32').hidden=false;$('fact32').textContent=names[i]+' · '+facts[i]+'  '+ids.length+'/13'
 }
 return {start,frame,scanned,peers,telemetry:()=>[...shipPos.toArray(),yaw,pitch].map(v=>+v.toFixed(3))}
}
