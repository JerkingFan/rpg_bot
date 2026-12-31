import * as T from 'three';
import {globe} from './colonies.js?v=34';
const $=id=>document.getElementById(id);
export const newNames=['Веста','Ирис','Криос','Аврора','Базальт'];
export const newFacts=['Богатая титаном жила. У астероидов слабое притяжение.','Здесь добывают кварц. Спектр отражённого света помогает оценить состав пород.','Источник энергии и минералов. Лёд в вакууме может переходить прямо в пар.','Мир океанов. В атмосфере заряженные частицы вызывают полярные сияния.','Вулканический мир. Базальт образуется при остывании лавы.'];
const tones=['#ffbe77','#be86ff','#7beaff','#77ffbf','#ff697c'];
const btn=(a,t,hot=false)=>'<button data-base="'+a+'" class="'+(hot?'hot':'')+'">'+t+'</button>';
export function frontier(api,post){
 const {box,orb,group,cyl,ring,glow,inst}=api,blue=glow('#5ffff8'),amber=glow('#ffb434'),alloy='#c1d9e8',ink='#192e48';
 let data,until=0,picked=8,laser,beamTime=0,scene,lock=false;
 const models=new Map(),assets=new Map();
 const own=i=>data.frontier.sites.find(b=>b.body===i&&b.owner===data.me.code);
 const developed=i=>!!data?.frontier.sites.some(b=>b.body===i);
 function construct(parent,i){
  const g=group(parent);
  for(const s of [-1,1]){
   box(g,alloy,s*5,0,0,10,1,1);
   for(let j=0;j<4;j++){
    box(g,'#304ea2',s*(4.5+j*1.7),0,0,1.58,.36,9);
    box(g,blue,s*(4.5+j*1.7),0,4.52,1.53,.24,.14)
   }
  }
  cyl(g,alloy,0,0,0,4,10,4);
  for(let y of [-4,0,4])cyl(g,amber,0,y,0,4.3,.32,4.3);
  ring(g,ink,0,-1,0,5,.75);ring(g,blue,0,-.52,0,5,.32);
  orb(g,'#346191',0,4.8,0,4,3.8,4);
  inst(g);return g
 }
 function sync(){
  if(!data)return;
  for(const [i,m] of models){
   const sites=data.frontier.sites.filter(b=>b.body===i);
   if(m.veins)m.veins.visible=!!data.frontier.ore[i-8];
   if(!sites.length)continue;
   const level=Math.max(...sites.map(s=>s.level));
   if(!assets.has(i))assets.set(i,construct(m.root,i));
   const a=assets.get(i);
   a.position.set(-m.radius*.8,m.radius*.72,m.radius*.74);a.rotation.z=.42;
   a.scale.setScalar(.52+level*.13);
  }
 }
 function create(world,root,i,radius){
  scene=world;
  const m={root,radius};models.set(i,m);
  if(i>=11){
   const body=globe(i===11?0:2,radius);body.material.color.set(i===11?'#74ffda':'#f68194');root.add(body);
   for(const a of [-.42,-.31,-.27]){
    const band=ring(root,i===11?blue:amber,0,0,0,radius*(1.3+a*.3),.15);band.rotation.x=1.3+a;band.rotation.z=.23
   }
   m.body=body
  }else{
   const geo=new T.IcosahedronGeometry(radius,4),p=geo.attributes.position;
   const v=new T.Vector3();
   for(let j=0;j<p.count;j++){
    v.fromBufferAttribute(p,j).normalize();
    const k=1+.088*Math.sin(v.x*8+i)*Math.cos(v.z*7)+.043*Math.sin(v.y*14+v.x*6);
    v.multiplyScalar(radius*k);p.setXYZ(j,v.x,v.y,v.z)
   }
   geo.computeVertexNormals();
   root.add(new T.Mesh(geo,new T.MeshStandardMaterial({color:['#905343','#61598c','#517890'][i-8],metalness:.34,roughness:.72,flatShading:true})));
   const ore=glow(tones[i-8]);m.veins=group(root);
   for(let j=0;j<38;j++){
    const a=group(m.veins);a.rotation.set(j*2.39,j*1.347,j*.47);
    const shard=orb(a,ore,0,radius,0,.92,3.5,1.4);shard.rotation.z=j*.41
   }
   inst(m.veins)
  }
  sync()
 }
 const convoy=[],beams=[];
 let clock=0;
 let orion;
 function animate(dt,craft,targets){
  clock+=dt;
  const built=data?.passport?.projects?.[8]?.state==='ready';
  if(built&&!orion){
   orion=group(scene);
   construct(orion,0);
   for(const y of [-2,2]){
    ring(orion,alloy,0,y,0,15,.8);
    ring(orion,blue,0,y+.8,0,15,.2)
   }
   for(let j=0;j<8;j++){
    const spoke=group(orion);spoke.rotation.y=j*Math.PI/4;
    box(spoke,alloy,7,0,0,14,.62,.62);
    cyl(spoke,ink,15,0,0,3,6,3);orb(spoke,amber,15,3,0,1.6,1.6,1.6)
   }
  }
  if(orion){
   orion.visible=built;
   orion.position.copy(targets[0].position);
   orion.position.y+=targets[0].radius+26;
   orion.rotation.set(.3,clock*.14,.25)
  }
  const list=data?.armada?.units||[];
  const now=Date.now()/300000;
  convoy.forEach(x=>x.visible=false);
  for(let j=0;j<Math.min(32,list.length);j++){
   const [c,at,to,start,eta,ships,guard,damage]=list[j];
   let hull=convoy[j];
   if(!hull){
    hull=convoy[j]=group(scene);
    box(hull,alloy,0,0,0,2,1.3,7);
    box(hull,ink,0,.8,1,1.5,.7,2.4);
    for(const side of [-1,1]){
     box(hull,ink,side*2,0,-1,3,.4,2.7);
     cyl(hull,alloy,side*2.7,0,-1,.58,4,.58).rotation.x=Math.PI/2;
     orb(hull,blue,side*2.7,0,-3,.5,.5,.8)
    }
    const beacon=ring(hull,amber,0,0,0,4,.11);
    beacon.rotation.x=Math.PI/2;
    hull.userData.beacon=beacon
   }
   hull.visible=true;hull.userData.beacon.visible=guard;
   const a=targets[at],b=targets[to],angle=clock*.12+j*2.4,r=a.radius+12+j%4*3;
   hull.scale.setScalar(ships[2]?1.45:ships[1]?1:.8);
   hull.position.copy(a.position);
   if(eta){
    hull.position.lerp(b.position,Math.max(0,Math.min(1,(now-start)/(eta-start))));
    hull.lookAt(b.position)
   }else{
    hull.position.add(new T.Vector3(Math.cos(angle)*r,5*Math.sin(angle*2),Math.sin(angle)*r));
    hull.rotation.y=-angle
   }
  }
  beams.forEach(x=>x.visible=false);
  for(let j=0;j<Math.min(32,list.length);j++){
   const [c,at,,,,,guard]=list[j];
   if(!guard||!data.armada.wars[at]||(clock+j*.2)%1.3>.19)continue;
   const enemy=list.findIndex(u=>u[0]!==c&&u[1]===at&&u[6]);
   if(enemy<0||enemy>=32)continue;
   const ray=beams[j]??=cyl(scene,j%2?blue:amber,0,0,0,.13,1,.13);
   const src=convoy[j].position,delta=convoy[enemy].position.clone().sub(src);
   ray.visible=true;ray.position.copy(src).addScaledVector(delta,.5);
   ray.scale.y=delta.length();
   ray.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize())
  }
  for(const [i,m] of models){
   if(i<11)m.root.rotation.y+=dt*.04;else m.body.rotation.y+=dt*.02;
   if(assets.has(i))assets.get(i).rotation.y+=dt*.22
  }
  if(beamTime>0&&scene){
   if(!laser)laser=cyl(scene,amber,0,0,0,.13,1,.13);
   const target=models.get(picked).root.position,delta=target.clone().sub(craft.position);
   laser.position.copy(craft.position).addScaledVector(delta,.5);
   laser.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.clone().normalize());
   laser.scale.y=delta.length();beamTime-=dt;laser.visible=beamTime>0
  }
 }
 function cost(list){
  return list.map((n,k)=>n?data.items[k]+' × '+n:'').filter(Boolean).join(' · ')
 }
 function info(i,local){
  const f=data.frontier,b=own(i),rock=i<11,sites=f.sites.filter(x=>x.body===i);
  const title='<span class="tag">'+(rock?'АСТЕРОИД':'ПЛАНЕТА')+'　/　'+sites.length+' баз</span><br><b>'+newNames[i-8]+'</b>';
  let h=title;
  if(rock){
   h+='<p>Запас жилы '+f.ore[i-8]+'/40 · добыча '+cost(f.yields[i-8].map((v,j)=>v+Number(j===1&&data.me.credits>=3)+Number(j===2&&data.me.tech.includes(6))))+'</p>';
   if(local)h+=btn('mine:'+i,'Добыть · −1 энергия',true)+' <span id="cool33"></span>'
  }else h+='<p>Население '+sites.reduce((n,x)=>n+x.people,0)+' · '+(developed(i)?'док открыт':'нужна первая база')+'</p>';
  if(b){
   h+='<p>Уровень '+b.level+'/4 · '+data.items[b.product]+' '+b.stored+'/'+b.level*24+' · выпуск ×'+b.level+' раз в '+(rock?'15 минут':'час')+'</p>';
   if(!rock)h+='<p>Поселенцев '+b.people+' · энергия '+b.fuel+'/96 · расход '+b.level+'/ч</p>'+btn('fuel:'+i,'Внести 5 энергии')+' ';
   if(b.stored)h+=btn('collect:'+i,'На склад ×'+b.stored,true);
   if(local&&b.level<4)h+='<p>'+cost(f.upgrade.map((v,j)=>Math.max(0,v*b.level-Number(j===3&&data.me.tech.includes(12)))))+'</p>'+btn('upgrade:'+i,'Улучшить до '+(b.level+1))
  }else if(local){
   h+='<p>'+cost((rock?f.station:f.base).map((v,j)=>v-Number(j===1&&data.me.tech.includes(1))-2*Number(!rock&&j===0&&data.me.tech.includes(11))))+'</p>';
   if(!data.me.atlas?.includes(i))h+='<p>Сначала нажми «Сканировать» в кабине.</p>';
   else h+=btn('build:'+i,rock?'Построить станцию':'Основать колонию',true)
  }
  return '<div class="tile">'+h+'</div>'
 }
 function view(zone){
  const f=data.frontier;
  return '<div class="banner"><span class="tag">ЭКСПЕДИЦИЯ　/　'+data.me.code+'</span><p>'+cost(data.me.goods)+'</p>В космопорте выбери свободный полёт. Подлети к астероиду, просканируй его и добудь породу. Построй станцию, затем колонию. Управлять запасами можно удалённо. Улучшения доступны на орбите и в доке колонии.</div><div class="grid">'+newNames.map((x,j)=>info(j+8,zone===j+8)).join('')+'</div>'
 }
 const panel=$('mining33');
 function open(i){
  picked=i;panel.showModal();redraw()
 }
 function redraw(){
  $('deposit33').innerHTML=info(picked,true)+'<p>На складе · '+cost(data.me.goods)+'</p><p>Бур остывает '+(data.me.career===1?9:15)+' с. '+(data.me.credits>=3?'Лицензия даёт +1 титана. ':'')+' Станция требует хотя бы одну добычу, колония — действующую станцию.</p>';
  $('result33').textContent=''
 }
 async function click(e){
  const v=e.target.closest('[data-base]')?.dataset.base;if(!v||lock)return;
  const [verb,k]=v.split(':'),i=Number(k),live=panel.open;
  const text=live?$('result33'):$('orbStatus');
  lock=true;
  try{
   const msg=await post('frontier',verb,{target:i,qty:verb==='fuel'?5:1});
   if(live&&verb==='mine'){beamTime=1.8;panel.close();$('fact32').hidden=false;$('fact32').textContent=msg}
   if(live&&panel.open)redraw();
   text.textContent=msg
  }catch(err){text.textContent=err.message}finally{lock=false}
 }
 $('closeMining33').onclick=()=>panel.close();panel.onclick=click;
 $('orbContent').addEventListener('click',click);
 function refresh(d){
  data=d;until=performance.now()+d.frontier.cooldown*1000;sync()
 }
 function update(){
  if(!panel.open)return;
  const b=panel.querySelector('[data-base^="mine"]');
  if(b){
   const seconds=Math.max(0,Math.ceil((until-performance.now())/1000));
   b.disabled=!!seconds;$('cool33').textContent=seconds?seconds+' с':'Бур готов'
  }
 }
 return {open,view,create,animate,refresh,update,developed}
}
