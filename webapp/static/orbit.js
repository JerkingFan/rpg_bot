import {command} from './armada.js?v=41';
import {capital} from './capital.js?v=41';
import {frontier} from './frontier.js?v=41';
import {workshop} from './studio.js?v=52';
import {explorer} from './voyager.js?v=41';
import {settlements} from './colonies.js?v=41';
const $=id=>document.getElementById(id);
const titles=['Неоново','Селена','Арес'],planet=['Земля','Луна','Марс'],places=['city','selene','ares'];
titles[11]='Аврора';titles[12]='Базальт';planet[11]=planet[12]='Колония';places[11]='aurora';places[12]='basalt';
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const button=(label,action,hot=false)=>'<button data-cmd="'+action+'" class="'+(hot?'hot':'')+'">'+label+'</button>';
const tile=s=>'<div class="tile">'+s+'</div>';
export function expedition(api){
 const {city,box,orb,group,glow,ring,cam,board,inst,release,notify}=api;
 const worlds=settlements(api),menu=$('orbitMenu'),content=$('orbContent'),status=$('orbStatus'),hud=$('pilotHud'),action=$('pilotAction');
 const mint=glow('#5cffe2'),gold=glow('#ffb241'),port=group(city,0,0,40);
 ring(port,mint,0,.12,0,3.8,.07);
 for(let s of [-1,1]){
  box(port,'#142944',s*4,3,0,.35,6,.45);
  box(port,mint,s*3.8,3,0,.08,6,.46)
 }
 board(port,'ОРБИТА   /   01',0,6,0,8.4,1.3,'#0a1a33','#70ffe1',Math.PI);
 board(port,'КОСМОДРОМ',0,6,.05,8.4,1.3,'#0a1a33','#70ffe1');
 inst(port);
 const marker=group(city),crate=group(city);
 ring(marker,gold,0,.17,0,2.1,.08);
 for(let s of [-1,1])box(marker,gold,.34*s,3.6,0,1,.2,.2).rotation.z=s*.74;
 box(crate,'#24577b',0,0,0,1.19,.88,.72);
 for(let i of [-1,1])box(crate,gold,i*.38,0,0,.075,.94,.76);
 marker.visible=crate.visible=false;
 let data,F,zone=0,busy=false,tab=0,flight=null,waypoint=null,selected=null,nearCmd='',seconds=0,filter=-1,refreshAt=0;
 const fleet34=command(),exchange=capital(),pioneer=frontier(api,post);
 const helm=$('helm'),studio=workshop(api),explore=explorer(api,(verb,target)=>send(verb,{target}),pioneer);
 function steer(e){
  if(!flight)return;
  const b=helm.getBoundingClientRect();
  flight.x=Math.max(-5,Math.min(5,((e.clientX-b.left)/b.width-.5)*17));
  flight.y=Math.max(-3,Math.min(3,(.5-(e.clientY-b.top)/b.height)*10))
 }
 helm.onpointerdown=e=>{helm.setPointerCapture(e.pointerId);steer(e)};
 helm.onpointermove=e=>{if(helm.hasPointerCapture(e.pointerId))steer(e)};
 window.addEventListener('keyup',e=>{if(flight)delete flight.keys[e.code]},true);
 function cargo(g,visible){
  if(visible&&!g.userData.parcel){
   const c=g.userData.parcel=group(g,0,1.36,-.55);
   box(c,'#24577b',0,0,0,1.19,.88,.72);
   for(let i of [-1,1])box(c,'#ffb241',i*.38,0,0,.075,.94,.76)
  }
  if(g.userData.parcel)g.userData.parcel.visible=!!visible
 }
 const find=id=>F.stops.find(s=>s.id===id);
 const scene=()=>zone?worlds.get(zone).scene:city;
 const district=()=>zone?worlds.get(zone):null;
 const pos=()=>api.hero().position;
 const dist=s=>Math.hypot(pos().x-s.x,pos().z-s.z);
 const here=s=>s.zone===zone&&dist(s)<4.8;
 const name=s=>esc(s.name);
 function land(id){
  $('voyager').hidden=true;const score=flight?.points;zone=id;flight=null;helm.hidden=true;
  document.body.classList.remove('launching');document.body.classList.toggle('spaceCity',!!id);
  $('skipLaunch').hidden=true;
  const world=scene();worlds.grow(data.frontier.sites);world.add(marker,crate);
  api.arrive(world,0,id?21:40);release();
  notify(titles[id]+' · '+planet[id]+(score!=null?' · Кольца '+score+'/3':''))
 }
 function launch(id){
  menu.close();release();flight={id,time:0,x:0,y:0,keys:{},passed:0,points:0};helm.hidden=false;document.body.classList.add('spaceCity','launching');
  $('skipLaunch').hidden=false;api.enter(worlds.voyage(id))
 }
 $('skipLaunch').onclick=()=>{if(flight)land(flight.id)};
 function soaring(dt){
  if(!flight)return false;
  if(flight.free){explore.frame(dt,flight.keys);return true}flight.time+=dt;
  if(flight.time>=10){
   const piloted=flight.piloted
   land(flight.id)
   if(piloted)api.practice.success('flight')
   else if(api.practice.current()==='flight')notify('Посадка на автопилоте. На обратном рейсе управляй кораблём пальцем или WASD.')
   return true
  }
  const k=flight.keys;
  flight.x=Math.max(-5,Math.min(5,flight.x+dt*6*((k.KeyD||0)-(k.KeyA||0))));
  flight.y=Math.max(-3,Math.min(3,flight.y+dt*5*((k.KeyW||0)-(k.KeyS||0))));
  if(Math.abs(flight.x)+Math.abs(flight.y)>.25)flight.piloted=true;
  worlds.animate(flight.time/10,cam,flight);
  helm.firstElementChild.textContent=flight.time<2?'Кольца · WASD или веди пальцем':titles[flight.id]+'  /  '+flight.points+' из 3  ·  '+Math.ceil(10-flight.time)+' с';
  return true
 }
 function accept(result){
  if(data&&result.academy&&result.me.credits>data.me.credits&&!menu.open){
   const unlocked=[...result.academy.careers,...result.academy.permits]
    .filter(([min])=>min>data.me.credits&&min<=result.me.credits);
   notify(unlocked.length?'Открыто · '+unlocked.map(x=>x[1]).join(', '):'Академия · '+result.me.credits+' ◆')
  }
  data=result;F=result.freight;pioneer.refresh(result);worlds.grow(result.frontier.sites);
  refreshAt=Date.now()+20000;
  if(F.planet!==zone&&!flight&&api.available())land(F.planet);
  if(!F.job&&selected&&!F.offers.some(o=>o.src===selected.src&&o.dst===selected.dst&&o.item===selected.item))selected=null
 }
 function aim(s){waypoint=s.id;menu.close();release()}
 function target(){
  if(!F||flight)return;
  const stop=F.job?find(F.job.dst):selected?find(selected.src):find(waypoint);
  return stop&&stop.zone!==zone?find(zone):stop||((zone&&!here(find(zone)))?find(zone):null)
 }
 let lesson36=null,feedback36='',loading36=false;
  let page40=0,tasks40=[],active40=null,started40=0,result40='',pending40=false;
 function reborn40(){
  const p=data.me,a=data.passport,b=p.perks,f=data.armada.company;
  if(!a||!b)return;
  const panel=(name,body)=>'<div class="tile"><h3>'+esc(name)+'</h3>'+body+'</div>';
  const nav=['Контракты','Технологии','Компания','Профиль'].map((x,i)=>'<button data-p40="'+i+'" class="'+(page40===i?'hot':'')+'">'+x+'</button>').join('');
  let h='<div id="path40"><div class="row">'+nav+'</div>';
  const events=a.events.map(x=>panel(x.title,'<p>'+x.done+' / '+x.need+' · до '+new Date(x.until*300000).toLocaleString('ru')+' · '+(x.paid?'Получено 50 ₭':'Награда 50 ₭')+'</p>')).join('');
  if(!page40){
   h+='<div class="banner"><span class="tag">REBORN　/　'+esc(a.group||'Личный маршрут')+'　·　Ур. '+b.level+'　·　'+a.xp+' XP</span><h3>'+esc(data.academy.topic||'Тема не назначена')+'</h3><div class="row"><button id="load40" class="hot">Получить домашние задания</button>'+button('Тренировка','tab:10')+'</div><p>Здесь ответы идут преподавателю. За каждую разную решённую задачу из бота склад получает 1 энергию.</p></div><p id="result40" role="status">'+esc(result40)+'</p>';
   if(active40){
    h+=panel('Контракт №'+active40.id,'<p style="white-space:pre-wrap">'+esc(active40.text)+'</p><p>'+(active40.answer_available?'Одна попытка. Штраф за ошибку до '+active40.penalty_preview+' XP.':'Ответ проверит преподаватель.')+'</p><form class="row" id="homework40"><input required maxlength="256" placeholder="Ответ" autocomplete="off"><button class="hot">Сдать в REBORN</button></form>')
   }
   h+=tasks40.map((x,i)=>'<button data-task40="'+i+'">№'+x.id+' · '+esc(x.text.slice(0,44))+'</button>').join('')+events
  }
  if(page40===1)h+='<p>Достаточно одной темы из списка. Мастерство растёт за сданные задания REBORN. Открытия сохраняются при смене темы.</p><div class="grid">'+a.paths.map((r,i)=>panel((p.tech.includes(i)?'✓ ':'')+r.name,'<p>'+esc(r.topics.join(' или ')||'Ждём тему преподавателя')+' · '+r.score+' / '+r.need+'%</p><progress max="'+r.need+'" value="'+r.score+'"></progress><p>'+esc(r.desc)+'</p>')).join('')+'</div>';
  if(page40===2){
   h+=panel('Мегапроекты · '+a.projects.filter(x=>x.state==='ready').length+' / '+a.projects.length,
    (f?'Казна · '+f.cash+' ₭':'Создай компанию или вступи в команду')+'<p>Материалы со склада Земли. Специалисты могут совмещать роли. Подрядчик за каждую недостающую специальность — 80 ₭, уже включено в смету. Один цикл — 5 мин.</p>'+button('Открыть флот','tab:8'));
   h+='<div class="grid">'+a.projects.map((x,i)=>panel(x.name,'<p>'+esc(x.effect)+'</p>'+
    (x.state==='ready'?'<span class="tag">✓ Работает</span>':x.state?'<span class="tag">Стройка до '+new Date(x.state*300000).toLocaleTimeString('ru')+'</span>':
     '<p>'+x.crew.map(k=>(x.missing.includes(k)?'○ ':'✓ ')+a.paths[k].name).join(' · ')+'</p><p>'+x.stock.map((n,k)=>n?dName(k)+' × '+n:'').filter(Boolean).join(' · ')+'</p><p>'+x.cycles*5+' мин · '+x.cost+' ₭</p>'+(f?.owner===p.code?'<button data-work41="'+i+'">Построить</button>':'Только директор')))).join('')+'</div>';
   function dName(k){return data.items[k]}
  }

  if(page40===3)h+=panel('REBORN · '+(b.title||'Ученик'),'<p>Уровень '+b.level+' · '+a.xp+' XP · '+a.coins+' пепла · серия '+b.streak+'</p><p>Серия от 3 дней даёт дополнительную энергию за выпуск. Карты ('+b.cards+') дают +1 ₭ за доставку при наличии хотя бы одной.</p><p>Достижения · '+b.awards+' → по 1 кварцу. Победы над боссами REBORN · '+b.wins+' → по 1 схеме.</p><p>Единый кошелёк · '+p.cash+' ₭</p>')+button('Профессии и лицензии','tab:10');
  if(page40===3)h+=panel('Развитие персонажа','<p>Каждые 3 уровня REBORN дают директору +1 место в трюме каждого флота, максимум +5. Сейчас +'+Math.min(5,Math.floor(b.level/3))+'.</p><button id="bag40">Магазин и инвентарь REBORN</button><div id="items40"></div>');
  content.innerHTML=h+'</div>';
  if($('bag40')){
   let waiting=false;
   const bag=$('items40');
   async function load(code){
    if(waiting)return;
    waiting=true;
    try{
     const shop=await api.reborn.shop40(code);
     a.coins=p.cash=shop.coins;
     $('orbTitle').textContent=titles[zone]+' · '+p.cash+' пепла';
     if(code){reborn40();status.textContent='Покупка сохранена · остаток '+p.cash;return}
     bag.innerHTML='<h3>Пепел · '+shop.coins+'</h3>'+shop.items.map((x,i)=>'<p>'+esc(x.title)+' · в наличии '+x.quantity+'</p><p>'+esc(x.description)+'</p><button data-buy40="'+i+'">Купить за '+x.price+' пепла</button>').join('');
     bag.querySelectorAll('[data-buy40]').forEach(btn=>btn.onclick=()=>{
      const x=shop.items[+btn.dataset.buy40];
      if(!btn.dataset.sure){btn.dataset.sure=1;btn.textContent='Подтвердить списание '+x.price+' пепла';return}
      load(x.code)
     });
     bag.scrollIntoView({block:'start'})
    }catch(e){status.textContent=e.message}finally{waiting=false}
   }
   $('bag40').onclick=()=>load()
  }
  content.querySelectorAll('[data-p40]').forEach(x=>x.onclick=()=>{page40=+x.dataset.p40;reborn40()});
  content.querySelectorAll('[data-task40]').forEach(x=>x.onclick=()=>{active40=tasks40[+x.dataset.task40];started40=Date.now();result40='';reborn40();$('homework40').scrollIntoView({block:'nearest'})});
  if($('load40'))$('load40').onclick=async()=>{
   try{tasks40=await api.reborn.tasks40();active40=null;result40=tasks40.length?'Открыто заданий · '+tasks40.length:'Нет открытых заданий';if(tab===11)reborn40()}catch(e){status.textContent=e.message}
  };
  if($('homework40'))$('homework40').onsubmit=async e=>{
   e.preventDefault();if(pending40||busy)return;
   pending40=true;const id=active40.id;
   try{
    const r=await api.reborn.submit40(id,e.target.querySelector('input').value,(Date.now()-started40)/1000);
    tasks40=tasks40.filter(x=>x.id!==id);active40=null;
    result40=r.status==='correct'?'Верно! +'+r.reward.xp+' XP · +'+r.reward.coins+' пепла':r.status==='review'?'Отправлено на проверку':'Ошибка · −'+r.penalty_xp+' XP. Ответ: '+r.correct_answer;
    await send();content.scrollTop=0
   }catch(err){status.textContent=err.message}finally{pending40=false}
  };
  content.querySelectorAll('[data-work41]').forEach(btn=>btn.onclick=async e=>{
   const i=+btn.dataset.work41;
   if(!e.target.dataset.ok){e.target.dataset.ok=1;e.target.textContent='Подтвердить списание из казны';return}
   try{await post('relay','build',{target:i,amount:a.projects[i].cost})}catch(err){status.textContent=err.message}
  })
 }


 function academy36(){
  const p=data.me,a=data.academy,n=p.credits||0;
  if(!a)return;
  const next=[...a.careers,...a.permits].sort((x,y)=>x[0]-y[0]).find(x=>x[0]>n);
  const section=(title,rows,points,jobs=false)=>'<div class="tile"><h3>'+title+'</h3>'+rows.map(([min,label,desc],i)=>{
   const unlocked=points>=min;
   return '<div class="row"><b>'+(unlocked?'✓ ':min+' ◆　')+label+'</b>'+(jobs&&unlocked?(p.career===i?'<span class="tag">Активна</span>':'<button data-role36="'+i+'">Выбрать</button>'):'')+'</div><p>'+desc+'</p>'
  }).join('')+'</div>';
  if(lesson36&&lesson36.topic!==a.topic)lesson36=null;
  content.innerHTML='<div id="academy36"><div class="banner"><span class="tag">АКАДЕМИЯ　/　'+n+' ◆　·　'+a.daily+' из бота</span><h3>'+esc(a.topic||'Тема пока не назначена')+'</h3>'+
   (a.topic?'<progress max="'+Math.max(1,a.total)+'" value="'+a.solved+'"></progress><p>Текущая тема · '+a.solved+' из '+a.total+'</p>':'<p>Попроси преподавателя выбрать тему в боте.</p>')+
   '<p>'+(next?'До открытия «'+next[1]+'» осталось '+(next[0]-n):'Все личные навыки открыты')+'</p>'+
   '<output id="feedback36" aria-live="polite">'+esc(feedback36)+'</output>'+
   (lesson36?'<p id="text36"></p><form id="answer36" class="row"><input placeholder="Твой ответ" maxlength="256" autocomplete="off" required><button class="hot">Проверить</button></form>':'')+
   '<div class="row">'+(a.total>a.solved?'<button id="new36" class="hot">'+(lesson36?'Другая задача':'Решать по теме')+'</button>':a.topic?(a.total?'Все доступные задачи решены':'Нет задач с проверяемым ответом'):'')+'<button id="daily36">Задания бота ↗</button></div></div>'+
   '<p>1 уникальная задача = 1 ◆. Засчитываются верные ответы в боте, Академии и на арене. Повторы не дают очков. Для сдачи открой REBORN → Контракты. Профессию можно менять бесплатно, лицензии действуют вместе.</p>'+
   '<div class="grid">'+section('Профессии',a.careers,n,true)+section('Лицензии и технологии',a.permits,n)+section('Корпорация · '+a.research+' ◆',a.projects,a.research)+'<div class="tile"><h3>Командные исследования</h3><p>Суммируются очки директора и сотрудников после синхронизации с городом. Улучшения действуют, пока команда выполняет условие. Корабли и грузы сохраняются.</p><button data-cmd="tab:8">К флоту →</button></div></div></div>';
  const say=text=>{feedback36=text;if($('feedback36'))$('feedback36').textContent=text};
  $('daily36').onclick=()=>{if(parent!==window)parent.document.querySelector('#study-city')?.click();else say('Открой задания в Telegram')};
  if($('new36'))$('new36').onclick=async()=>{
   if(loading36||busy)return;
   loading36=true;say('Получаем задачу…');
   try{
    const c=await api.lesson({academy:true});
    lesson36=c.token?c:null;feedback36=c.token?'Без ограничения времени':'Обнови список задач';
    if(c.topic!==a.topic||!c.token)await send();else if(tab===10)academy36()
   }catch(e){say(e.message)}finally{loading36=false}
  };
  if(lesson36){
   $('text36').textContent=lesson36.text;
   const form=$('answer36');
   form.onsubmit=async e=>{
    e.preventDefault();if(loading36||busy)return;
    loading36=true;say('Проверяем…');
    try{
     const r=await api.lesson({academy:true,token:lesson36.token,value:form.querySelector('input').value});
     if(!r.ok){say('Пока неверно. Проверь вычисления и попробуй снова.');return}
     lesson36=null;feedback36='Верно! Решение сохранено.';await send();
     if(tab===10){
      const unlocked=[...a.careers,...a.permits].filter(x=>n<x[0]&&x[0]<=data.me.credits).map(x=>x[1]);
      say(feedback36+(unlocked.length?' Открыто · '+unlocked.join(', '):''))
     }
    }catch(err){say(err.message)}finally{loading36=false}
   }
  }
  content.querySelectorAll('[data-role36]').forEach(b=>b.onclick=()=>post('career','choose',{role:+b.dataset.role36}).catch(e=>say(e.message)))
 }


 function render(){
  if(!data)return;
  const p=data.me,j=F.job,firm=data.civic.company;
  $('orbTitle').textContent=titles[zone]+'   /   '+p.cash+' ₭ · '+(p.credits||0)+' ◆';
  $('orbTabs').innerHTML=['Рейсы','Космопорт','Цепочки','Обсерватория','Сводка','Python','Акции','Колонии','Флот','Практика','Академия','REBORN'].map((a,i)=>button(a,'tab:'+i,i===tab)).join('');
  let h='';
  if(tab===0){
   if(j){
    const dst=find(j.dst),point=target();
    h='<div class="banner"><span class="tag">ГРУЗ НА БОРТУ · '+(j.until-data.tick)+' ЦИКЛ.</span><br><b>'+F.goods[j.item]+' → '+name(dst)+'</b><p>Пилоту +'+j.fee+' ₭ · продавцу '+j.price+' ₭. Резерв действует до '+new Date(j.until*data.period*1000).toLocaleTimeString('ru-RU')+'.</p><div class="row">'+
    (here(dst)?button('Сдать груз','drop',true):dst.zone!==zone&&here(point)?button('Выбрать рейс','tab:1',true):button('К метке · '+name(point),'go:'+point.id,true))+button('Отменить рейс','cancel')+'</div></div>'
   }
   h+='<p>Доставлено '+(p.shipments||0)+' · во всей сети '+F.delivered+'. Одна посылка за рейс. Погрузка и сдача в радиусе 5 м. Каждый цикл длится '+data.period/60+' мин.</p>';
   if(!j){
    if(F.offers.length>6)h+='<div class="row">'+['Все',...titles.slice(0,3)].map((x,i)=>button(x,'filter:'+(i-1),filter===i-1)).join('')+'</div><br>';
    else filter=-1;
    h+='<div class="grid">'+F.offers.map((o,i)=>{
     const src=find(o.src),dst=find(o.dst);
     if(filter>=0&&filter!==src.zone)return null;
     return {priority:(here(src)?100:src.zone===zone?40:0)+(src.owner||dst.owner?20:0),html:tile('<div class="row"><b>'+F.goods[o.item]+'</b><span class="tag">+'+o.fee+' ₭</span></div><p>'+name(src)+' → '+name(dst)+'</p><p>Цена груза '+o.price+' ₭ · платит получатель</p>'+button(here(src)?'Загрузить':src.zone===zone?'К отправителю':'Через порт · '+titles[src.zone],'offer:'+i,here(src)))}
    }).filter(Boolean).sort((a,b)=>b.priority-a.priority).map(o=>o.html).join('')+'</div>';
    if(filter>=0&&!F.offers.some(o=>find(o.src).zone===filter))h+='<p>В этом городе нет отправлений.</p>';
    if(!F.offers.length)h+='<p>Спрос удовлетворён. Новые заявки появятся после расходования запасов.</p>'
   }
  }
  if(tab===1){
   const dock=find(zone);
   h='<div class="banner"><span class="tag">КОСМОДРОМ · '+planet[zone]+'</span><p>'+(here(dock)?'Корабль готов. Перелёт бесплатный.':'До старта '+Math.ceil(dist(dock))+' м. Подойди к посадочному кольцу.')+'</p>'+
    (here(dock)?'':button('Маршрут к доку','go:'+zone,true))+'</div><div class="grid">';
   h+='<div class="tile"><span class="tag">СВОБОДНЫЙ ПОЛЁТ　'+(p.atlas?.length||0)+'/13</span><p>Пилотируй корабль, исследуй объекты и выбирай посадку. Вымышленный сектор с условными расстояниями.</p>'+button(here(dock)?'Выйти в космос':'К стартовой площадке',here(dock)?'launch':'go:'+zone,true)+'</div>';
   titles.slice(0,3).forEach((v,i)=>{
    const dest=F.job?find(F.job.dst):selected?find(selected.src):null;
    h+=tile('<div class="row"><div><span class="tag">'+planet[i]+'</span><br><b>'+v+'</b></div><div class="planet" style="--p:'+['#4daff8','#a6b0d1','#ee7955'][i]+'"></div></div><p>'+['Производство и компании','Добыча льда','Добыча руды'][i]+'</p>'+
    (i===zone?i?button('К месторождению','go:'+(i+2)):'Вы здесь':button(here(dock)?'Лететь'+(dest?.zone===i?' · по заказу':''):'К космодрому',here(dock)?'fly:'+i:'go:'+zone,dest?.zone===i)))
   });
   h+='</div>'
  }
  if(tab===2){
   h='<div class="banner"><b>Межфирменное производство</b><p>Раз в 15 минут линия берёт по единице каждого компонента и одну единицу со склада компании. Сырьё поступает от других компаний или с месторождений. Поставки между филиалами одной фирмы закрыты.</p>Включённая линия автоматически заказывает до трёх единиц каждого компонента из казны. В цену добавляется оплата пилота. Выпуск останавливается при запасе от 6 шт.</div><div class="grid">';
   F.recipes.forEach((r,i)=>{
    const site=firm?.sites[i],l=site?.line||site?.hold;
    h+=tile('<span class="tag">'+esc(data.civic.buildings[i][0])+'</span><p>'+r.map(k=>F.goods[k]).join(' + ')+' + '+data.items[i]+' →</p><b>'+F.goods[i+2]+' · от '+F.costs[i+2]+' ₭</b>'+
      (site?'<p>Казна '+firm.cash+' ₭ · '+data.items[i]+' × '+firm.stock[i]+'</p>'+(l?'<p>'+r.concat(i+2).map(k=>F.goods[k]+' × '+l.stock[k]).join(' · ')+'<br>'+(site.line?esc(l.status)+' · выпуск через '+(l.next-data.tick)+' цикл.':'Линия отключена')+'</p>':'')+
      (firm.owner===p.code?button(site.line?'Выключить':'Условия запуска','line:'+i,!!site.next):'Управляет владелец'):'<p>Нужен работающий филиал</p>'))
   });h+='</div>'
  }
  if(tab===3){
   const [subject,prompt,hint]=F.observation;
   h='<div class="grid"><div class="tile"><span class="tag">МОДЕЛЬ ОРБИТ · УСКОРЕНО</span><canvas id="orrery" width="540" height="300"></canvas><p>Земля — голубая, Луна — белая, Марс — оранжевый. Размеры и расстояния условны.</p><input aria-label="Скорость модели" id="speedOrbit" type="range" min="0" max="6" value="1"> Скорость</div>'+
   tile('<span class="tag">НАБЛЮДЕНИЙ · '+(p.science||0)+'</span><br><b>'+esc(subject)+'</b><p>'+esc(prompt)+'</p><form id="observe"><input aria-label="Ответ" required inputmode="numeric" maxlength="10" placeholder="Число"> '+button('Проверить','observe',true)+'</form><details><summary>Как решить</summary>'+esc(hint)+'</details>')+'</div>'
  }
  if(tab===4){
   h='<div class="banner"><span class="tag">СЕТЬ · '+F.delivered+' ДОСТАВОК</span><p>Сейчас в пути '+F.active+' · твой доход за рейсы '+(p.pilot_pay||0)+' ₭</p>Цена растёт, когда у покупателя заканчиваются запасы. В резерв входят груз и оплата пилота.</div><div class="grid">'+
    tile('<b>На продажу · за единицу</b>'+F.goods.map((g,i)=>{
     const prices=F.offers.filter(o=>o.item===i).map(o=>o.price);
     return '<p class="row">'+g+' × '+F.supply[i]+'<span class="tag">'+(prices.length?Math.min(...prices)+'–'+Math.max(...prices)+' ₭':'нет заявок')+'</span></p>'
    }).join(''))+
    tile('<b>Пилоты · доставок</b>'+(F.ranking.map(([count,id,stars])=>'<p class="row">'+(id===p.code?'Ты':'№'+id)+' · ✦ '+stars+'<span class="tag">'+count+'</span></p>').join('')||'<p>Совершите первую доставку.</p>'))+'</div><br><div class="grid">'+F.log.map(l=>tile('<span class="tag">'+new Date(l.tick*data.period*1000).toLocaleTimeString('ru-RU')+' · '+F.goods[l.item]+'</span><p>'+esc(l.src)+' → '+esc(l.dst)+'</p>Продавцу '+l.price+' ₭ · пилоту '+l.fee+' ₭')).join('')+'</div>'
  }
  if(tab===5)h=studio.view(data,F);
  if(tab===6)h=exchange.view(data);
  if(tab===7)h=pioneer.view(zone);
  if(tab===8)h=fleet34.show(data);
  content.innerHTML=h;
  if(tab===9)practice35(data);
  if(tab===10)academy36();if(tab===11)reborn40();
  api.practice.orbit(tab,content,!!find(zone)&&here(find(zone)));
  if(tab===8)fleet34.bind(data,render,post);
  if(tab===6)exchange.bind(data,render,(...args)=>post(...args).catch(e=>status.textContent=e.message));
  if(tab===5)studio.bind(data,F,api,r=>{accept(r);if(tab===5)render()});
  if(tab===3)$('observe').onsubmit=e=>{e.preventDefault();send('observe',{title:$('observe').querySelector('input').value,target:p.science||0})}
 }
 async function post(op,verb,extra){
  if(busy)throw Error('Дождись ответа сервера');
  busy=true;status.textContent='Отправляем…';
  try{
   const r=await api.net({op,verb,rev:data.me.rev,...extra});
   const changed=op!=='career'||r.me.career!==data.me.career;
   accept(r);render();
   const learned=api.practice.posted(op,verb,changed);
   status.textContent=(learned?'✓ Практика пройдена · ':'')+(r.filled||'');return status.textContent
  }finally{busy=false}
 }
 async function send(verb='',extra={}){
  if(busy)return;
  busy=true;status.textContent='Синхронизация…';
  try{
   const result=await api.net(verb?{op:'freight',verb,rev:data.me.rev,...extra}:{op:'manifest'});
   if(verb==='launch'){
    menu.close();release();flight={keys:{},free:true};document.body.classList.add('spaceCity','launching');
    explore.start(zone,F.bodies,result.me.atlas)
   }
   if(verb==='dock'||verb==='recall')land(result.freight.planet);
   if(verb==='observe')api.practice.success('observe');
   if(verb==='scan')explore.scanned(extra.target,result.me.atlas);
   if(verb==='fly')launch(extra.target);
   accept(result);
   if(verb==='drop'||verb==='return'||verb==='load'){selected=null;waypoint=null}
   if(verb==='load'||verb==='drop'){menu.close();if(verb==='drop')api.practice.success('freight');notify(verb==='load'?'Груз принят':'Доставка оплачена')}
   status.textContent=verb==='observe'?'Верно! +1 к рейтингу пилота':verb==='return'?'Товар и деньги возвращены':'';
   render()
  }catch(e){status.textContent=e.message||'Нет связи. Обнови данные.';
   if(flight?.free){$('fact32').hidden=false;$('fact32').textContent=status.textContent;
    try{const r=await api.net({op:'manifest'});if(!r.me.departure)land(r.freight.planet);accept(r)}catch{}}
  }
  finally{busy=false}
 }
 function open(n=0){
  if(!api.available()||flight)return;
  release();tab=n;menu.showModal();render();send()
 }
 $('orbitOpen').onclick=()=>open(11);$('orbClose').onclick=()=>menu.close();$('orbReload').onclick=()=>send();
 menu.addEventListener('click',e=>{
  const cmd=e.target.closest('[data-cmd]')?.dataset.cmd;
  if(!cmd||busy)return;
  const [op,v]=cmd.split(':'),i=Number(v);
  status.textContent='';
  if(op==='tab'){tab=i;render();content.scrollTop=0}
  if(op==='filter'){filter=i;render()}
  if(op==='go'){if(!F.job&&selected&&i!==selected.src&&i!==zone)selected=null;aim(find(i))}
  if(op==='launch')send('launch');if(op==='fly')send('fly',{target:i});
  if(op==='offer'){
   const o=F.offers[i];selected=o;
   if(here(find(o.src)))send('load',{lot:o.src,target:o.dst,order:o.item,price:o.price});
   else aim(find(o.src))
  }
  if(op==='cancel')status.innerHTML='Вернуть груз отправителю без оплаты? '+button('Вернуть','return');
  if(op==='return'||op==='drop')send(op);
  if(op==='line'){
   if(data.civic.company.sites[i].line)send('line',{item:i});
   else status.innerHTML='Разрешить автоматическую закупку из казны и расход сырья? '+button('Запустить','yes:'+i)
  }
  if(op==='yes')send('line',{item:i})
 });
 window.addEventListener('keydown',e=>{if(e.target.id==='code32'){if(e.code!=='Escape')e.stopPropagation();if(e.key==='Tab'||e.key==='Enter')e.target.onkeydown(e);return}if($('mining33').open){e.stopImmediatePropagation();return}if(flight)flight.keys[e.code]=1;if(menu.open||flight)e.stopImmediatePropagation()},true);
 action.onclick=()=>open(nearCmd==='port'?1:0);
 hud.onclick=()=>{selected=null;waypoint=null;if(F?.job)open()};
 function draw(dt){
  const c=$('orrery');if(tab!==3||!menu.open||!c)return;
  seconds+=dt*Number($('speedOrbit').value);const ctx=c.getContext('2d');
  ctx.clearRect(0,0,540,300);
  function circle(x,y,r,color,wire=false){
   ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.strokeStyle=ctx.fillStyle=color;wire?ctx.stroke():ctx.fill()
  }
  circle(270,150,22,'#ffb438');
  for(const [r,s,c] of [[85,1,'#52d5fa'],[138,.53,'#ff8055']]){
   const x=270+r*Math.cos(seconds*s),y=150+r*Math.sin(seconds*s);
   circle(270,150,r,'#426280',true);circle(x,y,9,c);
   if(r===85){circle(x,y,21,'#456088',true);circle(x+21*Math.cos(seconds*13),y+21*Math.sin(seconds*13),4,'white')}
  }
 }
 let badge40;
 function update(dt,az){pioneer.update();
  draw(dt);studio.frame(api.available()&&!flight?scene():null,zone,performance.now()/1000,data,F);
  const show=api.available()&&!flight;
  if(show&&data?.me.perks?.title){
   if(!badge40){
    badge40=group(api.hero());
    const gold=glow('#ffc561');
    ring(badge40,gold,0,.065,0,.98,.014);
    for(let i=0;i<6;i++)orb(badge40,gold,Math.cos(i*Math.PI/3)*.98,.11,Math.sin(i*Math.PI/3)*.98,.065,.09,.065)
   }
   if(badge40.parent!==api.hero())api.hero().add(badge40);
   badge40.rotation.y+=dt*.45
  }
  if(badge40)badge40.visible=!!(show&&data?.me.perks?.title);
  $('orbitOpen').hidden=!show;
  if(flight?.free&&!busy&&data&&Date.now()>refreshAt&&Date.now()>=(data.tick+1)*300000){refreshAt=Date.now()+20000;send()}
  if(!F||!show){hud.hidden=action.hidden=true;marker.visible=crate.visible=false;return}
  if(F.planet!==zone){land(F.planet);return}
  if(!busy&&Date.now()>refreshAt&&((menu.open&&(tab===0||tab===4)&&!status.textContent)||(!menu.open&&((F.job&&Date.now()>=F.job.until*data.period*1000)||((F.robot||data.me.robot?.on)&&Date.now()>=(data.tick+1)*data.period*1000))))){
   refreshAt=Date.now()+20000;send()
  }
  let to=target();
  if(!to&&zone&&!here(find(zone)))to=find(zone);
  const atDock=here(find(zone)),arrived=to&&here(to);
  marker.visible=!!to;crate.visible=!!F.job&&api.hero().visible;
  if(crate.visible){crate.rotation.y=api.hero().rotation.y;crate.position.copy(pos());crate.translateZ(-.55);crate.position.y+=1.36}
  hud.hidden=!to;
  if(to){
   marker.position.set(to.x,0,to.z);marker.rotation.y=az;
   const a=Math.atan2(to.x-pos().x,pos().z-to.z)+az;
   hud.textContent=['↑','↗','→','↘','↓','↙','←','↖'][(Math.round(a*4/Math.PI)%8+8)%8]+'  '+to.name+' · '+Math.ceil(dist(to))+' м'+(F.job?' · '+F.goods[F.job.item]:'')
  }
  nearCmd=arrived&&F.job&&to.id===F.job.dst?'drop':arrived&&selected&&to.id===selected.src?'load':atDock?'port':'';
  action.hidden=!nearCmd;action.textContent=nearCmd==='port'?'✦ Вылет':nearCmd==='drop'?'Сдать груз':'Погрузка';
  if(arrived&&!F.job&&!selected)waypoint=null
 }
 function point([x,z],az,length){
  const a=Math.atan2(x-pos().x,pos().z-z)+az;
  hud.textContent=['↑','↗','→','↘','↓','↙','←','↖'][(Math.round(a*4/Math.PI)%8+8)%8]+'  '+target().name+' · '+Math.ceil(length)+' м'+(F.job?' · '+F.goods[F.job.item]:'')
 }
 return {update,accept,cargo,soaring,scene,district,destination:target,point,open,
  telemetry:()=>flight?.free?explore.telemetry():undefined,
  peers:(players,id)=>{if(flight?.free)explore.peers(players,id)},
  space:()=>zone!==0||!!flight,place:()=>flight?'flight':places[zone]}
}

