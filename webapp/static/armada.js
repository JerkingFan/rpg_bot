const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const ships=['Транспорт «Кит»','Фрегат «Луч»','Крейсер «Гром»'];
const btn=(a,t,h=false)=>'<button data-fleet="'+a+'" class="'+(h?'hot':'')+'">'+t+'</button>';
const card=(t,x)=>'<div class="tile card34"><b>'+t+'</b>'+x+'</div>';
const field=(k,v,max=500,min=1)=>'<input type="number" inputmode="numeric" id="'+k+'" min="'+min+'" max="'+max+'" value="'+v+'">';
const pick=(id,arr,v)=>'<select id="'+id+'">'+arr.map((x,j)=>'<option value="'+j+'" '+(v===j?'selected':'')+'>'+x+'</option>').join('')+'</select>';
const time=t=>new Date(t*300000).toLocaleTimeString('ru',{hour:'2-digit',minute:'2-digit'});
const row=x=>'<div class="row">'+x+'</div>';
export function command(){
 let page=0,port=0,item=0,role=0,dest=3,qty=1;
 function show(d){
  const a=d.armada,f=a.company,dir=f&&f.owner===d.me.code;
  const name=c=>esc(a.companies[c]||'Свободно'),place=k=>a.names[a.ports.indexOf(k)];
  const goods=list=>list.map((x,i)=>x?d.items[i]+' × '+x:'').filter(Boolean).join(' · ')||'Пусто';
  const stock=k=>!k?f.stock:f.stores[k]||[0,0,0,0,0];
  const count=f?.groups.length||0;
  role=Math.min(role,count,2);
  let h='<div id="fleet34">'+row(['Сектор','Верфь','Приказы','Торговля'].map((x,i)=>btn('page:'+i,x,i===page)).join('')+'<span class="tag">'+(f?name(f.owner)+' · '+f.cash+' ₭':'Наблюдатель')+'</span>');
  if(!dir)h+='<p>Приказы отдаёт директор. Основать компанию можно в городском терминале.</p>';
  h+='<div class="grid">';
  if(!page){
   h+=card('Орбитальный контроль','<p>Перебрось флот, займи позицию и удерживай её до конца боя. Подкрепления суммируются. Сила кораблей снижается с повреждениями. При равенстве орбита свободна.</p><p>Гарнизон приносит на местный склад 1 единицу в час, дрон — за 3 часа. Во время боя добыча остановлена.</p>');
   h+=card('Сводка сектора',a.events.slice(0,6).map(([t,msg])=>'<p>'+time(t)+'　'+esc(msg)+'</p>').join('')||'<p>Боевых действий пока нет</p>');
   a.ports.forEach((k,j)=>{
    const units=a.units.filter(u=>u[4]?u[2]===k:u[1]===k);
    h+=card('<i class="planet34" style="--h:'+j*47+'"></i>'+a.names[j]+'　'+(j<3?'Мирная зона':name(a.control[k])),
      (a.wars[k]?'<p class="war34">Бой до '+time(a.wars[k])+'</p>':'')+'<p>Ресурс · '+d.items[a.product[j]]+'</p>'+
      units.map(([c,at,to,start,eta,s,guard,damage])=>{
       const hp=s.reduce((v,n,i)=>v+n*a.hulls[i][4],0),power=s.reduce((v,n,i)=>v+n*a.hulls[i][3],0);
       return '<p>'+name(c)+' · '+(eta?'Прибытие '+time(eta):guard?'Оборона':'Стоянка')+' · '+s.reduce((x,y)=>x+y)+' кор. · сила '+(hp===damage?0:Math.max(1,Math.floor(power*(hp-damage)/hp)))+'</p>'
      }).join('')+btn('port:'+j,'Биржа →'))
   })
  }else if(page===1&&f){
   const slots=Array.from({length:Math.min(count+1,3)},(_,i)=>i===count?'Новый флот':'Флот '+(i+1));
   h+=card('Земля · снабжение','<p>'+goods(f.stock)+'</p><p>Личный склад · '+goods(d.me.goods)+'</p>'+row(pick('item34',d.items,item)+field('q34',qty)+btn('supply','Внести в компанию')));
   h+=card('Очередь · '+f.queue.length+'/5','<p>До 3 флотов, по '+(d.academy.research>=5?10:8)+' кораблей. На время постройки флот остаётся на Земле.</p>'+pick('role34',slots,role)+f.queue.map(x=>'<p>'+time(x.due)+' · '+ships[x.hull]+' → '+(x.fleet+1)+'</p>').join(''));
   a.hulls.forEach(([cost,need,cap,power,hp,duration],i)=>{
    h+=card(ships[i],'<div class="ship34 s'+i+'"></div><p>Трюм '+cap+' · сила '+power+' · броня '+hp+'</p><p>'+goods(need.map((v,k)=>k===1&&d.me.tech.includes(9)?v-1:v))+'</p>'+btn('build:'+i,'Построить · '+cost+' ₭ · '+Math.max(1,duration-(d.academy.research>=15?1:0)-Number(d.passport.projects[3].state==='ready'))*5+' мин',true))
   })
  }else if(page===2&&count){
   role=Math.min(role,count-1);
   const g=f.groups[role],stats=[2,3,4].map(k=>g.ships.reduce((v,n,i)=>v+n*a.hulls[i][k],0));
   if(d.passport.projects[7].state==='ready')stats[0]+=16;
   if(d.passport.relay)stats[0]+=8;
   stats[0]+=Math.min(5,Math.floor(d.me.perks.level/3));
   if(d.academy.research>=9)stats[0]+=12;
   h+=card('Флотилия',row(f.groups.map((x,i)=>btn('role:'+i,'Флот '+(i+1),i===role)).join(''))+'<p>'+ships.map((x,i)=>x+' × '+g.ships[i]).join(' · ')+'</p><p>Трюм '+stats[0]+' · базовая сила '+stats[1]+' · броня '+(stats[2]-g.damage)+' / '+stats[2]+'</p>');
   if(g.eta)h+=card(place(g.at)+' → '+place(g.to),'<p>Прибытие '+time(g.eta)+' · '+goods(g.cargo)+'</p><progress max="'+(g.eta-g.start)+'" value="'+(d.tick-g.start)+'"></progress>');
   else if(f.queue.some(x=>x.fleet===role))h+=card('На верфи','<p>Ожидание ввода в строй</p>');
   else{
    const fuel=1+Math.floor(Math.abs(a.ports.indexOf(g.at)-dest)/3);
    h+=card(place(g.at)+' · отправка','<p>'+goods(stock(g.at))+'</p>'+row(pick('dest34',a.names,dest)+pick('item34',d.items,item)+field('load34',0,stats[0],0))+'<p>0 — без груза. При прибытии груз перейдёт на склад порта.</p>'+btn('send','Вылет · '+fuel*4+' ₭ · '+Math.max(1,fuel-Number(d.passport.projects[4].state==='ready'))*5+' мин',true));
    h+=card('Тактика','<p>Бой длится 3 цикла. Участники остаются на позиции до исхода боя. Уход последнего защитника снимает контроль.</p>'+row((g.at>=8?btn(g.guard?'standby':'claim',g.guard?'Снять охрану':'Занять орбиту',true):'')+(g.damage?btn('repair','Ремонт · '+Math.ceil(g.damage*(d.me.tech.includes(10)?1:2)/(d.passport.projects[5].state==='ready'?2:1))+' ₭'):'')+(!g.at&&role===count-1?btn('scrap','Списать флот'):'') ))
   }
  }else if(page===3){
   const k=a.ports[port],m=a.markets[port],price=(i,n)=>Math.max(2,Math.floor((a.base[i]*(48-n)+15)/32));
   const cost=buy=>Array.from({length:Math.min(qty,36)},(_,j)=>buy?price(item,m[item]-j):Math.floor(.8*price(item,m[item]+j+1))).reduce((x,y)=>x+y,0);
   h+=card('Региональный склад',row(pick('port34',a.names,port)+pick('item34',d.items,item)+field('q34',qty))+'<p>'+(f?goods(stock(k)):'Для торговли нужна компания')+'</p><p>Порт продаёт до '+m[item]+' шт. и принимает до '+(36-m[item])+'. Цена меняется с каждой единицей.</p>'+row((qty<=m[item]?btn('buy','Купить · '+cost(true)+' ₭',true):'')+(qty<=36-m[item]?btn('sell','Продать · '+cost(false)+' ₭'):'') ));
   h+=card(d.items[item]+' · купить / продать',a.markets.map((x,j)=>'<div class="rate34">'+a.names[j]+'<span>'+(x[item]?price(item,x[item]):'—')+' / '+(x[item]<36?Math.floor(.8*price(item,x[item]+1)):'—')+' ₭</span></div>').join(''));
   h+=card('Между компаниями','<p>Резерв на 24 часа · '+qty+' шт. · цена за единицу</p>'+row(field('price34',price(item,m[item]),10000)+btn('offer','Разместить')));
   h+=card('Предложения · '+place(k),a.orders.filter(o=>o.port===k).map(o=>'<p>'+name(o.seller)+' · '+d.items[o.item]+' × '+o.qty+' · '+o.price+' ₭/шт.</p>'+btn((o.seller===f?.owner?'cancel':'take')+':'+o.id,o.seller===f?.owner?'Снять':'Купить '+Math.min(qty,o.qty)+' шт.')).join('')||'<p>Нет открытых предложений</p>')
  }else h+=card('Начни с верфи','<p>Директор может построить первый транспорт из запасов компании.</p>');
  return h+'</div></div>'
 }
 function bind(d,render,post){
  const root=document.getElementById('fleet34'),a=d.armada,f=a.company,get=id=>document.getElementById(id);
  const number=id=>Number(get(id)?.value);
  root.onchange=e=>{
   const v=Number(e.target.value);
   if(e.target.id==='port34')port=v;else if(e.target.id==='item34')item=v;else if(e.target.id==='role34')role=v;else if(e.target.id==='dest34')dest=v;else if(e.target.id==='q34')qty=Math.max(1,Math.min(500,Math.trunc(v)||1));else return;
   render()
  };
  root.onclick=async e=>{
   const b=e.target.closest('[data-fleet]');if(!b)return;
   const [verb,arg]=b.dataset.fleet.split(':'),v=+arg;
   if(verb==='page'||verb==='port'||verb==='role'){
    if(verb==='page')page=v;else if(verb==='port'){port=v;page=3}else role=v;
    render();get('orbContent').scrollTop=0;return
   }
   const status=get('orbStatus');
   if(f?.owner!==d.me.code){status.textContent='Приказ доступен только директору';return}
   const x={target:a.ports[port],item,role,qty};
   if(verb==='build')x.theme=v;
   if(verb==='send'){x.target=a.ports[dest];x.reserve=number('load34')}
   if(verb==='claim')x.target=f.groups[role].at;
   if(verb==='buy'||verb==='sell')x.order=a.markets[port][item]+1;
   if(verb==='offer')x.price=number('price34');
   if(verb==='take'||verb==='cancel'){x.order=v;x.qty=Math.min(qty,a.orders.find(o=>o.id===v).qty)}
   if(verb==='scrap'&&!b.dataset.sure){b.dataset.sure=1;b.textContent='Списать навсегда без возврата?';return}
   try{await post('armada',verb,x)}catch(err){status.textContent=err.message}
  }
 }
 return {show,bind}
}
