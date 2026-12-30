const titles=['Автоматы','Покер','21','Колесо','Рулетка','Кости','Баккара','Плинко'];
const glyph=['★','♠','21','◈','◎','⚄','♦','⠿'];
const hints=['Три барабана','Обмен одной карты','Игрок и дилер','Сектора удачи','37 секторов','36 исходов','Две руки','8 развилок'];
const reds=[1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36];
const wheel=[0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,5,24,16,33,1,20,14,31,9,22,18,29,7,28,12,35,3,26];
const random=n=>Math.floor(Math.random()*n);
const pct=x=>(100*x).toFixed(2)+'%';
const card=()=>random(13)+1,point=c=>c>=10?0:c;
const third=(b,p)=>p===null?b<=5:b<3||b===3&&p!==8||b===4&&p>=2&&p<=7||b===5&&p>=4&&p<=7||b===6&&p>=6&&p<=7;
const outcome=(p,b)=>p>b?0:b>p?1:2;
let cached;
export function baccarat(){
 if(cached)return cached;
 // Independent ranks with replacement. Compress the first two draws by total.
 const total=Array(10).fill(0),win=[0,0,0];
 for(let i=1;i<=13;i++)for(let j=1;j<=13;j++)total[(point(i)+point(j))%10]++;
 total.forEach((a,p)=>total.forEach((b,q)=>{
  for(let i=1;i<=13;i++)for(let j=1;j<=13;j++){
   const natural=Math.max(p,q)>=8;
   const extra=!natural&&p<=5?point(i):null;
   const banker=!natural&&third(q,extra)?point(j):0;
   win[outcome((p+(extra||0))%10,(q+banker)%10)]+=a*b
  }
 }));
 return cached=win.map(x=>x/13**6)
}
const comb=[1,8,28,56,70,56,28,8,1];
export function choices(n){
 if(n===4)return [['Красное',18/37,2],['Чёрное',18/37,2],['1–12',12/37,3],['Ноль',1/37,36]];
 if(n===5)return [['Сумма 7',6/36,5],['Дубль',6/36,6],['Сумма ≥ 10',6/36,4],['Сумма 2',1/36,30]];
 if(n===6){const [p,b,t]=baccarat();return [['Игрок',p,2,t],['Банк',b,1.95,t],['Ничья',t,9]]}
 return [['Центр',70/256,3],['Соседи',112/256,2],['Края',2/256,120]]
}
export function chanceRoom(rooms,open,exit){
 let rounds=0,bank=20,history=[],session=0;
 const find=id=>rooms.querySelector('#'+id);
 function mount(title,content){
  rooms.innerHTML='<div id="labGame" class="club34"><div class="labTop"><button id="hall34">♠ В зал</button><span>'+title+'</span><span style="margin-left:auto">◉ '+bank.toFixed(2)+'　'+rounds+'/20</span><button id="exit34">В город ↗</button></div><div class="floor34">'+content+'</div></div>';
  find('hall34').onclick=()=>exit(true);find('exit34').onclick=()=>exit(false)
 }
 function hall(){
  session++;
  mount('Клуб вероятностей','<div class="marquee34"><div>МАТЕМАТИКА　/　08 СТОЛОВ</div><strong>ШАНС</strong><p>Учебная сессия · 20 решений за новыми столами. Фишки без денежной ценности, покупки и обмена.</p></div><div class="tables34">'+titles.map((t,i)=>'<button data-table="'+i+'" style="--h:'+[330,260,165,44,352,26,210,177][i]+'"><i>'+glyph[i]+'</i>'+t+'<small>'+hints[i]+'</small></button>').join('')+'</div>');
  rooms.querySelectorAll('[data-table]').forEach(b=>b.onclick=()=>{const n=+b.dataset.table;n<4?open(n):table(n)})
 }
 function table(n){
  const token=++session,opts=choices(n);
  const scene=n===4?'<div id="wheel34" style="background:conic-gradient('+wheel.map((v,i)=>(!v?'#16a475':reds.includes(v)?'#de3258':'#16172a')+' '+i*360/37+'deg '+(i+1)*360/37+'deg').join(',')+')">'+wheel.map((v,i)=>'<span style="transform:rotate('+((i+.5)*360/37)+'deg)">'+v+'</span>').join('')+'</div>':n===7?'<div id="pins34">'+Array.from({length:8},(_,i)=>'<div>'+'● '.repeat(i+1)+'</div>').join('')+'<i id="ball34"></i></div>':'<div id="face34">'+(n===5?'⚄ ⚂':'♠　♦')+'</div>';
  const rules={4:'Один зелёный ноль. Все 37 секторов равновероятны. Цвета не включают ноль.',5:'Два независимых кубика. Дубль — одинаковые значения. Учитываем порядок кубиков.',6:'Карты возвращаются. Туз даёт 1, десятки и картинки — 0. Считаем последнюю цифру суммы. При ничьей ставки на руки возвращаются.',7:'Восемь независимых шагов влево или вправо. Центр — 4 шага вправо, соседи — 3 или 5, края — 0 или 8.'};
  mount(titles[n],'<div class="board34"><div class="play34">'+scene+'<div id="result34">Один ход · 1 фишка</div><div class="moves">'+(rounds<20?opts.map(([x,p,r],i)=>'<button data-bet="'+i+'">'+x+' ×'+r+'</button>').join(''):'<button id="reset34">Новая учебная сессия</button>')+'</div></div><div class="math34"><strong>Как выбрать?</strong><p>'+rules[n]+'</p><p>Множитель включает ставку. Сравни средний возврат за один ход.</p><div id="coach34" aria-live="polite"></div><p>'+history.slice(0,5).join('　')+'</p></div></div>');
  if(rounds>=20){
   find('result34').textContent='Итог сессии · '+(bank-20).toFixed(2)+' фишек';
   find('reset34').onclick=()=>{bank=20;rounds=0;history=[];table(n)};return
  }
  rooms.querySelectorAll('[data-bet]').forEach(b=>b.onclick=()=>{
   rooms.querySelectorAll('[data-bet]').forEach(x=>x.disabled=true);
   const k=+b.dataset.bet;
   let text,win,push=false,why;
   if(n===4){
    const j=random(37),v=wheel[j];
    find('wheel34').style.transform='rotate('+(1080-(j+.5)*360/37)+'deg)';
    win=[reds.includes(v),v!==0&&!reds.includes(v),v>=1&&v<=12,v===0][k];
    text='Сектор '+v;why='18 × 2 = 12 × 3 = 1 × 36. Все варианты в среднем возвращают 36/37 ставки. Ноль создаёт преимущество заведения.'
   }else if(n===5){
    const x=random(6)+1,y=random(6)+1;
    win=[x+y===7,x===y,x+y>=10,x+y===2][k];
    find('face34').textContent=String.fromCodePoint(9855+x)+' '+String.fromCodePoint(9855+y);
    text=x+' + '+y+' = '+(x+y);why='Дублей 6 из 36, столько же пар дают сумму 7. За дубль возврат выше. Сумму 2 даёт только пара (1, 1).'
   }else if(n===6){
    const p=[card(),card()],b=[card(),card()],sum=a=>a.reduce((s,c)=>s+point(c),0)%10;
    if(Math.max(sum(p),sum(b))<8){
     if(sum(p)<=5)p.push(card());
     if(third(sum(b),p.length===3?point(p[2]):null))b.push(card())
    }
    const result=outcome(sum(p),sum(b));
    win=k===result;push=k!==2&&result===2;
    find('face34').innerHTML=[p,b].map((a,i)=>'<div class="bacc34">'+(i?'Банк':'Игрок')+' '+a.map(c=>'<b>'+('Т 2 3 4 5 6 7 8 9 10 В Д К'.split(' ')[c-1])+'</b>').join('')+' = '+sum(a)+'</div>').join('');
    text=opts[result][0];why='Перебираем 13⁶ наборов рангов с учётом правил добора. Банк чаще выигрывает, но удерживает 5% выигрыша. Ничья возвращает ставку на руку.'
   }else{
    let right=0;
    const frames=[{transform:'translate(0,0)'}];
    for(let i=1;i<=8;i++){right+=random(2);frames.push({transform:'translate('+(2*right-i)*10+'px,'+i*20+'px)'})}
    find('ball34').animate(frames,{duration:1200,fill:'forwards'});
    win=[right===4,Math.abs(right-4)===1,Math.abs(right-4)===4][k];text='Вправо '+right+' · путей '+comb[right]+'/256';
    why='Числа путей по лункам: '+comb.join(' · ')+'. Всего 2⁸ = 256. У краёв лишь два пути, даже крупный множитель не гарантирует прибыль.'
   }
   const ev=opts.map(([,p,r,t=0])=>p*r+t-1),delta=push?0:win?opts[k][2]-1:-1;
   bank+=delta;rounds++;history.unshift(titles[n]+' '+(delta>0?'+':'')+delta.toFixed(2));
   setTimeout(()=>{
    if(token!==session||!find('coach34'))return;
    rooms.querySelector('.labTop span:last-of-type').textContent='◉ '+bank.toFixed(2)+'　'+rounds+'/20';
    find('result34').textContent=text+'　'+(delta>0?'+':'')+delta.toFixed(2);
    find('coach34').innerHTML='<strong>'+(ev[k]>=Math.max(...ev)-1e-8?'Лучшее ожидание среди ходов':'Есть ход выгоднее')+'</strong><p>'+why+'</p>'+opts.map(([x,p,r,t=0],i)=>'<div class="rate34">'+(i===k?'▸ ':'')+x+' · '+pct(p)+' × '+r+(t?' + '+pct(t):'')+' − 1 <b>'+ev[i].toFixed(3)+'</b></div>').join('')+'<p>Средний результат и исход одного раунда могут отличаться.</p>';
    rooms.querySelector('.moves').innerHTML='<button id="next34">'+(rounds<20?'Следующий ход':'Итоги')+' →</button>';
    find('next34').onclick=()=>table(n);
    find('coach34').scrollIntoView({block:'nearest'})
   },1250)
  })
 }
 return n=>Number.isInteger(n)?table(n):hall()
}