function practice35(d){
 const a=d.armada,cap=a.hulls[0][2],n=cap+1+(d.tick%cap),fee=12;
 const i=d.tick%5,price=(j,s)=>Math.max(2,Math.floor((a.base[i]*(48-a.markets[j][i]+s)+15)/32));
 const src=a.markets.findIndex(m=>m[i]>=1),dst=a.markets.findIndex((m,j)=>j!==src&&m[i]<36);
 const tasks=[
 ['Логистика','С Земли на Аврору нужно перевезти '+n+' ед. груза. Транспорт «Кит» вмещает '+cap+'. Сколько минимум рейсов в одну сторону с грузом?',Math.ceil(n/cap),'Остаток тоже требует рейса.',n+' ÷ '+cap+' округляем вверх.'],
 ['Флот','Три транспорта летят одним флотом с Земли на Аврору. Заправка стоит '+fee+' ₭ за весь флот в одну сторону. Сколько стоит путь туда и обратно?',2*fee,'Платим за флот, а не за число кораблей.',fee+' × 2 = '+2*fee+' ₭.'],
 ['Биржа','Компания распределяет '+(d.tick%9+1)*100+' ₭ на 100 размещённых акций. У тебя 7 акций. Сколько ₭ ты получишь?',7*(d.tick%9+1),'Сначала найди выплату за одну акцию.','Твоя доля — 7/100. Общую выплату умножаем на 0,07.'],
 ['Геометрия','Модуль станции имеет форму прямоугольного параллелепипеда 6 × 4 × '+(3+d.tick%5)+' м. Каков объём в м³?',24*(3+d.tick%5),'Найди площадь пола и умножь на высоту.','Объём равен произведению трёх измерений.']
 ];
 if(src>=0&&dst>=0){
  const buy=price(src,0),sell=Math.floor(.8*price(dst,-1)),cost=4*(1+Math.floor(Math.abs(dst-src)/3));
  tasks.unshift(['Торговля','Текущие цены · '+d.items[i]+'. Покупка 1 шт. в порту «'+a.names[src]+'» за '+buy+' ₭, продажа в порту «'+a.names[dst]+'» за '+sell+' ₭. Топливо '+cost+' ₭. Какова прибыль за рейс? Убыток запиши со знаком минус.',sell-buy-cost,'Вычти из выручки обе статьи расходов.',sell+' − '+buy+' − '+cost+' = '+(sell-buy-cost)+' ₭.'])
 }
 const root=$('orbContent'),key='practice35:'+d.me.code+':'+d.tick;
 let done=[];
 try{done=JSON.parse(localStorage.getItem(key)||'[]')}catch{}
 function draw(j){
  const [topic,text,answer,hint,why]=tasks[j];
  root.innerHTML='<div class="row">'+tasks.map(([x],k)=>'<button data-lesson="'+k+'" class="'+(k===j?'hot':'')+'">'+(done.includes(x)?'✓ ':'')+x+'</button>').join('')+'</div><div class="banner"><span class="tag">ПРАКТИКА　/　'+done.length+' из '+tasks.length+' за цикл</span><p>'+text+'</p><form id="solve35" class="row"><input aria-label="Ответ" placeholder="Ответ" required autocomplete="off" style="user-select:text;width:120px"><button class="hot">Проверить</button><button type="button" id="hint35">Подсказка</button></form><p id="proof35" aria-live="polite"></p></div><p>Учебный расчёт без списаний. Набор меняется каждые 5 минут. На открытой задаче время не ограничено.</p>';
  root.querySelectorAll('[data-lesson]').forEach(b=>b.onclick=()=>draw(+b.dataset.lesson));
  $('hint35').onclick=()=>$('proof35').textContent=hint;
  $('solve35').onsubmit=e=>{
   e.preventDefault();const raw=e.target.querySelector('input').value.trim().replace('−','-').replace(',','.');
   if(!raw||Number(raw)!==answer){$('proof35').textContent='Попробуй ещё. '+hint;return}
   if(!done.includes(topic))done.push(topic);
   try{localStorage.setItem(key,JSON.stringify(done))}catch{}
   draw(j);$('proof35').textContent='Верно! Ответ '+answer+'. '+why;
   $('solve35').innerHTML='<button type="button" id="next35">Дальше →</button>';
   $('next35').onclick=()=>draw((j+1)%tasks.length)
  }
 }
 draw(0)
}
