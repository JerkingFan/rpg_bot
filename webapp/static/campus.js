import * as T from 'three'
const pi=Math.PI, ink='#152445',brass='#ce975c',ivory='#ffecd5',jade='#16777b'
export function wetStreet(){
 const m=new T.MeshStandardMaterial({color:'#293556',metalness:.27,roughness:.31})
 m.onBeforeCompile=s=>{
  s.vertexShader='varying vec3 road50;\n'+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nroad50=(inverse(viewMatrix)*mvPosition).xyz;')
  s.fragmentShader='varying vec3 road50;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
  vec2 a50=road50.xz;
  float noise50=fract(sin(dot(floor(a50*vec2(16.,32.)),vec2(12.99,78.2)))*4203.);
  vec2 stripe50=abs(sin((abs(a50)-34.)*.165));
  float pool50=smoothstep(.22,.74,max(stripe50.x,stripe50.y))*pow(.5+.5*cos((a50.x+a50.y)*.71+noise50*.4),5.);
  outgoingLight+=mix(vec3(.02,.17,.24),vec3(.27,.045,.095),.5+.5*sin(a50.x-a50.y))*(.2+noise50)*pool50;
  #include <opaque_fragment>`)
 }
 return m
}

export function createCity50({city,group,orb,cyl,box,glow,board,block,ring,inst}){
 const g=group(city),sun=glow('#ffb15e'),ice=glow('#48edd7'),rose=glow('#fa537d')
 let seed=501,rand=()=>((seed=seed*16807%2147483647)/2147483647)
 // Cherry canopy and lantern walk
 for(const s of [-1,1]){
  for(let z of [1,11,22,32]){
   let x=s*6.8
   cyl(g,ink,x,2,z,.49,4,.49);block(x,z,.6,.6,4)
   cyl(g,brass,x,.24,z,1.6,.48,1.6)
   for(let j of [-1,1])cyl(g,ink,x+j*.69,3.54,z,.23,2.4,.23).rotation.z=-j*.72
   for(let j=0;j<20;j++){
    let a=rand()*6.28,r=rand()*2.68
    orb(g,['#dd4776','#ff8392','#ffb3af'][j%3],x+r*Math.cos(a),5.7-r*.42+rand(),z+r*Math.sin(a),2.6,1.68,2.3)
   }
   for(let i=0;i<4;i++){
    let a=x-s*(1+rand()*1.7),b=z+rand()*3-1.5,y=3+rand()
    cyl(g,brass,a,y+.7,b,.035,1.5,.035);orb(g,sun,a,y,b,.33,.57,.33)
   }
  }
  for(const z of [8,19]){
   let x=s*4.8
   box(g,jade,x,3,z,.45,6,.58);box(g,sun,x,3,z+.3,.07,6,.05)
   block(x,z,.5,.5,6)
   box(g,brass,x*.76,5.6,z,3.5,.27,.68).rotation.z=-s*.69
   for(let i=0;i<5;i++)box(g,ink,x,5.1+i*.25,z,.55+i*.24,.15,.8)
  }
  for(let z=-68;z<=68;z+=17){
   let x=s*87
   let h=24+rand()*38
   cyl(g,ink,x,h/2,z,12,h,12)
   for(let j=2;j<h;j+=3)cyl(g,s<0?ice:rose,x,j,z,12.25,.13,12.25)
   for(let i=0;i<8;i++)box(g,jade,x+6*Math.cos(i*pi/4),h/2,z+6*Math.sin(i*pi/4),.6,h+2,.6)
   cyl(g,sun,x,h+3,z,.16,7,.16)
  }
 }
 for(const z of [8,19]){
  box(g,ink,0,6.6,z,13,.44,1)
  box(g,sun,0,6.86,z,13.3,.09,1.12)
  for(let i=-6;i<=6;i++){
   let h=5.1+i*i*.033
   cyl(g,brass,i*.75,(6.4+h)/2,z,.023,6.4-h,.023)
   orb(g,i%2?rose:sun,i*.75,h,z,.4,.7,.4)
   cyl(g,ink,i*.75,h-.33,z,.21,.08,.21)
  }
 }
 board(g,'АКАДЕМИЯ  ↗',4.75,2.29,20,3.3,.58,'#123645','#baffed')
 ring(g,ice,5,.11,20,1.25)
 // South observatory
 block(0,48.4,21,13.2,12)
 box(g,ink,0,4,49,21,8,12)
 for(let x=-10;x<=10;x+=2){
  cyl(g,ivory,x,4,42.8,.53,8,.53)
  if(x<10)box(g,jade,x+1,4,42.95,1.8,7,.22)
  box(g,sun,x,4,42.5,.055,7,.04)
 }
 for(let y of [1,7,8])box(g,brass,0,y,42.5,22,.29,1.5)
 orb(g,jade,0,8,49,14,13,14)
 for(let i=0;i<9;i++)ring(g,i%2?brass:ice,0,8+i*.75,49,7.05*Math.sqrt(1-(i*.75/6.5)**2),.068)
 board(g,'УНИВЕРСИТЕТ',0,5.3,41.9,11,1.35,'#102340','#ffda99',pi)
 box(g,ink,0,2,42,4,4,.22)
 ring(g,ice,0,.1,41,1.7)
 // Elevated freight line over the east and west avenues
 const trains=[]
 for(const s of [-1,1]){
  const paint=s>0?ice:rose
  for(const off of [-1,1]){
   box(g,ink,34*s+off,9,0,.24,.31,156)
   box(g,paint,34*s+off,8.85,0,.27,.055,156)
  }
  for(let z=-68;z<=68;z+=17){
   box(g,brass,34*s,9,z,3,.27,.56)
  }
  let train=group(city,34*s,10,0)
  for(let j=-1;j<2;j++){
   let z=j*6
   box(train,ivory,0,0,z,2.54,1.9,5.87)
   box(train,ink,0,.16,z,2.59,.88,5.93)
   box(train,paint,0,-.52,z,2.6,.15,5.94)
   for(let i=-2;i<=2;i++)box(train,j?jade:brass,0,.16,z+i,2.61,.91,.1)
  }
  inst(train);trains.push(train)
 }
 // Science quarter spires and a kinetic west-side rose
 const sculpture=group(city,-54,15,-51)
 for(let i=0;i<5;i++){
  const hoop=ring(sculpture,i%2?rose:sun,0,0,0,4+.6*i,.13)
  hoop.rotation.set(.54*i,.56*i,0)
 }
 orb(sculpture,sun,0,0,0,3,3,3)
 for(let s of [-1,1]){
  cyl(g,ink,s*9,8,50,3,16,3)
  for(let i=0;i<5;i++)cyl(g,i%2?ice:brass,s*9,12+i,50,3.3,.28,3.3)
  orb(g,sun,s*9,16,50,2.5,2.5,2.5)
 }


 inst(g)
 const ship=group(city)
 orb(ship,ivory,0,0,0,20,5,5)
 for(let i=-3;i<=3;i++)ring(ship,brass,i*2,0,0,2.5*Math.sqrt(1-(i/5)**2),.07).rotation.z=pi/2
 box(ship,ink,0,-2.36,0,7,1.2,2)
 box(ship,ice,0,-2.4,0,6,.34,2.1)
 box(ship,jade,-8,0,0,3,7,.22).rotation.z=.44
 inst(ship)
 const points=new T.BufferGeometry(),a=new Float32Array(960)
 for(let j=0;j<a.length;j+=3){a[j]=rand()*16-8;a[j+1]=rand()*8;a[j+2]=rand()*35}
 const dust=new T.Points(points.setAttribute('position',new T.BufferAttribute(a,3)),new T.PointsMaterial({color:'#ffc0c5',size:.105}))
 city.add(dust)
 return {frame(t,q,pos,night){
  trains.forEach((train,i)=>{train.position.z=(i?1:-1)*65*Math.sin(t*.16+i*2)})
  sculpture.rotation.set(.29*t,.47*t,0)
  ship.position.set(44*Math.sin(t*.042),22+Math.sin(t*.38),-48*Math.cos(t*.042));ship.rotation.y=-t*.042
  dust.visible=Math.abs(pos.x)<30&&pos.z>-16
  if(dust.visible){
   for(let i=1;i<a.length;i+=3)a[i]=(i*1.711+8-(t*(.55+i%5*.08))%8)%8
   points.attributes.position.needsUpdate=true;dust.position.x=Math.sin(t*.82)
  }
 }}
}

