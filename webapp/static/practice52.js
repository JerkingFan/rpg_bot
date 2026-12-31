// Practice listens to actual gameplay. Only the checklist is stored locally.
const courses={
 battle:['Арена','Победи босса','Начни бой. Держи прицел на боссе и стреляй левой кнопкой мыши или кнопкой огня. Двигайся вбок, когда под ногами появится круг. На вопрос отвечай без таймера. Поражение можно переиграть.'],
 robot:['Завод','Доведи робота до финиша','Измени программу в редакторе и нажми «Пуск». В первом задании робот смотрит вправо. Посчитай переходы между стартом и зелёной площадкой. Команда step(n) проходит n клеток.'],
 python:['Python','Составь цикл для дрона','Запрограммируй выпуск сначала товара 0, затем товара 1. Вызови produce(i) внутри цикла for i in range(2). Нажми «Проверить». Сервер должен получить ровно два шага в этом порядке. Для урока не нужно включать автоматизацию.'],
 bank:['Банк','Создай резерв','В личном счёте введи сумму, например 1 ₭, и нажми «Отложить». Средства перейдут в твои сбережения. Их можно вернуть кнопкой «Снять». Не оформляй вклад или кредит для этого задания.'],
 observe:['Обсерватория','Реши задачу об орбитах','Рассмотри модель. Введи численный ответ на вопрос наблюдения. При затруднении раскрой «Как решить». Заверши наблюдение верным ответом.'],
 land:['Недвижимость','Открой стройку','Нужны своя компания и свободный участок. Выбери землю, проверь цену и деньги в казне. Покупка и строительство расходуют реальные игровые ресурсы. Практика засчитается при старте строительства, а не при выборе земли.'],
 firm:['Компания','Открой своё дело','Введи уникальное название из 3–24 символов. Кнопка создания переведёт 100 ₭ из твоего кошелька в капитал реальной игровой компании и отменит текущие приглашения. Если ты уже директор, проверь свою казну. Если работаешь в другой компании, выбери другое занятие.'],
 flight:['Космодром','Соверши первую посадку','Выбери маршрут к доку. Встань в кольцо, снова открой космодром и нажми «Лететь» у другой планеты. Управляй кораблём пальцем или WASD до посадки. Обратно лети в Неоново через космодром. Перелёт бесплатный.'],
 flat:['Квартира','Обустрой комнату','Выбери вещь и коснись другой свободной клетки. Или открой «Отделка» и смени стиль. Изменения сохраняются в твоей квартире.'],
 plan:['Производство','Составь программу линии','Добавь рецепт в очередь и нажми «Сохранить». Изменится действующий план производства. Для начала подходит энергия. Проверь, хватает ли сырья.'],
 freight:['Логистика','Доставь груз','Выбери заказ, проложи маршрут к отправителю и забери груз. Следуй к получателю. Если он на другой планете, сначала лети через док. Сдай груз до срока.'],
 exam:['Университет','Сдай экзамен','Реши правильно не менее 80% вопросов по своей теме. Если тема ещё не назначена, попробуй подземелье.'],
 vault:['Подземелье','Пройди пять шлюзов','Введи ответ для каждого шлюза. После ошибки посмотри подсказку и попробуй снова. За первое прохождение за день дают очко исследований.'],
 science:['Лаборатория','Помоги городу','Получи очко за экзамен или подземелье. Выбери незавершённую разработку и вложи одно очко. Вклад общий для всего города.'],
 career:['Академия','Смени профессию','Найди профессию с доступным порогом и выбери её. Для новых специальностей решай назначенные задачи. Смена профессии меняет твой действующий бонус.'],
 shares:['Акции','Размести лимитную заявку','Выбери компанию на бирже. Укажи одну акцию и предельную цену. Проверь сумму перед подтверждением покупки. Это настоящая игровая заявка. Пепел спишется или будет зарезервирован, пока заявка ждёт продавца.'],
 mining:['Астероиды','Добудь ресурсы','Из дока выбери «Выйти в космос». Найди астероид, подлети к нему и активируй бур. Нужна одна единица энергии и доступная жила. Зачёт после добычи.'],
 fleet:['Флот','Заложи корабль','Директору компании доступна верфь. Сравни вместимость и стоимость судов. Проверь запас материалов и казну, затем закажи строительство. Будут потрачены ресурсы компании.'],
 project:['Корпорация','Запусти мегапроект','Открой REBORN и перейди к проектам. Проверь требования к исследованиям и казне. Согласуй расходы с командой. Задание засчитывается после успешного запуска проекта компании.'],
 race:['Город','Заверши забег','Иди к старту по линии на радаре. Активируй забег и проходи контрольные точки по порядку до финиша.']
}
const $=s=>document.querySelector(s)
export function practice52(key,api){
 key+='practice52'
 let done={},active='',edited=false,hits=0,last='',refresh=0
 try{
  const saved=JSON.parse(localStorage.getItem(key))
  if(saved&&saved.done)done=saved.done
  if(Object.hasOwn(courses,saved?.active))active=saved.active
 }catch{}
 const save=()=>{try{localStorage.setItem(key,JSON.stringify({done,active}))}catch{}}
 const modal=document.createElement('dialog'),tip=document.createElement('div')
 modal.id='practice52';tip.id='coach52';tip.hidden=true
 document.body.append(modal,tip)
 function stop(){active='';save();tip.hidden=true;last='';document.querySelectorAll('.coachNote52').forEach(x=>x.remove())}
 function success(id){
  if(active!==id)return false
  done[id]=true
  const msg='✓ '+courses[id][0]+' · практика пройдена'
  stop()
  const host=document.querySelector('dialog[open] .exBody,dialog[open] #orbContent,#study50[open] .body50')
  if(host){note(host,msg);host.scrollTop=0}
  else if(id==='robot')note($('#rooms'),msg)
  else if(id!=='battle')api.notify(msg)
  return true
 }
 function note(el,text){
  if(!el)return
  let n=el.querySelector('.coachNote52')
  if(!n){n=document.createElement('div');n.className='coachNote52';el.prepend(n)}
  n.textContent=text
  return n
 }
 function show(){
  api.release()
  const total=Object.keys(courses).filter(k=>done[k]).length
  modal.innerHTML='<div class="top52">ПРАКТИКА　 /　'+total+' из '+Object.keys(courses).length+'<button data-id="close">Закрыть ×</button></div>'+
   '<h2>Выбери задание</h2><p>Ты играешь в настоящем городе. Покупки и изменения сохраняются. Можно сменить урок без потери игровых результатов.</p>'+
   (active?'<button data-id="stop">Отложить текущий урок</button>':'')+
   '<div class="list52">'+Object.entries(courses).map(([id,[place,title]])=>'<button data-id="'+id+'"><small>'+(done[id]?'✓ Пройдено':active===id?'● В процессе':place)+'</small>'+title+'</button>').join('')+'</div>'
  if(!modal.open)modal.showModal()
  modal.scrollTop=0
 }
 function showIntro(id){
  const [place,title,desc]=courses[id]
  modal.innerHTML='<div class="top52">'+place+'<button data-id="back">Все уроки</button></div><h2>'+title+'</h2><p>'+desc+'</p><button class="begin52" data-begin="'+id+'">Перейти к практике →</button>'
  modal.scrollTop=0
 }
 modal.onkeydown=e=>e.stopPropagation()
 modal.onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  const {id,begin}=b.dataset
  if(id==='close')return modal.close()
  if(id==='stop'){stop();show();return}
  if(id==='back')return show()
  if(id)return showIntro(id)
  if(begin){
   stop();active=begin;save();hits=0;edited=false;modal.close();api.pause();api.start(active)
  }
 }
 function frame(where,playing,quiz,ended,health,threat,life){

  if(!active)return
  const now=performance.now()
  if(now<refresh)return
  refresh=now+180
  if(document.querySelector('dialog[open]')||quiz){tip.hidden=true;return}
  let text=''
  if(where==='arena'&&active==='battle'&&!ended)
   text=playing?(threat?'Атака! Смещайся вбок, выйди из зоны удара.':!hits?'Наведи прицел на босса и удерживай огонь':life<40?'Мало здоровья! Держи дистанцию и стреляй на ходу.':health<.34?'Последняя фаза. Не стой на месте, целься в глаза.':hits<5?'Попадание! Веди прицел за боссом.':'Попадания '+hits+' · Целься в голову, чтобы усилить урон.'):'Нажми «Начать бой». Цель — победа.'
  if(where==='city'&&!$('#orbitOpen').hidden){
   text=active==='flight'?'До дока у университета · следуй к маяку. У кольца открой космодром.':active==='race'?'Следуй к старту на радаре':courses[active][1]
  }
  tip.hidden=!text
  if(text&&last!==text){
   last=text;tip.textContent=text
   if(where==='city'){
    const b=document.createElement('button');b.textContent=active==='flight'?'Космодром':'Продолжить'
    b.onclick=()=>api.start(active);tip.append(b)
    const close=document.createElement('button');close.textContent='×';close.onclick=stop;tip.append(close)
   }
  }
 }
 function civic(tab,d,el){
  if(!d)return
  if(active==='firm'&&tab===5){
   const f=d.civic.company
   if(!f)note(el,'Придумай название. Создание переведёт 100 ₭ в капитал и отменит приглашения. Баланс '+d.me.cash+' ₭.')
   else if(String(f.owner)===String(d.me.code)){
    const row=note(el,'У тебя уже есть компания. Сколько ₭ сейчас в её казне? ')
    const input=document.createElement('input'),b=document.createElement('button')
    input.type='number';input.placeholder='Баланс компании';b.textContent='Проверить'
    b.onclick=()=>{if(input.value!==''&&+input.value===f.cash)success('firm');else b.textContent='Сверь с казной'}
    row.append(input,b)
   }else note(el,'Ты уже в команде. Две компании одновременно недоступны. Выбери другой урок, сохранив работу.')
  }
  if(active==='bank'&&tab===7)note(el,'Укажи сумму в личном счёте и нажми «Отложить». Средства останутся в сбережениях.')
  if(active==='land'&&tab===6)note(el,'Участок → выбор здания → строительство. Проверь расходы казны до подтверждения.')
  if(active==='flat'&&tab===8)note(el,'Перемести предмет на свободную клетку или смени отделку.')
  if(active==='plan'&&tab===1)note(el,'Добавь рецепт, затем сохрани изменённую очередь. Она станет рабочим планом.')
 }
 function orbit(tab,el,docked){
  const section={career:10,shares:6,mining:1,fleet:8,project:11}[active]
  if(tab===section)note(el,courses[active][2])
  if(active==='flight'&&tab===1)note(el,docked?'Выбери «Лететь» у другой планеты. Пройди перелёт до посадки без пропуска.':'Нажми «Маршрут к доку». У кольца открой «Космодром» ещё раз.')
  if(active==='python'&&tab===5)note(el,'Напиши цикл for i in range(2): и на следующей строке с отступом вызови produce(i). Нажми «Проверить». Цель — очередь 0 → 1.')
  if(active==='observe'&&tab===3)note(el,courses.observe[2])
  if(active==='freight'&&tab===0)note(el,courses.freight[2])
 }
 function lab(){
  if(active!=='robot')return
  edited=false
  const code=$('#code')
  note($('#rooms'),'Исправь код. step(n) — пройти n клеток. Проверь «Шагом», затем нажми «Пуск».')
  code.addEventListener('input',()=>{edited=true})
 }
 function posted(op,verb,changed){
  const lesson={'career.choose':'career','shares.bid':'shares','frontier.mine':'mining','armada.build':'fleet','relay.build':'project'}[op+'.'+verb]
  if(lesson&&active===lesson&&changed)return success(lesson)
 }
 function python(v,program){
  if(active!=='python')return
  if(v.plan.join(',')==='0,1'&&/^\s*for\s+\w+\s+in\s+range\s*\(/m.test(program))success('python')
  else note($('#orbContent'),'Пока не получилось. Нужен цикл с результатом 0 → 1. Получено: '+(v.plan.join(' → ')||'пусто'))
 }
 function study(dlg,page,d){
  if(!['exam','vault','science'].includes(active))return
  if(d?.summary?.passed&&((page===1&&active==='exam')||(page===3&&active==='vault')))return success(active)
  if(active==='science'&&d?.feedback==='Вклад принят')return success(active)
  note(dlg.querySelector('.body50'),courses[active][2])
 }
 return {show,frame,civic,orbit,lab,study,success,stop,python,posted,
  current:()=>active,hit:()=>{hits++},reset:()=>{hits=0},
  solved:()=>{if(edited)success('robot');else if(active==='robot')note($('#rooms'),'Финиш! Чтобы пройти урок, измени программу сам и запусти её снова.')}}
}
