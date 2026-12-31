const examples=[
`# Зарядись и отправься за лучшим заказом
if stock(0) < 12:
    produce(0)
else:
    produce(1)
    produce(2)
    produce(3)
    produce(4)

if not busy:
    deliver(-1)
print(cash)`,
`# Пополняй только дефицитные запасы
for i in range(5):
    if stock(i) < 8:
        produce(i)
if demand(1) > 0:
    deliver(1)
else:
    deliver(0)`,
`# Приоритет грузам для зондов
for i in range(7):
    deliver(6 - i)
if price(3) > 50 and stock(2) > 0:
    produce(3)
else:
    produce(2)`
];
const $=id=>document.getElementById(id);
export function workshop({box,orb,group,glow,city,inst}){
 let draft=null,output='',pending=false;
 const unit=group(city),led=glow('#58ffe3'),ink='#1b2c47',shell='#ffb540';
 box(unit,shell,0,0,0,1.3,1,.91);box(unit,ink,0,.07,.45,1.16,.55,.12);
 for(const s of [-1,1]){
  box(unit,led,s*.29,.1,.53,.2,.17,.08);
  box(unit,ink,s*.75,-.1,0,.24,.63,.61);
  box(unit,led,s*.88,-.1,0,.03,.35,.32);
  box(unit,ink,s*.4,-.54,0,.35,.22,.46)
 }
 box(unit,ink,0,.69,0,.08,.51,.08);orb(unit,led,0,.96,0,.22,.22,.22);
 inst(unit);unit.visible=false;
 function frame(scene,zone,t,d,f){
  const job=f?.robot,bot=d?.me.robot;
  unit.visible=false;
  if(!bot||!scene)return;
  if(unit.parent!==scene)scene.add(unit);
  if(!job){
   if(zone||!bot.on)return;
   unit.visible=true;
   unit.position.set(17+Math.sin(t*.6)*2,1.35+.14*Math.sin(t*4),14);
   unit.rotation.y=t*.4;return
  }
  const get=id=>f.stops.find(x=>x.id===id),a=get(job.src),b=get(job.dst);
  if(!a||!b)return;
  const u=Math.min(1,Math.max(0,(Date.now()/1000/d.period-job.start)/(job.arrive-job.start)));
  let from=a,to=b,k=u;
  if(a.zone!==b.zone){
   if(u<.33){to=get(a.zone);k=u*3}
   else if(u>.66){from=get(b.zone);k=(u-.66)/.34}
   else return
  }
  if(zone!==from.zone)return;
  unit.visible=true;unit.rotation.y=Math.atan2(to.x-from.x,to.z-from.z);
  unit.position.set(from.x+(to.x-from.x)*k,1.9+Math.sin(Math.PI*k)*26+.16*Math.sin(t*3),from.z+(to.z-from.z)*k)
 }
 function view(d,f){
  const p=d.me,b=p.robot;
  return '<div class="grid"><div class="tile"><div class="row"><b>Python · дрон '+p.code+'</b><span class="tag">'+(b?.on?'АВТО · ВКЛ':'ПАУЗА')+'</span></div>'+
   '<p>Один запуск за 5 минут · работает офлайн</p><div class="row">'+['Базовый','Запасы','Курьер'].map((l,i)=>'<button data-example="'+i+'">'+l+'</button>').join('')+'</div>'+
   '<textarea id="code32" maxlength="1800" aria-label="Программа Python" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></textarea>'+
   '<div class="row"><button id="test32">Проверить</button><button class="hot" id="run32">Запустить</button><button id="stop32">Стоп</button></div><p id="out32"></p></div>'+
   '<div class="tile"><span class="tag">ДОСТАВЛЕНО · '+(p.robot_runs||0)+'</span><p id="trip32"></p><b>Команды</b>'+
   '<p>stock(i) — остаток, price(i) — цена на бирже, produce(i) — добавить товар в план текущего цикла. Без команды действует обычный план.</p>'+
   '<p>'+d.items.map((g,i)=>i+' '+g+' × '+p.goods[i]).join(' · ')+'</p>'+
   '<p>demand(i) — число рейсов. deliver(i) — первый доступный тип груза в порядке вызовов. −1 выбирает лучшую оплату среди всех грузов.</p>'+
   '<p>'+f.goods.map((g,i)=>i+' '+g).join(' · ')+'</p>'+
   '<p>cash — баланс, busy — дрон в пути, tick — цикл. print(число) выводит результат. Доступны целые числа, + − * // %, сравнения, and, or, not, if, elif, else, for и range до 24 повторений. До 600 операций за цикл.</p>'+
   '<b>Журнал</b><div id="log32"></div></div></div>'
 }
 function bind(d,f,api,accept){
  const a=$('code32'),out=$('out32'),bot=d.me.robot,job=f.robot;
  a.value=draft??bot?.code??examples[0];out.textContent=output;
  $('trip32').textContent=job?f.goods[job.item]+' → '+f.stops.find(x=>x.id===job.dst)?.name+' · ещё '+(job.arrive-d.tick)+' цикл. Даже после остановки рейс будет завершён.':'Дрон свободен';
  for(const [t,msg] of bot?.log||[]){
   const p=document.createElement('p');p.textContent=new Date(t*d.period*1000).toLocaleTimeString('ru-RU')+' · '+msg;$('log32').append(p)
  }
  a.oninput=()=>{draft=a.value;out.textContent=output='Изменения не запущены'};
  a.onkeydown=e=>{
   if(e.key==='Tab'||e.key==='Enter'){
    e.preventDefault();
    const before=a.value.slice(0,a.selectionStart).split('\n').at(-1);
    a.setRangeText(e.key==='Tab'?'    ':'\n'+before.match(/^ */)[0]+(before.trimEnd().endsWith(':')?'    ':''),a.selectionStart,a.selectionEnd,'end');a.oninput()
   }
  };
  document.querySelectorAll('[data-example]').forEach(b=>b.onclick=()=>{a.value=examples[b.dataset.example];a.oninput()});
  async function send(verb){
   if(pending)return;
   pending=true;draft=a.value;out.textContent='Выполняю…';
   try{
    const r=await api.net({op:'robot',verb,program:verb==='stop'?'':draft,rev:d.me.rev});
    const v=r.filled;
    if(verb==='test'){
     api.practice.python(v,draft)
     output='Пробный запуск · '+(v.plan.map(i=>d.items[i]).join(' → ')||'штатный план')+' · '+(v.offer?f.goods[v.offer.item]+' +'+v.offer.fee+' ₭':'нет нового рейса')+' · вывод: '+(v.output.join(' ')||'—')
    }else output=verb==='start'?'Программа на сервере. Первый запуск в следующем цикле.':'Автоматизация остановлена';
    out.textContent=output;accept(r)
   }catch(e){out.textContent=output=e.message||'Обнови данные и повтори запуск'}
   finally{pending=false}
  }
  $('test32').onclick=()=>send('test');$('run32').onclick=()=>send('start');$('stop32').onclick=()=>send('stop')
 }
 return {view,bind,frame}
}