const labels=['Аудитория','Экзамен','Наставник','Подземелье','Лига','Лаборатория']
const faculty=['Мира','Лев','Алиса','Кай','Дана','Ян']
export function createCampus50({group,orb,cyl,box,glow,board,ring,inst}){
 const world=new T.Scene(),g=group(world),sun=glow('#ffbd65'),led=glow('#41efdf'),obstacles=[],staff=[]
 world.background=new T.Color('#536397')
 world.add(new T.HemisphereLight(0xfffaff,0xffd5ec,2))
 const light=new T.DirectionalLight(0xffdfbc,2.3)
 light.position.set(8,12,5);world.add(light)
 box(g,ink,10,-.14,8,22,.28,18)
 for(let i=0;i<=20;i++)box(g,jade,i,.003,8,.025,.008,16)
 for(let i=0;i<=16;i++)box(g,jade,10,.003,i,20,.008,.025)
 for(let i=0;i<=20;i+=2){
  box(g,brass,i,6,8,.12,.17,16)
  for(let z of [0,16]){
   box(g,ink,i,3,z,2,7,.22)
   box(g,brass,i,3,z,.22,7,.44)
   for(let j=0;j<5;j++)box(g,jade,i+1,3.6+j*.5,z,1.76,.42,.29)
  }
 }
 for(let x of [0,20]){
  box(g,ink,x,3,8,.2,7,16)
  for(let z=1;z<16;z+=2){
   cyl(g,brass,x,3,z,.42,7,.42)
   for(let i=0;i<7;i++)box(g,i%2?jade:brass,x,.45+i*.67,z+1,.32,.54,1.62)
  }
 }
 for(let z of [0,16])box(g,sun,10,3.39,z,20,.06,.5)
 board(g,'N  /  УНИВЕРСИТЕТ',10,4.4,.33,9,1.12,'#10213b','#fdda95')
 // Gallery lighting and parquet borders
 for(let x of [1,5,15,19]){
  for(let z of [3,7,11,15]){
   cyl(g,brass,x,5.45,z,.042,1.7,.042)
   cyl(g,sun,x,4.52,z,.35,.55,.35)
   cyl(g,brass,x,4.22,z,.44,.07,.44)
  }
 }
 for(let x of [6.4,6.6,13.4,13.6])box(g,brass,x,.016,8,.055,.01,16)
 for(let x of [.32,19.68]){
  for(let z=0;z<16;z+=.24){
   for(let j=0;j<5;j++){
    const n=Math.floor(z*57+j*7)
    box(g,[jade,brass,'#954b53','#356796',ivory,ink][n%6],x,.58+.67*j,z,.29,.34+(n%4)*.06,.21)
   }
  }
  box(g,sun,x,3.6,8,.42,.045,16)
 }
 for(let z of [0,16]){
  for(let x=1;x<20;x+=2){
   box(g,'#417184',x,5,z,.98,2.4,.31)
   box(g,led,x,5,z,.035,2.15,.33)
  }
 }


 const globe=group(world,10,2.22,7)
 orb(globe,led,0,0,0,.9,.9,.9)
 for(let j=0;j<3;j++){
  const r=ring(globe,j===1?led:sun,0,0,0,1.06+j*.24)
  r.rotation.set(j*.94,j,0)
  orb(r,ivory,1.06+j*.24,0,0,.2,.2,.2)
  ring(g,brass,10,.03,7,1.5+j*.25)
 }
 cyl(g,jade,10,.32,7,2.6,.64,2.6);obstacles.push([8.8,5.8,11.2,8.2])
 const sites=[[4,2],[10,2],[16,2],[2,9],[18,9],[10,15]]
 sites.forEach(([x,z],i)=>{
  let side=i===3||i===4,d=group(g,x,0,z),color=[jade,'#d76648','#9c66c4','#9d406c','#305bbb','#197e95'][i]
  d.rotation.y=side?(i===3?1:-1)*pi/2:i===5?pi:0
  let w=side?1:1.75,h=side?1.75:1
  obstacles.push([x-w,z-h,x+w,z+h])
  box(d,color,0,.48,.54,3.35,.96,.78);box(d,brass,0,.98,.54,3.55,.09,.9)
  box(d,led,0,.79,.95,3,.04,.05)
  board(d,labels[i],0,2.65,.21,3.8,.59,'#132342','#aefdf5')
  board(d,faculty[i],0,.47,.95,1.3,.37,'#172241','#ffdc99')
  box(d,color,0,1.08,-.14,.73,.92,.4)
  orb(d,'#f8b58c',0,1.81,-.12,.61,.7,.58)
  orb(d,ink,0,2,-.18,.68,.43,.65)
  for(let s of [-1,1]){
   orb(d,ink,s*.12,1.8,.16,.057,.09,.05)
   box(d,ink,s*.17,.32,-.12,.24,.64,.26)
  }
  box(d,ivory,0,1.35,.084,.14,.34,.02)
  const arm=group(world,x,1.4,z);arm.rotation.y=d.rotation.y
  let elbow=group(arm,.36,0,-.1)
  box(elbow,color,.22,0,0,.55,.21,.24);orb(elbow,'#f8b58c',.55,0,0,.23,.24,.22)
  box(d,color,-.42,1.23,0,.2,.55,.28)
  staff.push(elbow)
 })
 inst(g)
 return {world,labels,obstacles,nearest(p,t){
  globe.rotation.set(t*.29,t*.67,0)
  let near=-1
  sites.forEach(([x,z],i)=>{
   if(Math.hypot(x-p.x,z-p.z)<2.95)near=i
   staff[i].rotation.z=near===i?.85+.42*Math.sin(t*5):-1+.19*Math.sin(t+i)
  })
  return near
 }}
}
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
export function study50(page,reborn,release,onStudy){
 const dlg=document.createElement('dialog')
 dlg.id='study50'
 document.body.append(dlg)
 dlg.onclose=()=>{release();dlg.remove()}
 dlg.showModal()
 const modes=['lesson','exam','retry','vault']
 const action=(act,label,target=0)=>'<button data-act50="'+act+'" data-target="'+target+'">'+label+'</button>'
 const bar=(n,total)=>'<progress max="'+total+'" value="'+n+'"></progress>'
 let busy=false,data
 function draw(error=''){
  const d=data,r=d?.run,l=d?.league
  let body='Соединяемся с кампусом…'
  if(d){
   body='<div class="teacher50">'+faculty[page]+'　/　'+esc(d.topic||'Тема пока не назначена')+'　·　'+d.points+' очк. исследований</div>'
   if(d.feedback)body+='<p style="color:'+(d.correct===false?'#ffae9f':'#65efcc')+'">'+esc(d.feedback)+'</p>'
   if(d.summary)body+='<h3>'+(d.summary.passed?'Пройдено':'Попробуй снова')+' · '+d.summary.score+' / '+d.summary.total+'</h3>'
   if(r&&modes[page]===r.mode){
    body+='<div class="tile50">'+(page===3?['01　Шлюз','02　Цистерна','03　Реактор','04　Цех','05　Ангар'][r.index]:'Задача '+(r.index+1)+' / '+r.total)+'　·　Верно '+r.score+bar(r.index,r.total)+
     '<h3>'+esc(r.text)+'</h3>'+(r.hint?'<details><summary>Подсказка</summary>'+esc(r.hint)+'</details>':'')+
     '<form id="solve50"><input required maxlength="256" id="reply50" autocomplete="off" placeholder="Твой ответ"><button>Ответить</button></form></div>'
   }else if(page<4){
    body+='<p>'+['Разберём задачу из твоей темы. Можно взять подсказку и повторить попытку. Домашнее задание останется без изменений.',
    'До пяти задач по твоей теме. На каждую одна попытка без таймера. Для зачёта нужно 80% верных ответов. Раз в день можно получить очко для лаборатории.',
    d.mistakes.length?'Сначала разберём тему, в которой больше всего ошибок. Учитываю последние 30 ошибок в заданиях REBORN.':'Ошибок в проверенных заданиях нет. Попробуй экзамен!',
    'Пройди пять шлюзов под городом. Числа меняются при каждом спуске. За первое прохождение за день получишь очко исследований.'][page]+'</p>'
    if(r)body+='<p>Если начать другое занятие, текущая попытка завершится.</p>'
    if(page===2)for(const m of d.mistakes)body+='<div class="tile50">'+esc(m.title)+' · ошибок '+m.count+'<p>'+esc(m.task)+'</p>'+esc(m.hint)+' '+action('retry','Разобрать',m.id)+'</div>'
    else body+=action(modes[page],['Начать занятие','Сдать экзамен','','Спуститься'][page])
    if(page===1)body+='<p>'+d.awards.map(esc).join('　·　')+'</p>'
   }else if(page===4){
    body+='<h3>'+esc(l.name)+'</h3>С '+l.start+(l.end?' до '+new Date(l.end*300000).toLocaleDateString('ru'):' до конца недели')+
    '<p>Средний процент верных решений в классе по личной программе каждого. Вес задач от простой до сложной — 1, 1,25 и 1,5. Пропущенные входят в расчёт, прощённые исключены.</p>'
    l.ranking.forEach(([name,pct,n],i)=>body+='<div class="tile50">'+(i+1)+'　'+esc(name)+'　·　участников '+n+'　/　'+pct+'%'+bar(pct,100)+'</div>')
    if(!l.ranking.length)body+='Пока нет групп с заданиями за этот период.'
   }else{
    body+='<p>Вложи очки экзамена и подземелья. После открытия технология заработает для всего города при следующем обновлении экономики.</p>'
    d.labs.forEach((v,i)=>body+='<div class="tile50">'+v.name+'　'+v.count+'/'+v.need+'　·　участников '+v.people+bar(v.count,v.need)+v.desc+'　'+(v.count>=v.need?'Открыто':d.points?action('donate','Вложить 1',i):'')+'</div>')
   }
  }
  dlg.innerHTML='<div class="top50">✧　АКАДЕМИЯ　/　05 <button id="close50">Закрыть ×</button></div><div class="tabs50">'+labels.map((v,i)=>'<button data-page50="'+i+'" aria-pressed="'+(page===i)+'">'+v+'</button>').join('')+'</div><div class="body50">'+(error?'<p style="color:#ffb6a9">'+esc(error)+'</p>':'')+(error&&!d?action('','Обновить'):body)+'</div>'
  if(dlg.open)onStudy(dlg,page,d)
 }
 async function request(verb='',extra={}){
  if(busy)return
  busy=true
  try{data=await reborn.economy({op:'campus',verb,...extra});draw()}
  catch(e){draw(e.message||'Ошибка связи')}
  finally{busy=false}
 }
 dlg.onclick=e=>{
  const b=e.target.dataset
  if(e.target.id==='close50')dlg.close()
  if(b.page50!==undefined&&!busy){page=+b.page50;if(data){delete data.feedback;delete data.summary}draw()}
  if(b.act50!==undefined)request(b.act50,{target:+b.target})
 }
 dlg.onsubmit=e=>{e.preventDefault();request('answer',{title:data.run.token,response:dlg.querySelector('#reply50').value})}
 draw();request()
}
