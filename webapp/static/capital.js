const $=id=>document.getElementById(id);
const safe=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const money=n=>n.toLocaleString('ru-RU')+' ₭';
const sign=n=>(n>0?'+':'')+money(n);
const stat=(a,b)=>'<div><small>'+a+'</small><strong>'+b+'</strong></div>';
const btn=(a,b,cls='')=>'<button class="'+cls+'" data-fin="'+a+'">'+b+'</button>';
const input=(id,v,max=10000)=>'<input type="number" inputmode="numeric" id="'+id+'" min="1" max="'+max+'" value="'+v+'">';
const num=id=>Number($(id).value);
const row=x=>'<div class="row">'+x+'</div>';
const card=x=>'<div class="tile">'+x+'</div>';
const grid=x=>'<div class="grid">'+x+'</div>';
const fmt=(t,d)=>new Date(t*d.period*1000).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
const colors=['#8afadc','#cfbcff','#ffc579','#8fcaff','#ff93ac'];
function plot(l){
 const path=l.trades.map(a=>a[1]).reverse();path.unshift(l.price);
 const min=Math.min(...path),max=Math.max(...path),col=l.last>=l.price?'#80ffdb':'#ff829c';
 if(path.length===1)return '<div class="zero33">Цена размещения · '+money(l.price)+'<br>График появится после первой сделки</div>';
 const pts=path.map((v,i)=>[i*500/(path.length-1),max===min?61:107-90*(v-min)/(max-min)]);
 const curve=pts.map(([x,y])=>x+','+y).join(' ');
 return '<svg class="curve33" viewBox="0 0 500 125" role="img" aria-label="Последние сделки"><defs><linearGradient id="tint33" x1="0" x2="0" y1="0" y2="1"><stop stop-color="'+col+'" stop-opacity=".35"/><stop offset="1" stop-color="'+col+'" stop-opacity="0"/></linearGradient></defs><path d="M0 17H500M0 62H500M0 107H500" stroke="#688db63b" stroke-dasharray="4 6"/><polygon points="0,125 '+curve+' 500,125" fill="url(#tint33)"/><polyline fill="none" stroke="'+col+'" stroke-width="3" points="'+curve+'"/></svg>'+row('<small>Мин. '+money(min)+'</small><small>Макс. '+money(max)+'</small>')
}
export function capital(){
 let picked='',page='market',decision=null;
 function view(d){
  const p=d.me,f=d.civic.company,all=d.listings,owner=f?.owner===p.code;
  const h=code=>p.shares?.[code]||{qty:0,cost:0,income:0,realized:0};
  const l=all.find(a=>a.code===picked)||all[0];
  const sum=fn=>all.reduce((total,x)=>total+fn(x,h(x.code)),0);
  const held=sum((x,a)=>x.last*a.qty),gain=held-sum((x,a)=>a.cost);
  const reserve=sum(x=>x.orders.reduce((v,o)=>v+(o.mine&&o.side==='bid'?o.price*o.qty:0),0));
  const controls=[['market','Торги'],['assets','Портфель'],['orders','Заявки'],['firm','Эмитент']];
  let html='<div class="fin33"><div class="stats33">'+stat('Свободно',money(p.cash))+stat('В акциях',money(held))+stat('Резерв',money(reserve))+stat('Дивиденды',money(sum((x,a)=>a.income)))+'</div>'+
    '<div class="sub33">'+controls.map(([k,t])=>btn('page:'+k,t,page===k?'hot':'')).join('')+'</div>';
  if(page==='assets'){
   html+=card(row('<b>Оценка · '+money(p.cash+held+reserve)+'</b><span>Изменение позиций '+sign(gain)+'</span>')+'<p>По последней сделке или цене размещения. Покупателя по этой цене может не быть. Начальная доля основателя учитывается с нулевой себестоимостью.</p>');
   html+=grid(all.filter(x=>p.shares?.[x.code]).map(x=>{
    const a=h(x.code);
    return card(row('<b>'+safe(x.name)+'</b>'+btn('pick:'+x.code,'Торговать'))+'<p>'+a.qty+' акц. · '+(100*a.qty/(100-x.left)).toFixed(1)+'% в обращении</p>'+
     '<p>Затраты '+money(a.cost)+' · оценка '+money(a.qty*x.last)+'</p>Результат продаж '+sign(a.realized)+' · дивиденды '+money(a.income))
   }).join('')||'<p>Купи первую акцию на вкладке «Торги».</p>')
  }else if(page==='orders'){
   html+=grid(all.flatMap(x=>x.orders.filter(o=>o.mine).map(o=>card('<b>'+safe(x.name)+'</b><p>'+(o.side==='bid'?'Купить':'Продать')+' '+o.qty+' × '+money(o.price)+' · до '+fmt(o.expiry,d)+'</p>'+btn('cancel:'+x.code+':'+o.id,'Снять заявку')))).join('')||'<p>Активных заявок нет. Неисполненный остаток снимается через сутки.</p>')
  }else if(page==='firm'){
   const own=all.find(x=>x.code===p.code);
   if(!owner)html+=card('<b>Размещение для основателей</b><p>Создай компанию и открой предприятие в городском терминале. Инвестировать можно уже сейчас.</p>');
   else if(!own)html+=card('<b>Первичное размещение · '+safe(f.name)+'</b><p>Нужно работающее предприятие без кредита. Из 100 акций ты оставляешь себе минимум 51. Покупатели платят в казну. Цена и объём первичного выпуска фиксируются навсегда. Публичную компанию закрыть нельзя. Все дивиденды делятся по долям.</p>'+row('<label>В продажу '+input('qty33',30,49)+'</label><label>Цена '+input('price33',5)+'</label>'+btn('ipo','Разместить','hot')));
   else html+=grid(card('<b>'+safe(f.name)+' · '+money(f.cash)+'</b><p>Размещено '+(own.initial-own.left)+' из '+own.initial+' · привлечено '+money((own.initial-own.left)*own.price)+'</p>Разовая выплата всем акционерам'+row(input('pay33',10,1000000)+btn('pay','Распределить','hot')))+
    card('<b>Автодивиденды · '+own.rate+'%</b><p>Раз в час из выручки обычных смен предприятий. При кредите выплаты пропускаются. Смена ставки начинает новый час.</p>'+row([0,10,25,50].map(n=>btn('policy:'+n,n+'%',n===own.rate?'hot':'')).join(''))+'<p>Начисляется от '+money(own.revenue)+' · расчёт '+fmt(own.next,d)+'</p>'))
  }else if(l){
   picked=l.code;
   const a=h(l.code),asks=l.orders.filter(o=>o.side==='ask'),bids=l.orders.filter(o=>o.side==='bid');
   if(l.left)asks.push({price:l.price,qty:l.left,ipo:true});
   const list=(items,s)=>items.sort((a,b)=>s*(a.price-b.price)).slice(0,8).map(o=>row('<span>'+money(o.price)+(o.ipo?' · IPO':o.mine?' · моя':'')+'</span><span>× '+o.qty+'</span>')).join('')||'<p>Нет заявок</p>';
   html+='<div class="sub33">'+all.map(x=>btn('pick:'+x.code,safe(x.name)+' · '+x.last,x===l?'hot':'')).join('')+'</div>';
   html+=grid(card(row('<b>'+safe(l.name)+'</b><span class="tag">'+money(l.last)+'</span>')+plot(l)+
    '<p>Оборот '+l.volume+' акц. · акционеров '+l.holders+' · в обращении '+(100-l.left)+'</p>Казна '+money(l.cash)+' · долг '+money(l.debt)+' · работают '+l.sites+'<p>Выплачено '+money(l.paid)+' · ставка '+l.rate+'%</p>')+
    card('<b>Лимитная заявка</b><p>В портфеле '+a.qty+' шт. · свободно '+money(p.cash)+'</p>'+row('<label>Штук '+input('qty33',1,100)+'</label><label>Цена '+input('price33',l.last)+'</label>')+'<p id="total33">Лимит '+money(l.last)+'</p>'+row(btn('bid','Купить','hot')+btn('ask','Продать','sell33'))+'<p>Сначала лучшая цена, затем более ранняя заявка. Остаток ждёт 24 часа.</p>'));
   html+=grid(card('<b>Покупают</b>'+list(bids,-1))+card('<b>Продают</b>'+list(asks,1)));
   html+=card('<b>Лента сделок</b>'+l.trades.slice(0,10).map(([t,price,n,ipo])=>row('<span>'+fmt(t,d)+'</span><span>'+(ipo?'IPO · ':'')+n+' × '+money(price)+'</span>')).join(''))
  }else html+=card('<b>Биржа открыта</b><p>Пока нет публичных компаний. Для первого размещения перейди в «Эмитент».</p>');
  return html+'</div>'
 }
 function bind(d,render,send){
  const el=document.querySelector('.fin33'),status=$('orbStatus');
  decision=null;
  el.oninput=()=>{decision=null;status.textContent='';if($('total33'))$('total33').textContent='Лимит '+money(num('qty33')*num('price33'))};
  el.onclick=e=>{
   const cmd=e.target.closest('[data-fin]')?.dataset.fin;
   if(!cmd)return;
   const [verb,k,id]=cmd.split(':');
   status.textContent='';
   if(verb==='page'||verb==='pick'){
    if(verb==='pick'){picked=k;page='market'}else page=k;
    render();return
   }
   const v={target:Number(picked)},p=d.me;
   let prompt='';
   if(verb==='cancel'){send('shares',verb,{target:+k,order:+id});return}
   if(['ipo','pay','policy'].includes(verb))v.target=+p.code;
   if(['bid','ask','ipo'].includes(verb)){
    v.qty=num('qty33');v.price=num('price33');
    if(!['qty33','price33'].every(i=>$(i).value&&$(i).reportValidity()))return;
    prompt=({bid:'Купить',ask:'Продать',ipo:'Безвозвратно разместить'})[verb]+' '+v.qty+' × '+money(v.price)+'?'
   }
   if(verb==='pay'){
    v.amount=num('pay33');if(!v.amount||!$('pay33').reportValidity())return;
    prompt='Из казны всем акционерам '+money(v.amount)+'?'
   }
   if(verb==='policy'){v.reserve=+k;prompt='Ставка '+k+'% выручки?'}
   decision={verb,v};
   status.textContent=prompt+' ';
   const b=document.createElement('button');b.textContent='Подтвердить';b.id='confirm33';
   b.onclick=()=>{if(decision){const item=decision;decision=null;send('shares',item.verb,item.v)}};
   status.append(b)
  }
 }
 return {view,bind}
}
