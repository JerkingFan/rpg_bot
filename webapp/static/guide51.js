// Local, per-pupil walkthrough. No synthetic submissions, payments or rewards.
const steps=[
 ['Пройдись по площади','Потяни джойстик слева или нажми WASD. Пройди три метра.'],
 ['Осмотрись','Проведи пальцем справа или зажми мышь и потяни в сторону.'],
 ['Найди дорогу','Открой карту кнопкой или клавишей M. Выбери место из списка. Esc освобождает мышь.','#mapKey'],
 ['Зайди в университет','Маршрут виден на радаре. Пока оставим его на потом. Нажми «Университет» справа.','#university50'],
 ['Познакомься с Мирой','Подойди к стойке «Аудитория» и нажми E или сразу открой «Кафедры».','#clubList'],
 ['Реши задачу','Выбери «Аудитория» и начни занятие. Если темы пока нет, попробуй «Подземелье».','#clubList'],
 ['Загляни в лабораторию','Открой «Кафедры» → «Лаборатория». Узнай, как помочь городу.','#clubList'],
 ['Вернись на площадь','Нажми «В город». Теперь выберем, куда отправиться дальше.','#clubBack']
]
const book=[
 ['Управление и карта','Слева двигай джойстик, справа веди пальцем для обзора. На компьютере используй WASD и перетаскивание мышью. Стрелка вверх или пробел — прыжок. У входа нажми появившуюся кнопку или E. На карте выбери пункт назначения и следуй по линии на радаре.'],
 ['Домашка и тренировка','«Задания» вверху открывают домашнюю работу REBORN. Там ответ идёт в зачёт. В университете можно ошибаться и повторять без изменения оценки за домашку. Наставник собирает ошибки из проверенных работ. Если тема ещё не назначена, в подземелье всегда есть пять задач с новыми числами.','uni'],
 ['Экзамен и лаборатория','В экзамене до пяти задач по назначенной теме. Нужно минимум 80% верных ответов. Экзамен и подземелье дают по одному очку за первое успешное прохождение в день. Вложи очко в общий проект. Когда шкала заполнится, весь город получит бонус к производству или доставкам.','uni'],
 ['Арена и отряд','Выбери арену на карте. У входа открой бой. На компьютере целься мышью и стреляй левой кнопкой. На телефоне используй правую часть экрана и огонь. Выходи из отмеченных зон удара. Когда появится вопрос, введи ответ без таймера. Для совместного боя используй «Отряд». У каждого своя тема.','0'],
 ['Деньги, магазин и компании','В «₭ Город» проверь баланс пепла REBORN. Это общий кошелёк. Ромб рядом с картой показывает отдельные городские кристаллы. Перед покупкой проверь значок цены. В городском меню можно вступить в компанию, работать с заказами и управлять недвижимостью. Начни с просмотра цен и ресурсов.','market'],
 ['Завод и роботы','На заводе выбери первую задачу. Прочитай цель, запусти программу и посмотри, где остановился робот. Исправь одну команду и повтори запуск. В производстве проверяй наличие сырья, а перед доставкой — точку разгрузки.','2'],
 ['Космос и профессии','Открой «REBORN · Орбита». В технологиях проверь, какие темы открывают профессии и лицензии. Сначала посмотри требования, затем решай задания в REBORN. Перед полётом проверь корабль и груз.','orbit'],
 ['Лига и класс','Рейтинг в университете складывается из личных процентов учеников. Трудные задачи весят больше. Преподаватель назначает группы и задаёт сезон. Если класса ещё нет в таблице, проверь, есть ли задания за текущий период.','uni'],
 ['Отдых в городе','В «Шансе» сравни вероятность выигрыша и средний результат многих попыток. Одна удачная игра ничего не доказывает. На карте также есть забег, колесо обозрения и музыкальная площадка.','6']
]
const $=s=>document.querySelector(s)
const button=(id,label)=>'<button type="button" data-tour="'+id+'">'+label+'</button>'
export function guide51(api){
 const {profileKey,release,route,enterUniversity}=api
 const key=profileKey+'city.welcome.51'
 let state={step:0,status:'new'}
 try{
  const x=JSON.parse(localStorage.getItem(key))
  if(steps[x.step]&&['active','paused','done'].includes(x.status))state=x
 }catch{}
 const save=()=>{try{localStorage.setItem(key,JSON.stringify(state))}catch{}}
 const modal=document.createElement('dialog'),card=document.createElement('div')
 modal.id='manual51';card.id='tour51';card.hidden=true
 document.body.append(modal,card)
 $('#university50').insertAdjacentHTML('afterend','<button id="help51">?　Обучение</button>')
 const help=$('#help51')
 let last='',marked,origin=null,shown=false,context='',page='',distance=0
 function clear(){marked?.classList.remove('mark51');marked=null;last='';card.hidden=true}
 function show(which){
  clear();release();page=which
  const welcome=which==='welcome',done=which==='done'
  const title=welcome?'Добро пожаловать в Неоново':done?'Первый маршрут пройден':'Путеводитель по городу'
  modal.innerHTML='<div class="eyebrow51">НЕОНОВО　 /　 ПЕРВЫЕ ШАГИ</div><h2>'+title+'</h2>'+
   (welcome?'<p>Это город твоего класса. Здесь можно сражаться с боссами, программировать роботов и строить компании. Задачи из REBORN помогают открывать технологии.</p><div class="path51">01　Осмотрись и проложи маршрут<br>02　Встреться с преподавателем<br>03　Реши задачу и загляни в лабораторию</div><p>Пойдём вместе? Без таймера, оценок и покупок.</p>'+button('start','Начать обучение')+button('pause','Сам разберусь'):
    done?'<p>Теперь ты знаешь, где потренироваться. Для зачёта домашней работы открой «Задания» вверху. А сейчас выбери следующую цель на карте.</p>'+button('practice','Практика →')+button('book','Справочник')+button('close','Закрыть'):
    '<p>Здесь можно повторить маршрут или выбрать интересующую тему.</p>'+
    (state.status!=='done'?button('start','Продолжить · '+(state.step+1)+' / 8'):'')+button('practice','Практика →')+button('restart','С начала')+
    (state.status==='active'?button('pause','Отложить')+button('skip','Пропустить шаг'):'')+button('close','Закрыть')+
    book.map(([name,desc,act])=>'<details><summary>'+name+'</summary><p>'+desc+'</p>'+(act&&context==='city'?button(act,/^\d$/.test(act)?'Проложить маршрут':'Открыть'):'')+'</details>').join(''))
  if(!modal.open)modal.showModal()
  modal.scrollTop=0
 }
 const pause=()=>{state.status='paused';save();clear()}
 modal.oncancel=()=>{if(page==='welcome')pause()}
 modal.onclose=()=>{release();origin=null}
 modal.onkeydown=e=>e.stopPropagation()
 help.onclick=()=>show('book')
 function advance(n){
  if(state.status!=='active'||state.step!==n)return
  clear();origin=null;distance=0
  if(n===steps.length-1){state.status='done';save();show('done');return}
  state.step++;save()
 }
 modal.onclick=e=>{
  const id=e.target.dataset.tour
  if(!id)return
  if(id==='book')return show('book')
  modal.close()
  if(id==='practice')return api.practice();if(id==='pause')pause()
  if(id==='skip'&&state.step===7){state.status='done';save();clear();return}
  if(id==='skip')advance(state.step)
  if(id==='start'||id==='restart'){api.stopPractice();
   if(id==='restart'){state.step=0;distance=0}
   state.status='active';save();origin=null
  }
  if(id==='uni')enterUniversity()
  if(id==='market')$('#marketBtn').click()
  if(id==='orbit')$('#orbitOpen').click()
  if(/^\d$/.test(id))route(+id)
 }
 card.onclick=e=>{
  const id=e.target.dataset.tour
  if(id==='book')show('book')
  if(id==='pause')pause()
  if(id==='skip')advance(state.step)
 }
 function study(dlg,page,d){
  if(state.status!=='active')return
  advance(4)
  if(d?.correct)advance(5)
  if(page===5&&d?.labs)advance(6)
  if(state.step<5)return
  const msg=state.step===5?(d?.run&&d.run.mode===['lesson','exam','retry','vault'][page]?
   'Введи ответ. Для этого шага нужен один верный ответ.':
   'Начни занятие в «Аудитории». Если нет задач, выбери «Подземелье» и реши первый пример.'):
   state.step===6?'Получилось! Открой вкладку «Лаборатория». Тратить очки не нужно.':
   'Экзамен и подземелье дают очки исследований. Вклад каждого помогает всему городу. Закрой окно и вернись в город.'
  const line=document.createElement('div')
  line.className='tip51';line.textContent=(state.step+1)+'/8　'+msg
  dlg.querySelector('.tabs50').after(line)
  dlg.querySelector(state.step===6?'[data-page50="5"]':state.step===7?'#close50':'#solve50 button,[data-act50="lesson"],[data-act50="vault"]')?.classList.add('mark51')
 }
 function frame(where,p,az,tilt){
  context=where
  if(state.status!=='active'&&state.status!=='new')return
  if(!where||modal.open||document.querySelector('dialog[open]')){
   if(!card.hidden)clear()
   origin=null;return
  }
  if(!shown&&where==='city'){
   shown=true
   if(state.status==='new')return show('welcome')
  }
  if(state.status!=='active')return
  const uni=where==='uni'
  if(uni)advance(3)
  if(!uni&&state.step===7)return advance(7)
  const n=state.step
  if(!uni&&n<2){
   if(origin){
    const delta=Math.hypot(p.x-origin.x,p.z-origin.z)
    if(!n&&delta<1.6)distance+=delta
    if(!n&&distance>=3)return advance(0)
    if(n===1&&Math.hypot(az-origin.az,tilt-origin.tilt)>.14)return advance(1)
   }
   if(!origin||!n)origin={x:p.x,z:p.z,az,tilt}
  }else origin=null
  const label=where+n
  if(last===label)return
  clear();last=label
  const [title,text,target]=uni&&n<3?['Вернись в город','Сначала потренируемся на улице. Нажми «В город».','#clubBack']:
   !uni&&n>3?['Продолжи в университете','Нажми «Университет», затем «Кафедры».','#university50']:steps[n]
  card.innerHTML='<div class="count51">ШАГ '+(n+1)+' / 8　'+button('book','Справка')+button('pause','Скрыть')+'</div><strong>'+title+'</strong><div>'+text+'</div><progress max="8" value="'+(n+1)+'"></progress>'
  card.hidden=false
  if(target){marked=$(target);marked?.classList.add('mark51')}
 }
 return {frame,study,pause,mapped:()=>advance(2)}
}
