import {chanceRoom} from './chance.js?v=52';
import {buildCity} from './districts.js?v=30';

// q — условие. answer — правильное число или массив допустимых ответов.
// Для числовых задач можно указать допуск eps. Время решения не ограничено.
const ZADANIYA=[
{q:"Площадь основания пирамиды 67, высота 6. Чему равен объём?",answer:134},
{q:"Площади оснований усечённой пирамиды равны 4 и 16, высота 3. Найди объём.",answer:28},
{q:"Ребро куба 52. Найди пространственную диагональ.",answer:52*Math.sqrt(3),eps:.005},
{q:"Площадь грани куба 228. Найди полную площадь поверхности.",answer:1368},
{q:"Какой угол в градусах образуют плоскости соседних граней куба с ребром 1337?",answer:90},
{q:"Найди площадь сечения шара радиуса 67 плоскостью, проходящей через его центр.",answer:4489*Math.PI,eps:.005},
{q:"Объём пирамиды 228, площадь основания 12. Найди высоту.",answer:57},
{q:"Через середины трёх рёбер куба при одной вершине провели плоскость. Какой многоугольник получился? Укажи вид по длинам сторон.",answer:["равносторонний треугольник","правильный треугольник","треугольник равносторонний","равносторонний","треугольник правильный"]},
{q:"Найди площадь диагонального сечения куба с ребром 3.",answer:9*Math.sqrt(2),eps:.005},
{q:"Найди площадь боковой поверхности цилиндра радиуса 2 и высоты 52.",answer:208*Math.PI,eps:.005}
];
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';import * as T from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
const $=s=>document.querySelector(s),V=T.Vector3,pi=Math.PI,S=Math.sin,C=Math.cos,R=Math.random,clamp=T.MathUtils.clamp,main=$('main'),canvas=$('#world'),scene=new T.Scene,cam=new T.PerspectiveCamera(54,1,.08,140),renderer=new T.WebGLRenderer({canvas,antialias:true});
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.toneMapping=T.ACESFilmicToneMapping;
scene.background=new T.Color(0x100b28);scene.fog=new T.FogExp2(0x211046,.024);
const composer=new EffectComposer(renderer);composer.addPass(new RenderPass(scene,cam));composer.addPass(new UnrealBloomPass(new T.Vector2(800,600),.48,.38,.84));composer.addPass(new OutputPass);
let fidelity=1;
try{fidelity=clamp(Number(localStorage.getItem('neoQuality')??1),0,2)}catch{}
let pixelBudget=1;function resize(){let w=Math.max(1,main.clientWidth),h=Math.max(1,innerHeight),k=Math.min([.92,1.25,1.7][fidelity],[960,1500,2160][fidelity]/w,Math.sqrt([830000,1620000,3140000][fidelity]/(w*h)));k*=pixelBudget;cam.aspect=w/h;cam.updateProjectionMatrix();renderer.setSize(w*k,h*k,false);canvas.style.width='100%';canvas.style.height='100%';composer.setSize(w*k,h*k)}
onresize=resize;resize();
function add(p,o,x=0,y=0,z=0){p.add(o);o.position.set(x,y,z);return o}
const group=(p,...v)=>add(p,new T.Group,...v),cube=new T.BoxGeometry,ball=new T.SphereGeometry(.5,16,12),tube=new T.CylinderGeometry(.5,.5,1,24),mats=new Map;
function mat(c){if(c.isMaterial)return c;if(!mats.has(c))mats.set(c,new T.MeshStandardMaterial({color:c,roughness:.48,metalness:.14}));return mats.get(c)}
const glow=c=>new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(3)}),pink=glow('#ff187d'),blue=glow('#32ddff'),gold=glow('#ffc528'),black='#171327';
function obj(p,g,c,x,y,z,w=1,h=1,d=1){let o=add(p,new T.Mesh(g,mat(c)),x,y,z);o.scale.set(w,h,d);o.castShadow=!c.isMeshBasicMaterial;o.receiveShadow=true;return o}
const box=(p,...a)=>obj(p,cube,...a),orb=(p,...a)=>obj(p,ball,...a),cyl=(p,...a)=>obj(p,tube,...a);
function ring(p,c,x,y,z,r,w=.035){let o=obj(p,new T.TorusGeometry(r,w,6,64),c,x,y,z);o.rotation.x=pi/2;return o}
function sign(p,str,x,y,z,w,color='#fff'){let a=document.createElement('canvas');a.width=768;a.height=192;let ctx=a.getContext('2d');ctx.font='italic 1000 156px Arial';ctx.textAlign='center';ctx.fillStyle=color;ctx.fillText(str,384,151,755);let tex=new T.CanvasTexture(a);tex.colorSpace=T.SRGBColorSpace;return obj(p,new T.PlaneGeometry(w,w/4),new T.MeshBasicMaterial({map:tex,transparent:true,color:new T.Color(2,2,2),depthWrite:false}),x,y,z)}
scene.add(new T.HemisphereLight(0xffedff,0xa198ff,1.65));
let sun=add(scene,new T.DirectionalLight(0xffedde,2.4),9,22,12);sun.castShadow=true;Object.assign(sun.shadow.camera,{left:-24,right:24,top:24,bottom:-24,far:65});sun.shadow.mapSize.set(1536,1536);
let rim=add(scene,new T.PointLight(0x8c38ff,110,24),0,4,-3),flash=add(scene,new T.PointLight(0xffaa44,0,6));
const profileKey=(window.parent.rebornCity?.scope()||'none')+':';let prefs={};try{prefs=JSON.parse(localStorage.getItem(profileKey+'67studio2'))||{}}catch{}
const nick=$('#nick');nick.value=prefs.nick||'Игрок';
const themes=[
['Нео-Токио','#ff4785','#32e7ff','#170e43','#d14582','#14132d'],
['Храм заката','#ffb54b','#ff473f','#34173c','#ff7951','#351e32'],
['Ледяной разлом','#66fcff','#588aff','#03143c','#349dac','#102437'],
['Орбита','#c783ff','#7cffe1','#080721','#5928ab','#18152b']];
const names=['Макан','Джиган','Серафим • Ноль','Кракен • Бездна'];
let defs=[
[['fit','Комплект','Стритрейсер|Тактик|Баскетбол|Киберпанк'],['hat','Головной убор','Кепка|Бини|Корона|Кошачьи уши|Ирокез|Без шапки'],['mask','Лицо','Визор|Очки|Респиратор|Без маски'],['back','Спина','Реактор|Катаны|Крылья|Рюкзак|Без аксессуаров'],['rifle','Ствол','Импульс|Миниган|Бластер|Рельсотрон'],['jewel','Украшение','Цепь|Жетон|Без цепи'],['ear','Наушники','Студийные|Вкладыши|Без наушников'],['hood','Худи','#ff5321'],['pants','Штаны','#202943'],['cap','Кепка и волосы','#111a32'],['chain','Металл цепи','#ffb736'],['shoe','Кроссовки','#f7f8ff'],['skin','Тон кожи','#db8757'],['aura','Аура','#59ffde'],['gun','Скин оружия','#e8f4ff'],['height','Рост',[85,115,100]],['width','Телосложение',[80,125,100]]],
[['zone','Локация',themes.map(x=>x[0]).join('|')],['sky','Небо','Полосатое солнце|Затмение|Луна с кольцами|Двойная звезда'],['tile','Пол арены','Техносетка|Контуры|Радиальный|Тёмный металл'],['edge','По периметру','Пилоны|Врата|Кристаллы|Лазеры'],['weather','Атмосфера','Искры|Снег|Дождь|Чисто'],['neon','Неон','#ff4785'],['trim','Подсветка','#32e7ff'],['fog','Плотность тумана',[0,100,26]],['sun','Размер светила',[60,165,100]],['glare','Свечение',[0,100,32]]],
[['kind','Противник',names.join('|')],['crown','Голова','Корона|Рога|Нимб|Шипы|Без декора'],['arms','Вооружение','Кулаки|Когти|Турбины|Булавы'],['mantle','За спиной','Ракетницы|Клинки|Орбита|Без модулей'],['gaze','Взгляд','Ярость|Циклоп|Три глаза|Визор'],['armor','Броня','#ca2438'],['alloy','Отделка','#ffb333'],['laser','Цвет энергии','#ff1646'],['size','Масштаб',[85,124,100]],['power','Запас HP',[50,200,100]],['speed','Темп атак',[65,145,100]],['style','Тактика','Баланс|Залпы|Таран|Землетрясение']]];
let aura,tab=0,spin=true,angle=-.38,drag,arena,hero,body,legs,weapon,muzzle,stage,boss,eyes,skyOrb,sparks,arms,wings,halo,core,maxHP=6700,bTime=0;
const P=prefs,defaultVal=d=>Array.isArray(d)?d[2]:d.startsWith('#')?d:0;
for(let [k,l,d] of defs.flat())P[k]??=defaultVal(d);
function save(){P.nick=nick.value;try{localStorage.setItem(profileKey+'67studio2',JSON.stringify(P))}catch{}}
function feedback(el,s){let original=el.id==='store'?'Сохранить':'Загрузить';clearTimeout(el.timer);el.textContent=s;el.timer=setTimeout(()=>el.textContent=original,1300)}
$('#store').onclick=function(){save();try{localStorage.setItem(profileKey+'67slot'+$('#slot').selectedIndex,JSON.stringify(P));feedback(this,'Готово ✓')}catch{feedback(this,'Нет доступа')}};
$('#load').onclick=function(){try{let data=JSON.parse(localStorage.getItem(profileKey+'67slot'+$('#slot').selectedIndex));if(!data)return feedback(this,'Пусто');Object.assign(P,data);nick.value=P.nick||'Игрок';makeArena();makeHero();makeBoss();makeStage();pos=hero.position;bp=boss.position;panel();preview();save();feedback(this,'Загружено')}catch{feedback(this,'Ошибка')}};
function preset(k){if(k==='zone'){let i=P.zone;Object.assign(P,{neon:themes[i][1],trim:themes[i][2],tile:i,sky:i,edge:i,weather:[0,0,1,3][i]})}
if(k==='kind'){let i=P.kind;Object.assign(P,{crown:i,arms:i,mantle:[0,1,2,1][i],gaze:[0,0,1,2][i],armor:['#ca2438','#341a50','#ebe2c6','#184069'][i],alloy:['#ffb333','#de344c','#ffaa38','#3adacc'][i],laser:['#ff1646','#ff225a','#56faff','#c860ff'][i],style:i})}}
const sw=['#111a32','#f3f5ff','#ff5321','#ff2267','#a452ff','#387aff','#50ffce','#ffc329'];
function panel(){
$('#nickname').style.display=tab?'none':'flex';$('#opts').replaceChildren();document.querySelectorAll('nav button').forEach((b,i)=>b.className=i===tab?'active':'');
for(let [k,l,d] of defs[tab]){if(k==="gaze"&&P.kind<2){l="Индикаторы";d="Один|Два|Три|Четыре"}
let row=document.createElement('label'),e=document.createElement('input');row.append(l);$('#opts').append(row);
let change=v=>{P[k]=v;preset(k);if(['zone','kind'].includes(k))panel();rebuild();save()};
if(Array.isArray(d)){e.type='range';e.min=d[0];e.max=d[1];e.value=P[k];row.firstChild.data=l+' · '+P[k]+'%';e.oninput=()=>row.firstChild.data=l+' · '+e.value+'%';e.onchange=()=>change(+e.value)}
else if(d.startsWith('#')){let g=document.createElement('div');row.append(g);e.type='color';e.value=P[k];e.title='Свой цвет';for(let c of k==='skin'?['#ffe1cd','#ffbd88','#db8757','#ae6643','#793e28','#47261e']:sw){let b=document.createElement('button');b.style.background=c;b.className='dot'+(c===P[k]?' on':'');b.onclick=()=>{change(c);panel()};g.append(b)}g.append(e);e.onchange=()=>{change(e.value);panel()};continue}
else{e=document.createElement('select');d.split('|').forEach((s,i)=>e.add(new Option(s,i)));e.value=P[k];e.onchange=()=>change(+e.value)}
row.append(e)}}
function selectTab(i){tab=i;angle=i===1?0:-.38;$('#fields').scrollTop=0;panel();preview()}
document.querySelectorAll('nav button').forEach((b,i)=>b.onclick=()=>selectTab(i));
$('#random').onclick=()=>{for(let [k,l,d] of defs[tab])if(!['power','speed','glare','fog'].includes(k)){P[k]=Array.isArray(d)?Math.round(d[0]+R()*(d[1]-d[0])):d.startsWith('#')?(k==='skin'?d:sw[Math.floor(R()*sw.length)]):Math.floor(R()*d.split('|').length);preset(k)}panel();rebuild();save()};
$('#reset').onclick=()=>{for(let [k,l,d] of defs[tab])P[k]=defaultVal(d);panel();rebuild();save()};
function rotate(v){spin=v;$('#rotate').textContent=(spin?'Ⅱ':'▶')+'　ВРАЩЕНИЕ'}
$('#rotate').onclick=()=>rotate(!spin);$('#left').onclick=()=>{rotate(false);angle-=pi/4};$('#right').onclick=()=>{rotate(false);angle+=pi/4};
canvas.onpointerdown=e=>{if(!playing&&wonAt==null){drag=e.clientX;rotate(false);canvas.setPointerCapture(e.pointerId)}};
canvas.onpointermove=e=>{if(drag!=null){angle+=(e.clientX-drag)*.009;drag=e.clientX}};canvas.onpointerup=canvas.onpointercancel=()=>drag=null;
nick.oninput=()=>{save();preview()};
const soft=(p,c,x,y,z,w,h,d,r=.075)=>obj(p,new RoundedBoxGeometry(w,h,d,2,Math.min(r,w/2,h/2,d/2)),c,x,y,z);
const spike=(p,c,x,y,z,r,h,a=0)=>{let o=obj(p,new T.ConeGeometry(r,h,8),c,x,y,z);o.rotation.z=a;return o};
const steel=new T.MeshStandardMaterial({color:'#29344b',metalness:.61,roughness:.36}),ivory='#edeee8';
function clearModel(g){if(!g)return;g.removeFromParent();g.traverse(o=>{if(o.geometry&&!o.isSprite&&![cube,ball,tube].includes(o.geometry))o.geometry.dispose();if(o.material?.map)o.material.map.dispose();if(o.material&&!shared.has(o.material))o.material.dispose()})}
const shared=new Set([steel,pink,blue,gold]);function batch(g){let sets=new Map;g.updateWorldMatrix(true,true);let inv=g.matrixWorld.clone().invert();g.traverse(o=>{if(o.isMesh&&!o.material.transparent&&!o.material.map){if(!sets.has(o.material))sets.set(o.material,[]);sets.get(o.material).push(o)}});
for(let [m,a] of sets)if(a.length>2){let geo=a.map(o=>{let b=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();b.applyMatrix4(new T.Matrix4().multiplyMatrices(inv,o.matrixWorld));o.removeFromParent();if(![cube,tube,ball].includes(o.geometry))o.geometry.dispose();return b});let merged=mergeGeometries(geo);obj(g,merged,m,0,0,0);geo.forEach(b=>b.dispose())}}
function makeHero(){
clearModel(hero);hero=group(scene);body=group(hero);legs=[];hero.scale.set(P.width/100,P.height/100,1);
let {hood:h,pants:p,cap:c,skin:s,shoe:f,gun:w,chain:j,fit:k}=P,a=aura=glow(P.aura),trim=k===2?ivory:black;
soft(body,h,0,1.235,0,.86,.92,.56,.16);soft(body,trim,0,.855,0,.8,.14,.53);
soft(body,s,0,1.985,0,.73,.695,.66,.15);soft(body,c,0,2.1,-.131,.78,.62,.49,.11);
for(let z of [-1,1]){
soft(body,h,z*.55,1.31,.04,.32,.61,.45,.14).rotation.z=z*.17;
soft(body,trim,z*.58,1.31,.04,.335,.09,.46).rotation.z=z*.17;
soft(body,s,z*.595,.966,z<0?.35:.115,.265,.29,.27);
soft(body,h,z*.59,1.1,z<0?.21:.07,.315,z<0?.53:.29,.33,.13).rotation.x=z<0?-1.15:-.14;
soft(body,black,z*.6,1.007,z<0?.3:.1,.31,.113,.32);
soft(body,s,z*.37,1.95,0,.1,.19,.16);
soft(body,black,z*.147,2.013,.331,.056,.095,.025);soft(body,c,z*.147,2.1,.33,.128,.03,.021).rotation.z=z*.12;
if(P.ear!==2){let g=group(body,z*.406,2.01,-.02);g.rotation.z=pi/2;for(let [x,d,col] of [[0,.375,black],[-z*.087,.315,steel],[-z*.109,.225,a],[-z*.12,.16,c]])cyl(g,col,0,x,0,d,.055,d);if(P.ear)g.scale.setScalar(.52)}
let leg=group(hero,z*.214,.858,0);legs.push(leg);
soft(leg,p,0,-.339,0,.394,.722,.448,.11);soft(leg,steel,z*.17,-.28,0,.11,.266,.32);box(leg,h,z*.23,-.24,0,.012,.038,.21);
soft(leg,black,0,-.609,0,.366,.136,.4);soft(leg,f,0,-.706,.077,.418,.254,.671,.1);soft(leg,black,0,-.804,.077,.437,.108,.69);soft(leg,h,0,-.747,.077,.44,.048,.686);
for(let i=0;i<3;i++)box(leg,c,0,-.568-i*.016,.105+i*.066,.248,.03,.033);
if(k===1||k===3){soft(body,steel,z*.31,1.305,.29,.135,.69,.095);soft(body,a,z*.31,1.45,.35,.08,.115,.025);soft(body,k===3?a:steel,z*.56,1.54,0,.41,.19,.5)}
if(k===0||k===2){soft(body,trim,z*.289,1.09,.27,.25,.23,.069).rotation.z=z*.19;box(body,ivory,z*.135,1.45,.299,.019,.27,.023)}
if(P.jewel!==2)for(let i=0;i<9;i++)orb(body,j,z*i*.042,1.215+i*.044,.355,.069,.069,.067);
if(P.hat===3){spike(body,c,z*.29,2.44,0,.228,.46,-z*.24);spike(body,a,z*.29,2.44,.095,.123,.285,-z*.24)}
if(P.mask===1){soft(body,black,z*.17,2.02,.37,.325,.207,.079);box(body,a,z*.18,2.05,.414,.17,.019,.012).rotation.z=.15}
}
soft(body,'#67362f',.024,1.84,.33,.138,.027,.02).rotation.z=.1;
if(P.mask===0){soft(body,black,0,2.028,.324,.784,.231,.16);soft(body,a,0,2.024,.409,.678,.047,.018);for(let z of [-1,1])box(body,ivory,z*.288,2.026,.42,.015,.099,.009)}
if(P.mask===2){soft(body,steel,0,1.822,.331,.562,.262,.18);for(let i=-2;i<=2;i++)box(body,a,i*.069,1.82,.423,.018,.128,.01)}
if(P.hat<2){orb(body,c,0,2.283,0,.929,.6,.87);cyl(body,c,0,2.302,0,.92,.166,.87);if(!P.hat){orb(body,c,0,2.226,.39,1,.086,.79);orb(body,h,0,2.589,0,.106,.063,.106)}else{soft(body,c,0,2.306,0,.91,.23,.83);orb(body,h,0,2.626,0,.248,.246,.246)}
soft(body,h,0,2.367,.437,.247,.155,.029);}
if(P.hat===2){cyl(body,j,0,2.39,0,.86,.2,.86);for(let i=0;i<8;i++)spike(body,j,.36*S(i*pi/4),2.565,.36*C(i*pi/4),.117,.3)}
if(P.hat===4)for(let i=-3;i<=3;i++)spike(body,h,0,2.43,.094*i,.131,.54-.059*Math.abs(i)).rotation.x=-.41;
if(P.jewel!==2){soft(body,j,0,1.174,.362,.202,.176,.055)}
soft(body,h,0,1.554,-.253,1,.412,.441,.19);
let back=group(body,0,1.205,-.35);back.rotation.y=pi;
if(P.back===0||P.back===3){soft(back,steel,0,0,.1,.653,.782,.331,.119);soft(back,h,0,0,.25,.51,.63,.127);if(!P.back){for(let [r,col,z] of [[.23,black,.33],[.185,a,.365],[.114,steel,.369],[.069,a,.38]])cyl(back,col,0,0,z,2*r,.056,2*r).rotation.x=pi/2}else{soft(back,black,0,-.134,.344,.45,.253,.122);box(back,a,0,-.088,.408,.32,.023,.02)}}
if(P.back===1||P.back===2)for(let z of [-1,1]){if(P.back===1){let g=group(back,0,0,.16+z*.06);g.rotation.z=z*.77;soft(g,steel,0,0,0,.124,1.93,.11);box(g,j,0,.65,0,.318,.063,.14);for(let i=0;i<5;i++)cyl(g,h,0,.7+i*.06,0,.146,.032,.146)}else for(let i=0;i<5;i++){let g=group(back,z*(.36+i*.103),.44-i*.146,.2);g.rotation.z=-z*(.51+i*.21);soft(g,steel,0,0,0,.176,1.05-i*.092,.122);box(g,a,0,.063,.067,.066,.788-i*.092,.023)}}
batch(body);legs.forEach(batch);
weapon=group(body,-.598,1.107,.523);let len=[.9,1.08,.56,1.34][P.rifle];
soft(weapon,w,0,0,.154,.285,.315,len);soft(weapon,black,0,-.16,.155,.228,.232,.298);soft(weapon,steel,0,.16,.075,.204,.107,.345);
for(let z of [-1,1])box(weapon,a,z*.144,.042,.167,.02,.055,len*.75);
let barrel=group(weapon,0,0,len/2+.24);barrel.rotation.x=pi/2;
for(let i=0;i<(P.rifle===1?6:1);i++){let r=P.rifle===1?.147:0,d=r?.105:.239;cyl(barrel,steel,r*S(i*pi/3),0,r*C(i*pi/3),d,.38,d);cyl(barrel,a,r*S(i*pi/3),.2,r*C(i*pi/3),d*.68,.03,d*.68)}
if(P.rifle===3)for(let z of [-1,1])soft(weapon,w,z*.146,0,.74,.069,.231,1.13);
muzzle=group(weapon,0,0,len/2+.48);batch(weapon);ring(hero,a,0,.04,0,.86,.012);
}
const photos=['./portrait1.png','./portrait2.png'];
function portrait(k,a,m){
const rows=k?[[21,111,125],[24,95,139],[33,77,155],[44,66,167],[63,57,179],[88,54,187],[106,56,186],[119,53,185],[144,55,181],[169,60,177],[190,68,168],[209,78,157],[222,91,144],[230,107,130],[231,116,121]]:[[67,658,690],[75,622,728],[91,565,765],[122,535,802],[166,512,827],[231,486,849],[303,471,862],[364,464,871],[397,477,863],[437,493,846],[479,506,825],[526,523,805],[564,548,778],[596,590,743],[616,628,705],[621,660,679]];
let width=k?240:1291,height=k?320:726,sc=4.83/(rows.at(-1)[0]-rows[0][0]),cx=k?119:666,v=[],uv=[],idx=[];
for(let i=0;i<rows.length;i++){let [y,l,r]=rows[i];for(let j=0;j<=32;j++){
let f=j/32,x=l+(r-l)*f,h=(y-rows[0][0])*sc,X=(x-cx)*sc;
let z=2.57-.22*X*X-.105*(h-2.45)**2+.21*Math.exp(-X*X*4-(h-2.99)**2*4);
v.push(X,6.1-h,z);uv.push(x/width,1-y/height);
let n=i*33+j;if(i&&j)idx.push(n-34,n-1,n,n-34,n,n-33)}}
let geo=new T.BufferGeometry;geo.setAttribute('position',new T.Float32BufferAttribute(v,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.computeVertexNormals();
let tex=new T.TextureLoader().load(photos[k]);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
let face=obj(core,geo,new T.MeshBasicMaterial({map:tex,toneMapped:false,side:T.DoubleSide}),0,0,0);face.userData.critical=true;
orb(core,black,0,3.56,.04,4.59,5.08,3.39);
for(let s of [-1,1]){
let e=group(core,s*2.03,3.52,.42);e.rotation.z=pi/2;
for(let [x,r,col] of [[0,2.13,steel],[.32,1.96,a],[.48,1.66,m],[.59,1.42,black],[.64,1.04,eyes],[.69,.75,steel]])cyl(e,col,0,-s*x,0,r,.26,r);
soft(core,a,s*1.83,1.64,.53,1.57,1.41,2.99,.32).rotation.z=s*.48;
soft(core,m,s*1.77,1.47,2.02,1.38,.17,.13).rotation.z=s*.48;
for(let i=0;i<=P.gaze;i++)box(core,eyes,s*(1.7+i*.16),1.26+i*.08,2.1,.084,.225,.08).rotation.z=s*.48}
soft(core,steel,0,1.47,0,4.36,1.24,3.94,.39);
soft(core,a,0,1.04,1.77,2.48,.67,.67,.18);box(core,eyes,0,1.08,2.116,1.61,.12,.064);
}
function makeBoss(){
clearModel(boss);boss=group(scene);boss.scale.setScalar(P.size/100);core=group(boss);wings=group(boss);arms=[];eyes=glow(P.laser);
let {kind:k,armor:a,alloy:m}=P,bun='#e88b31',dark='#100f21';
for(let z of [-1,1]){
let foot=group(core,z*1.41,.63,0);soft(foot,steel,0,.29,0,1.35,1.62,1.51,.27);soft(foot,a,0,-.076,.36,1.715,.93,2.278,.26);soft(foot,dark,0,-.46,.36,1.79,.325,2.35,.116);soft(foot,m,0,-.17,1.47,1.3,.148,.11);
for(let i=-1;i<=1;i++)box(foot,eyes,i*.34,.066,1.515,.16,.18,.044);
let arm=group(boss,z*3,3.54,0);arms.push(arm);orb(arm,steel,0,0,0,1.733,1.733,1.733);
soft(arm,a,z*.25,.24,0,1.71,1.44,1.89,.32);soft(arm,m,z*.25,.56,0,1.8,.186,1.95);for(let i=-1;i<=1;i++)box(arm,eyes,z*.25+i*.29,.16,.96,.143,.437,.035).rotation.z=-.37;
let fist=group(arm,z*.717,-1.05,.72);fist.rotation.x=-.19;soft(fist,steel,0,0,0,1.53,1.55,1.64,.27);
if(!P.arms){for(let i=-1;i<=1;i++){soft(fist,a,i*.56,0,.76,.53,1.646,.824,.19);box(fist,m,i*.56,.25,1.184,.402,.16,.046)}soft(fist,a,-z*.846,-.3,.419,.642,.86,.848,.21)}
if(P.arms===1){for(let i=-1;i<=1;i++){let g=group(fist,i*.53,0,.61);g.rotation.x=2.24;spike(g,m,0,.79,0,.363,2.47);box(g,eyes,0,.65,-.167,.092,1.77,.066)}}
if(P.arms===2){for(let i=0;i<8;i++){let g=group(fist,.652*S(i*pi/4),.652*C(i*pi/4),.77);g.rotation.x=pi/2;cyl(g,m,0,0,0,.516,1.728,.516);cyl(g,dark,0,.87,0,.391,.059,.391);cyl(g,eyes,0,.905,0,.245,.064,.245)}}
if(P.arms===3){orb(fist,a,0,0,.56,2.48,2.48,2.48);for(let i=0;i<10;i++){let g=group(fist,0,0,.56);g.rotation.z=i*pi/5;spike(g,m,0,1.33,0,.281,.98)}}
batch(arm);
if(!P.mantle){let g=group(wings,z*2.52,4.84,-1.36);g.rotation.z=-z*.37;soft(g,a,0,0,0,1.144,2.72,1.344,.18);for(let i=-1;i<=1;i++)for(let j of [-1,1]){cyl(g,steel,j*.247,i*.635,.69,.478,.4,.478).rotation.x=pi/2;orb(g,eyes,j*.247,i*.635,.916,.227,.232,.116)}}
if(P.mantle===1)for(let i=0;i<6;i++){let g=group(wings,z*(2.15+i*.39),4.63-i*.4,-1.36);g.rotation.z=-z*(.51+i*.25);spike(g,i%2?a:m,0,1,0,.55,4.3-i*.24);box(g,eyes,0,.88,.282,.116,2.18,.16)}
}
if(P.mantle===2)for(let r of [3.8,4.12])ring(wings,r===3.8?m:eyes,0,3.4,-1.1,r,.066).rotation.x=0;
if(k<2){portrait(k,a,m)}else if(k===2){
orb(core,a,0,3.4,0,5.47,5.47,5.47);
for(let i=0;i<14;i++){let g=group(core,0,3.38,0);g.rotation.z=i*pi/7;soft(g,m,0,2.57,.82,.643,1.08,.96,.234);spike(g,a,0,3.29,.82,.29,1.272)}
for(let r of [2.41,2.1,1.69])ring(core,r===2.1?eyes:m,0,3.51,1.59,r,.119).rotation.x=0;
orb(core,dark,0,3.59,2.035,3.67,3.67,1.632)
}else{
orb(core,a,0,3.81,0,5.91,4.99,5.574);
for(let i=-4;i<=4;i++){let g=group(core,i*.587,3,2.18-.077*i*i);for(let j=0;j<7;j++){let r=.913-j*.093,x=S(j*.83+i)*.3+i*j*.043;orb(g,a,x,-j*.366,j*.214,r,r*1.36,r);orb(g,j%2?eyes:m,x,-j*.366,j*.214+r*.448,r*.41,r*.41,.16)}}}
if(k>=2){if(P.gaze===1){orb(core,black,0,4.05,2.73,2.68,2.52,.962);orb(core,eyes,0,4.05,3.08,1.71,1.71,.69);orb(core,dark,0,4.05,3.383,.49,1.099,.139)}
else if(P.gaze===3){soft(core,dark,0,4.214,2.59,4.57,1.154,1,.397);soft(core,eyes,0,4.21,3.08,4.144,.279,.136)}
else{for(let z of [-1,1])for(let [w,h,d,col] of [[1.824,.864,2.612,dark],[1.333,.357,2.914,eyes]]){let o=soft(core,col,z*1.014,4.298,d,w,h,.55,.124);o.rotation.z=z*.322;o.rotation.y=z*.315}
if(P.gaze===2)orb(core,eyes,0,5.016,2.578,.663,.85,.58)}
}if(!P.crown){cyl(core,m,0,5.75,0,2.94,.547,2.94);for(let i=0;i<10;i++){let g=group(core,0,5.94,0);g.rotation.y=i*pi/5;spike(g,m,0,.264,1.26,.471,i%2?.972:1.55);orb(g,eyes,0,-.078,1.46,.35,.416,.212)}}
if(P.crown===1)for(let z of [-1,1]){let g=group(core,z*2.17,5.32,0);g.rotation.z=-z*.57;spike(g,m,0,.827,0,.694,2.87);ring(g,eyes,0,.396,0,.489,.073)}
if(P.crown===2){ring(core,eyes,0,6.68,0,1.723,.114);ring(core,m,0,6.44,0,1.969,.064)}
if(P.crown===3)for(let i=-4;i<=4;i++)spike(core,m,i*.587,5.882-Math.abs(i)*.146,0,.38,1.74,-i*.271);
batch(core);batch(wings);maxHP=Math.round(67*P.power);$('#bossName').textContent='БОСС'}
const bloom=composer.passes[1];
function makeArena(){
clearModel(arena);arena=group(scene);let stat=group(arena),z=P.zone,theme=themes[z],a=glow(P.neon),b=glow(P.trim),d=theme[5],deep='#101327';
bloom.strength=P.glare/100;scene.fog=new T.FogExp2(theme[4],P.fog*.00038);scene.background.set(theme[3]);rim.color.set(P.trim);
let tex=document.createElement('canvas');tex.width=2048;tex.height=1024;let c=tex.getContext('2d'),g=c.createLinearGradient(0,0,0,1024);g.addColorStop(0,'#030618');g.addColorStop(.31,theme[3]);g.addColorStop(.51,theme[4]);g.addColorStop(.64,theme[3]);g.addColorStop(1,'#060810');c.fillStyle=g;c.fillRect(0,0,2048,1024);
for(let i=0;i<2300;i++){c.fillStyle='rgba(255,255,255,'+R()+')';c.fillRect(R()*2048,R()*494,1.35,1.35)}
let skyTex=new T.CanvasTexture(tex);skyTex.colorSpace=T.SRGBColorSpace;
obj(arena,new T.SphereGeometry(110,48,32),new T.MeshBasicMaterial({side:T.BackSide,map:skyTex,fog:false}),0,0,0).castShadow=false;
skyOrb=group(arena,0,19,-64);skyOrb.scale.setScalar(P.sun/100);
let sunMap=document.createElement('canvas');sunMap.width=sunMap.height=1024;c=sunMap.getContext('2d');g=c.createRadialGradient(512,512,325,512,512,507);g.addColorStop(0,P.neon);g.addColorStop(1,P.neon+'00');c.fillStyle=g;c.fillRect(0,0,1024,1024);c.beginPath();c.arc(512,512,328,0,2*pi);c.clip();g=c.createLinearGradient(0,185,0,839);g.addColorStop(0,'#fffada');g.addColorStop(.44,z===0?'#ffa23e':P.trim);g.addColorStop(1,P.neon);c.fillStyle=g;c.fillRect(0,0,1024,1024);
if(!P.sky)for(let i=0;i<10;i++)c.clearRect(0,492+i*37,1024,3+i*2.7);
if(P.sky===1){c.beginPath();c.arc(512,512,312,0,2*pi);c.fillStyle=theme[3];c.fill()}
if(P.sky===2)for(let i=0;i<120;i++){c.fillStyle='#182a6633';c.beginPath();c.arc(R()*1024,R()*1024,R()*51,0,2*pi);c.fill()}
let st=new T.CanvasTexture(sunMap);st.colorSpace=T.SRGBColorSpace;obj(skyOrb,new T.PlaneGeometry(43,43),new T.MeshBasicMaterial({map:st,transparent:true,depthWrite:false,fog:false}),0,0,0).castShadow=false;
if(P.sky===2){let o=ring(skyOrb,b,0,0,0,20,.213);o.rotation.set(.26,0,0);skyOrb.rotation.z=.27}
if(P.sky===3)orb(skyOrb,b,-15,6,0,8,8,8);
let ground=box(stat,deep,0,-.32,0,94,.54,94);ground.castShadow=false;cyl(stat,d,0,-.216,0,39,.415,39);
let line=new T.MeshBasicMaterial({color:P.trim,transparent:true,opacity:.32,depthWrite:false});
if(P.tile===0)for(let i=-9;i<=9;i++){let len=2*Math.sqrt(358-4*i*i);box(stat,line,i*2,.002,0,.026,.008,len);box(stat,line,0,.002,i*2,len,.008,.026)}
if(P.tile===1||P.tile===2)for(let i=1;i<10;i++)ring(stat,line,0,.009,0,i*1.94,.024);
for(let r of [3.1,3.33,16.9,18.9,19.37,20.44])ring(stat,r===18.9?a:r===19.37?b:steel,0,.018,0,r,.051);
for(let i=0;i<96;i++){let u=i*pi/48,g=group(stat);g.rotation.y=u;box(g,i%4?steel:b,0,.023,17.92,.133,.036,i%4?.42:.986);if(i%4===0){box(g,steel,0,.01,10,.047,.03,13.512);if(P.tile===2)box(g,line,.161,.018,10,.04,.031,13.49);soft(g,d,0,.22,20,4.92,.61,.914);box(g,i%8?a:b,0,.56,20,3.56,.04,.17)}
let h=5+7*Math.abs(S(i*37))+(i%7===0?6:0),r=40+i%5*2;
if(z===0){box(g,d,0,h/2,r,3.25,h,4.5);box(g,i%3?a:b,1.473,h/2,r-2.27,.1,h,.11);for(let n=1;n<h;n+=1.2)if((n+i)%3>1)box(g,i%3?b:a,0,n,r-2.29,1.91,.121,.09)}
if(z===1){spike(g,d,0,0,r,9,h*1.66);if(i%12===5)for(let j=0;j<5;j++){box(g,deep,0,2+2*j,33,6-j*.81,2,6-j*.81);box(g,a,0,2.88+2*j,33,6.53-j*.81,.162,6.53-j*.81);obj(g,new T.CylinderGeometry(2-j*.34,5-j*.64,1.3,4),d,0,3.5+j*2,33).rotation.y=.785}}
if(z===2){spike(g,i%3?d:'#397990',0,1,r,4.812,h*1.86,.31*S(i));if(i%5===0)spike(g,b,1.211,3,r-5,.411,h,.35)}
if(z===3){let o=obj(g,new T.IcosahedronGeometry(.66,0),i%9?d:a,0,h,r,i%6+1,i%4+1,i%5+1);o.rotation.set(u,i,i/4)}
}
for(let i=0;i<16;i++){let u=i*pi/8,g=group(stat);g.rotation.y=u;
if(P.edge===0){soft(g,steel,0,2.3,23,1.31,5.67,1.39,.19);box(g,i%2?a:b,0,2.96,22.26,.352,4.23,.08);box(g,d,0,5,23,2,1.11,2)}
if(P.edge===1&&i%2===0){for(let s of [-1,1]){cyl(g,'#942b28',s*4,4,25,.75,9,.75);cyl(g,a,s*4,6,25,.8,.36,.8);orb(g,a,s*3,5.3,25,.832,1.257,.832)}box(g,'#942b28',0,6.6,25,11,.55,.72);box(g,deep,0,8,25,13,.951,1.4);box(g,b,0,8.52,25,13,.1,1.45)}
if(P.edge===2)for(let s of [-1,1]){spike(g,'#397996',s,2,24,1.54,10,-s*.3);spike(g,b,s,2,22.92,.268,9,-s*.3)}
if(P.edge===3){cyl(g,steel,0,.72,24,2.11,1.46,2.11);cyl(g,i%2?a:b,0,12,24,.149,24,.149)}
}
batch(stat);stat.traverse(o=>{if(o.isMesh)o.castShadow=false});
let pts=[];for(let i=0;i<1350;i++)pts.push(R()*52-26,R()*24,R()*52-26);
let geo=new T.BufferGeometry;geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));
sparks=add(arena,new T.Points(geo,new T.PointsMaterial({color:P.weather?'#c5edff':P.neon,size:P.weather===1?.088:.057,transparent:true,opacity:.89,depthWrite:false})));sparks.visible=P.weather!==3;
if(P.weather===2){let v=[];for(let i=0;i<pts.length;i+=3)v.push(pts[i],pts[i+1],pts[i+2],pts[i]+.063,pts[i+1]+.75,pts[i+2]);sparks.add(new T.LineSegments(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(v,3)),new T.LineBasicMaterial({color:P.trim,transparent:true,opacity:.23})))}
}
function makeStage(){clearModel(stage);stage=group(scene);let a=glow(P.aura);cyl(stage,steel,0,.015,0,3.49,.195,3.49);cyl(stage,black,0,.117,0,3.27,.063,3.27);ring(stage,a,0,.103,0,1.7,.018);ring(stage,a,0,.155,0,1.44,.011);
for(let i=0;i<48;i++){let g=group(stage);g.rotation.y=i*pi/24;box(g,i%4?steel:a,0,.155,1.533,.042,.012,.124)}
batch(stage)}
function rebuild(){if(tab===0){makeHero();makeStage();pos=hero.position}else if(tab===1)makeArena();else{makeBoss();bp=boss.position}preview()}
function preview(){hero.visible=stage.visible=tab===0;boss.visible=tab===2;$('#tag').replaceChildren();let sub=document.createElement('small');sub.textContent=['01　/　ПЕРСОНАЖ','02　/　ЛОКАЦИЯ','03　/　ПРОТИВНИК'][tab];$('#tag').append(sub,[nick.value||'Игрок',themes[P.zone][0],'БОСС'][tab].toUpperCase());arena.traverse(o=>{if(o.userData.ad)o.visible=tab===1})}
function showroom(dt){if(spin)angle+=dt*(tab===1?.115:.315);let shift=cam.aspect<1.2?.26:.21;cam.setViewOffset(main.clientWidth,innerHeight,-shift*main.clientWidth,0,main.clientWidth,innerHeight);
if(tab===0){hero.rotation.y=angle;hero.position.set(0,.15,0);cam.position.set(0,1.68,4.24*Math.max(1,P.height/100,1.2/cam.aspect));cam.lookAt(0,1.44*P.height/100,0)}
if(tab===1){cam.position.set(S(angle)*29,14,C(angle)*29);cam.lookAt(0,2,0)}
if(tab===2){boss.rotation.y=angle;boss.position.set(0,0,0);cam.position.set(0,3.6,Math.max(14,21.5/cam.aspect)*P.size/100);cam.lookAt(0,3.26*P.size/100,0)}}
function animateScene(dt){
let u=playing?t:clock;
let scale=playing?(phase||1):1;
eyes.color.set(P.laser).multiplyScalar(3+.64*scale+.57*S(u*5));core.position.y=.095*S(u*2.7);wings.rotation.z=.067*S(u*2.24);
arms.forEach((g,i)=>{g.rotation.x=.18*S(3*u+i*pi)-(playing&&atk?.type===0?.81:0);g.rotation.z=(i?1:-1)*(.113+.143*S(u*2.37)+.19*(scale-1)+(playing&&atk?.type===3?.85:0))});
sparks.position.y=P.weather===0?u%5-4:-(u*(P.weather===2?10:1.55)%9);sparks.rotation.y=u*.024;rim.position.set(playing?bp.x+2:2,4,playing?bp.z+1:-1.6);rim.intensity=playing?37:16;flash.intensity*=Math.exp(-dt*38);body.position.y=.024*S(u*4);weapon.position.z=.523-(playing&&shot-t>.06?.11:0)}
makeArena();makeHero();makeBoss();makeStage();
let ac,beat=0,next=0;
function tone(f,to,d,v,type='sine',at=ac.currentTime){let o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.setValueAtTime(f,at);o.frequency.exponentialRampToValueAtTime(to,at+d);g.gain.setValueAtTime(v,at);g.gain.exponentialRampToValueAtTime(.0001,at+d);o.connect(g).connect(ac.destination);o.start(at);o.stop(at+d)}
function music(){if(!playing||q)return;next=Math.max(next,ac.currentTime);while(next<ac.currentTime+.12){let i=beat++%32,f=[55,65.41,49,73.42][i>>3];if([0,3,6].includes(i%8)){tone(164,38,.22,.29,'sine',next);tone(f,f,.32,.105,'triangle',next)}if(i%4===2)tone(350,82,.12,.055,'sawtooth',next);tone(7600,3900,.045,.013,'square',next);let n=[0,7,null,12,10,null,3,7,0,null,15,12,null,7,5,null][i%16];if(n!==null){let a=f*4*2**(n/12);tone(a,a,.23,.043,'triangle',next)}next+=60/134/2}}
setInterval(music,45);
let playing=false,t,yaw,pitch,hp,life,score,phase,q,qi,due,effects,atk,turn,ready,shot,immune,shake,held=false,keys={},good,bad,notice,wonAt,clock=0;
let pos=hero.position,bp=boss.position,ray=new T.Raycaster,items=[],bits=[],labels=['Урон ×2','Скорость +50%','Бессмертие','Автонаводка','Скорость −50%','Оружие заклинило','Переворот','Босс +15% HP'];
panel();preview();$('#back').onclick=()=>{wonAt=null;$('#end').hidden=true;main.classList.add('menu');$('#spin').hidden=$('section').hidden=$('#tag').hidden=false;legs.forEach(l=>l.rotation.x=0);for(let a of [...items,...bits])a.o.removeFromParent();items.length=bits.length=0;selectTab(tab)};
function lock(){if(matchMedia('(pointer: coarse)').matches)return;try{canvas.requestPointerLock()?.catch(()=>{})}catch{}}
const clip=$('#clip');function playClip(){if(document.body.classList.contains("hub"))return;clip.muted=true;if(clip.paused)clip.play().catch(()=>{})}
clip.addEventListener('error',()=>{if(!clip.dataset.retry){clip.dataset.retry=1;clip.src='https://media.tenor.com/jQxVGXLQvyQAAAPo/subway-surfers.mp4';playClip()}});document.addEventListener('pointerdown',playClip);document.addEventListener('visibilitychange',()=>{if(!document.hidden)playClip()});
function start(){if(joinPending)return;finished=false;practice.reset();wear(record.equip);playClip();
main.classList.remove('menu');cam.clearViewOffset();$('#spin').hidden=true;hero.visible=true;arena.traverse(o=>{if(o.userData.ad)o.visible=true});save();ac??=new AudioContext;ac.resume();lock();prefs.nick=$('#nick').value.trim()||'Игрок';try{localStorage.setItem(profileKey+'67look',JSON.stringify(prefs))}catch{}
for(let a of [...items,...bits])a.o.removeFromParent();items.length=bits.length=0;
$('section').hidden=$('#tag').hidden=$('#end').hidden=$('article').hidden=true;$('#hud').hidden=false;stage.visible=false;boss.visible=playing=true;$('#name').textContent=prefs.nick;
pos.set(0,0,11);bp.set(0,0,-6);t=yaw=score=qi=turn=shot=immune=shake=good=bad=notice=beat=0;pitch=.025;hp=maxHP;life=100;due=4;ready=1.6;q=atk=wonAt=null;effects=Array(8).fill(0);keys={};held=false;next=ac.currentTime;music()}
$('#again').onclick=$('#start').onclick=start;$('#start').disabled=false;$('#start').textContent='НАЧАТЬ БОЙ　↗';
onkeydown=e=>{if(playing&&!q)keys[e.code]=1};
onkeyup=e=>keys[e.code]=0;onblur=()=>{keys={};held=false};
canvas.onmousedown=e=>{if(playing&&!q&&!e.button){held=true;if(!document.pointerLockElement)lock();ac.resume()}};
onmouseup=()=>held=false;
onmousemove=e=>{if(playing&&!q&&!(coop&&squadBattle?.pause)&&(document.pointerLockElement||e.target===canvas)){yaw-=e.movementX*.0026;pitch=clamp(pitch-e.movementY*.0023,-.52,.62)}};
function msg(s,d=1.25){$('#pop').textContent=s;notice=t+d}
let field=$('#reply');
function normal(x){return String(x).toLowerCase().replaceAll('ё','е').replace(/\s+/g,'').replace(/[.!]$/,'')}
function number(raw){
let s=normal(raw).replace(/(градус(ов|а)?|°)$/,'').replaceAll(',','.').replace(/пи|pi/g,'π').replace(/sqrt|кореньиз|корень/g,'√').replace(/[×·]/g,'*').replace(/(\d|π|\))(?=[π√(])/g,'$1*').replace(/(π|\))(?=\d)/g,'$1*');
let i=0;
function atom(){if(s[i]==='√'){i++;return Math.sqrt(atom())}if(s[i]==='π'){i++;return Math.PI}if(s[i]==='('){i++;let n=sum();if(s[i++]!==')')return NaN;return n}
let token=s.slice(i).match(/^\d+(?:\.\d+)?/);if(!token)return NaN;i+=token[0].length;return +token[0]}
function power(){let n=atom();if(s[i]==='^'){i++;n=n**atom()}return n}
function prod(){let n=power();while(s[i]==='*'||s[i]==='/'){let op=s[i++],v=power();n=op==='*'?n*v:n/v}return n}
function sum(){let n=prod();while(s[i]==='+'||s[i]==='-'){let op=s[i++],v=prod();n=op==='+'?n+v:n-v}return n}
let v=sum();return i===s.length?v:NaN}
async function answer(e){
e.preventDefault();if(!playing||!q||(!q.retry&&!field.value.trim()))return;
let v=field.value,ok;
if(q.busy)return;
if(q.retry){q.retry();return}
if(q.token){
 const current=q;current.busy=true;
 if(coop&&q.assignment){
  try{await reborn.submit40(q.assignment,v,(Date.now()-q.started)/1000,q.token)}
  catch(e){if(current===q){current.busy=false;$('#hint').textContent=e.message+' · обнови раунд';current.retry=current.reload}return}
  if(current!==q||!playing)return
 }
 if(coop){if(!q.assignment)emit({type:'answer',v,token:q.token,round:currentQuiz});$('#hint').textContent='Проверяем…';setTimeout(()=>{if(q===current){q.busy=false;$('#hint').textContent='Нет подтверждения. Повтори отправку'}},4000);return}
 if(q.assignment){
  try{const r=await reborn.submit40(q.assignment,v,(Date.now()-q.started)/1000);ok=r.status==='correct'}
  catch(err){current.busy=false;$('#hint').textContent=err.message;return}
  if(current!==q||!playing)return
 }else try{ok=(await reborn.lesson({token:q.token,value:v})).ok}
 catch{current.busy=false;$('#hint').textContent='Нет связи. Отправь ответ ещё раз';return}
 if(current!==q||!playing)return
}else
if(typeof q.answer==='number'){let x=number(v);if(!Number.isFinite(x)){field.setCustomValidity('Введи число или выражение. Например, 5√2 или 5*pi.');field.reportValidity();return}ok=Math.abs(x-q.answer)<=(q.eps??1e-8)}
else ok=[q.answer].flat().some(x=>normal(x)===normal(v));
$('#hud').classList.remove('paused');field.blur();keys={};held=false;lock();
if(coop){emit({type:"answer",v,numeric:number(v),round:currentQuiz});return}let k=ok?good++%4:4+bad++%4;effects[k]=t+[7,7,5,7,5,3,2,2][k];if(k===7)hp=Math.min(maxHP,hp+Math.round(maxHP*.15));if(ok)score+=670;msg((ok?'Верно! ':'Ошибка! ')+labels[k],2);tone(ok?390:205,ok?1100:45,.43,.14,'triangle');q=null;$('article').hidden=true;due=t+6}
$('#solve').onsubmit=answer;field.oninput=()=>field.setCustomValidity('');
function quiz(){
 if(q||t<due)return;
 const item=q={busy:true}, fallback=ZADANIYA[qi++%ZADANIYA.length], nonce=Date.now()+'-'+R();
 keys={};held=false;document.exitPointerLock?.();resetTouch();
 $('#hud').classList.add('paused');tone(590,820,.135,.042);$('article').hidden=false;
 const button=$('#solve button'),hint=$('#hint'),title=$('#question');
 async function load(){
  item.busy=true;button.disabled=field.disabled=true;field.value='';field.setCustomValidity('');
  title.textContent='Подбираем задание…';hint.textContent='';button.textContent='Ответить ↵';
  let card;
  try{
   card=await reborn.lesson(coop?{round:currentQuiz,id:squadBattle.id}:{nonce})
  }catch{
   if(q!==item)return;
   title.textContent='Не удалось получить задание. Бой остаётся на паузе.';
   item.busy=button.disabled=false;item.retry=load;button.textContent='Повторить';return
  }
  if(q!==item)return;
  if(card.empty){
   title.textContent=card.topic+' · пока нет заданий с ответами';
   hint.textContent='Этот раунд без бонусов и штрафов';
   if(coop){
    emit({type:'answer',round:currentQuiz});
    setTimeout(()=>{if(q===item)load()},3500)
   }else{
    q=null;due=t+30;$('article').hidden=true;$('#hud').classList.remove('paused');
    msg(title.textContent,3)
   }
   return
  }
  delete item.assignment;delete item.token;
  Object.assign(item,card.token?card:fallback,{busy:false,retry:null});
  const label=document.createElement('strong');
  label.textContent=card.topic;label.style.cssText='display:block;color:#78f5da;font-size:.74em;margin:0 0 .7em';
  title.replaceChildren(label,document.createTextNode(card.text||fallback.q));
  hint.textContent=card.token?'По теме из бота · тренировочный ответ не закрывает домашнее задание':typeof item.answer==='number'?'Тренировка · можно вводить √, sqrt(), π или pi. Округление до сотых.':'Тренировка · впиши ответ словами.';
  if(coop&&item.assignment){
   item.started=Date.now();item.reload=load;
   hint.textContent='Личная домашняя работа REBORN · одна попытка. За ошибку возможен штраф XP.';
   button.textContent='Сдать в REBORN'
  }
  button.disabled=field.disabled=false;field.focus()
  if(!coop&&card.token){
   const hw=document.createElement('button');hw.type='button';hw.textContent='Выбрать домашнее задание';
   hw.onclick=async()=>{
    hw.disabled=true;
    try{
     const task=(await reborn.tasks40()).find(x=>x.answer_available);
     if(item!==q||item.busy)return;
     if(!task){hint.textContent='Нет открытых заданий с автопроверкой';return}
     item.assignment=task.id;item.started=Date.now();
     title.textContent=task.text;field.value='';
     hint.textContent='Сдача в REBORN · одна попытка. За ошибку возможен штраф XP.';
     button.textContent='Сдать в боте';field.focus()
    }catch(err){hint.textContent=err.message}
   };title.append(document.createElement('br'),hw)
  }
 }
 load()
}


function float(p,s){let a=p.clone().project(cam);if(a.z>1)return;let u=document.createElement('u');u.textContent=s;u.style.left=(a.x+1)*50+'%';u.style.top=(1-a.y)*50+'%';main.append(u);u.onanimationend=()=>u.remove()}
function burst(p,n){for(let i=0;i<n;i++){let size=.04+R()*(n>10?.36:.09),o=box(scene,[pink,blue,gold][i%3],...p.toArray(),size,size,size);bits.push({o,v:new V(R()-.5,R()-.23,R()-.5).multiplyScalar(n>10?17:6),ttl:n>10?1.6:.34})}}
function fire(){
shot=t+.122;let from=muzzle.getWorldPosition(new V);flash.position.copy(from);flash.intensity=16;shake=.036;tone(175,36,.105,.055,'sawtooth');
ray.setFromCamera({x:0,y:0},cam);if(effects[3]>t)ray.ray.direction.copy(bp).add(new V(0,3,0)).sub(cam.position).normalize();
let hit=ray.intersectObject(boss,true)[0],p=hit?.point||ray.ray.at(65,new V),o=box(scene,aura,...from.clone().lerp(p,.5).toArray(),.028,.028,from.distanceTo(p));o.lookAt(p);bits.push({o,v:new V,ttl:.052});
if(hit){practice.hit();let dmg=(hit.object.userData.critical?39:hit.object.material===eyes?104:26)*(effects[0]>t?2:1);if(coop)emit({type:'shot',d:dmg/(effects[0]>t?2:1),at:p.toArray()});else hp-=dmg;score+=dmg;burst(p,5);float(p,dmg);tone(720,240,.065,.037);$('#aim').textContent='×';$('#aim').style.color='#ffdf48'}}
function hurt(n){if(t<immune||effects[2]>t)return;life-=n;immune=t+.78;shake=.25;tone(120,25,.32,.16,'triangle')}
function track(o,type,ttl,v,r){items.push({o,type,ttl,v,r})}
const red=new T.MeshBasicMaterial({color:0xff1851,transparent:true,opacity:.32,side:T.DoubleSide,depthWrite:false}),disc=new T.CircleGeometry(1,48);
function target(p,r){let g=group(scene,p.x,.07,p.z);ring(g,pink,0,0,0,r,.067);obj(g,disc,red,0,0,0,r,r,1).rotation.x=-pi/2;return g}
const crystal=new T.OctahedronGeometry(.63);function salvo(dir,count,spread,speed){
for(let i=-count;i<=count;i++){let o=obj(scene,[cube,crystal,tube,ball][P.kind],P.kind?eyes:gold,bp.x,2.1,bp.z,P.kind===3?.89:.33,P.kind===3?.89:1.32,P.kind===3?.89:.33);track(o,'fry',5,dir.clone().applyAxisAngle(new V(0,1,0),i*spread).multiplyScalar(speed))}
}
function attack(dt){
let delta=pos.clone().sub(bp);delta.y=0;let dist=delta.length();delta.normalize();
if(!atk&&t>=ready){
let type=[[0,1,2,3,0,2,1,3],[0,2,0,1,0,3,0,2],[2,1,2,3,2,0,2,1],[3,1,0,3,1,2,3,1]][P.style][turn++%8],dest=pos.clone(),wait=(1.55-phase*.16)*100/P.speed;
atk={type,dest,src:bp.clone(),start:t,wait,dir:delta};
msg([['ФРИ НА ПОДЛЁТЕ','КУНАИ','ЛУЧИ СЕРАФИМА','ПЛАЗМА'][P.kind],'ВЫЙДИ ИЗ КРУГА','РЫВОК · В СТОРОНУ','ПРЫЖОК · УДАРНАЯ ВОЛНА'][type],wait);
if(type===1||type===3)track(target(dest,type===1?5:3.7),'mark',wait);
if(type===2){let g=group(scene,bp.x,.06,bp.z);g.rotation.y=Math.atan2(delta.x,delta.z);box(g,red,0,0,10,5,.04,20);track(g,'mark',wait);atk.dest=bp.clone().addScaledVector(delta,20).clampLength(0,15)}
}
if(!atk||atk.type===0)boss.rotation.y=Math.atan2(delta.x,delta.z);
if(!atk){if(dist>10)bp.addScaledVector(delta,dt*(1+phase*.47));return}
let {type,dest,src,start,wait}=atk,u=(t-start)/wait;
if(type===3){bp.lerpVectors(src,dest.clone().clampLength(0,15),Math.min(1,u));bp.y=7*S(pi*Math.min(1,u))}
if(u<1)return;
if(type===0){salvo(delta,phase,.19,10+phase*2);if(phase===3)salvo(delta,3,.37,8)}
if(phase>1&&P.kind===1&&type===1)salvo(delta,2,.25,12);
if(phase>1&&P.kind===3&&type===3)salvo(delta,5,.42,9);
if(phase>1&&P.kind===2&&type===1)track(ring(scene,eyes,dest.x,.16,dest.z,1,.024),'wave',1.45,null,1);
if(type===1){burst(dest,32);tone(96,24,.4,.18);if(pos.distanceTo(dest)<5)hurt(21)}
if(type===2){let k=(t-start-wait)/.62;bp.lerpVectors(src,dest,Math.min(1,k));if(pos.distanceTo(bp)<3)hurt(22);if(k<1)return}
if(type===3){bp.y=0;shake=.17;tone(130,24,.5,.21);if(pos.distanceTo(bp)<3.7)hurt(19);track(ring(scene,pink,bp.x,.15,bp.z,1,.022),'wave',1.65,null,1)}
atk=null;ready=t+(1.66-phase*.32)*100/P.speed}
function update(dt){
phase=hp>maxHP*2/3?1:hp>maxHP/3?2:3;eyes.color.set(P.laser).multiplyScalar(3+phase);
let f=new V(-S(yaw),0,-C(yaw)),right=new V(C(yaw),0,-S(yaw)),move=walkVector(f,right);
if(coop&&!life)move.setScalar(0);pos.addScaledVector(move,dt*7*(effects[1]>t?1.5:effects[4]>t?.5:1)).clampLength(0,18.7);
hero.rotation.y=yaw+pi;legs[0].rotation.x=move.length()*.58*S(t*14);legs[1].rotation.x=-legs[0].rotation.x;
if(!coop)attack(dt);else atk=squadBattle?.atk;
let sep=pos.clone().sub(bp);sep.y=0;if(bp.y<2&&sep.length()<4.6*P.size/100)pos.addScaledVector(sep.normalize(),4.6*P.size/100-sep.length()).clampLength(0,18.8);
for(let a of items){
if(a.type==='fry'){a.o.position.addScaledVector(a.v,dt);a.o.rotation.z+=dt*8;if(a.o.position.distanceTo(pos.clone().setY(2.1))<1.17){hurt(14);a.ttl=0}}
if(a.type==='wave'){a.r+=dt*7;a.o.scale.setScalar(a.r);if(Math.abs(a.o.position.distanceTo(pos)-a.r)<.55){hurt(13);a.ttl=0}}
if(a.type==='mark')a.o.scale.y=1+.25*S(t*22);a.ttl-=dt;if(a.ttl<=0){a.o.removeFromParent();if(a.type==='wave'||a.type==='mark')a.o.traverse(o=>{if(o.geometry?.type==='TorusGeometry')o.geometry.dispose()})}}
for(let i=items.length-1;i>=0;i--)if(items[i].ttl<=0)items.splice(i,1);
shake*=Math.exp(-dt*13);
cam.position.copy(pos).addScaledVector(f,-4.2).addScaledVector(right,.96);cam.position.y=2.76+Math.max(0,(P.height-100)*.022)+shake*(R()-.5);cam.position.x+=shake*(R()-.5);cam.rotation.set(pitch,yaw,0,'YXZ');cam.updateMatrixWorld();boss.updateMatrixWorld();
if(t>shot-.05){$('#aim').textContent='+';$('#aim').style.color='white'}
if(!finished&&held&&t>=shot&&effects[5]<=t&&life>0)fire();
canvas.style.transform=t<effects[6]?'rotate(180deg)':'';
$('#hud').style.boxShadow=immune-t>.46?'inset 0 0 90px #ff144d99':'none';
$('#hp').style.width=Math.max(0,hp)*100/maxHP+'%';$('#life').style.width=Math.max(0,life)+'%';$('#health').textContent=Math.max(0,life)+' HP';$('#phase').textContent='ФАЗА '+phase+' / 3　'+Math.max(0,hp)+' HP';$('#score').innerText='ОЧКИ　'+score+'\nУРОВЕНЬ　'+Math.floor(score/670+phase);
$('#fx').innerText=effects.map((e,i)=>e>t?labels[i]+' · '+Math.ceil(e-t)+' с':'').filter(Boolean).join('\n');if(t>notice)$('#pop').textContent='';
if((!coop||finished)&&(life<=0||hp<=0)){playing=false;document.exitPointerLock?.();$('#hud').hidden=true;canvas.style.transform='';wonAt=clock;
const guidedWin=hp<=0&&practice.current()==='battle';if(guidedWin)practice.success('battle');let earned=(hp<=0?200:0)+good*25;if(hp<=0)record.wins++;cashIn(earned);if(hp<=0){boss.visible=false;let p=bp.clone().setY(3);burst(p,150);for(let i=0;i<9;i++)tone(90+R()*220,21,1,.07,'sawtooth',ac.currentTime+i*.03)}else tone(240,35,1,.16,'triangle');
$('h2').textContent=hp<=0?(guidedWin?'✓ УРОК ПРОЙДЕН':'ПОБЕДА'):'ПОРАЖЕНИЕ';$('#total').textContent='ОЧКИ　'+score+'　 /　 ВЕРНЫХ ОТВЕТОВ　'+good+'　 /　 +'+earned+' ◆'}}
// Неоново — отдельные сцены города, мастерской и примерочной.
const city=new T.Scene,roomScene=new T.Scene,ui=$('#cityUI'),rooms=$('#rooms'),chart=$('#chart'),pass=composer.passes[0],solids=[],traffic=[],gems=[],people=[],gates=[],posts=[],rotors=[];
let mode='city',az=0,tilt=.068,vy=0,step=0,focus=-1,near=-1,toastUntil=0,cityTime=0,holdMouse=null,record={money:380,owned:[],won:[],gems:[],wins:0,equip:-1,drafts:[]};
try{Object.assign(record,JSON.parse(localStorage.getItem(profileKey+'neonovo.v1')||'{}'))}catch{}
const keep=()=>{try{localStorage.setItem(profileKey+'neonovo.v1',JSON.stringify(record))}catch{}$('#cash').textContent='◆ '+record.money};
function notify(s){$('#toast').textContent=s;$('#toast').hidden=false;toastUntil=performance.now()+2600}
const navy='#152645',slate='#354766',cream='#f2e6cd',coral='#f65042',aqua='#13beb5',lemon='#ffc332',sea='#1588aa',cloud='#fff2dd',ice='#9edfea',asphalt='#35405b',pave='#97a7b8',bright=glow('#fff2bb'),mint=glow('#5ffff1'),rose=glow('#ff447a'),lime=glow('#afff47');
let seed=184;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
function block(x,z,w,d,h=7){solids.push({x,z,w,d,h})}
const staticCity=group(city),D=staticCity,B=(...a)=>box(D,...a),Y=(...a)=>cyl(D,...a);
function fillSky(){
city.fog=new T.FogExp2('#ffceb1',.0085);
let sky=new T.Mesh(new T.SphereGeometry(290,48,32),new T.ShaderMaterial({uniforms:{night:{value:0},uTime:{value:0}},side:T.BackSide,depthWrite:false,vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec3 v;uniform float night;uniform float uTime;void main(){vec3 p=normalize(v);float h=max(0.,p.y);vec3 c=mix(vec3(1.,.51,.31),vec3(.09,.49,.95),smoothstep(.0,.245,h));c=mix(c,vec3(.018,.11,.48),smoothstep(.26,.9,h));float d=distance(p,normalize(vec3(-.43,.34,-1.)));c+=vec3(1.,.67,.24)*(.19/(.025+d*d)*.135+3.*(1.-smoothstep(.072,.075,d)));vec3 dusk=mix(vec3(.24,.065,.27),vec3(.008,.015,.084),smoothstep(.0,.45,h));float stars=step(.998,fract(sin(dot(floor(p.xy*580.),vec2(12.9898,78.233)))*43758.545));dusk+=vec3(.62,.87,1.)*(stars*smoothstep(.15,.55,h)+1.-smoothstep(.054,.055,d));
float n=p.x*3.4+p.z*2.7;
float bend=.28+.058*sin(n*1.6+uTime*.13)+.043*sin(3.2*p.x-uTime*.08);
float curtain=exp(-abs(h-bend)*14.)*(.57+.26*sin(22.*n+uTime*.42)+.17*cos(39.*n-uTime*.25));
dusk+=mix(vec3(.015,.13,.16),vec3(.11,.014,.21),.5+.5*sin(n))*curtain;
dusk+=vec3(.025,.065,.17)*exp(-d*6.);
c+=vec3(.2,.14,.12)*exp(-abs(h-.16-.04*sin(n*4.))*36.);
vec2 uv50=p.xz/(h+.12);
float mist=.0;
for(int j=0;j<4;j++){
 mist+=sin(uv50.x+sin(uv50.y+uTime*.035))*cos(uv50.y)*.45/float(j+1);
 uv50=mat2(1.7,-1.2,1.2,1.7)*uv50+uTime*.013;
}
c=mix(c,vec3(1.,.86,.78),smoothstep(.14,.55,mist)*.67);
dusk+=vec3(.02,.36,.33)*smoothstep(.02,.58,mist)*smoothstep(.04,.44,h);
gl_FragColor=vec4(mix(c,dusk,night),1.);

#include <tonemapping_fragment>
#include <colorspace_fragment>
}`}));
city.add(sky);city.userData.sky=sky;
city.add(new T.HemisphereLight(0xfffaff,0xb9c9ff,1.8));
let key=add(city,new T.DirectionalLight(0xffdfae,2.7),-45,72,26);key.castShadow=true;key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-58,right:58,top:58,bottom:-58,far:190});key.shadow.normalBias=.036;key.shadow.bias=-.00022;city.add(key.target);city.userData.sun=key;
}
fillSky();
function inst(g){g.updateMatrixWorld(true);let batches=new Map;g.traverse(o=>{if(!o.isMesh||o.material.map)return;let k=o.material.uuid+o.geometry.uuid;if(!batches.has(k))batches.set(k,[]);batches.get(k).push(o)});
for(let a of batches.values()){if(a.length<3)continue;let ins=new T.InstancedMesh(a[0].geometry,a[0].material,a.length);ins.castShadow=a[0].castShadow;ins.receiveShadow=true;let inv=g.matrixWorld.clone().invert();a.forEach((o,i)=>{ins.setMatrixAt(i,new T.Matrix4().multiplyMatrices(inv,o.matrixWorld));o.removeFromParent()});g.add(ins)}}
function board(p,str,x,y,z,w,h,bg,ink='#ffffff',rot=0){
let a=document.createElement('canvas');a.width=1024;a.height=Math.max(80,Math.round(1024*h/w));let c=a.getContext('2d');c.fillStyle=bg;c.fillRect(0,0,a.width,a.height);c.font='italic 1000 '+a.height*.74+'px Arial';c.fillStyle=ink;c.textAlign='center';c.textBaseline='middle';c.fillText(str,512,a.height*.55,939);let m=new T.CanvasTexture(a);m.colorSpace=T.SRGBColorSpace;m.anisotropy=4;let mesh=obj(p,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:m,toneMapped:false,transparent:bg==='transparent'}),x,y,z);mesh.rotation.y=rot;return mesh}
const places=[['Арена',0,-3,'#ff496b'],['Магазин',-20,10,'#ffc844'],['Завод',20,10,'#53ffe1'],['Набережная',0,75,'#88caff'],['Старт забега',-48,-46,'#b3ff7e'],['Колесо обозрения',50,65,'#edafff'],['Шанс',-18,57.6,'#ff84be'],['Ритм',18,57.6,'#57ffe7']];
const district=[
 ['Кофейня',46,27,'#ffc177'],['Мастерская',-46,27,'#ff815e'],['Оптика',-46,7,'#93ffda'],
 ['Дата-центр',46,-13,'#ae93ff'],['Доставка',46,7,'#7ae6ff']
];
const parcelInk=['#54fff0','#dbff56','#ffc071','#c3a2ff','#ff6991','#89cbff'];
const parcelWall=['#1b3856','#216057','#b65d36','#593782','#8b324a','#c8ddec'];
const cityLots=[],lotModels=new Map(),extensions=new Set();
let eastLimit=78,openLand,updateLand;
function plotTitle(l){
 return !l.owner?'Земля №'+(l.id+1):l.kind<0?'Участок · '+l.company:(l.building?'Стройка · ':'')+l.sign
}
function drawPlot(l){
 const g=group(city,l.x,0,l.z-7);
 const b=(...args)=>box(g,...args);
 const ink=l.kind<0?(l.owner?'#ffbf68':'#93ffa6'):parcelInk[l.neon];
 const accent=glow(ink);
 b('#26354b',0,.055,0,12.9,.12,10.8);
 for(const side of [-1,1]){
  b(accent,side*6.4,.15,0,.045,.045,10.8);
  b(accent,0,.15,side*5.36,12.8,.045,.045);
 }
 if(l.kind<0||l.building){
  for(const s of [-1,1])for(const t of [-1,1]){
   b(steel,s*5.85,.58,t*4.86,.19,1.15,.19);
   b(accent,s*5.85,1.17,t*4.86,.26,.23,.26)
  }
  for(const s of [-1,1])b(steel,s*2.7,1.22,5,.14,2.4,.17);
  board(g,plotTitle(l),0,2.25,5.08,6.32,1.25,'#101c33',ink);
  board(g,l.building?'СТРОИТЕЛЬСТВО':l.owner?'ЧАСТНАЯ ЗЕМЛЯ':'ПРОДАЁТСЯ   /   40 ₭',0,1.2,5.09,4.92,.75,'#0d162a','#ffffff');
  if(l.building){
   for(const x of [-5,0,5])for(const z of [-4,0,4])b('#d59039',x,3.8,z,.18,7.6,.18);
   for(const y of [2.4,4.8,7.2])b('#859ab1',0,y,0,10.5,.18,8.5);
   b('#e6932f',-5.8,5.2,-4,.42,10.4,.42);b('#ffca54',-.7,10,-4,14,.34,.34);
   b(steel,4,8.97,-4,.07,2,.07);b(ink,4,7.96,-4,.4,.4,.4)
  }else{
   for(let j=0;j<4;j++)b('#374c63',0,.13,-3+j*2,11,.03,.04)
  }
 }else buildBranch(l,g,accent,ink);
 inst(g);return g
}
function syncLand(list){
 const current=inside?.site>=0?list[inside.lot]:null;
 if(current&&current.owner===inside.owner&&current.kind===inside.site&&inside.design!==JSON.stringify(current)){
  const old=pos.clone(),angle=az,view=tilt;
  purge();city.add(hero);inside.model.sun.shadow.dispose();clearModel(inside.world);
  const oldTilt=inside.oldTilt,key=inside.key;
  inside=null;
  goInside({room:key,layout:{...current,catalog:currentCatalog},rebuild:true});
  if(!blocked(old.x,old.z))pos.copy(old);
  inside.oldTilt=oldTilt;az=angle;tilt=view
 }
 if(!list.length)return;
 let changes=false;
 for(const l of list){
  if(l.x>82&&!extensions.has(l.x)){
   extensions.add(l.x);eastLimit=Math.max(eastLimit,l.x+8);
   box(city,pave,l.x,-.52,0,19,1,160);
   for(const z of [34,-34])box(city,asphalt,l.x,.008,z,19,.05,9);
   for(const z of [28,8,-12,-38,-54,54])box(city,'#657889',l.x,.008,z,19,.06,2);
  }
  const old=lotModels.get(l.id);
  if(old&&old.key===JSON.stringify(l))continue;
  changes=true;
  if(old){
   old.g.traverse(m=>{if(m.isInstancedMesh)m.dispose()});
   clearModel(old.g);
   const i=solids.findIndex(s=>s.plot===l.id);if(i>=0)solids.splice(i,1)
  }
  cityLots[l.id]=l;
  places[8+l.id]=[plotTitle(l),l.x,l.z,l.kind<0?'#99ffc1':parcelInk[l.neon]];
  if(l.kind>=0){
   solids.push({plot:l.id,x:l.x,z:l.z-7,w:12,d:10,h:16});
   if(mode==='city'&&!inside&&!orbit.space()&&Math.abs(pos.x-l.x)<6.5&&Math.abs(pos.z-l.z+7)<5.5)pos.z=l.z;
  }
  lotModels.set(l.id,{key:JSON.stringify(l),g:drawPlot(l)})
 }
 if(changes){
  pathGrid=null;navStamp=0;trail();if(!chart.hidden)mapEntries();
  updateLand?.(list)
 }
}
let currentCatalog;

let inside=null,offers=[],openDesk,makeApartment;
function buildBranch(l,g,accent,ink){
 const title=l.sign,i=l.kind,h=[7,8,7.5,14,9][i],wall=parcelWall[l.facade];
 const b=(...args)=>box(g,...args);
 b(wall,0,h/2,0,12,h,10);
 if(l.style===1){
  for(let n=-5;n<=5;n++)if(Math.abs(n)>1)b(wall,n,h*.5,5.34,.26,h,.46)
 }else if(l.style===2){
  for(let s of [-1,1])for(let n=0;n<3;n++){
   b(wall,s*(6-n*.43),h*.52,5.34,.34,h+n*.58,.64);
   b(accent,s*(6-n*.43),h*.52,5.69,.06,h+n*.58,.06)
  }
  for(let n=0;n<3;n++)b(wall,0,h+n*.36,4,10-n*2,.4,2.1)
 }else{b(accent,0,4.35,5.76,12,.07,1.4);b(wall,0,.4,5.18,12,.52,.33)}

 b('#263956',0,h+.25,0,12.5,.5,10.5);
 b(accent,0,h+.53,0,12.5,.08,10.5);
 for(let s of [-1,1]){
  b(l.style===0?'#377c98':'#274363',s*3.86,2.1,5.08,4.04,3.8,.16);
  b(accent,s*3.92,3.78,5.19,3.77,.08,.08);
  b(accent,s*3.92,.62,5.19,3.77,.09,.08);
  for(let n=0;n<3;n++)b(i===0?bright:accent,s*(2.84+n*.94),2.96,5.17,.43,.22,.07);
  for(let n=0;n<5;n++)b(steel,s*(1.9+n*.98),2.1,5.22,.065,3.8,.11);
  b(accent,s*1.54,2.08,5.18,.13,4.16,.22);
  b(accent,s*5.96,h/2,5,.12,h,.16);
  b('#111928',s*.73,2.03,5.11,1.42,4,.21);
  b(cream,s*.19,1.7,5.25,.06,.7,.07);
  for(let y=2;y<h-1;y+=2)for(let k=-3;k<=3;k++)b(k%2?'#314866':accent,s*6.02,y,k*1.24,.11,1.1,1);
 }
 b(accent,0,4.13,5.24,3.2,.12,.19);
 board(g,'№'+(l.id+1)+'   /   '+district[i][0]+'   /   '+(l.active?'ОТКРЫТО':'ПАУЗА'),0,3.54,5.42,3,.54,'#0b1429',ink);
 board(g,title.toUpperCase(),0,5.35,5.78,10,1.71,'#0b1429',ink);
 ring(g,accent,0,.09,7,1.7,.06);
 if(i===0){
  for(let n=-7;n<=7;n++)b(n%2?cream:'#e35254',n*.8,4.38,5.94,.8,.2,1.97).rotation.x=.23;
  cyl(g,cream,0,h+1.6,0,1.56,2,1.21);cyl(g,'#603827',0,h+2.63,0,1.44,.05,1.44);
  const handle=ring(g,cream,1.51,h+1.68,0,.76,.22);handle.rotation.x=0;
 }else if(i===1){
  const wheel=ring(g,accent,0,h+2.1,0,1.51,.39);wheel.rotation.x=0;
  for(let k=0;k<10;k++){const a=k*pi/5;b(accent,1.93*S(a),h+2.1+1.93*C(a),0,.57,.72,.7).rotation.z=-a}
 }else if(i===2){
  for(let s of [-1,1]){const lens=ring(g,accent,1.64*s,h+2,0,1.35,.17);lens.rotation.x=0}
  b(cream,0,h+2,0,.64,.2,.3)
 }else if(i===3){
  for(let n=-5;n<=5;n++)b(accent,n,9.91,5.08,.22,4+S(n*5)*2,.1);
  for(let s of [-1,1]){cyl(g,steel,s*4,h+2,0,.09,4,.09);orb(g,rose,s*4,h+4,0,.3,.3,.3)}
 }else{
  for(let n=-1;n<=1;n++){const y=h+2+(n?0:2.4);b('#c78552',n*2.7,y,0,2.6,2.7,2.6);b(accent,n*2.7,y,0,.4,2.75,2.68)}
 }
}

B(sea,0,-1.47,0,410,2,410);B(pave,0,-.52,-3,164,1,166);B(promenadeSurface(),0,-.118,10,57,.23,52);
for(let s of [-1,1])for(let x of [6.9,7.36])B(x===6.9?cream:aqua,x*s,.013,12,.19,.02,43);
for(let r of [3.5,4,5.6])ring(D,r===4?cream:aqua,0,.026,10,r,.049);
for(let i=0;i<8;i++){let g=group(D,0,.01,10);g.rotation.y=i*pi/4;box(g,cream,0,0,4.87,.17,.028,1)}
// Уличная сетка
const streetSurface=wetStreet();
for(let dir=0;dir<2;dir++)for(let n of [-72,-34,34,72]){
let g=group(D);g.rotation.y=dir*pi/2;box(g,streetSurface,n,.005,0,9,.044,158);for(let s of [-1,1]){box(g,cream,n+s*4.29,.033,0,.12,.02,158);box(g,slate,n+s*4.6,.049,0,.36,.1,158)}
for(let j=-76;j<78;j+=4)box(g,lemon,n,.04,j,.108,.02,2);
for(let i of [-65,-42,-26,0,26,42,65])for(let j=-4;j<=4;j++)box(g,cream,n+j*.91,.06,i,.51,.025,2.47);
}
const glass=['#296293','#2e4372','#377f9b','#483e72'],sides=['#e7d4be','#c9deed','#7793ab','#ffc796'];
import {facades,panorama} from './skyline.js?v=30';
const windows=facades(glass);
function tower(x,z,w,d,h,i,solid=true){
let g=group(D,x,0,z),c=windows[i%4],wall=sides[(i+1)%4];if(solid)block(x,z,w+.45,d+.45,h);
box(g,c,0,h/2,0,w,h,d);box(g,navy,0,1.6,0,w+.4,3.2,d+.4);
for(let y=3.25;y<h;y+=3.14)box(g,wall,0,y,0,w+.16,i%2?.21:.51,d+.16);
for(let s of [-1,1]){for(let v of [-1,1])box(g,wall,s*w*.478,h*.5,v*d*.484,.69,h,.69);
if(solid){for(let j=-2;j<=2;j++){box(g,slate,w*j*.162,h/2,s*d*.5,.13,h,.15);box(g,slate,s*w*.5,h/2,d*j*.162,.15,h,.13)}
for(let j=-2;j<=2;j++)for(let l=0;l<3;l++)if(rand()>.58)box(g,bright,w*j*.16,4.7+3.14*l,s*(d/2+.03),w*.129,1.38,.05);
box(g,i%2?mint:bright,0,2.97,s*(d/2+.25),w,.12,.12)}}
box(g,slate,0,h+.25,0,w+.44,.55,d+.44);box(g,wall,0,h+1,0,w*.5,1.66,d*.5);
if(i%3===0){cyl(g,slate,0,h+3,0,.21,6,.21);orb(g,rose,0,h+6,0,.44,.44,.44)}}
for(let i=0;i<74;i++){let u=i*2*pi/74,r=108+rand()*39;if(S(u)*r>80&&Math.abs(C(u)*r)<92)continue;tower(S(u)*r,C(u)*r,9+rand()*8,8+rand()*7,11+rand()*49,i,false)}
for(let x of [-62,-46,-22,0,22,46,62])for(let z of [-62,-46,-20,0,20,46,62]){
if(Math.abs(x)<34&&z>=-20&&z<=20||x<0&&z<-39&&x<-39||z===62||z===46&&(x===0||x===46||Math.abs(x)===22)||x===0&&z<-35)continue;
if(Math.abs(x)===46&&[-20,0,20].includes(z)||Math.abs(x)===62&&[-20,0,20].includes(z)||Math.abs(x)===22&&z<-35)continue;
tower(x,z,10+rand()*3,10+rand()*3,8+rand()*(z>0?16:30),Math.floor(rand()*20))}
function palm(x,z,h=6){let g=group(D,x,0,z);cyl(g,'#966551',0,h*.5,0,.37,h,.37);cyl(g,cream,0,.32,0,1.93,.64,1.93);cyl(g,'#256d54',0,.69,0,1.64,.18,1.64);
for(let i=0;i<9;i++){let l=group(g,0,h,0);l.rotation.y=i*2.4;let c=['#269976','#197c64','#66b548'][i%3];let a=orb(l,c,0,.43,1.09,.94,.29,2.74);a.rotation.x=-.37;orb(l,c,0,.52,2.64,.76,.237,1.76).rotation.x=.58}
block(x,z,1.43,1.43,h)}
function lamp(x,z){Y(navy,x,2.25,z,.15,4.5,.15);Y(mint,x,4.25,z,.29,1,.29);Y(navy,x,4.84,z,.58,.14,.58);Y(steel,x,.32,z,.51,.62,.51)}
for(let s of [-1,1]){for(let z of [-7,6,16,27])palm((z===16?8.7:10.3)*s,z,(z===16?8:5.5)+rand()*2);for(let z=-67;z<76;z+=13){lamp(28*s,z);if(Math.abs(z)>37)palm(s*39.92,z)}
for(let x=-62;x<69;x+=11){if(Math.abs(x)>14)lamp(Math.abs(x-46)<3&&s===1?52:x,s*28);if(Math.abs(x)>11)palm(x,64,5+rand()*3)}}
function bench(x,z){for(let n=-2;n<=2;n++)B('#b76a45',x,.66,z+n*.19,3.66,.14,.158);for(let s of [-1,1])B(slate,x+s*1.43,.3,z,.18,.6,.87);B('#ad633f',x,1.19,z-.48,3.66,.57,.11);block(x,z,3.7,1,1.48)}
for(let s of [-1,1])for(let z of [14,21,26])bench(s*16,z);
function gate(i){
let [name,x,z,c]=places[i],g=group(D,x,0,z);let color=[rose,gold,mint][i];
box(g,navy,0,2.77,-1.46,6.8,5.55,1.2);box(g,'#203458',0,2.59,-.76,5.8,5.17,.23);
for(let s of [-1,1]){box(g,color,s*3,2.58,-.52,.146,5.18,.19);box(g,steel,s*3.42,2.7,-.64,.47,5.42,.51);box(g,color,s*.11,2.22,-.48,.06,4.4,.09)}
box(g,color,0,5.19,-.51,6.12,.15,.17);
board(g,name.toUpperCase(),0,6.73,i?-.28:1.55,i?11.8:13,i?2.45:3.29,'#14223e',c);
let marker=group(city,x,1.5,z+.75);gates.push(marker);let o=obj(marker,new T.OctahedronGeometry(.48),color,0,0,0);o.scale.y=1.38;ring(g,color,0,.066,.84,1.6,.052);
for(let j=0;j<3;j++)for(let s of [-1,1])box(g,cream,s*.474,.035,3+j*1.21,1.19,.03,.225).rotation.y=-s*.48}
for(let i=0;i<3;i++)gate(i);
block(0,-14,22,19,15);
for(let [h,r,c,y] of [[8,23,navy,4],[1,24,coral,8],[.23,24.3,rose,8.65],[3,21,slate,10.22],[.6,22,cream,12],[.2,22,rose,12.41],[1.6,19,navy,13.2]])Y(c,0,y,-15,r,h,r);
for(let i=0;i<24;i++){if(i===0||i===1||i===23)continue;let g=group(D,0,0,-15);g.rotation.y=pi*i/12;box(g,coral,0,5,11.38,.87,10,1.15).rotation.x=.23;box(g,rose,0,9.91,10.47,.12,2.45,.32)}
for(let r of [2.83,3.2])ring(D,r>3?rose:cream,0,16.3,-9,r,.124).rotation.x=0;
for(let s of [-1,1])B(cream,s*.65,16.3,-8.92,.59,3.83,.38).rotation.z=s*.62;
for(let s of [-1,1]){let x=s*20;block(x,2,15,14,10);B(s>0?slate:cream,x,4,2,15,8,14);B(navy,x,4,9,14.7,6.93,.23);B(s>0?aqua:lemon,x,8,2,15.72,.66,14.73);
for(let i of [-1,1]){B(s>0?mint:gold,x+6*i,4,9.31,.18,6.32,.19);B(ice,x+4.8*i,3,9.21,1.52,4.7,.11)}
if(s>0){for(let j=0;j<3;j++){let h=12+2*j;Y(slate,x-4+j*4,h/2,0,2.32,h,2.32);for(let k=0;k<3;k++)Y(k===1?mint:aqua,x-4+j*4,h-1-k,0,2.41,.53,2.41)}
B(cream,x,10.29,6,5.21,3.97,3.01);B(navy,x,10.3,7.62,4.42,2.42,.31);for(let j of [-1,1])B(mint,x+j,10.43,7.84,.62,1.18,.16)}
else{for(let i=-7;i<=7;i++){let g=group(D,x+i*.99,5.19,9.49);box(g,i%2?cream:coral,0,0,0,.99,.22,1.91).rotation.x=.27}
let shoe=group(D,x,10,4);shoe.rotation.z=-.22;box(shoe,coral,-1,.54,0,3.47,3,2.35);box(shoe,coral,1,0,0,4.2,1.87,2.35);box(shoe,cream,.32,-1,0,6.56,.63,2.53);box(shoe,lemon,0,.24,1.23,3,.46,.17).rotation.z=.34}}


// Парк, гавань и колесо обозрения
B('#62ac78',-53,.028,-53,28,.04,28);
for(let i=0;i<17;i++){let u=i*2.4,x=-53+S(u)*12,z=-53+C(u)*12;Y('#896049',x,1.8,z,.41,3.6,.41);orb(D,i%2?'#3b9767':'#9bb541',x,4,z,4.36,5,4.36);block(x,z,.81,.81,4)}
Y(cream,-53,.44,-53,10,.88,10);Y(aqua,-53,.9,-53,9.23,.12,9.23);Y(cream,-53,1.59,-53,1.65,3,1.65);Y(ice,-53,3.09,-53,4,.26,4);block(-53,-53,9,9,2);
for(let i=-16;i<=16;i++){B('#97634a',i*4,.51,79,.21,1,.21);B(cream,i*4,.98,79,4.1,.118,.121);if(i%3===0)bench(i*4,76)}
for(let i=-4;i<=4;i++){let g=group(D,i*15,-.1,89+rand()*9);box(g,cream,0,0,0,7,1.35,2.4);box(g,slate,0,1.12,0,.131,9,.131);spike(g,i%2?coral:cream,1,3.12,0,1.82,5.64,.23).scale.z=.09}
let wheel=group(city,50,12.4,68);for(let r of [9.5,10.43])ring(wheel,r===9.5?mint:cream,0,0,0,r,.122).rotation.x=0;
for(let i=0;i<14;i++){let g=group(wheel);g.rotation.z=i*pi/7;box(g,cream,0,5,0,.106,10,.14);let car=group(g,0,10,0);box(car,[lemon,coral,aqua][i%3],0,0,0,2.07,1.72,1.72);box(car,navy,0,.2,-.91,1.72,.88,.14);rotors.push(car)}
for(let s of [-1,1])B(slate,50+3*s,6,68,.91,14,.91).rotation.z=s*.46;block(50,68,12,2,12);
for(let j=0;j<20;j++){let g=group(city),s=j%2?1:-1;box(g,[coral,cream,lemon,aqua,navy][j%5],0,.69,0,1.94,.76,4.13);box(g,navy,0,1.27,-.23,1.7,.74,2.44);box(g,ice,0,1.31,1,1.4,.48,.1);for(let i of [-1,1]){box(g,bright,i*.65,.72,2.1,.46,.22,.11);box(g,rose,i*.65,.72,-2.1,.45,.21,.08);for(let k of [-1,1])cyl(g,black,i,.45,k*1.23,.78,.28,.78).rotation.z=pi/2}batch(g);traffic.push(g)}
for(let i=0;i<18;i++){let g=group(city),col=[coral,lemon,navy,aqua,slate][i%5];let coat=group(g);soft(coat,col,0,1.28,0,.79,.87,.49,.13);soft(coat,['#d18860','#f2bf8e','#734435'][i%3],0,1.99,0,.68,.67,.59);soft(coat,i%2?navy:cream,0,2.29,0,.736,.245,.663);soft(coat,navy,0,2.028,.304,.668,.149,.076);box(coat,ice,0,2.041,.349,.53,.031,.023);soft(coat,steel,0,1.28,-.309,.53,.62,.22);box(coat,cream,0,1.38,-.426,.33,.06,.02);box(coat,cream,0,1.31,.26,.061,.678,.047);let feet=[];for(let s of [-1,1]){soft(coat,col,s*.47,1.266,0,.227,.793,.352);soft(coat,black,s*.47,.88,.059,.212,.21,.23);let f=group(g,s*.2,.87,0);box(f,navy,0,-.418,0,.32,.88,.31);box(f,cream,0,-.78,.086,.34,.21,.52);feet.push(f)}batch(coat);g.scale.setScalar(.85);people.push({g,feet})}
for(let [x,z] of [[0,18],[0,11],[0,4],[-6,14],[6,14],[-13,12],[13,12],[-20,18],[20,18],[-26,0],[26,0],[0,33],[0,43],[0,56],[0,66],[0,75],[-49,-47],[50,64],[-45,42],[55,-38],[-20,-30],[20,-30],[0,-43],[0,-61]]){
let g=group(city,x,1,z);cyl(g,gold,0,0,0,.81,.174,.81).rotation.x=pi/2;ring(g,lemon,0,0,.111,.319,.054).rotation.x=0;box(g,lemon,0,0,.111,.221,.221,.04).rotation.z=.785;g.visible=!record.gems.includes(gems.length);gems.push(g)}

inst(D);
const foot=new T.Mesh(new T.CircleGeometry(.65,32),new T.MeshBasicMaterial({color:0x101530,transparent:true,opacity:.31,depthWrite:false}));foot.rotation.x=-pi/2;city.add(foot);
const targetFlag=group(city);for(let i=0;i<9;i++){let a=group(targetFlag);for(let s of [-1,1])box(a,lime,s*.18,0,0,.46,.05,.14).rotation.y=-s*.56;posts.push(a)}
function enterScene(s){document.activeElement?.blur();cam.fov=s===city?70:54;pass.scene=s;pass.camera=cam;cam.clearViewOffset();cam.far=s===city?360:140;cam.updateProjectionMatrix();bloom.strength=s===city?.27:s===roomScene?.27:P.glare/100;resize()}
function cashIn(n){record.money+=n;keep()}
function chirp(n=700){if(ac?.state==='running')tone(n,n*1.45,.16,.054,'triangle')}
let savedPos=new V(0,0,28),savedAz=0;
function release(){resetTouch();keys={};held=false;drag=holdMouse=null;if(document.pointerLockElement)document.exitPointerLock()}
function home(){release();near=-1;mode='city';playing=false;wonAt=null;q=null;ui.classList.remove('indoor');rooms.hidden=chart.hidden=true;document.body.classList.add('hub');main.classList.remove('menu');canvas.style.transform='';$('#end').hidden=$('#hud').hidden=true;$('#clip').pause();city.add(hero);hero.visible=true;weapon.visible=false;pos=hero.position;pos.copy(savedPos);pos.y=0;vy=0;az=savedAz;hero.rotation.y=az+pi;enterScene(city);keep();trail()}
function leave(){savedPos.copy(pos);savedAz=az;release();chart.hidden=true;$('#toast').hidden=true}
function lobby(custom=false){
 const label=$('#menuTopic');label.textContent='Загружаем тему…';
 reborn.lesson({preview:true}).then(c=>{label.textContent='Тема · '+c.topic+(c.empty?' · нет задач с ответами':'')}).catch(()=>{label.textContent='Тема будет проверена перед вопросом'});
 if(riding)cityEvent(5);leave();mode='arena';scene.add(hero);weapon.visible=true;document.body.classList.remove('hub');main.classList.add('menu');$('#spin').hidden=$('section').hidden=$('#tag').hidden=false;legs.forEach(l=>l.rotation.x=0);selectTab(custom?0:2);enterScene(scene);playClip()}
function backTown(){cleanupTeam();$('#again').onclick=start;wear(record.equip);main.querySelectorAll('u').forEach(el=>el.remove());if(mode!=='arena')return;for(let a of [...items,...bits])a.o.removeFromParent();items.length=bits.length=0;$('#hud').classList.remove('paused');$('article').hidden=true;$('#pop').textContent='';legs.forEach(l=>l.rotation.x=0);home()}
$('#returnCity').onclick=backTown;$('#outfit').onclick=()=>lobby(true);
function visit(i){if(mode!=="city"||!chart.hidden)return;if(inside){if(near===99)openDesk();return}
if(i===5050)return enterUniversity();if(i>=8){release();if(cityLots[i-8]?.kind<0||cityLots[i-8]?.building)return openLand(i-8);emit({type:'move',place:'city',x:pos.x,y:pos.y,z:pos.z,a:hero.rotation.y,color:P.hood,hat:P.cap});emit({type:'site',target:i-8});return}
if(i>=6)return activity(i);if(i>2)return cityEvent(i);if(i===0)lobby();else if(i===1)shop();else if(i===2)factory()}
$('#call').onclick=()=>mode==='club'?openSeat50(seat):visit(near);
function route(i){if(i>=0&&!chart.hidden)tour51.mapped();focus=i;closeChart();trail()}
function trail(){let el=$('#trail');el.innerHTML='<strong>Маршрут</strong><span>Победы '+record.wins+'　•　Задачи '+record.won.length+'/5</span>';for(let i of race>=0?[]:focus<0?[0,1,2,6,7]:[focus]){let b=document.createElement('button');b.innerHTML='<em style="color:'+places[i][3]+'">◆</em> '+places[i][0]+' <output style="float:right"></output>';b.dataset.point=i;b.onclick=()=>route(focus===i?-1:i);el.append(b)}if(race>=0){let b=document.createElement('button');b.textContent='Завершить забег';b.onclick=()=>{race=-1;trail()};el.append(b)}if(focus>=0)el.insertAdjacentHTML('beforeend','<span>Нажми ещё раз для отмены</span>')}
// Street navigation. Build a clearance grid once per change of building footprints.
let pathGrid,navLine=[],navStamp=0,navTarget=-1,mapFilter='all',radarTime=0;
function streetGrid(){
 if(orbit.space()){
  const w=157,h=157,blocked=new Uint8Array(w*h),{walls}=orbit.district();
  for(let i=0;i<w*h;i++){
   const x=i%w-78,z=Math.floor(i/w)-78;
   if(Math.max(Math.abs(x),Math.abs(z))>39||walls.some(b=>Math.abs(x-b.x)<b.r+.3&&Math.abs(z-b.z)<b.r+.3))blocked[i]=1
  }
  return {w,h,blocked}
 }
 const w=eastLimit+79,h=156,blocked=new Uint8Array(w*h);
 for(const b of solids){
  for(let z=Math.max(0,Math.floor(b.z-b.d/2+77.45));z<=Math.min(h-1,Math.ceil(b.z+b.d/2+78.55));z++)
   for(let x=Math.max(0,Math.floor(b.x-b.w/2+77.45));x<=Math.min(w-1,Math.ceil(b.x+b.w/2+78.55));x++)
    if(Math.abs(x-78-b.x)<=b.w/2+.56&&Math.abs(z-78-b.z)<=b.d/2+.56)blocked[z*w+x]=1;
 }
 return {w,h,blocked}
}
function directions(tx,tz){
 const {w,h,blocked}=pathGrid??=streetGrid(),cap=w*h;
 const start=clamp(Math.round(pos.z)+78,0,h-1)*w+clamp(Math.round(pos.x)+78,0,w-1);
 const queue=new Int32Array(cap),prev=new Int32Array(cap).fill(-1);
 let front=0,tail=0,best=start,bestDist=Infinity;
 queue[tail++]=start;prev[start]=start;
 while(front<tail){
  const k=queue[front++],x=k%w,z=Math.floor(k/w);
  const dist=(x-78-tx)**2+(z-78-tz)**2;
  if(dist<bestDist){best=k;bestDist=dist;if(dist<.7)break}
  for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
   const j=k+dx+dz*w;
   if(x+dx<0||x+dx>=w||z+dz<0||z+dz>=h||blocked[j]||prev[j]>=0)continue;
   if(dx&&dz&&(blocked[k+dx]||blocked[k+dz*w]))continue;
   prev[j]=k;queue[tail++]=j
  }
 }
 const points=[];
 for(let k=best;k!==start;k=prev[k])points.push([k%w-78,Math.floor(k/w)-78]);
 points.push([pos.x,pos.z]);points.reverse();
 const line=[points[0]];
 for(let i=1;i<points.length;){
  const [x,z]=line.at(-1);
  let j=i;
  for(let k=i+1;k<points.length&&k<i+28;k++){
   const dx=points[k][0]-x,dz=points[k][1]-z,steps=Math.ceil(Math.hypot(dx,dz)*3);
   let clear=true;
   for(let t=1;t<=steps;t++)if(blocked[(Math.round(z+dz*t/steps)+78)*w+Math.round(x+dx*t/steps)+78]){clear=false;break}
   if(!clear)break;j=k
  }
  line.push(points[j]);i=j+1
 }
 return line
}
const guide=$('#guide');
guide.onclick=()=>{focus=-1;navLine=[];trail()};
function navigation(u){
 const shipment=orbit.destination();
 const dest=race>=0?['Забег',...course[race]]:shipment?[shipment.name,shipment.x,shipment.z]:places[focus];
 targetFlag.visible=!!dest;guide.hidden=!!shipment||!dest||!chart.hidden||riding;
 if(!dest){navLine=[];navTarget=-1;return}
 const [name,x,z]=dest,key=x+','+z;
 if(key!==navTarget||u>=navStamp||!pathGrid){
  navLine=directions(x,z);navTarget=key;navStamp=u+.55
 }
 if(Math.hypot(x-pos.x,z-pos.z)<3&&race<0){targetFlag.visible=false;if(!shipment)focus=-1;trail();guide.hidden=true;return}
 let pts=[[pos.x,pos.z],...navLine.slice(1)];
 while(pts.length>2&&Math.hypot(pts[1][0]-pos.x,pts[1][1]-pos.z)<1.15)pts.splice(1,1);
 let length=0,j=0;
 targetFlag.position.set(0,.17,0);targetFlag.rotation.y=0;
 for(let k=1;k<pts.length;k++){
  const [ax,az0]=pts[k-1],dx=pts[k][0]-ax,dz=pts[k][1]-az0,l=Math.hypot(dx,dz);
  while(j<posts.length){
   const t=1.1+j*1.52+(u*2.7)%1.52-length;
   if(t>l||!l)break;
   const o=posts[j++];o.visible=true;o.position.set(ax+dx*t/l,.03,dz*t/l+az0);o.rotation.y=Math.atan2(-dx,-dz)
  }
  length+=l
 }
 for(;j<posts.length;j++)posts[j].visible=false;
 guide.querySelector('span').textContent=name+' · '+Math.ceil(length)+' м';
 const next=pts[1]||[x,z];if(shipment)orbit.point(next,az,length);guide.querySelector('svg').style.transform='rotate('+(Math.atan2(next[0]-pos.x,pos.z-next[1])+az)+'rad)'
}
function mapSize(big,n){return big?[n/Math.max(90,(eastLimit+102)/2),Math.max(0,(eastLimit-78)/2),0]:[n/41,pos.x,pos.z]}
function listed(i){
 const l=cityLots[i-8];
 const query=$('#mapFind').value.trim().toLowerCase();
 const type=i<8?'city':!l?.owner?'free':'biz';
 if(mapFilter!=='all'&&mapFilter!==type)return false;
 return !query||[places[i][0],l?.company,l?.sign,l&&'№'+(i-7),district[l?.kind]?.[0]].join(' ').toLowerCase().includes(query)
}
function mapEntries(){
 const dest=$('#dest');dest.replaceChildren();
 const rows=places.map(([s,x,z,c],i)=>({s,c,i,d:Math.ceil(Math.hypot(pos.x-x,pos.z-z))})).filter(v=>listed(v.i)).sort((a,b)=>a.d-b.d);
 for(const {s,c,i,d} of rows){
  const b=document.createElement('button'),l=cityLots[i-8];
  b.style.setProperty('--pin',c);b.dataset.at=i;
  const title=document.createElement('span');title.textContent=s;
  const detail=document.createElement('small');detail.textContent=l?'№'+(i-7)+' · '+(!l.owner?'Свободно · 40 ₭':l.building?'Стройка':l.kind<0?'Частная земля':district[l.kind][0]+' · '+(l.active?'Открыто':'Закрыто')):'Городская локация';
  title.append(detail);const metres=document.createElement('output');metres.textContent=d+' м';
  b.append(title,metres);b.onclick=()=>route(i);dest.append(b)
 }
 if(!rows.length)dest.textContent='Ничего не найдено. Измени запрос или фильтр.';
 mapDraw(true)
}
function mapDraw(big){
 const m=$(big?'#bigmap':'#radar'),ctx=m.getContext('2d'),n=m.width/2,[k,x,z]=mapSize(big,n);
 ctx.save();ctx.fillStyle='#0c2434';ctx.fillRect(0,0,n*2,n*2);
 ctx.translate(n-k*x,n-k*z);ctx.scale(k,k);
 ctx.fillStyle='#152137';ctx.fillRect(-82,-86,eastLimit+86,166);
 transit.paint(ctx);ctx.fillStyle='#15423f';ctx.fillRect(-67,-67,28,28);
 ctx.fillStyle='#2d405b';for(const v of [-72,-34,34,72]){ctx.fillRect(v-4,-80,8,160);ctx.fillRect(-79,v-4,eastLimit+81,8)}
 ctx.lineWidth=.25;ctx.strokeStyle='#6583a12b';
 for(let i=-80;i<=eastLimit;i+=10){ctx.beginPath();ctx.moveTo(i,-84);ctx.lineTo(i,80);ctx.stroke()}
 for(let i=-80;i<=80;i+=10){ctx.beginPath();ctx.moveTo(-82,i);ctx.lineTo(eastLimit,i);ctx.stroke()}
 for(const b of solids)if(b.w>3){
  ctx.fillStyle=b.plot!==undefined?'#385366':'#25344a';ctx.strokeStyle='#54749688';
  ctx.fillRect(b.x-b.w/2,b.z-b.d/2,b.w,b.d);ctx.strokeRect(b.x-b.w/2,b.z-b.d/2,b.w,b.d)
 }
 function dot(x,z,r,c){ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,z,r,0,2*pi);ctx.fill()}
 for(const g of gems)if(g.visible)dot(g.position.x,g.position.z,.49,'#ffd678');
 if(navLine.length){
  ctx.beginPath();ctx.moveTo(pos.x,pos.z);navLine.slice(1).forEach(pt=>ctx.lineTo(...pt));ctx.strokeStyle='#ceff66';ctx.lineWidth=1.08;ctx.lineJoin='round';ctx.stroke()
 }
 for(let i=0;i<places.length;i++){
  const [s,a,b,c]=places[i];if(big&&!listed(i))continue;
  const r=i===focus?3.5:i<8?2.45:1.75;
  dot(a,b,r+1.5,c+'36');dot(a,b,r+.44,'#0b1426');dot(a,b,r,c);
  if(big){
   const label=i>=8?'№'+(i-7):s;
   ctx.font='bold 3.65px system-ui';ctx.textAlign='center';ctx.lineWidth=1.6;ctx.strokeStyle='#101829';
   ctx.strokeText(label,a,b-3.7);ctx.fillStyle='#ebf7ff';ctx.fillText(label,a,b-3.7)
  }
 }
 if(race>=0)dot(...course[race],2.7,'#cfff74');
 for(const p of roster)if(p.id!==myId&&p.place==='city')dot(p.x,p.z,1.3,'#40fff1');
 ctx.translate(pos.x,pos.z);ctx.rotate(-az);dot(0,0,5,'#cfff752e');ctx.fillStyle='#eeffdc';ctx.beginPath();ctx.moveTo(0,-3.6);ctx.lineTo(2.5,2.7);ctx.lineTo(0,1.6);ctx.lineTo(-2.5,2.7);ctx.closePath();ctx.fill();ctx.restore()
}
function closeChart(){chart.hidden=true;$('#mapFind').blur()}
function toggleMap(){
 if(riding||inside)return;toggleChat(false);if(!chart.hidden)return closeChart();
 release();chart.hidden=false;mapEntries()
}
$('#mapKey').onclick=$('#radar').onclick=toggleMap;$('#closeMap').onclick=closeChart;
$('#mapFind').oninput=mapEntries;
for(const b of chart.querySelectorAll('[data-filter]'))b.onclick=()=>{
 mapFilter=b.dataset.filter;
 chart.querySelectorAll('[data-filter]').forEach(x=>x.classList.toggle('picked',x===b));mapEntries()
};
$('#bigmap').onclick=e=>{
 const r=e.currentTarget.getBoundingClientRect(),[k,x,z]=mapSize(true,1);
 const a=x+((e.clientX-r.left)/r.width*2-1)/k,b=z+((e.clientY-r.top)/r.height*2-1)/k;
 let result=-1,d=8;
 places.forEach(([,px,pz],i)=>{const l=Math.hypot(a-px,b-pz);if(l<d&&listed(i)){result=i;d=l}});
 if(result>=0)route(result)
};
window.addEventListener('keydown',e=>{if(!chart.hidden&&document.activeElement===$('#mapFind')){
 e.stopImmediatePropagation();
 if(e.key==='Escape')closeChart();
 if(e.key==='Enter')$('#dest button')?.click()
}},true);

function townFrame(dt){skyline(clock,fidelity,cam);metropolis.frame(clock,fidelity,pos,record.night);
cityTime+=dt;let u=cityTime;wheel.rotation.z=u*.16;rotors.forEach((g,i)=>g.rotation.z=-wheel.rotation.z-i*pi/7);
traffic.forEach((g,i)=>{let v=(i*41+u*(8+i%4))%156-78,s=i%2?1:-1,r=(i%4<2?34:-34)+s*2.08;g.position.set(i<10?r:v*s,0,i<10?v*s:r);const distance=g.position.distanceToSquared(cam.position);g.visible=distance>13&&distance<[1800,3900,10500][fidelity];g.rotation.y=(i<10?0:pi/2)+(s<0?pi:0)});
people.forEach(({g,feet},i)=>{g.visible=g.position.distanceToSquared(cam.position)<[870,2150,7500][fidelity];let v=S(u*.115+i*2.3),s=i%2?1:-1;g.position.set(i<8?s*(8+i*.16):24*v,0,i<8?13+v*12:i*2.6+7);g.rotation.y=(i<8?0:pi/2)+(C(u*.115+i*2.3)<0?pi:0);feet[0].rotation.x=.42*S(u*7+i);feet[1].rotation.x=-feet[0].rotation.x});
if(transit.travel(dt)){hero.visible=false;return}if(riding)keys={};let forward=new V(-S(az),0,-C(az)),side=new V(C(az),0,-S(az)),move=riding?new V():walkVector(forward,side);
if(keys.Space&&pos.y===0)vy=8;vy-=22*dt;pos.y=Math.max(0,pos.y+vy*dt);
let d=dt*(transit.active()?18:keys.ShiftLeft||keys.ShiftRight?15:8.6);
for(let axis of ['x','z']){let old=pos[axis];pos[axis]=clamp(old+move[axis]*d,-78,axis==='x'?eastLimit:77.9);for(let b of solids)if(pos.y<b.h&&Math.abs(pos.x-b.x)<b.w/2+.45&&Math.abs(pos.z-b.z)<b.d/2+.45){pos[axis]=old;break}}
if(move.lengthSq()){let a=Math.atan2(move.x,move.z)-hero.rotation.y;hero.rotation.y+=Math.atan2(S(a),C(a))*Math.min(1,dt*17);step+=d*1.36}
legs[0].rotation.x=pos.y>.1?.65:transit.active()?.14:move.length()*.75*S(step);legs[1].rotation.x=-legs[0].rotation.x;body.position.y=.044*Math.abs(S(step))+.016*S(u*4);foot.position.set(pos.x,.115,pos.z);
let pivot=pos.clone().setY(2.73+pos.y*.72),back=forward.clone().multiplyScalar(-C(tilt)).setY(S(tilt)),len=cam.aspect<1?9.8:7.8;
for(let l=.3;l<=len;l+=.21){let x=pivot.x+l*back.x,z=pivot.z+l*back.z;if(solids.some(b=>Math.abs(x-b.x)<b.w/2+.31&&Math.abs(z-b.z)<b.d/2+.31&&pivot.y+l*back.y<b.h+.22)){len=Math.max(.4,l-.27);break}}
hero.visible=!riding&&len>1.3;cam.position.copy(pivot).addScaledVector(back,len);cam.lookAt(pivot);city.userData.sky.position.copy(cam.position);let sun=city.userData.sun;sun.position.set(pos.x-45,72,pos.z+26);sun.target.position.set(pos.x,0,pos.z);
gems.forEach((g,i)=>{if(!g.visible)return;g.scale.setScalar(clamp((g.position.distanceTo(cam.position)-2)*.45,0,1));g.rotation.y=u*2.5+i;g.position.y=1+.14*S(u*3+i);if(g.position.distanceTo(pos)<1.86){g.visible=false;record.gems.push(i);cashIn(25);notify('+25 ◆');chirp()}});
near=-1;gates.forEach((g,i)=>{g.position.y=1.62+.25*S(u*2.8);g.rotation.y=u*1.66;if(Math.hypot(pos.x-g.position.x,pos.z-g.position.z)<4.5)near=i});
$('#call').hidden=near<0||!chart.hidden;if(near>=0)$('#call').textContent='E　 Войти • '+places[near][0];
$('#zoneLabel').textContent=pos.z>38&&pos.z<56&&Math.abs(pos.x)<14?'УНИВЕРСИТЕТ':pos.z>56?'НАБЕРЕЖНАЯ':pos.x<-38&&pos.z<-38?'ПАРК':Math.max(Math.abs(pos.x),Math.abs(pos.z))<30?'ЦЕНТРАЛЬНАЯ ПЛОЩАДЬ':'ГОРОДСКИЕ КВАРТАЛЫ';
for(let b of document.querySelectorAll('[data-point]')){let [,x,z]=places[b.dataset.point];b.querySelector('output').textContent=Math.round(Math.hypot(pos.x-x,pos.z-z))+' м'}
navigation(u);
events(dt);living(dt);transit.follow(hero);
if(!riding&&chart.hidden&&[ [5,20],[0,41] ].some(([x,z])=>Math.hypot(pos.x-x,pos.z-z)<2.65)){near=5050;$('#call').hidden=false;$('#call').textContent='E　 Университет'}if(cityTime>=radarTime){mapDraw(false);radarTime=cityTime+.065;if(!chart.hidden)mapDraw(true)}}


// Магазин
const goods=[['Солнечный диск',150,'#ffb012'],['Лисьи уши',220,'#ff5636'],['Ледяные крылья',360,'#56eaff'],['Кольца Сатурна',450,'#b040ff'],['Плазменные клинки',550,'#fd1954'],['Спутник',720,'#c7ff42']];
let garment,chosen,roomSpin=0;
function wear(id){if(garment)clearModel(garment);garment=group(body);if(id<0)return;let a=glow(goods[id][2]),g=garment;
if(id===0){ring(g,a,0,2.94,0,.49,.034);ring(g,lemon,0,2.86,0,.44,.041)}
if(id===1)for(let s of [-1,1]){spike(g,coral,s*.338,2.595,0,.235,.63,-s*.28);spike(g,a,s*.345,2.6,.096,.135,.429,-s*.28)}
if(id===2)for(let s of [-1,1])for(let i=0;i<6;i++){let p=group(g,s*(.42+.111*i),1.71-i*.145,-.63);p.rotation.z=-s*(.55+i*.19);spike(p,ice,0,.311,0,.196,1.64-i*.103);box(p,a,0,.32,-.116,.065,1.233-i*.092,.093)}
if(id===3)for(let i=-1;i<=1;i++)ring(g,a,0,1.2,0,.914+i*.11,.014).rotation.z=i*.48;
if(id===4)for(let s of [-1,1]){let p=group(g,0,1.25,-.667+s*.109);p.rotation.z=s*.745;soft(p,steel,0,-.51,0,.137,1.34,.16);box(p,lemon,0,.47,0,.48,.118,.145);soft(p,a,0,1.21,0,.146,1.49,.134)}
if(id===5){let p=group(g,-1.04,2.11,-.16);soft(p,ivory,0,0,0,.65,.55,.49,.14);soft(p,black,0,0,.22,.59,.28,.14);for(let s of [-1,1]){box(p,a,s*.13,0,.299,.064,.125,.02);orb(p,a,s*.356,0,0,.147,.245,.245)}ring(p,a,0,-.34,0,.21,.023)}
}
roomScene.background=new T.Color('#0d1528');roomScene.fog=new T.FogExp2('#142435',.036);roomScene.add(new T.HemisphereLight(0xfffaff,0x849afa,2));add(roomScene,new T.DirectionalLight('#fff0ce',2.4),5,8,7);add(roomScene,new T.PointLight('#2bfaff',49,15),-3,4,-3);
let walls=group(roomScene),pedestal=group(roomScene),lab=group(roomScene);
box(walls,navy,0,-.19,0, 50,.36,50);

for(let i=-9;i<=9;i++){box(walls,slate,i*1.6,0,0,.03,.018,32);box(walls,slate,0,0,i*1.6,32,.018,.03);box(walls,steel,i*1.94,4,-7.3,1.9,10,.4);box(walls,i%3?slate:mint,i*1.94,4,-7,.048,9,.04)}
for(let i=-3;i<=3;i++){let g=group(walls,i*4.8,0,-5.7);for(let j=0;j<2;j++){let p=group(g,0,.87+1.79*j,0);box(p,slate,0,0,0,2.37,1.72,1.73);box(p,navy,0,0,.884,2,1.32,.08);box(p,gold,.52,.39,.95,.56,.11,.08)}}
inst(walls);cyl(pedestal,steel,0,.09,0,3.8,.18,3.8);ring(pedestal,mint,0,.19,0,1.71,.033);ring(pedestal,gold,0,1.64,-1.41,1.96,.044).rotation.x=0;
function indoor(name){leave();mode=name;ui.classList.add('indoor');rooms.hidden=false;museum.visible=musicHall.visible=false;pedestal.visible=name==='shop';lab.visible=!pedestal.visible;enterScene(roomScene);rooms.scrollTop=0}
function shop(){indoor('shop');syncWardrobe41();chosen=record.equip;roomScene.add(hero);hero.visible=true;pos.set(0,.19,0);legs.forEach(l=>l.rotation.x=0);roomSpin=-.29;showShop()}
function exitRoom(){if(atUni){atUni=false;ui.classList.remove('uni50');$('#clubNav span').textContent='ШАНС　/　Подойди к столу';$('#clubList').textContent='Столы'}if(mode==='club'||mode==='chance'){ui.classList.remove('clubWalk');tilt=clubTilt;$('#call').hidden=true}if(mode==="chance")rooms.replaceChildren();wear(record.equip);home()}
let balance41=null;
async function syncWardrobe41(){
 try{
  const {me}=await reborn.economy({op:'view'});
  balance41=me;
  for(const id of me.wardrobe||[])if(!record.owned.includes(id))record.owned.push(id);
  keep();if(mode==='shop')showShop()
 }catch(e){if(mode==='shop')notify(e.message)}
}
function showShop(){
wear(chosen);let has=record.owned.includes(chosen),active=chosen===record.equip;
rooms.innerHTML='<button class="terminalLink">Биржа ↗</button> <small>Очки стиля　 /　 ◆ '+record.money+'</small><h3>Примерочная</h3><p>Выбери аксессуар. Надетый предмет останется на персонаже в городе и на арене.</p><div class="goods">'+goods.map(([s,c],i)=>'<button data-gear="'+i+'" class="'+(chosen===i?'active':'')+'">'+s+'<span>'+(record.equip===i?'Надето':record.owned.includes(i)?'В шкафу':c+' ◆')+'</span></button>').join('')+'</div><div class="line"><button id="turnItem">Повернуть</button><button class="action" id="buy">'+(chosen<0?'Выбери вещь':active?'Снять':has?'Надеть':'Купить за '+goods[chosen][1]+' ◆')+'</button></div><div class="line"><button id="exitRoom">← В город</button></div>';
if(!has&&chosen>=0&&balance41){
 const buy=document.createElement('button'),id=chosen;
 buy.textContent='Купить за '+goods[id][1]+' пепла · баланс '+balance41.cash;
 buy.onclick=async()=>{
  if(!buy.dataset.sure){buy.dataset.sure='1';buy.textContent='Подтвердить списание '+goods[id][1]+' пепла';return}
  buy.disabled=true;
  try{
   const r=await reborn.economy({op:'gear',target:id,rev:balance41.rev});balance41=r.me;
   if(!record.owned.includes(id))record.owned.push(id);
   keep();if(mode==='shop')showShop()
  }catch(e){notify(e.message);syncWardrobe41()}
 };rooms.append(buy)
}
for(let b of rooms.querySelectorAll('[data-gear]'))b.onclick=()=>{chosen=+b.dataset.gear;roomSpin=[2,4].includes(chosen)?pi-.24:-.32;showShop()};
$('#turnItem').onclick=()=>roomSpin+=pi/2;$('#buy').disabled=chosen<0;$('#buy').onclick=()=>{if(!has){let price=goods[chosen][1];if(record.money<price)return notify('Не хватает '+(price-record.money)+' ◆');record.money-=price;record.owned.push(chosen)}record.equip=active?-1:chosen;keep();chirp();showShop()};$('#exitRoom').onclick=exitRoom}
// Учебный язык робота. Программа разбирается без исполнения произвольного JS.
const missions=[
['Первый запуск',['.....','.....','.....','.....','S...F'],'Дойди до зелёной площадки. Измени число шагов.', 'step(2)',100],
['Поворот',['....F','####.','.....','####.','S....'],'Обойди груз и дойди до финиша. Робот смотрит вправо.','step(4)\nleft()\nstep(2)',160],
['Батареи',['....F','####.','....*','####.','S.*..'],'Собери обе батареи командой take() на клетке с жёлтым кристаллом.','step(2)\ntake()\nstep(2)\nleft()',200],
['Лестница',['....F','###..','##..#','#..##','S.###'],'Поднимись по лестнице. Используй цикл repeat для повторяющегося маршрута.','repeat 2:\n  step()\n  left()\n  step()\n  right()',260],
['Сортировка',['*.*.F','.####','..*.*','####.','S.*.*'],'Собери все батареи. Используй if battery: для проверки текущей клетки.','repeat 4:\n  step()\n  if battery:\n    take()\nleft()\nstep(2)\nleft()',360]];
let stepping=false,taskId=0,botState,program=[],running=false,pace=0,boardG=group(lab),robot=group(lab),cells=[],batteries=[],speed=1;
soft(robot,cream,0,.45,0,.64,.59,.63,.1);soft(robot,lemon,0,.97,0,.84,.59,.77,.13);soft(robot,navy,0,.99,.359,.716,.39,.09);for(let s of [-1,1]){box(robot,mint,.166*s,1,.41,.105,.17,.036);box(robot,black,.315*s,.19,0,.19,.34,.706)}spike(robot,lime,0,.735,.657,.195,.506).rotation.x=pi/2;
box(robot,navy,0,1.269,0,.507,.035,.28);for(let x of [-.143,.143])box(robot,mint,x,1.291,0,.084,.028,.162);function point(x,y){return new V((x-2)*1.48,.21,(y-2)*1.48)}
function status(s){$('#robotLog').textContent=s}
function resetBot(){stepping=false;running=false;program=[];pace=0;botState={x:0,y:4,d:0,turn:0,collected:0};robot.position.copy(point(0,4));robot.rotation.y=pi/2;batteries.forEach(o=>o.visible=true);status('Робот готов. Старт в левом нижнем углу.')}
function setupBoard(){
clearModel(boardG);boardG=group(lab);batteries=[];cells=missions[taskId][1];cells.forEach((row,y)=>[...row].forEach((ch,x)=>{let g=group(boardG,...point(x,y).toArray());soft(g,ch==='F'?'#00946e':ch==='S'?'#2a88c8':(x+y)%2?slate:'#536789',0,-.118,0,1.416,.222,1.416);
if(ch==='#'){soft(g,'#cd522c',0,.429,0,1.246,.867,1.236);for(let j=-1;j<=1;j++)box(g,navy,j*.329,.87,0,.136,.04,.923).rotation.y=.26}
if(ch==='F'){ring(g,lime,0,.04,0,.569,.046);board(g,'F',0,.024,0,.72,.72,'transparent').rotation.x=-pi/2}
if(ch==='*'){let o=obj(g,new T.OctahedronGeometry(.354),gold,0,.496,0);o.userData={x,y};batteries.push(o)}}));resetBot()}
function compile(src){
let code=[],stack=[{level:-1,list:code}];if(src.length>4000)throw Error('Максимум 4000 символов');
src.replaceAll('\t','  ').split('\n').forEach((raw,i)=>{let s=raw.split('#')[0].trim();if(!s)return;let indent=raw.search(/\S/),line=i+1;while(stack.at(-1).level>=indent)stack.pop();let parent=stack.at(-1);if(parent.indent===undefined)parent.indent=indent;
if(parent.indent!==indent||parent===stack[0]&&indent!==0)throw Error('Строка '+line+' — проверь отступы');
let a=s.match(/^step\((\d{0,2})\)$/),b=s.match(/^repeat (\d{1,2}):$/),node={line};if(a){node.op='step';node.n=Number(a[1]||1)}else if(/^(left|right|take)\(\)$/.test(s))node.op=s.slice(0,-2);
else if(b||s==='if battery:'){node.op=b?'repeat':'if';node.n=b?Number(b[1]):1;node.list=[];stack.push({level:indent,list:node.list});if(stack.length>7)throw Error('Слишком много вложенных блоков')}else throw Error('Строка '+line+' — неизвестная команда '+s);
if(node.n===0||node.n>30)throw Error('Строка '+line+' — число от 1 до 30');parent.list.push(node)});
let out=[];function emit(list){if(!list.length)throw Error('Добавь команды в пустой блок');for(let n of list){for(let j=0;j<(n.n||1);j++){if(out.length>300)throw Error('Максимум 300 действий');if(n.op==='repeat')emit(n.list);else if(n.op==='if'){let p={...n};out.push(p);emit(n.list);p.skip=out.length-out.indexOf(p)-1}else out.push(n)}}}emit(code);return out}
function tickBot(){
let b=botState,n=program.shift(),item=batteries.find(o=>o.visible&&o.userData.x===b.x&&o.userData.y===b.y);
if(!n){stepping=running=false;if(cells[b.y][b.x]!=='F')return status(taskId===0&&practice.current()==='robot'?'Осталось клеток вправо: '+(4-b.x)+'. Увеличь число шагов и запусти снова.':'Программа окончена. Нужно дойти до зелёного финиша.');if(b.collected!==batteries.length)return status('Финиш достигнут. Осталось собрать '+(batteries.length-b.collected)+' шт.');
practice.solved();let first=!record.won.includes(taskId),prize=missions[taskId][4];if(first){record.won.push(taskId);cashIn(prize);chirp(990)}status('Готово! '+(first?'Награда +'+prize+' ◆':'Задание уже выполнено.')+' Баланс '+record.money+' ◆');$('#nextTask').disabled=taskId===4;$('#labCash').textContent='ЗАВОД　 /　 ◆ '+record.money;return}
if(n.op==='if'){if(!item)program.splice(0,n.skip)}
if(n.op==='take'){if(!item){stepping=running=false;return status('Строка '+n.line+' — здесь нет батареи.')}item.visible=false;b.collected++;chirp()}
if(n.op==='left'||n.op==='right'){b.turn+=n.op==='left'?1:-1;b.d=(b.turn%4+4)%4}
if(n.op==='step'){let x=b.x+[1,0,-1,0][b.d],y=b.y+[0,-1,0,1][b.d];if(!cells[y]?.[x]||cells[y][x]==='#'){stepping=running=false;return status('Строка '+n.line+' — путь перекрыт. Измени программу.')}b.x=x;b.y=y}
status('Строка '+n.line+'　 •　 Батареи '+b.collected+'/'+batteries.length);pace=.44/speed}
function factory(){indoor('lab');taskId=missions.findIndex((m,i)=>!record.won.includes(i));if(taskId<0)taskId=0;showLab()}
rooms.addEventListener('click',e=>{if(e.target.closest('#pythonLab')){exitRoom();orbit.open(5)}});
function showLab(){let [title,grid,info,starter,money]=missions[taskId];
rooms.innerHTML='<button id="pythonLab">Python · дрон ↗</button> <button class="terminalLink">Производство ↗</button> <small id="labCash">ЗАВОД　 /　 ◆ '+record.money+'</small><h3>'+title+'</h3><div class="line"><select id="mission">'+missions.map((m,i)=>'<option value="'+i+'">'+(record.won.includes(i)?'✓ ':'')+(i+1)+' · '+m[0]+'</option>').join('')+'</select><button id="nextTask">Дальше →</button></div><p>'+info+'　'+(record.won.includes(taskId)?'✓ Решено':'+'+money+' ◆')+'</p><textarea id="code" spellcheck="false" aria-label="Программа робота" maxlength="4000"></textarea><div class="line"><button id="execute" class="action">▶ Пуск</button><button id="single">Шаг</button><button id="restart">Сброс</button><button id="fast">×'+speed+'</button></div><div id="robotLog" class="note"></div><details><summary>Команды робота · справка</summary><p>step(3) — три шага вперёд. left() и right() — повороты на 90°. take() — взять батарею. После repeat 4: и if battery: команды блока пишутся с новой строки с отступом в два пробела. Вложенные блоки поддерживаются. Кнопка «Шаг» выполняет одно действие. Ctrl + Enter запускает программу заново.</p><button id="original">Вернуть исходный код</button></details><div class="line"><button id="exitRoom">← В город</button></div>';
$('#mission').value=taskId;$('#mission').onchange=e=>{taskId=+e.target.value;showLab()};$('#nextTask').disabled=taskId===4;$('#nextTask').onclick=()=>{taskId++;showLab()};let editor=$('#code');editor.value=record.drafts[taskId]??starter;editor.oninput=()=>{record.drafts[taskId]=editor.value;keep();if(running||stepping)resetBot()};editor.onkeydown=e=>{if(e.key==='Tab'){e.preventDefault();editor.setRangeText('  ',editor.selectionStart,editor.selectionEnd,'end');editor.oninput()}if(e.ctrlKey&&e.key==='Enter')$('#execute').click()};
$('#original').onclick=()=>{editor.value=starter;editor.oninput();resetBot()};$('#execute').onclick=()=>{resetBot();try{program=compile(editor.value);running=true}catch(e){status(e.message)}};$('#single').onclick=()=>{try{if(!stepping&&!running){resetBot();program=compile(editor.value)}running=false;stepping=true;tickBot();if(stepping&&!program.length)tickBot()}catch(e){status(e.message)}};$('#restart').onclick=resetBot;$('#fast').onclick=e=>{speed=speed===1?2:1;e.target.textContent='×'+speed};$('#exitRoom').onclick=exitRoom;setupBoard();practice.lab()}
function roomFrame(dt){
let portraitMode=innerWidth/innerHeight<.8;cam.setViewOffset(innerWidth,innerHeight,portraitMode?0:innerWidth*.2,portraitMode?innerHeight*.25:0,innerWidth,innerHeight);let zoom=portraitMode?Math.max(1.94,1.18/cam.aspect):Math.max(1,1.04/(cam.aspect*.56));
if(mode==='shop'){hero.rotation.y=roomSpin+.16*S(clock);cam.position.set(0,1.82,4.29*zoom);cam.lookAt(0,1.6,0)}
else{cam.position.set(0,9.61*zoom,5.3*zoom);cam.lookAt(0,0,0);if(mode==="music"||mode==="chance"){playRoom();return}if(running&&(pace-=dt)<=0)tickBot();let b=botState;robot.position.lerp(point(b.x,b.y),Math.min(1,dt*12*speed));robot.rotation.y+=(pi/2+b.turn*pi/2-robot.rotation.y)*Math.min(1,dt*13*speed);batteries.forEach(o=>o.rotation.y+=dt*2)}}


let riding=false,rideT=0,race=-1,elapsed=0;
const course=[[-39,-34],[-34,-16],[-26,0],[-27,24],[-20,34],[0,44],[0,59],[0,75]];
const hoop=group(city);ring(hoop,lime,0,2.1,0,2.43,.101).rotation.x=0;ring(hoop,mint,0,2.1,0,2.7,.043).rotation.x=0;
for(let i=3;i<6;i++){let [title,x,z]=places[i];let p=group(city,x,0,z);ring(p,i===4?lime:mint,0,.109,0,1.9,.074);board(p,title.toUpperCase(),0,3.8,0,6.41,1.15,'#14223e',places[i][3]);for(let s of [-1,1])box(p,steel,s*2.85,1.7,0,.16,3.45,.16)}
let northLight=city.children.find(o=>o.isHemisphereLight);
function lighting(n){windows.forEach(m=>m.emissiveIntensity=n?1.6:.16);record.night=n;city.userData.sky.material.uniforms.night.value=n?1:0;northLight.intensity=n?.83:1.8;northLight.color.set(n?'#999bff':'#fffaff');city.userData.sun.intensity=n?.91:2.7;city.userData.sun.color.set(n?'#a1caff':'#ffdfae');city.fog.color.set(n?'#372656':'#ffceb1');$('#night').textContent=n?'☀ День':'☾ Ночь';keep()}
$('#night').onclick=()=>lighting(!record.night);lighting(record.night??true);
function cityEvent(i){
if(i===5){release();riding=!riding;rideT=0;hero.visible=!riding;foot.visible=!riding;$('#call').textContent='E　 Выйти из кабины';$('#call').hidden=!riding;near=5}
if(i===4){race=0;elapsed=0;focus=-1;trail();notify('Пробеги через 8 колец до набережной!');chirp()}
if(i===3){az=pi;tilt=.049;notify(record.best?'Твой рекорд • '+record.best.toFixed(1)+' с':'Старт городского забега — в парке')}
}
function events(dt){
hoop.visible=race>=0;
if(riding){
rideT+=dt;keys={};let a=rideT*.31-pi/2;cam.position.set(50+10*C(a),13.3+10*S(a),66.1);cam.lookAt(0,5,-5);$('#call').hidden=false;$('#call').textContent='E　 Выйти из кабины';near=5;if(rideT>=2*pi/.31)cityEvent(5);return}
for(let i=3;i<6;i++){let [,x,z]=places[i];if(Math.hypot(pos.x-x,pos.z-z)<3.54&&(i!==4||race<0)){near=i;$('#call').hidden=!chart.hidden;$('#call').textContent=['E　 Вид на залив','E　 Забег • 80 ◆','E　 Колесо обозрения'][i-3]}}
if(race>=0){elapsed+=dt;let [x,z]=course[race];hoop.position.set(x,0,z);hoop.rotation.y=Math.atan2(pos.x-x,pos.z-z);$('#zoneLabel').textContent='КОЛЬЦО '+(race+1)+' / 8　 •　 '+elapsed.toFixed(1)+' С';
if(Math.hypot(pos.x-x,pos.z-z)<2.57){chirp(490+race*75);if(++race===course.length){race=-1;record.best=Math.min(record.best||Infinity,elapsed);cashIn(80);practice.success('race');notify('Финиш за '+elapsed.toFixed(1)+' с　 +80 ◆');trail()}}}}
const padFight=document.createElement('div');
padFight.id='touchFight';padFight.innerHTML='<button class="stick" aria-label="Движение"><i></i></button><button id="shootNow" aria-label="Стрелять и целиться"><svg width="36" height="36" viewBox="0 0 36 36" fill="none" stroke="white" stroke-width="2.5"><circle cx="18" cy="18" r="11"/><path d="M18 1v10m0 14v10M1 18h10m14 0h10"/><circle cx="18" cy="18" r="2"/></svg></button>';main.append(padFight);
let css=document.createElement('style');css.textContent=`#touchFight{display:none} @media(pointer:coarse),(max-width:680px){
body:not(.hub) #hud:not([hidden]):not(.paused)~#touchFight{display:flex;position:absolute;bottom:15%;left:3%;right:3%;justify-content:space-between;align-items:center;pointer-events:none;text-align:center}#touchFight button{pointer-events:auto;touch-action:none;padding:12px;background:#071422bb}#shootNow{height:64px;background:#c73055!important}
body:not(.hub) aside{display:none}body:not(.hub) main{right:0}#channel{max-height:68vh;overflow:auto}#social{flex-wrap:wrap;width:94%;font-size:10px}#cityUI #call{bottom:42%;max-width:90vw}
@media(max-width:680px){#cityUI #mobilePad{display:grid;position:absolute;grid-template-columns:repeat(3,43px);left:3%;gap:3px;touch-action:none}#cityUI #mobilePad button{touch-action:none;padding:11px}#cityUI #tips,#cityUI #brand{display:none}#cityUI #trail{max-height:24vh!important;width:39vw!important}#cityUI #radar{width:72px!important}#cityUI #trail span{display:none}#feed{top:17%;font-size:11px}#social{font-size:11px}#hud #score{font-size:11px}#hud #phase{font-size:11px}#squad{max-height:15vh;overflow:hidden}#touchFight{bottom:18%!important}#cityUI #toast{top:29%;font-size:11px}#cityUI #call{bottom:32%}#cityUI #funds{top:2%;left:2%;justify-content:space-between}#social{top:10%}#cityUI #trail{bottom:1%;width:41vw;max-height:29vh}#cityUI #trail button{padding:6px}#cityUI #mobilePad{bottom:2%}#cityUI #radar{bottom:124px;width:86px}
body:not(.hub) section{width:93%;left:3%;top:auto;bottom:1%;transform:none;background:#071426e8;padding:8px;border-radius:13px;max-height:55vh}section h1,section center,#spin,#tag{display:none!important}#fields{height:22vh}nav{margin:0}#returnCity{top:10px}button.go{font-size:16px;margin:6px 0}#hud header.glass{left:2%;top:10%;width:96%}#hud footer{width:50%}#squad{top:23%}#hud article{padding:15px;width:94%}#solve{flex-direction:column}#solve #reply{width:100%}}}`;document.head.append(css);
css.textContent += `
html,body{overscroll-behavior:none}
button,button *,#world,#mobilePad,#touchFight,#touchFight *{
 -webkit-touch-callout:none;-webkit-user-select:none!important;user-select:none!important;
 -webkit-tap-highlight-color:transparent;-webkit-user-drag:none
}
button{touch-action:manipulation}
#mobilePad button,#touchFight button,#world{touch-action:none!important}
#mobilePad button,#touchFight button{min-height:44px;min-width:44px}
#mobilePad button.pressed,#touchFight button.pressed{box-shadow:inset 0 0 0 2px #8affec;filter:brightness(1.7)}

:root{--pad:clamp(100px,30vmin,142px)}
#cityUI #mobilePad{grid-template-columns:var(--pad) 48px;align-items:end;gap:12px;left:4%;bottom:5%;pointer-events:none}
#mobilePad button,#touchFight button{pointer-events:auto;border-radius:50%;padding:0;transform:none}
#mobilePad [data-key]{width:48px;height:48px;font-size:26px;background:#102139bb;border:1px solid #afffee99}
#mobilePad .stick,#touchFight .stick{
 position:relative;width:var(--pad);height:var(--pad);border:2px solid #9af9ff88;
 background:radial-gradient(circle,#09162955 39%,#97ebff66 40%,#0a1c3599 42%,#081328aa 65%,#49fcef42)!important;
 box-shadow:inset 0 0 15px #48ebff33,0 3px 14px #0005
}
.stick i{display:block;height:auto;margin:0;position:absolute;inset:30%;border-radius:50%;pointer-events:none;
 background:linear-gradient(145deg,#edffff,#65e6fc 55%,#3b83ce);box-shadow:0 2px 9px #0008,0 0 15px #70efff88}
#touchFight #shootNow{width:clamp(66px,20vmin,88px);aspect-ratio:1;height:auto;margin-right:3%;display:grid;place-items:center;
 background:radial-gradient(circle,#ff6d55,#d32648cc 60%,#421126aa 62%)!important;border:2px solid #ffc1af}
#shootNow *{pointer-events:none}
@media(pointer:coarse){#cityUI #trail{display:none!important}#cityUI #radar{right:10px;left:auto;bottom:10px}}
input,textarea,#lines,#lines *{-webkit-user-select:text;user-select:text}
`;
const controls='button,#world,#mobilePad,#touchFight';
for(const type of ['contextmenu','selectstart','dragstart']){
 document.addEventListener(type,e=>{if(e.target.closest?.(controls))e.preventDefault()},true);
}
const fingers=new Map(),axisInput={x:0,y:0};
function walkVector(forward,right){
 const x=(keys.KeyD||0)-(keys.KeyA||0)+axisInput.x;
 const y=(keys.KeyW||0)-(keys.KeyS||0)+axisInput.y;
 return forward.clone().multiplyScalar(y).addScaledVector(right,x).clampLength(0,1);
}
function steer(b,e){
 const r=b.getBoundingClientRect(),radius=r.width*.30;
 const dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2;
 const n=Math.hypot(dx,dy),scale=Math.min(1,radius/(n||1));
 const speed=clamp((n/radius-.10)/.90,0,1)/(n||1);
 axisInput.x=dx*speed;axisInput.y=-dy*speed;
 b.firstElementChild.style.transform='translate('+dx*scale+'px,'+dy*scale+'px)';
}
function liftFinger(e){
 const f=fingers.get(e.pointerId);
 if(!f)return;
 fingers.delete(e.pointerId);
 const b=f.b;
 b.classList.remove('pressed');
 if(b.matches('.stick')){
  axisInput.x=axisInput.y=0;
  b.firstElementChild.style.transform='';
 }else if(b.dataset.key)keys[b.dataset.key]=0;
 else if(b.id==='shootNow')held=false;
}
function moveFinger(e){
 const f=fingers.get(e.pointerId);
 if(!f)return;
 if(f.b.matches('.stick'))return steer(f.b,e);
 if(f.b.dataset.key)return;
 const dx=e.clientX-f.x,dy=e.clientY-f.y;
 f.x=e.clientX;f.y=e.clientY;
 if(mode==='arena'&&playing&&!q){
  yaw-=dx*.005;pitch=clamp(pitch-dy*.004,-.52,.62);
 }else if((mode==='city'||mode==='club')&&chart.hidden){
  az-=dx*.005;tilt=clamp(tilt+dy*.004,-.08,.96);
 }
}
for(const b of [canvas,...document.querySelectorAll('#mobilePad button,#touchFight button')]){
 if(b!==canvas)b.addEventListener('touchstart',e=>{if(e.cancelable)e.preventDefault()},{passive:false});
 b.addEventListener('pointerdown',e=>{
  if(b===canvas&&(e.pointerType==='mouse'||!((mode==='city'||mode==='club')&&chart.hidden||mode==='arena'&&playing&&!q)))return;
  e.preventDefault();
  if([...fingers.values()].some(f=>f.b===b))return;
  b.setPointerCapture(e.pointerId);
  fingers.set(e.pointerId,{b,x:e.clientX,y:e.clientY});
  if(b!==canvas)b.classList.add('pressed');
  if(b.matches('.stick'))steer(b,e);
  else if(b.dataset.key)keys[b.dataset.key]=1;
  else if(b.id==='shootNow'){held=true;ac?.resume()}
 });
 b.addEventListener('pointermove',moveFinger);
 for(const type of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(type,liftFinger);
}
function resetTouch(){
 for(const pointerId of fingers.keys())liftFinger({pointerId});
 holdMouse=drag=null;
}
window.addEventListener('blur',resetTouch);
document.addEventListener('visibilitychange',()=>{if(document.hidden)resetTouch()});

const arenaKey=onkeydown,arenaMove=onmousemove,arenaDown=canvas.onpointerdown;
onkeydown=e=>{
if(document.getElementById('practice52')?.open||document.getElementById('manual51')?.open||document.getElementById('study50')?.open)return;
if(mode==='club'){if(e.code==='Escape')exitRoom();else if(e.code==='KeyE'&&seat>=0&&!e.repeat)openSeat50(seat);else keys[e.code]=1;return}
if(mode==='arena'){if(coop&&squadBattle?.pause&&e.code!=='Escape')return;if(e.code==='Escape'&&(!q||coop))backTown();else arenaKey(e);return}
if(e.code==='Escape'){if(inside){emit({type:'outside'});return}if(riding)return cityEvent(5);if(mode!=='city')exitRoom();else if(!chart.hidden)closeChart();else release();return}
if(mode==='music'&&!e.repeat&&/^Digit[1-4]$/.test(e.code))tap(+e.code.slice(-1)-1);if(mode!=='city')return;
if(e.code==='KeyM'&&!e.repeat&&!orbit.space())toggleMap();if(!chart.hidden)return;
if(e.code==='KeyE'&&!e.repeat&&near>=0){visit(near);return}
if(e.code==='Space')e.preventDefault();keys[e.code]=1};
canvas.onpointerdown=e=>{if(mode==='arena')return arenaDown(e);if(mode!=='city'&&mode!=='club'||!chart.hidden)return;ac??=new AudioContext();ac.resume();if(e.pointerType!=='mouse')return;lock();holdMouse=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId)};
canvas.onpointermove=e=>{if(mode==='arena'){if(drag!=null){angle+=(e.clientX-drag)*.009;drag=e.clientX}return}
if(!holdMouse||document.pointerLockElement||mode!=='city'&&mode!=='club')return;az-=(e.clientX-holdMouse[0])*.005;tilt=clamp(tilt+(e.clientY-holdMouse[1])*.004,-.08,.96);holdMouse=[e.clientX,e.clientY]};
canvas.onpointerup=canvas.onpointercancel=()=>{holdMouse=drag=null};
onmousemove=e=>{if(mode==='arena')arenaMove(e);else if((mode==='city'||mode==='club')&&document.pointerLockElement){az-=e.movementX*.003;tilt=clamp(tilt+e.movementY*.003,-.08,.96)}};
function cityLoop(dt){if(performance.now()>toastUntil)$('#toast').hidden=true;if(inside||mode==='club')indoorsFrame(dt);else if(mode==='city'){if(!orbit.soaring(dt)){if(orbit.space())walkColony(dt);else townFrame(dt)}}else roomFrame(dt);composer.render()}

// Клиент общего города
const multiplayer=true,remotes=new Map,netObjects=new Map,channel=$('#channel'),login=$('#login'),lines=$('#lines');
let firstArrival=true,wire,secret='',myId=0,coop=false,squadBattle=null,netQueue=[],sending=false,roster=[],raid=null,currentQuiz=0,readAt=0,unread=0,feedTime=0,joinPending=false,oldPrefs=null,finished=false;
function chatLine(m,quiet=false){let d=document.createElement('div'),b=document.createElement('strong');b.textContent=m.name+'  ';d.append(b,document.createTextNode(m.text));lines.append(d);while(lines.children.length>70)lines.firstChild.remove();lines.scrollTop=lines.scrollHeight;
if(!quiet&&channel.hidden&&m.id!==myId){$('#feed').textContent=m.name+' · '+m.text;feedTime=performance.now()+4300;if(m.id)$('#chatBtn').textContent='Чат ('+(++unread)+')'}}
function toggleChat(open){channel.hidden=!open;if(open){release();$('#feed').hidden=true;$('#chatBtn').textContent='Чат · T';unread=0;$('#chatText').focus();lines.scrollTop=lines.scrollHeight}else $('#chatText').blur()}
$('#online').onclick=$('#chatBtn').onclick=()=>toggleChat(channel.hidden);$('#shut').onclick=()=>toggleChat(false);
$('#sendMsg').onsubmit=e=>{e.preventDefault();let v=$('#chatText').value.trim();if(v)emit({type:'chat',text:v});$('#chatText').value='';$('#chatText').focus()};
$('#waveBtn').onclick=()=>{emit({type:'wave'});notify('Для салюта помашите друг другу рядом')};
$('#quitTeam').onclick=()=>backTown();
const reborn=window.parent.rebornCity;
let busySync=false,teacherCity=false,failures=0;
function emit(data){
 if(!secret)return;
 if(data.type==="move")netQueue=netQueue.filter(m=>m.type!=="move");
 if(netQueue.length<22)netQueue.push(data);
}
function stopCity(text){backStreet();offers=[];
 secret="";netQueue=[];joinPending=false;
 if(coop)backTown();
 purge();release();login.hidden=false;$('#connectState').textContent=text;
 $('#login button').disabled=false;
}
async function syncCity(){
 if(busySync||!secret)return;
 busySync=true;
 try{
  const result=await reborn.sync(netQueue.splice(0,22),secret);
  failures=0;
  for(let m of result)receive(m);
 }catch(e){
  if(e.status===409||e.status===401||++failures>=(q&&coop?8:3)||joinPending)stopCity(e.message||"Нет связи с сервером");
 }finally{busySync=false}
}
async function connect(){
 $('#login button').disabled=true;
 try{
   if(!reborn)throw Error('Открой город с главной страницы REBORN в Telegram.');
   const info=await reborn.enter();teacherCity=info.teacher;
   $('#moderator').hidden=!teacherCity;receive(info);
   let stats=reborn.profile();
   notify('REBORN • уровень '+stats.level+' • заданий сегодня '+stats.done+'/'+stats.total);
   if(stats.done>0)confetti(pos.x,pos.z);
 }catch(e){stopCity(e.message||'Нет подключения')}
}
login.onsubmit=e=>{e.preventDefault();connect()};
for(const el of document.querySelectorAll('[data-moderate]'))el.onclick=()=>{
 if(!teacherCity)return;
 emit({type:'moderate',cmd:el.dataset.moderate,id:Number($('#modnum').value)})
};
setInterval(syncCity,140);

function tell(s){if(mode==='city')notify(s);else if(mode==='arena'&&!playing){joinPending=false;$('#joinTeam').textContent=s;alert(s)}else chatLine({name:'Сервер',text:s})}
const spaceBar=document.createElement('div'),visitors=document.createElement('dialog');
spaceBar.id='spaceBar';visitors.id='visitors';
spaceBar.innerHTML='<span></span><button id="guestBtn">Гости</button><button id="streetBtn">В город</button>';
document.body.append(spaceBar,visitors);
const hostHere=()=>inside?.key==='flat:'+myId;
function guestList(){
 release();toggleChat(false);
 visitors.innerHTML='<h3>'+(hostHere()?'Пригласить в квартиру':'Приглашения')+'</h3>';
 const row=(text,ops)=>{
  const div=document.createElement('div');div.textContent=text;
  for(const [label,type,id] of ops){
   const b=document.createElement('button');b.textContent=label;
   b.onclick=()=>{visitors.close();emit({type,target:id})};div.append(b)
  }
  visitors.append(div)
 };
 if(hostHere()){
  for(const p of roster)if(p.id!==myId&&(p.place==='city'||p.place===inside.key))row(p.name,[[p.place==='city'?'Пригласить':'Завершить визит',p.place==='city'?'invite':'expel',p.id]]);
  if(visitors.children.length===1)row('Других игроков на улице пока нет.',[]);
 }else for(const id of offers)row(roster.find(p=>p.id===id)?.name||'Игрок',[['В гости','visit',id],['Отказаться','decline',id]]);
 if(visitors.children.length===1)row('Нет активных приглашений',[]);
 const close=document.createElement('button');close.textContent='Закрыть';close.onclick=()=>visitors.close();visitors.append(close);visitors.showModal()
}
$('#guestBtn').onclick=guestList;
$('#streetBtn').onclick=()=>emit({type:'outside'});
function spaceControls(){
 const host=hostHere(),waiting=!inside&&offers.length&&mode==='city'&&!riding&&chart.hidden;
 spaceBar.hidden=!inside&&!waiting;
 $('#streetBtn').hidden=!inside;
 $('#guestBtn').hidden=!host&&!waiting;
 $('#guestBtn').textContent=host?'Гости':'В гости · '+offers.length;
 spaceBar.querySelector('span').textContent=inside?.title||'';
}
function shopInterior(scene,i,obstacles,layout){
 const accent=parcelInk[layout.neon],b=(...v)=>box(scene,...v);
 board(scene,layout.sign.toUpperCase(),10,4.35,.43,10.3,1.44,'#0e1933',accent);
 b('#17263a',10,.88,4,8,1.76,1.7);b(accent,10,1.82,4,8.17,.12,1.88);
 b(accent,10,.79,4.87,7.88,.08,.08);
 b(steel,10,2.25,4,.13,.8,.15);b(navy,10,2.66,4,2,1.13,.14);
 board(scene,'ЗАКАЗЫ',10,2.66,4.09,1.9,.84,'#122336',accent);
 obstacles.push([6,3.1,14,4.9]);
 ring(scene,accent,10,.044,6.8,1.5,.04);
 for(const x of [1,19])b(accent,x,5.4,8,.13,.13,15);
}
function goInside(m){
 if(inside||mode!=='city')return;
 if(riding)cityEvent(5);
 if(!m.rebuild)document.querySelectorAll('dialog[open]').forEach(d=>d.close());toggleChat(false);if(!m.rebuild)leave();purge();
 const site=m.room.startsWith('site:')?m.layout.kind:-1;
 const layout=m.layout||{theme:site%3,furniture:[],catalog:[]};
 const model=makeApartment(layout,layout.catalog,-1),world=new T.Scene(),obstacles=[];
 world.background=new T.Color('#15213c');model.scene.scale.setScalar(2);world.add(model.scene);
 for(const o of layout.furniture){
  if(o.x<0)continue;
  let [, ,w,d]=layout.catalog[o.kind];if(o.r%2)[w,d]=[d,w];
  obstacles.push([o.x*2,o.z*2,(o.x+w)*2,(o.z+d)*2])
 }
 if(site>=0){currentCatalog=layout.catalog;shopInterior(world,site,obstacles,layout)}
 for(const [x,z,w,d] of [[10,16.12,20,.24],[20.12,8,.24,16]]){
  box(world,'#233753',x,2.95,z,w,6,d);box(world,mint,x,5.17,z-.13,w,.09,d)
 }
 const title=site>=0?layout.sign:'Квартира №'+layout.code;
 const {catalog,...design}=layout;inside={key:m.room,site,lot:layout.id,owner:layout.owner,design:JSON.stringify(design),world,model,obstacles,title,oldTilt:tilt};
 ui.classList.add('walking');lines.replaceChildren();feedTime=0;
 world.add(hero);hero.visible=true;weapon.visible=false;pos=hero.position;
 const occupied=(x,z)=>blocked(x,z)||roster.some(p=>p.id!==myId&&p.place===m.room&&Math.hypot(p.x-x,p.z-z)<1.6);
 pos.set(10,0,12);az=0;tilt=.36;vy=0;near=-1;
 if(occupied(pos.x,pos.z)){
  for(const [x,z] of [[8,10],[12,10],[10,9],...Array.from({length:80},(_,n)=>[1+n%10*2,15-2*Math.floor(n/10)])]){
   if(!occupied(x,z)){pos.set(x,0,z);break}
  }
 }
 enterScene(world);cam.fov=71;cam.updateProjectionMatrix();spaceControls();
 notify(site>=0?'Подойди к стойке заказов':'Чат виден только тем, кто в квартире');
}
function backStreet(){
 if(!inside)return;
 document.querySelectorAll('dialog[open]').forEach(d=>d.close());toggleChat(false);lines.replaceChildren();feedTime=0;
 purge();city.add(hero);tilt=inside.oldTilt;
 inside.model.sun.shadow.dispose();clearModel(inside.world);
 inside=null;ui.classList.remove('walking');home();spaceControls()
}
function blocked(x,z){return (mode==='club'?(atUni?campus50.obstacles:clubObstacles):inside.obstacles).some(([a,b,c,d])=>x>a-.34&&x<c+.34&&z>b-.34&&z<d+.34)}
function indoorsFrame(dt){
 const forward=new V(-S(az),0,-C(az)),side=new V(C(az),0,-S(az)),move=walkVector(forward,side);
 if(keys.Space&&pos.y===0)vy=6;vy-=22*dt;pos.y=Math.max(0,pos.y+vy*dt);
 const d=dt*(keys.ShiftLeft||keys.ShiftRight?9:5.7);
 for(const axis of ['x','z']){
  const old=pos[axis];pos[axis]=clamp(old+move[axis]*d,.65,axis==='x'?19.35:15.35);
  if(blocked(pos.x,pos.z))pos[axis]=old
 }
 if(move.lengthSq()){const a=Math.atan2(move.x,move.z)-hero.rotation.y;hero.rotation.y+=Math.atan2(S(a),C(a))*Math.min(1,dt*17);step+=d*1.6}
 legs[0].rotation.x=move.length()*.7*S(step);legs[1].rotation.x=-legs[0].rotation.x;
 body.position.y=.04*Math.abs(S(step));
 const pivot=pos.clone().setY(2.35+pos.y*.8),back=forward.clone().multiplyScalar(-C(tilt)).setY(S(tilt));
 let distance=5.8;
 for(let l=.25;l<=distance;l+=.15){
  const v=pivot.clone().addScaledVector(back,l);
  if(v.x<.32||v.x>19.68||v.z<.32||v.z>15.68){distance=l-.13;break}
 }
 cam.position.copy(pivot).addScaledVector(back,distance);cam.lookAt(pivot);hero.visible=distance>1.25;
 if(mode==='club')return clubPrompt();
 near=inside.site>=0&&Math.hypot(pos.x-10,pos.z-6)<3.7?99:-1;
 $('#call').hidden=near<0;$('#call').textContent='E　 Заказы и управление';
}

function remote(p){
let g=group(city),root=group(g),feet=[];let col=p.color||'#ff7744',capColor=p.hat||navy;
soft(root,col,0,1.24,0,.92,.97,.56,.14);soft(root,'#e0a57b',0,1.99,0,.76,.71,.69,.14);
soft(root,capColor,0,2.32,0,.86,.27,.87);soft(root,capColor,0,2.22,.42,.87,.067,.49);soft(root,black,0,2.01,.325,.801,.21,.115);soft(root,mint,0,2.02,.389,.72,.043,.01);
soft(root,col,0,1.55,-.24,.91,.39,.45);soft(root,steel,0,1.2,-.38,.54,.67,.29);box(root,mint,0,1.28,-.536,.34,.052,.03);
let arm;for(let s of [-1,1]){let l=group(g,.219*s,.88,0);feet.push(l);soft(l,navy,0,-.35,0,.385,.711,.44);soft(l,cream,0,-.74,.07,.421,.261,.62);let a=group(g,s*.547,1.58,0);if(s===1)arm=a;soft(a,col,0,-.32,0,.28,.7,.42);soft(a,'#df9f70',0,-.694,0,.26,.25,.268)}
batch(root);let c=document.createElement('canvas');c.width=512;c.height=100;let ctx=c.getContext('2d');ctx.fillStyle='#061425e5';ctx.beginPath();ctx.roundRect(2,2,508,96,39);ctx.fill();ctx.font='bold 54px Arial';ctx.textAlign='center';ctx.fillStyle='#a5ffe9';ctx.fillText(p.name,256,68,470);let tx=new T.CanvasTexture(c);tx.colorSpace=T.SRGBColorSpace;let label=add(g,new T.Sprite(new T.SpriteMaterial({map:tx,depthWrite:false,toneMapped:false})),0,2.94,0);label.scale.set(2.86,.56,1);
g.position.set(p.x,p.y,p.z);return {g,arm,feet,color:p.color,hat:p.hat,to:new V(),data:p}}
function purge(){for(let r of remotes.values())clearModel(r.g);remotes.clear()}
function avatars(){let ids=new Set;
for(let p of roster){if(p.id===myId||!(coop?p.team:mode==='city'&&p.place===(inside?.key||orbit.place())))continue;
ids.add(p.id);let r=remotes.get(p.id);if(!r||p.color!==r.color||p.hat!==r.hat){if(r)clearModel(r.g);r=remote(p);remotes.set(p.id,r)}(coop?scene:inside?.world||orbit.scene()).add(r.g);transit.remote(r.g,p.board&&!inside&&!coop);orbit.cargo(r.g,p.cargo&&!coop&&!inside);r.to.set(p.x,p.y,p.z);r.data=p}
for(let [id,r] of remotes)if(!ids.has(id)){clearModel(r.g);remotes.delete(id)}}
function syncFrame(dt){
for(let {g,feet,to,arm,data:p} of remotes.values()){let walking=g.position.distanceTo(to)>.054;g.position.lerp(to,1-Math.exp(-dt*17));g.rotation.y=p.a;feet[0].rotation.x=walking?.69*S(clock*12):0;feet[1].rotation.x=-feet[0].rotation.x;arm.rotation.z=p.wave?2.54+.36*S(clock*11):.13;arm.rotation.x=p.team?-1.35:0;g.scale.y=p.team&&!p.life?.43:1}
$('#social').hidden=!multiplayer||!login.hidden||!(mode==='city'||coop);$('#feed').hidden=$('#social').hidden||performance.now()>feedTime||!channel.hidden;$('#squad').hidden=!coop;if(mode!=='city'&&!coop&&!channel.hidden)toggleChat(false);
spaceControls();$('#teamBtn').hidden=coop||!!inside;$('#waveBtn').hidden=coop;$('#social').style.top=coop?'28%':'';
if(coop&&squadBattle){let o=squadBattle.boss;bp.lerp(new V(o.x,o.y,o.z),Math.min(1,dt*22));boss.rotation.y=o.a}
}
function joinTeam(){if(!secret||joinPending||coop)return;release();toggleChat(false);if(mode==='city')lobby();joinPending=true;let cfg={};for(let k of ['kind','arms','crown','gaze','mantle','style','power','speed','size','laser','armor','alloy','zone','trim','neon','fog','sun','sky','tile','edge','weather'])cfg[k]=P[k];emit({type:'join',cfg})}
$('#teamBtn').onclick=$('#joinTeam').onclick=joinTeam;
function cleanupTeam(){if(coop||joinPending)emit({type:'leave'});coop=joinPending=false;squadBattle=null;$('#waiting').hidden=true;for(let o of netObjects.values())o.removeFromParent();netObjects.clear();purge();if(oldPrefs){Object.assign(P,oldPrefs);oldPrefs=null;save();makeArena();makeBoss();bp=boss.position}$('#again').textContent='ЗАНОВО'}
function teamObjects(b){
let ids=new Set;
function spawn(id,build){ids.add(id);if(!netObjects.has(id))netObjects.set(id,build());return netObjects.get(id)}
let a=b.atk;if(a)spawn(a.id,()=>{msg(['ЗАЛП','ВЫЙДИ ИЗ КРУГА','РЫВОК','УДАРНАЯ ВОЛНА'][a.type],a.wait);
if(a.type===1||a.type===3)return target(new V(a.x,0,a.z),a.type===1?5:3.7);
let g=group(scene,a.sx,.09,a.sz),length=Math.hypot(a.x-a.sx,a.z-a.sz);g.rotation.y=Math.atan2(a.x-a.sx,a.z-a.sz);box(g,red,0,0,length/2,a.type===2?6:1,.03,length);return g});
for(let h of b.hazards){let o=spawn(h.id,()=>h.r?ring(scene,pink,h.x,.16,h.z,1,.026):box(scene,eyes,h.x,1.53,h.z,.56,1.39,.56));if(h.r)o.scale.setScalar(h.r);else{o.position.set(h.x,1.53,h.z);o.rotation.z=b.time*9}}
for(let [id,o] of netObjects)if(!ids.has(id)){o.removeFromParent();o.traverse(m=>{if(m.geometry?.type==='TorusGeometry')m.geometry.dispose()});netObjects.delete(id)}}
let received41=0,raid41=null;
function receive(m){
 if(m.type==='plots'){syncLand(m.plots);return}
 if(m.type==='inside'){goInside(m);return}
if(m.type==='party'){confetti(m.x,m.z);tell(m.text);return}
if(m.type==='hello'){if(firstArrival){firstArrival=false;let j=m.spawn;pos.x=j%5===0?0:((j%5+1)>>1)*2.1*(j%2?1:-1);pos.z=28-Math.floor(j/5)*2.7;savedPos.copy(pos)}secret=m.secret;myId=m.id;nick.value=m.name;login.hidden=true;lines.replaceChildren();m.history.forEach(x=>chatLine(x,true));return}
if(m.type==='clear'){lines.replaceChildren();feedTime=0;return}
if(m.type==='kick'){backStreet();secret='';if(coop)backTown();login.hidden=false;$('#connectState').textContent='Сеанс завершён преподавателем.';return}
if(m.type==='notice'){joinPending=false;tell(m.text);return}
if(m.type==='chat'){chatLine(m);return}
if(m.type==='enter'){
if(!joinPending){emit({type:'leave'});return}joinPending=false;coop=true;finished=false;received41=0;raid41=m.id;currentQuiz=0;oldPrefs={...P};Object.assign(P,m.cfg);makeArena();makeBoss();bp=boss.position;start();pos.set(m.x,0,m.z);yaw=Math.atan2(m.x,m.z+6);due=Infinity;$('#again').textContent='ВЕРНУТЬСЯ В ГОРОД';return}
if(m.type==='answered'&&coop){
 if(m.raid!==raid41||m.round<=received41||m.round<currentQuiz)return;
 received41=currentQuiz=m.round;
 q=null;field.blur();$('article').hidden=true;$('#hud').classList.remove('paused');if(m.skip)return;effects[m.buff]=m.until;if(m.ok)good++;else bad++;msg((m.ok?'Верно! ':'Ошибка! ')+labels[m.buff],2);tone(m.ok?420:190,m.ok?940:42,.22,.11);return}
if(m.type==='finish'&&coop){finished=true;$('#waiting').hidden=$('article').hidden=true;$('#hud').classList.remove('paused');q=null;score=m.points;good=m.good;hp=m.win?0:Math.max(hp,1);life=m.win?Math.max(life,1):0;held=false;update(0);$('#squad').hidden=true;cleanupTeam();$('#again').textContent='ВЕРНУТЬСЯ В ГОРОД';$('#again').onclick=()=>{backTown();$('#again').onclick=start};boss.visible=!m.win;return}
if(m.type==='laser'&&coop&&m.who!==myId){let p=remotes.get(m.who);if(!p)return;let v=new V(...m.at),w=p.g.position.clone().setY(1.43);let beam=box(scene,mint,...w.clone().lerp(v,.5).toArray(),.027,.027,v.distanceTo(w));beam.lookAt(v);bits.push({o:beam,v:new V,ttl:.088});burst(v,3);return}
if(m.type!=='world')return;
offers=m.invites||[];
 if(inside&&inside.key!==m.room)backStreet();
 roster=m.roster;raid=m.raid;orbit.peers(roster,myId);avatars();$('#online').textContent='● '+roster.length+' в сети';$('#roster').textContent=roster.map(p=>p.name+(p.team?' ⚔':'')).join(' • ');
$('#teamBtn').textContent=raid?'В бой · '+raid.n:'Отряд';$('#joinTeam').textContent=raid?'Войти в бой • '+names[raid.kind]+' ('+raid.n+')':'Создать общий бой';
let b=m.b;if(!coop||!b)return;if(m.receipt&&m.receipt.raid===b.id&&m.receipt.round>received41)receive(m.receipt);squadBattle=b;let me=roster.find(p=>p.id===myId);if(!me)return;
if(me.life<life){shake=.25;immune=t+.76;tone(120,25,.32,.16,'triangle')}life=me.life;hp=b.hp;maxHP=b.max;t=b.time;
teamObjects(b);let team=roster.filter(p=>p.team);$('#squad').innerText=team.map(p=>p.name+'　'+p.life+' ♥').join('\n');
if(b.pause&&me.life&&!me.done&&currentQuiz!==b.round){toggleChat(false);currentQuiz=b.round;qi=b.round-1;due=0;quiz()}

let waiting=b.pause&&!q;$('#waiting').hidden=!waiting;if(waiting){release();const live=team.filter(p=>p.life),left=live.filter(p=>!p.done);
 $('#waiting p').textContent='Раунд '+b.round+' · готовы '+(live.length-left.length)+' из '+live.length+' · решают '+left.map(p=>p.name).join(', ')}
if(!life&&!b.pause)msg('Наблюдение • отряд продолжает бой',1)}
if(multiplayer){
login.hidden=false;$('#joinTeam').hidden=false;connect();
setInterval(()=>{if(!secret||netQueue.length>8)return;emit({type:'move',craft:orbit.telemetry(),room:inside?.key||null,place:transit.flying()?'flight':mode==='city'?orbit.place():mode,x:+pos.x.toFixed(2),y:+pos.y.toFixed(2),z:+pos.z.toFixed(2),board:transit.active(),a:+hero.rotation.y.toFixed(3),color:P.hood,hat:P.cap})},120)}
document.addEventListener('keydown',e=>{if(visitors.open){e.stopImmediatePropagation();return}if(!login.hidden){e.stopImmediatePropagation();return}
if(!channel.hidden){if(e.code==='Escape')toggleChat(false);e.stopImmediatePropagation();return}
if(multiplayer&&secret&&!q&&(mode==='city'||coop)&&e.code==='KeyT'&&!e.repeat){e.preventDefault();toggleChat(true);e.stopImmediatePropagation()}},true);


// Панорама, прибрежная линия и общественные здания
const boulevard=group(city),train=group(city),displays=[],lasers=[],flowers=['#f95585','#ff9156','#ffc433'];
let nightSky=new T.BufferGeometry(),dots=[];
for(let i=0;i<1300;i++)dots.push(rand()*180-90,rand()*42+3,rand()*180-90);
nightSky.setAttribute('position',new T.Float32BufferAttribute(dots,3));let dust=add(city,new T.Points(nightSky,new T.PointsMaterial({color:'#ffdf9a',size:.105,transparent:true,opacity:.84})));
for(let s of [-1,1]){
for(let i=0;i<5;i++){
let g=group(boulevard,s*7.23,0,1.8+i*5.25);
box(g,navy,0,.065,0,.62,.129,2.52);box(g,s===1?mint:gold,0,.145,0,.195,.055,2.28)}
for(let i=0;i<3;i++){let g=group(boulevard,s*(12.42+3.46*i),0,24);
box(g,cream,0,.321,0,3.21,.69,1.43);box(g,navy,0,.24,.715,3.04,.21,.062);
for(let j=0;j<12;j++){let x=rand()*2.9-1.45,z=rand()-.5;orb(g,j%2?'#1e775a':'#5fba63',x,.762,z,.9,.674,.86);orb(g,flowers[j%3],x,1.07,z,.27,.25,.27)}
block(g.position.x,24,3.23,1.4,1.03)}
for(let j=0;j<6;j++){let x=s*(11.7+j*.52),g=group(boulevard,x,0,-13);box(g,s===1?mint:gold,0,3+j*.93,0,.158,6+j*1.86,.158)}
for(let i=0;i<11;i++){let x=s*(3.52+i*.382);box(boulevard,i%2?rose:coral,x,3.1,-3.39-Math.abs(x)*.2,.138,6.17,.142)}
for(let i=0;i<7;i++){let x=s*(10+i*2.9);box(boulevard,steel,x,10,-22,.138,7,.138);box(boulevard,i%2?lime:mint,x,13.4,-22,.45,.53,.45)}
}
for(let j=0;j<4;j++){let g=group(train,j*6.86,0,0);box(g,cream,0,0,0,6.69,2.42,2.19);box(g,slate,0,.25,0,6.74,1.07,2.25);box(g,aqua,0,-.63,0,6.7,.32,2.243);
for(let k=-2;k<=2;k++){box(g,mint,k*1.176,.3,0,.814,.56,2.285)}box(g,lemon,0,1.28,0,6.29,.17,2)}
batch(train);for(let z of [-24]){box(boulevard,navy,0,9.3,z,169,.77,3.5);box(boulevard,mint,0,9.27,z+1.79,169,.1,.11);for(let i=-5;i<=5;i++){if(!i)continue;let x=i*15.61;box(boulevard,slate,x,4.6,z,1.144,9.31,1.44);block(x,z,1.21,1.54,10)}}
for(let i=0;i<14;i++){let u=i*pi/7,g=group(boulevard,0,0,-15);g.rotation.y=u;box(g,i%2?mint:rose,0,11.156,10.38,.22,1.49,.18)}
for(let s of [-1,1]){
let g=group(boulevard,12.55*s,0,7.44);g.rotation.y=-s*.41;box(g,navy,0,4.1,0,1.333,8.2,1.28);box(g,s>0?mint:gold,0,4.1,.664,1.17,7.82,.122);
for(let i=0;i<4;i++){let q=group(g,0,2.24+i*1.31,.78);for(let j of [-1,1])box(q,navy,j*.221,0,0,.54,.189,.08).rotation.z=j*.53}
}
function venue(i,x,z,title,c,accent){
let g=group(boulevard,x,0,z);block(x,z-5.8,14,10.6,10);box(g,navy,0,4,-5.8,14,8,10.55);box(g,slate,0,4,-.452,13.49,7.62,.45);
for(let s of [-1,1]){for(let j=0;j<7;j++){box(g,j%2?c:steel,s*(3.45+j*.5),3.7,-.091,.27,7.36,.41)}
box(g,accent,s*2.52,2.13,.14,.132,4.24,.24);box(g,black,s*1.22,2.09,.12,2.41,4.18,.19)}
box(g,c,0,8,-5.8,14.61,.39,11.24);box(g,accent,0,4.2,.124,5.25,.134,.24);
board(g,title,0,5.91,.37,11.9,2.03,'#101932',places[i][3]);ring(g,accent,0,.097,1.61,1.67,.063);let gem=obj(city,new T.OctahedronGeometry(.55),accent,x,1.73,z+1.61);displays.push(gem);
if(i===6){let dice=group(g,0,10.37,-2);dice.rotation.set(.28,.29,.26);box(dice,cream,0,0,0,4,4,4);for(let j of [-1,0,1])orb(dice,navy,j,j,2,.61,.61,.11);for(let s of [-1,1])for(let n of [-1,1])orb(dice,coral,-2,s,n,.12,.58,.58)}
else for(let i=-6;i<=6;i++){let h=2+2*C(i*1.47);box(g,i%2?accent:c,i*.91,8.9+h*.5,-1.34,.64,1+h,1)}
}
venue(6,-18,56,'ШАНС', '#812ea6',rose);venue(7,18,56,'РИТМ',aqua,mint);
for(let s of [-1,1]){let g=group(boulevard,s*12,0,30);g.rotation.y=pi;box(g,navy,0,2,0,.19,4,.21);board(g,s===1?'← РИТМ':'ШАНС →',0,3.75,.12,4.66,1.14,'#09162d',s===1?'#73ffe6':'#ffb0dd')}
inst(boulevard);
function living(dt){cityEffects(dt);train.position.set((clock*12)%220-118,11.01,-24);dust.position.y=S(clock*.38)*2;dust.rotation.y=.013*clock;displays.forEach(g=>{g.rotation.y=clock*2;g.position.y=1.6+.2*S(clock*3)});if(riding||!chart.hidden)return;
for(let i=6;i<places.length;i++){let [,x,z]=places[i];if(Math.hypot(pos.x-x,pos.z-z)<4.7){near=i;$('#call').hidden=false;$('#call').textContent='E　 Войти • '+places[i][0]}}}

// Парные приветствия, витрины и огни города
const confettiBits=[];
function confetti(x,z){for(let i=0;i<80;i++){let a=R()*2*pi,r=R()*6;let o=box(city,[mint,rose,gold,lime][i%4],x,3+R(),z,.13,.225,.093);confettiBits.push({o,v:new V(S(a)*r,5+R()*7,C(a)*r)})}chirp(920)}
const storefront=group(city),shimmer=[],cityLights=[];
function lightingFX(){
let palette=['#28c5cc','#ff7960','#9571da','#ffb74c'];
for(let i=0;i<22;i++){
let side=i%2?1:-1,x=side*(11.2+rand()*2.2),z=-17+rand()*10;
let g=group(storefront,x,0,z);let base=3.12+rand()*2.31;
for(let j=0;j<3;j++){let v=group(g,0,base,0);v.rotation.z=side*(.23+rand()*.36);orb(v,j%2?'#ee8aac':'#ffb2b1',0,1.08,0,2.7,1.87,2.36)}
cyl(g,'#674338',0,base/2,0,.26,base,.26)}
for(let i=0;i<2;i++){let s=i?1:-1;for(let j=0;j<4;j++){let g=group(storefront,s*(12.6+j*3.4),0,42);
box(g,navy,0,1.4,0,3.16,2.8,2.9);box(g,i?mint:rose,0,2.77,0,3.32,.126,3.14);box(g,palette[j],0,3.07,0,3.36,.51,3.3);box(g,cream,0,1.31,-1.47,2.93,1.7,.17);
for(let k=-2;k<=2;k++)box(g,k%2?slate:palette[j],k*.536,1.21,-1.59,.383,.881,.14);block(s*(12.6+j*3.4),42,3.18,3,3.6)}
for(let z of [1,15,28]){let lamp=add(city,new T.PointLight(i?0x33fff4:0xffa049,0,13,2),s*10.4,4,z);cityLights.push(lamp)}
for(let i=0;i<5;i++){let g=group(storefront,s*(12+i*3.8),0,-27);g.rotation.y=-s*.22;
for(let j=0;j<6;j++){let o=box(g,j%2?rose:mint,0,12.25+j*.52,0,2.28,.116,.141);o.rotation.z=s*.31}}}
for(let s of [-1,1])for(let i=0;i<6;i++){
let g=group(storefront,s*(12.2+i*2.08),0,66.8);box(g,navy,0,3,0,.11,6,.11);
for(let n=0;n<6;n++){let y=5.84-.5*S(pi*n/6);box(g,steel,s*n*.346,y,0,.37,.056,.055);orb(g,n%2?bright:gold,s*n*.346,y-.166,0,.156,.224,.156)}}
for(let i=0;i<85;i++){let a=group(storefront,(rand()-.5)*140,.011,81+rand()*16);box(a,rand()>.42?'#49a9c1':'#9de9ed',0,0,0,rand()*3+.24,.036,.088)}
inst(storefront)}
lightingFX();
// Materials and lights for the waterfront promenade.
function promenadeSurface(){
 const m=document.createElement('canvas');m.width=m.height=768;
 const c=m.getContext('2d');c.fillStyle='#414f68';c.fillRect(0,0,768,768);
 for(let i=0;i<8;i++)for(let j=0;j<8;j++){
  const l=56+Math.sin(53*i+j*4)*2;
  c.fillStyle='hsl(215 16% '+l+'%)';c.fillRect(i*96+1,j*96+1,94,94);
  c.fillStyle='#ffffff2a';c.fillRect(i*96+1,j*96+1,94,1)
 }
 let q=9189;
 for(let i=0;i<28000;i++){q=q*16807%2147483647;c.fillStyle=i%2?'#ffffff14':'#101b3720';c.fillRect(q%768,(q>>11)%768,1.3,1)}
 const tx=new T.CanvasTexture(m);tx.wrapS=tx.wrapT=T.RepeatWrapping;tx.repeat.set(4.5,4.125);tx.anisotropy=4;tx.colorSpace=T.SRGBColorSpace;
 return new T.MeshStandardMaterial({map:tx,roughness:.36,metalness:.14})
}
function makeNightFX(){
 const lights=group(city),frames=group(city),sparkles=[];
 function glowPool(x,z,w,d,color,alpha){
  const m=document.createElement('canvas');m.width=m.height=128;
  const c=m.getContext('2d'),g=c.createRadialGradient(64,64,0,64,64,64);
  g.addColorStop(0,'#fff');g.addColorStop(.4,'#ffffff6a');g.addColorStop(1,'#ffffff00');c.fillStyle=g;c.fillRect(0,0,128,128);
  const plane=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({map:new T.CanvasTexture(m),color,transparent:true,opacity:alpha,depthWrite:false,blending:T.AdditiveBlending}));
  plane.rotation.x=-pi/2;add(lights,plane,x,.085,z)
 }
 for(const s of [-1,1]){
  const hue=s<0?'#ff8b38':'#23efe0';
  glowPool(20*s,13,16,15,hue,.48);
  for(const z of [1,15,28])glowPool(10.4*s,z,9,10,hue,.23);
  for(const z of [2,17,29]){
   const g=group(frames,s*11.9,0,z);
   box(g,navy,0,2.9,0,.135,5.8,.135);
   box(g,steel,0,.32,0,.45,.65,.45);
   box(g,s<0?gold:mint,0,4.76,0,.21,1.7,.21);
   for(let j=0;j<11;j++){
    const u=j/10;
    const px=-s*(j*.94),py=5.52+1.64*u-.89*S(pi*u);
    const bulb=orb(g,j%4===0?(s<0?rose:mint):bright,px,py-.17,0,.17,.23,.17);
    if(j){
     const prev=5.52+1.64*(u-.1)-.89*S(pi*(u-.1));
     box(g,navy,px+s*.47,(py+prev)/2,0,Math.hypot(.94,py-prev),.034,.034).rotation.z=Math.atan2(py-prev,-s*.94)
    }
   }
   for(let j=0;j<4;j++)box(g,bright,-s*(9.4+j*.714),7.16,0,.71,.032,.032)
  }
  for(const z of [5,23]){
   const x=s*8.15;
   box(frames,'#243952',x,.26,z,1.1,.52,3.8);
   box(frames,s<0?gold:mint,x,.56,z,1.14,.055,3.86);
   block(x,z,1.12,3.85,.85);
   for(let i=0;i<13;i++)orb(frames,['#31867e','#3aaf88','#7bbc76'][i%3],x+.16*C(i*2),.78+.12*S(23*i),z-1.6+i*.26,.8,.68,.78)
  }
 }
 glowPool(0,.1,18,16,'#ff315b',.5);
 glowPool(0,10,12,12,'#45eaff',.28);
 for(let j=0;j<48;j++){
  const a=pi*j/24;
  box(frames,j%4?mint:cream,S(a)*5.02,.054,10+C(a)*5.02,.083,.045,j%4?.2:.48).rotation.y=a
 }
 inst(frames);
 // Floating motes use one draw call.
 for(let i=0;i<340;i++)sparkles.push(S(i*34.77)*23,1+(i*29%103)*.105,9+C(i*3.47)*32);
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(sparkles,3));
 const motes=new T.Points(geometry,new T.PointsMaterial({size:.052,color:'#ffffbd',transparent:true,opacity:.8,depthWrite:false}));
 lights.add(motes);
 const halo=group(lights,0,16.3,-9);
 for(let i=0;i<3;i++){const o=ring(halo,i===1?rose:mint,0,0,0,3.62+i*.31,.039);o.rotation.set(1.14,i*.62,i*.48)}
 return u=>{lights.visible=record.night;motes.position.y=S(.6*u)*.8;motes.rotation.y=u*.025;halo.rotation.z=u*.16;halo.rotation.y=.4*S(.87*u)}
}
const promenadeFX=makeNightFX();

function cityEffects(dt){
 promenadeFX(clock);city.userData.sky.material.uniforms.uTime.value=clock;
for(let l of cityLights)l.intensity=record.night?47:0;
for(let i=confettiBits.length-1;i>=0;i--){let {o,v}=confettiBits[i];o.position.addScaledVector(v,dt);v.y-=11*dt;o.rotation.x+=dt*6;o.rotation.y+=dt*4;if(o.position.y<0){o.removeFromParent();confettiBits.splice(i,1)}}
}


// Шанс и Ритм
const museum=group(roomScene),disk=group(museum),musicHall=group(roomScene),pads=[],palette2=['#ff527a','#35e6c6','#ffe059','#9072ff'];
let spinEnd=0,spinResult=null,stats=[0,0,0,0],experiment=0,samples=0,prediction=0,beatSeq=[],cursor=0,demoUntil=0,lit=-1,litUntil=0;
const sectors=[0,1,0,2,0,1,0,3],weight=[4,2,1,1],words=['Розовый','Мятный','Жёлтый','Фиолетовый'];
cyl(museum,steel,0,.24,0,7.3,.42,7.3);ring(museum,gold,0,.58,0,3.54,.069);
for(let i=0;i<8;i++){let c=sectors[i],g=group(disk);g.rotation.y=i*pi/4;let mesh=obj(g,new T.CylinderGeometry(3.35,3.35,.25,28,1,false,-pi/8,pi/4),palette2[c],0,.57,0);let number=board(g,''+(c+1),0,.709,2.52,1,1,'transparent','#07152a');number.rotation.x=-pi/2;number.rotation.z=0;let a=group(g);a.rotation.y=pi/8;box(a,navy,0,.703,1.66,.044,.035,3.34)}
cyl(museum,navy,0,.71,0,1.77,.36,1.77);ring(museum,mint,0,.91,0,.65,.054);spike(museum,cream,0,1.01,3.44,.37,.87).rotation.x=-pi/2;
for(let i=0;i<4;i++){let g=group(musicHall,i%2?1.58:-1.58,0,i<2?-1.58:1.58);soft(g,steel,0,.3,0,3.06,.53,3.06,.17);let p=soft(g,new T.MeshStandardMaterial({color:palette2[i],emissive:palette2[i],emissiveIntensity:.09}),0,.63,0,2.84,.32,2.84,.153);pads.push(p);let n=board(g,String(i+1),0,.807,0,1.32,1.32,'transparent');n.rotation.x=-pi/2}
// Учебное казино. Карты 0..51, достоинства от двойки до туза.
let lounge,seat=-1,clubTilt,clubObstacles=[];
const tables35=['Автоматы','Покер','21','Колесо','Рулетка','Кости','Баккара','Плинко'];
const spots35=tables35.map((_,i)=>[i%2?15:5,12.5-3.25*Math.floor(i/2)]);
ui.insertAdjacentHTML('beforeend','<div id="clubNav"><button id="clubBack">← В город</button><span>ШАНС　/　Подойди к столу</span><button id="clubList">Столы</button></div>');
function makeClub(){
 const w=new T.Scene();w.background=new T.Color('#110e23');
 w.add(new T.HemisphereLight(0xffe6ff,0xb19aff,1.8));
 const lamp=new T.DirectionalLight(0xffecc9,2);lamp.position.set(6,10,5);w.add(lamp);
 const dark='#1a1631',trim='#bc8356',felt='#12645d',warm=glow('#ffb558');
 box(w,dark,10,-.13,8,20,.25,16);
 box(w,'#591e42',10,0,8,5,.03,16);
 for(const x of [7.6,12.4])box(w,warm,x,.02,8,.04,.02,16);
 for(const z of [0,16]){
  box(w,dark,10,3,z,20,6,.2);
  for(const y of [.2,4.7,5.1])box(w,warm,10,y,z,20,.04,.25)
 }
 sign(w,'♠  Ш А Н С  ♦',10,3.55,.18,7,'#ffb65c');
 sign(w,'КЛУБ ВЕРОЯТНОСТЕЙ',10,2.1,.19,4.6,'#ff96c6');
 for(const x of [0,20]){
  box(w,'#341d44',x,3,8,.2,6,16);
  for(let z=1;z<16;z+=2)box(w,x?pink:blue,x,2.6,z,.3,5.2,.045)
 }
 for(let z=2;z<16;z+=4){
  const light=ring(w,warm,10,5.2,z,1.2,.035);light.rotation.x=pi/2;
  for(let i=0;i<8;i++)orb(w,warm,10+C(i*pi/4),5.12,z+S(i*pi/4),.12,.32,.12)
 }
 spots35.forEach(([x,z],i)=>{
  const side=x<10?-1:1,accent=i%2?pink:blue;
  clubObstacles.push([x-1.6,z-1,x+1.6,z+1]);
  cyl(w,trim,x,.5,z,1.25,1,1.15);
  cyl(w,accent,x,.92,z,3.2,.07,2);
  cyl(w,trim,x,1,z,3.25,.13,2.04);
  cyl(w,felt,x,1.08,z,3.1,.08,1.89);
  const title=group(w,x,2.5,z);title.rotation.y=-side*.97;
  box(title,dark,0,0,0,2.9,.75,.1);box(title,accent,0,-.38,0,2.9,.04,.11);
  sign(title,tables35[i],0,0,.07,2.54,i%2?'#ff8bcc':'#63efff');
  if([3,4].includes(i)){
   cyl(w,black,x,1.22,z,1.46,.18,1.46);
   for(let j=0;j<20;j++)orb(w,j%2?'#d32151':trim,x+.6*C(j*pi/10),1.32,z+.6*S(j*pi/10),.15,.06,.15);
   cyl(w,warm,x,1.36,z,.14,.28,.14)
  }else if(i===0||i===7){
   const machine=group(w,x,1.7,z);machine.rotation.y=-side*1.1;
   box(machine,'#803460',0,0,0,1.65,1.2,.52);
   box(machine,black,0,0,.28,1.5,.87,.08);sign(machine,i?'● ● ●':'★ ♦ ★',0,0,.34,1.38,'#ffcd72')
  }else{
   for(let j=-1;j<2;j++){
    box(w,'#fff0ce',x+j*.39,1.15,z,.32,.04,.47).rotation.y=j*.17;
    cyl(w,j?pink:blue,x+j*.25,1.22,z+.51,.18,.2,.18)
   }
  }
  for(const s of [-1,1]){
   const a=x+side*2.35,b=z+s*.65;
   cyl(w,trim,a,.36,b,.21,.72,.21);cyl(w,'#a93264',a,.78,b,.82,.16,.82);
   clubObstacles.push([a-.38,b-.38,a+.38,b+.38])
  }
 });
 return w
}
function stroll35(first=false){
 if(first){leave();clubTilt=tilt;az=0;tilt=.32;pos=hero.position;pos.set(10,0,11.8);hero.rotation.y=pi;vy=0}
 release();mode='club';seat=-1;near=-1;spinResult=null;
 ui.classList.remove('indoor');ui.classList.add('clubWalk');
 rooms.replaceChildren();rooms.hidden=true;
 lounge??=makeClub();lounge.add(hero);hero.visible=true;weapon.visible=false;enterScene(lounge);bloom.strength=.24
}
function sit35(i){
 release();mode='chance';ui.classList.remove('clubWalk');ui.classList.add('indoor');
 rooms.hidden=false;rooms.scrollTop=0;museum.visible=i===3;musicHall.visible=lab.visible=pedestal.visible=false;
 enterScene(roomScene);experiment=0;spinResult=null;disk.rotation.y=spinEnd=0;
 if(i<0)hall34();else if(i<4)chanceLab.open(i);else hall34(i)
}
$('#clubBack').onclick=exitRoom;$('#clubList').onclick=()=>atUni?campusMenu(0):sit35(-1);
function clubPrompt(){if(atUni){seat=campus50.nearest(pos,clock);$('#call').hidden=seat<0;$('#call').textContent=seat<0?'':'E　'+campus50.labels[seat];return}
 let distance=3.15;seat=-1;
 spots35.forEach(([x,z],i)=>{const d=Math.hypot(pos.x-x,pos.z-z);if(d<distance){seat=i;distance=d}});
 $('#call').hidden=seat<0;$('#call').textContent=seat<0?'':'E　Играть · '+tables35[seat]
}


const hall34=chanceRoom(rooms,n=>sit35(n),walk=>walk?stroll35():exitRoom());
const chanceLab=(()=>{
 const ranks='2 3 4 5 6 7 8 9 10 В Д К Т'.split(' '), suits='♠♥♦♣';
 const pick=a=>a[Math.floor(R()*a.length)], deck=Array.from({length:52},(_,i)=>i);
 const fmt=x=>Number(x.toFixed(4)).toLocaleString('ru',{maximumFractionDigits:4});
 const pct=x=>fmt(100*x)+'%', name=c=>ranks[c%13]+suits[Math.floor(c/13)];
 const card=(c,i=-1)=>'<'+(i<0?'span':'button data-move="'+i+'"')+' class="tile '+(c>=13&&c<39?'red':'')+'">'+name(c)+'</'+(i<0?'span':'button')+'>';
 const row=a=>a.map(c=>card(c)).join('');
 const btn=(i,t)=>'<button data-move="'+i+'">'+t+'</button>';
 const bar=(label,value,extra='')=>'<div class="odds"><div>'+label+'<b>'+pct(value)+'</b></div><progress max="1" value="'+value+'"></progress>'+extra+'</div>';
 let tab=0,correct=0,total=0,hand,dealer,options,symbols,step,log=[];
 const titles=['Автоматы','Покер','21','Колесо'];
 function open(n=0){
  tab=n;spinResult=null;museum.visible=n===3;
  if(n===3){probUI();rooms.insertAdjacentHTML('afterbegin','<button id="backLab">← Игровые столы</button>');$('#backLab').onclick=()=>stroll35();rooms.scrollTop=0;return}
  rooms.innerHTML='<div id="labGame"><div class="labTop"><button id="hall34">♠ Зал</button>'+titles.map((t,i)=>'<button data-tab="'+i+'" class="'+(n===i?'active':'')+'">'+t+'</button>').join('')+'<button id="exitRoom">В город ↗</button></div><div class="labGrid"><div id="felt"></div><div id="coach" aria-live="polite"></div></div></div>';
  rooms.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>open(+b.dataset.tab));
  $('#hall34').onclick=()=>stroll35();$('#exitRoom').onclick=exitRoom;deal();
 }
 function draw(){return pick(deck)}
 function deal(){
  log=[];step=1;
  if(tab===0){
   symbols=['★','♦','☾'].map((s,i)=>({s,n:[2,3,5][i],reward:2+Math.floor(R()*9)}));
  }else if(tab===1){
   hand=[];while(hand.length<5){let c=draw();if(!hand.includes(c))hand.push(c)}
  }else{
   do{hand=[draw(),draw()]}while(sum(hand).v===21);
   dealer=[draw()];
  }
  show();
 }
 function show(feedback='',done=false){
  const felt=$('#felt'),coach=$('#coach');
  let body='',rule='',title='',action='';
  if(tab===0){
   title='Три барабана';
   rule='На каждом барабане 10 равновероятных позиций. Выбери символ. Если он появится хотя бы дважды, получишь указанные учебные баллы, иначе 0. Цель — максимум баллов в среднем.';
   body='<div class="reels">'+(done?hand:['?','?','?']).map(x=>'<span>'+x+'</span>').join('')+'</div>';
   action=symbols.map(({s,n,reward},i)=>btn(i,s+'　'+n+'/10　× '+reward)).join('');
  }else if(tab===1){
   title='Покер · одна замена';
   rule='Колода из 52 карт. Нажми на одну карту для обмена или оставь руку. Цель — наибольший средний балл. Сброшенная карта не возвращается.';
   body='<div class="cards">'+hand.map((c,i)=>card(c,done?-1:i)).join('')+'</div><strong>'+labels[rank(hand)]+'</strong>';
   action=btn(5,'Оставить руку');
   body+='<details><summary>Баллы за комбинации</summary>'+labels.map((l,i)=>l+' — '+points[i]).join('<br>')+'</details>';
  }else{
   title='21 · ход '+step;
   rule='Ближе к 21, чем дилер. Победа +1, ничья 0, проигрыш −1. Туз даёт 1 или 11, картинки — 10. Карты возвращаются в колоду. Дилер берёт до 17 и останавливается на любых 17 и выше. Без бонуса за 21.';
   body='Дилер · '+sum(dealer).v+'<div class="cards">'+row(dealer)+'</div>Ты · '+sum(hand).v+(sum(hand).soft?' (туз за 11)':'')+'<div class="cards">'+row(hand)+'</div>';
   action=btn(0,'Ещё карту')+btn(1,'Стоп');
  }
  felt.innerHTML='<h3>'+title+'</h3>'+body+'<div class="moves">'+(done?'<button id="deal">Следующий раунд →</button>':action)+'</div><div class="rule">'+rule+'</div>';
  coach.innerHTML='<div class="labTag">ВЕРНЫЕ РЕШЕНИЯ　'+correct+' / '+total+'</div>'+(feedback||'<h4>Какой ход выгоднее?</h4><p>'+['Барабаны независимы. Сравни не только частоту символов, но и награду. Например, 50% на 4 балла дают в среднем 2 балла.','После раздачи неизвестны 47 карт. Сколько из них усилят руку и сколько испортят её?','Учитывай и риск перебора, и открытую карту дилера. Если остановиться, дилер всё ещё может перебрать.'][tab]+'</p><p>Выбери ход для разбора. Здесь нет ставок. Баллы нужны только для сравнения решений.</p>')+log.slice(0,-1).reverse().map((s,i)=>'<details><summary>Ход '+(log.length-1-i)+'</summary>'+s+'</details>').join('');
  rooms.querySelectorAll('[data-move]').forEach(b=>b.onclick=()=>move(+b.dataset.move));
  if(done)$('#deal').onclick=deal;
  rooms.scrollTop=felt.scrollTop=coach.scrollTop=0;
 }
 function review(i,choices,why,result,done=true){
  const max=Math.max(...choices.map(x=>x.ev)),best=choices.filter(x=>max-x.ev<1e-9),chosen=choices[i],ok=max-chosen.ev<1e-9;
  total++;if(ok)correct++;
  const html='<h4 class="'+(ok?'good':'oops')+'">'+(ok?'Верно':'Выгоднее иначе')+' · '+chosen.label+'</h4><p>'+result+'</p><p>'+(best.length>1?'Равноценные ходы':'Лучший ход')+' — '+best.map(x=>x.label).join(', ')+'. '+(ok?'':'Разница в среднем — '+fmt(max-chosen.ev)+' балла за ход.')+'</p>'+why+choices.map((x,j)=>'<div class="choice '+(i===j?'chosen':'')+'"><b>'+x.label+'　 E = '+fmt(x.ev)+'</b>'+x.info+'</div>').join('')+'<p>E — средний балл за много повторов из той же позиции. Оцениваем выбор до розыгрыша.</p>';
  log.push(html);show(html,done);
 }
 const labels=['Старшая карта','Пара','Две пары','Тройка','Стрит','Флеш','Фулл-хаус','Каре','Стрит-флеш'];
 const points=[0,1,3,5,7,9,12,25,50];
 function rank(cards){
  const a=cards.map(c=>c%13).sort((a,b)=>a-b),unique=[...new Set(a)];
  const flush=cards.every(c=>Math.floor(c/13)===Math.floor(cards[0]/13));
  const straight=unique.length===5&&(a[4]-a[0]===4||a.join()==='0,1,2,3,12');
  const k=Math.max(...unique.map(x=>a.filter(y=>y===x).length));
  return straight&&flush?8:k===4?7:k===3&&unique.length===2?6:flush?5:straight?4:k===3?3:unique.length===3?2:k===2?1:0;
 }
 function poker(i){
  const rest=deck.filter(c=>!hand.includes(c)),before=rank(hand),old=hand.map(name).join(' ');
  const choices=hand.map((c,j)=>{
   const counts=labels.map(()=>0);
   for(const next of rest){const a=hand.slice();a[j]=next;counts[rank(a)]++}
   const value=counts.reduce((s,n,k)=>s+n*points[k],0);
   return {label:'Сброс '+name(c),ev:value/47,info:bar('Улучшение',counts.slice(before+1).reduce((a,b)=>a+b,0)/47)+'<details><summary>Расчёт по 47 картам</summary>'+counts.map((n,k)=>n?labels[k]+' · '+n+'/47 × '+points[k]+'<br>':'').join('')+'Сумма — '+value+'/47</details>'};
  });
  choices.push({label:'Оставить',ev:points[before],info:'<div>Гарантировано · '+labels[before]+'</div>'});
  if(i<5)hand[i]=pick(rest);
  review(i,choices,'<p>Для каждого сброса перебираем 47 замен. Умножаем балл каждой комбинации на её вероятность и складываем.</p>','Было '+old+'. '+(i<5?'Пришла '+name(hand[i])+'. ':'')+labels[rank(hand)]+' · '+points[rank(hand)]+' б.');
 }
 function slots(i){
  const choices=symbols.map(({s,n,reward})=>{
   const p=n/10,two=3*p*p*(1-p),three=p**3,win=two+three;
   return {label:s,ev:win*reward,info:bar('Совпадение',win)+'<div>('+pct(two)+' + '+pct(three)+') × '+reward+'</div>'};
  });
  const reel=symbols.flatMap(o=>Array(o.n).fill(o.s));
  hand=[pick(reel),pick(reel),pick(reel)];
  const z=symbols[i],hits=hand.filter(s=>s===z.s).length;
  review(i,choices,'<p>Для '+z.s+' вероятность на одном барабане p = '+z.n+'/10. Ровно два совпадения возможны тремя способами. Поэтому P = 3p²(1 − p) + p³. Последнее слагаемое учитывает три совпадения.</p>','Совпадений '+hits+' из 3. Получено '+(hits>=2?z.reward:0)+' б.');
 }
 // Туз сначала стоит 1. Вторая координата хранит возможность добавить 10.
 const value=c=>c%13===12?1:Math.min(10,c%13+2);
 function plus({v,soft},x){
  v+=x;
  if(x===1&&v<=11){v+=10;soft=true}
  if(v>21&&soft){v-=10;soft=false}
  return {v,soft};
 }
 const sum=a=>a.reduce((s,c)=>plus(s,value(c)),{v:0,soft:false});
 function calc21(player,up){
  const dealerMemo=new Map(),playerMemo=new Map();
  function average(s,fn,len){
   const out=Array(len).fill(0);
   for(let x=1;x<=10;x++){
    const a=fn(plus(s,x)),p=(x===10?4:1)/13;
    a.forEach((v,i)=>out[i]+=p*v);
   }
   return out;
  }
  function finish(s){
   const key=s.v+'-'+s.soft;
   if(dealerMemo.has(key))return dealerMemo.get(key);
   const a=s.v>=17?Array.from({length:6},(_,i)=>+(i===Math.min(s.v,22)-17)):average(s,finish,6);
   dealerMemo.set(key,a);return a;
  }
  const dist=finish(up),ev=a=>a[0]-a[2];
  function stand(s){
   const out=[0,0,0];
   dist.forEach((p,i)=>out[i===5||i+17<s.v?0:i+17===s.v?1:2]+=p);
   return out;
  }
  function best(s){
   if(s.v>21)return [0,0,1];
   const key=s.v+'-'+s.soft;
   if(playerMemo.has(key))return playerMemo.get(key);
   const stop=stand(s),hit=s.v===21?stop:average(s,best,3);
   const a=ev(hit)>ev(stop)?hit:stop;playerMemo.set(key,a);return a;
  }
  const bust=deck.filter(c=>plus(player,value(c)).v>21).length;
  const choices=[average(player,best,3),stand(player)].map((a,i)=>({label:i?'Стоп':'Ещё карту',ev:ev(a),info:bar('Победа',a[0])+'Ничья '+pct(a[1])+' · проигрыш '+pct(a[2])}));
  return {choices,bust,dist};
 }
 function blackjack(i){
  const player=sum(hand),{choices,bust,dist}=calc21(player,sum(dealer));
  let result='Было '+player.v+' против '+name(dealer[0])+'. ';
  if(!i){hand.push(draw());result+='Пришла '+name(hand.at(-1))+'. '}
  const v=sum(hand).v,done=i===1||v>=21;
  if(done&&v<=21)while(sum(dealer).v<17)dealer.push(draw());
  const d=sum(dealer).v;
  result+=v>21?'Перебор · −1':!done?'Теперь '+v+'. Выбери следующий ход.':d>21||v>d?'Победа · +1':v===d?'Ничья · 0':'Проигрыш · −1';
  if(!done)step++;
  review(i,choices,'<p>Из 52 карт '+bust+' дают немедленный перебор ('+pct(bust/52)+'). Риск перебора дилера при доигрывании — '+pct(dist[5])+'.</p><p>Из вероятности победы вычитаем вероятность проигрыша. Для «Ещё карту» учитываем все следующие карты и лучший выбор после каждой.</p><details><summary>Итоги дилера</summary>'+dist.map((p,j)=>bar(j===5?'Перебор':17+j,p)).join('')+'</details>',result,done);
 }
 function move(i){[slots,poker,blackjack][tab](i)}
 return {open};
})();

function activity(i){if(i===6)return stroll35(true);indoor(i===6?'chance':'music');pedestal.visible=lab.visible=false;museum.visible=i===6;musicHall.visible=i===7;if(i===6){experiment=0;spinResult=null;disk.rotation.y=0;spinEnd=0;hall34()}else memoryUI()}
function probUI(){rooms.innerHTML='<small>ШАНС　 /　 ЛАБОРАТОРИЯ ВЕРОЯТНОСТЕЙ</small><h3>Колесо шанса</h3><p>Все 8 секторов равновероятны. Вероятность цвета равна числу его секторов, делённому на 8. Ставок нет.</p><div class="line"><select id="colorPick">'+words.map((s,i)=>'<option value="'+i+'">'+(i+1)+' · '+s+'</option>').join('')+'</select></div><div class="stat" id="probStats"></div><div class="line"><button class="action" id="oneSpin">Крутить</button><button id="manySpin">1000 опытов</button><button id="zeroSpin">Сброс</button></div><div class="note" id="spinNote">Какая доля выпадений будет у выбранного цвета?</div><p>За совпадение дают 3 условных очка, за промах снимают 1. Каков средний результат за ход?</p><div class="line"><button data-ev="-1">Убыток</button><button data-ev="0">Ноль</button><button data-ev="1">Прибыль</button></div><div id="ev"></div><div class="line"><button id="exitRoom">← В город</button></div>';
$('#exitRoom').onclick=exitRoom;$('#colorPick').onchange=e=>{experiment=+e.target.value;$('#ev').textContent='';probRead()};
$('#oneSpin').onclick=()=>{if(spinResult!==null)return;spinResult=Math.floor(R()*8);spinEnd+=pi*6+((2*pi-spinResult*pi/4-spinEnd%(2*pi))+2*pi)%(2*pi);$('#spinNote').textContent='Колесо вращается…'};
$('#manySpin').onclick=()=>{if(spinResult!==null)return;for(let i=0;i<1000;i++)stats[sectors[Math.floor(R()*8)]]++;samples+=1000;probRead();$('#spinNote').textContent='Частота обычно приближается к вероятности с ростом числа опытов. Следующий результат от прошлых не зависит.'};
$('#zeroSpin').onclick=()=>{if(spinResult!==null)return;stats.fill(0);samples=0;probRead();$('#spinNote').textContent='Статистика сброшена.'};
for(let b of rooms.querySelectorAll('[data-ev]'))b.onclick=()=>{let p=weight[experiment]/8,ev=4*p-1;$('#ev').textContent=(Math.sign(ev)===+b.dataset.ev?'Верно! ':'Проверь расчёт. ')+'E = 3 × '+p+' − 1 × '+(1-p)+' = '+ev+' очка за ход.'};probRead()}
function probRead(){let c=experiment,p=weight[c]/8,actual=samples?stats[c]/samples:0;$('#probStats').innerHTML='Теория　'+weight[c]+'/8 = '+p*100+'%<progress value="'+p+'" max="1"></progress>Опыт　'+stats[c]+' из '+samples+'　'+(samples?(actual*100).toFixed(2)+'%':'—')+'<progress value="'+actual+'" max="1"></progress>'}
function memoryUI(){beatSeq=[];lit=-1;demoUntil=0;rooms.innerHTML='<small>РИТМ　 /　 АРКАДА</small><h3>Повтори сигнал</h3><p>Запомни последовательность световых сигналов и повтори кнопками или клавишами 1–4. В каждом раунде добавляется один сигнал.</p><div class="note" id="rhythm">Рекорд • '+(record.memory||0)+'</div><div class="pad">'+palette2.map((c,i)=>'<button data-pad="'+i+'" style="border:3px solid '+c+'">'+(i+1)+'</button>').join('')+'</div><div class="line"><button class="action" id="newBeat">Начать</button><button id="exitRoom">← В город</button></div>';$('#exitRoom').onclick=exitRoom;$('#newBeat').onclick=()=>{ac??=new AudioContext();ac.resume();beatSeq=[];nextBeat()};for(let b of rooms.querySelectorAll('[data-pad]'))b.onclick=()=>tap(+b.dataset.pad)}
function nextBeat(){beatSeq.push(Math.floor(R()*4));cursor=0;demoUntil=clock+.62+beatSeq.length*.66;readAt=-1;$('#rhythm').textContent='Смотри • раунд '+beatSeq.length}
function lightPad(i){lit=i;litUntil=clock+.33;chirp([262,330,392,523][i])}
function tap(i){if(!beatSeq.length||demoUntil)return;lightPad(i);if(beatSeq[cursor++]!==i){$('#rhythm').textContent='Промах. Пройдено раундов • '+(beatSeq.length-1);beatSeq=[];return}
if(cursor===beatSeq.length){if(beatSeq.length>(record.memory||0)){record.memory=beatSeq.length;cashIn(15);notify('Новый рекорд! +15 ◆')}nextBeat()}}
function playRoom(){if(mode==='chance'){if(spinResult!==null){disk.rotation.y+=(spinEnd-disk.rotation.y)*(1-Math.exp(-4.4*gameDelta));if(Math.abs(disk.rotation.y-spinEnd)<.012){disk.rotation.y=spinEnd;let c=sectors[spinResult];stats[c]++;samples++;spinResult=null;probRead();chirp();$('#spinNote').textContent='Выпал сектор '+(c+1)+' • '+words[c]}}}
if(mode==='music'){if(demoUntil){let n=Math.floor((clock-demoUntil)/.66+beatSeq.length);if(clock>=demoUntil){demoUntil=0;$('#rhythm').textContent='Твой ход • '+beatSeq.length+' сигналов'}else if(n>=0&&n<beatSeq.length&&n!==readAt){readAt=n;lightPad(beatSeq[n])}}
pads.forEach((p,i)=>{let on=lit===i&&clock<litUntil;p.material.emissiveIntensity=on?3:.09;rooms.querySelector('[data-pad="'+i+'"]').classList.toggle('lit',on)})}}
let gameDelta=0;

wear(record.equip);home();


// Industrial terminal: the server owns all credits, orders and production.
(()=>{
 const panel=document.createElement('dialog');
 panel.id='exchange';document.body.append(panel);
 const tower=group(city,0,0,-88);
 const floors=[];
 for(let n=0;n<12;n++){
  const tier=group(tower,0,n*4,0);floors.push(tier);
  box(tier,navy,0,2,0,10-n*.5,4,10-n*.5);
  box(tier,n%3?mint:rose,0,3.8,0,10.2-n*.5,.34,10.2-n*.5);
  tier.visible=!n;
 }
 const mast=group(tower);
 cyl(mast,steel,0,3,0,.24,6,.24);
 orb(mast,rose,0,6,0,.55,.55,.55);
 function build(count){
  const level=Math.min(12,1+Math.floor(count/10));
  floors.forEach((f,i)=>f.visible=i<level);mast.position.y=level*4;
 }
 build(0);
 let data,tab=0,item=1,busy=false,msg='',draft=null,qty=1,price=0,age=0,reserve=10,report,reported=false;
 const sub=s=>panel.querySelector(s),tabs=['Рынок','Завод','Склад','Город','Журнал','Компания','Здания','Банк','Квартира'];
 const icons=['ϟ','⬡','◇','▦','✥'],colors=['#fddd75','#93baff','#efaaff','#67efcc','#ff9678'];
 const num=x=>x.toLocaleString('ru-RU'),time=t=>new Date(t*1000).toLocaleTimeString('ru',{hour:'2-digit',minute:'2-digit'});
 const tag=i=>'<span style="color:'+colors[i]+'">'+icons[i]+' '+data.items[i]+'</span>';
 const button=(act,label,c='')=>'<button class="'+c+'" data-act="'+act+'">'+label+'</button>';
 const input=(key,n,max)=>'<input aria-label="'+(key==='qty'?'Количество':'Цена')+'" id="ex'+key+'" type="number" inputmode="numeric" min="1" max="'+max+'" step="1" value="'+n+'">';
 const owned=()=>data.book.filter(o=>o.uid==='me');
 const recipe=i=>Object.entries(data.recipes[i][1]).map(([k,v])=>v+' '+icons[k]).join(' + ')||'Солнце';
 function chart(){
  const h=data.history.map(r=>r[1][item]).concat(data.prices[item]),min=Math.min(...h),max=Math.max(...h);
  const points=h.map((v,i)=>[i*400/Math.max(1,h.length-1),max===min?42:78-(v-min)*70/(max-min)].join(',')).join(' ');
  return '<svg viewBox="0 0 400 88" preserveAspectRatio="none"><defs><linearGradient id="depth" x2="0" y2="1"><stop stop-color="'+colors[item]+'" stop-opacity=".36"/><stop offset="1" stop-color="'+colors[item]+'" stop-opacity="0"/></linearGradient></defs><polygon fill="url(#depth)" points="0,88 '+(h.length===1?'0,42 400,42':points)+' 400,88"/><path stroke="#34415a" d="M0 12H400M0 44H400M0 76H400"/><polyline fill="none" stroke="'+colors[item]+'" stroke-width="2.3" points="'+(h.length===1?'0,42 400,42':points)+'"/></svg><div class="exRow"><span>До 12 ч · каждые 5 мин</span><span>'+min+' — '+max+' ₭</span></div>';
 }
 function market(){
  const listings=side=>data.book.filter(o=>o.item===item&&o.side===side).sort((a,b)=>(side==='buy'?-1:1)*(a.price-b.price)||a.id-b.id);
  const list=side=>listings(side).map(o=>button('price:'+o.price,'<span>'+({city:'Город',player:'Игрок',me:'Моя'})[o.uid]+' · '+o.qty+' шт.</span><strong>'+o.price+' ₭</strong>','exRow')).join('')||'Пока пусто';
  return '<div class="exPills">'+data.items.map((s,i)=>button('item:'+i,tag(i)+'　'+data.prices[i],i===item?'selected':'')).join('')+'</div><div class="exCols"><div><h2>'+tag(item)+'　'+data.prices[item]+' ₭</h2>'+chart()+
   '<div class="exBooks"><div>Покупают'+list('buy')+'</div><div>Продают'+list('sell')+'</div></div></div><div><h2>Заявка</h2>На складе '+data.me.goods[item]+' шт. · нажми цену в таблице<div class="exBooks"><label>Количество'+input('qty',qty,500)+'</label><label>₭ за единицу'+input('price',price,10000)+'</label></div><div id="exTotal"></div><div class="exBooks">'+button('buy','Купить','primary')+button('sell','Продать','sell')+'</div><p>Покупка по указанной цене или дешевле. Продажа по ней или дороже. Неисполненный остаток резервируется на 24 ч. Отмена на складе.</p></div></div>';
 }
 function factoryView(){
  const p=data.me;
  if(!draft)draft=p.plan.slice();
  return '<div class="exCols"><div><h2>Линии · '+p.lines+' / 4</h2><p>'+p.status+'</p>Выбери рецепт, чтобы добавить шаг.'+
   data.items.map((x,i)=>button('add:'+i,'<span>'+tag(i)+' × '+data.recipes[i][0]+'</span><span>'+recipe(i)+'　＋</span>','exRow')).join('')+
   (p.lines<4?button('upgrade','Ещё линия · '+p.lines*300+' ₭ + '+p.lines+' ✥','sell'):'Максимум линий')+'</div><div><h2>Программа робота</h2>Каждые 5 минут линия выполняет один доступный шаг по кругу. Без сырья или при заполнении склада шаг пропускается. Линии работают по очереди даже офлайн.<p>Активно · '+(p.plan.map((x,i)=>(p.cursor===i?'▶':'')+icons[x]).join(' → ')||'пауза')+'</p><div class="exPills">'+draft.map((x,i)=>button('del:'+i,(i+1)+' '+tag(x)+' ×')).join('')+'</div><p>'+draft.length+' / 12 · нажми шаг для удаления. Сохранение пустого плана ставит завод на паузу.</p><div class="exPills">'+button('clear','Очистить')+button('auto','Полный цикл')+button('plan','Сохранить','primary')+'</div></div></div>';
 }
 function automation(){
  const rule=data.me.auto[item];
  return '<div class="exAuto"><h2>Автопродажа · '+tag(item)+'</h2><p>Раз в цикл робот продаёт свободный остаток по лучшим заявкам покупателей, начиная с самой высокой цены. Резерв защищает сырьё от автопродажи, но завод может его использовать.</p>'+
    (rule?'Активно · от '+rule.price+' ₭, оставить '+rule.reserve+' шт.':'Отключена')+
    '<div class="exBooks"><label>Оставить на складе'+input('reserve',reserve,500)+'</label><label>Минимум за шт. · ₭<input id="exMin" type="number" inputmode="numeric" min="1" max="10000" value="'+(rule?.price||data.prices[item])+'"></label></div>'+
    button('autoSale','Сохранить правило','primary')+(rule?button('stop','Отключить'):'')+'</div>';
 }
 function storage(){
  const p=data.me,a=owned(),reserved=a.filter(o=>o.side==='buy').reduce((s,o)=>s+o.price*o.qty,0);
  return '<div class="exCols"><div><h2>Свободно / произведено</h2>'+data.items.map((s,i)=>button('trade:'+i,tag(i)+'<span>'+p.goods[i]+' / '+p.made[i]+'　↗</span>','exRow')).join('')+'Выпуск приостанавливается выше 500 единиц каждого товара. Покупки и возвраты принимаются всегда.</div><div><h2>Заявки · '+a.length+' / 16</h2>Резерв покупок '+num(reserved)+' ₭'+(a.map(o=>button('cancel:'+o.id,'<span>'+(o.side==='buy'?'Купить ':'Продать ')+tag(o.item)+' × '+o.qty+' по '+o.price+' · '+(o.expires-data.tick)*5+' мин</span>Отмена','exRow')).join('')||'<p>Открытых заявок нет.</p>')+'</div></div>';
 }
 function cityView(){
  return '<div class="exCols"><div><h2>Смена · '+data.event+'</h2><p>'+(data.rush<0?'Обычный спрос.':'Повышенный спрос на '+tag(data.rush)+'.')+' Следующая смена в '+time((data.tick+12-data.tick%12)*300)+'.</p><p>Город расходует сырьё и обновляет цены по запасам. Порт отправляет и принимает грузы. Городские заявки обновляются раз в 5 минут, сделки игроков исполняются сразу.</p><h2>Сделки</h2>'+data.tape.map(([t,i,n,v,k])=>'<div class="exRow">'+time(t)+' '+tag(i)+' × '+n+' · '+v+' ₭<span>'+({city:'Город',player:'Игроки',transit:'Транзит'})[k]+'</span></div>').join('')+'</div><div><h2>Башня связи</h2><p>Общая стройка на севере за ареной. Каждые 10 дронов добавляют этаж. После 12-го этажа идут поставки на обслуживание.</p><progress max="110" value="'+Math.min(110,data.project)+'"></progress><p>Доставлено '+data.project+' ✥ · твой вклад '+data.me.donated+' ✥</p>'+button('project','Передать 1 дрон за 100 ₭','primary')+'</div></div>';
 }
 function journal(){
  const summary=report?'<h2>Между входами · циклов '+report.cycles+'</h2>Продано на '+num(report.sales)+' ₭ · закуплено на '+num(report.spent)+' ₭<p>Выпуск · '+report.made.map((v,i)=>tag(i)+' × '+v).join('　')+'</p>':'';
  return summary+'<h2>Оборот за всё время</h2>Продажи '+num(data.me.sales)+' ₭ · закупки '+num(data.me.spent)+' ₭<p>Промышленные кредиты ₭ хранятся на сервере отдельно от монет ◆ магазина. Стартовый капитал 500 ₭ выдаётся один раз.</p>'+data.me.log.map(([t,s])=>'<div class="exRow"><span>'+new Date(t*1000).toLocaleString('ru')+'</span>'+s+'</div>').join('');
 }
 // Company, bank and housing share the authenticated server ledger.
 const field=(id,label,v=1)=>'<label>'+label+'<input id="'+id+'" inputmode="numeric" min="1" type="number" value="'+v+'"></label>';
 const go=(verb,label,target=0,c='')=>button('op-'+verb+':'+target,label,c);
 const dt=t=>new Date(t*300000).toLocaleString('ru',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
 const block=(title,body)=>'<div><h2>'+title+'</h2>'+body+'</div>';
 function company(){
  const p=data.me,a=data.civic,f=a.company;
  const jobs=Object.entries(a.jobs).map(([id,j])=>'<div class="exRow"><span>'+a.names[id]+' · '+a.roles[j.role]+' · '+j.wage+' ₭/ч</span>'+(p.offers[id]?'Приглашение получено':go(j.sent?'retract':'apply',j.sent?'Отозвать':'Откликнуться',id))+'</div>').join('');
  if(!f)return '<div class="exCols">'+block('Открыть компанию','<p>Твой игровой номер №'+p.code+'. Сообщи его директору для приглашения. Одновременно можно быть в одной компании.</p><input id="firmTitle" maxlength="24" placeholder="Название компании">'+go('found','Создать · внести 100 ₭',0,'primary')+'<p>100 ₭ переходят в казну. Для первого бизнеса нужно ещё 80 ₭ и 3 энергии. Директор сам распоряжается средствами.</p>')+
   block('Предложения работы',(Object.entries(p.offers).map(([id,j])=>'<p>'+a.names[id]+' · '+a.roles[j.role]+' · '+j.wage+' ₭/час</p>'+go('accept','Принять',id,'primary')+go('decline','Отказаться',id)).join('')||'Пока приглашений нет.')+'<h3>Доска вакансий</h3>'+(jobs||'Открытых вакансий пока нет.')+'<p>После отклика дождись приглашения директора и проверь условия. Обновить список можно кнопкой ↻.</p>')+'</div>';
  const owner=f.owner===p.code;
  const members=Object.entries(f.team).map(([id,j])=>'<div class="exRow"><span>№'+id+' · '+a.roles[j.role]+' · '+j.wage+' ₭/ч<br>'+(j.end?'Оплата '+dt(j.end):'Пауза · нет средств')+'</span>'+(owner?go('fire','Уволить',id):id===p.code?go('quit','Уйти'):'')+'</div>').join('');
  return '<div class="exCols">'+block(f.name+' · '+num(f.cash)+' ₭','Директор №'+f.owner+' · твой №'+p.code+
    (owner?field('firmAmount','Сумма в ₭',100)+go('fund','Пополнить',0,'primary')+go('dividend','Дивиденды'):'')+
    '<p>Каждый час зарплата переводится из резерва. При нехватке средств новая смена ждёт пополнения. При уходе оплачивается отработанная часть по циклам.</p>'+button('tab:6','К предприятиям ↗','sell')+
    '<h3>Операции</h3>'+f.log.map(([t,s])=>'<p>'+time(t)+' · '+s+'</p>').join('')+(owner?go('dissolve','Закрыть компанию'):''))+
    block('Команда · '+Object.keys(f.team).length+' / 12',members+
    (owner?field('hireCode','Игровой номер ученика','')+'<select id="job">'+a.roles.map((r,i)=>'<option value="'+i+'">'+r+'</option>').join('')+'</select>'+field('wage','Зарплата за час · 1–500 ₭',5)+go('invite','Пригласить',0,'primary')+a.outgoing.map(id=>go('revoke','Отозвать №'+id,id)).join(''):'')+
    (owner?'<h3>Доска вакансий</h3>'+(f.vacancy?a.roles[f.vacancy.role]+' · '+f.vacancy.wage+' ₭/ч '+go('unlist','Закрыть вакансию')+f.applicants.map(id=>go('offer','Пригласить №'+id,id,'sell')).join(''):'Выбери профессию и оклад выше. Номер для публикации не нужен. '+go('publish','Опубликовать вакансию')):'')+
    '<p>Каждая разная профессия в активной смене даёт +15% к выручке. Работать можно офлайн.</p>')+'</div>';
 }
 let chosenLot=0,workshop=-1;
 const premises=()=>workshop<0?data.me:data.civic.company?.sites[workshop];
 const catalogFor=()=>workshop<0?data.civic.catalog:[...data.civic.catalog,...data.civic.machines];
 openLand=id=>{chosenLot=id;workshop=-1;open(6)};
 updateLand=list=>{if(data)data.civic.plots=list};
 function plotsUI(){
  const a=data.civic,f=a.company,owner=f?.owner===data.me.code;
  const land=a.plots[chosenLot]||a.plots[0],mine=owner&&land.owner===f.owner;
  const pick=a.plots.map(l=>'<option value="'+l.id+'" '+(l.id===land.id?'selected':'')+'>№'+(l.id+1)+' · '+(l.owner===data.me.code?'Мой · ':'')+plotTitle(l)+'</option>').join('');
  const nav=button('locate:'+land.id,'Маршрут ↗','sell');
  let action='';
  if(!land.owner){
   action=owner?go('claim','Купить землю · 40 ₭',land.id,'primary'):'Для покупки нужен директор компании.';
  }else if(mine&&land.kind<0){
   action='<p>Выбери проект. Строительство закончится в следующем цикле, максимум через пять минут.</p>'+a.buildings.map(([name,cost],i)=>f.sites[i]?'':go('construct',name+' · '+(cost-40)+' ₭',i,'exRow')).join('')+go('releaseplot','Вернуть землю за 30 ₭',land.id)
  }else if(land.kind>=0){
   action='<p>'+land.company+' · '+a.buildings[land.kind][0]+' · '+(land.building?'строится':land.active?'открыто':'пауза')+'</p>'+
    (mine?button('designer:'+land.kind,'Настроить здание','primary')+(land.building?go('rush','Завершить за 2 титана',land.kind):''):'')
  }else action='Владелец · '+land.company;
  return '<div class="exCols"><div><h2>Земельный реестр</h2><select id="lotPicker">'+pick+'</select><div id="parcelGrid">'+a.plots.map(l=>button('lot:'+l.id,(l.id+1)+' '+(!l.owner?'＋':l.building?'▧':l.kind<0?'◇':'▰'),l.id===land.id?'primary':l.owner===data.me.code?'sell':'')).join('')+'</div><p>＋ свободно　◇ куплено　▧ стройка　▰ готово</p></div><div><h2>'+plotTitle(land)+'</h2>Адрес №'+(land.id+1)+' · X '+land.x+' / Z '+land.z+'<div class="exPills">'+nav+'</div>'+action+'</div></div>'
 }
 function designPanel(){
  const b=premises(),a=data.civic;
  const options=(id,names,choice)=>'<select id="'+id+'">'+names.map((s,k)=>'<option value="'+k+'" '+(choice===k?'selected':'')+'>'+s+'</option>').join('')+'</select>';
  const colors=['Океан','Малахит','Терракота','Аметист','Гранат','Лёд'];
  return '<h2>Фасад №'+(b.lot+1)+'</h2><label>Вывеска<input id="signage" maxlength="24" value="'+b.sign+'"></label>Архитектура'+options('stylePick',['Панорама','Ламели','Ар-деко'],b.style)+'Стены'+options('wallPick',colors,b.facade)+'Неон'+options('neonPick',['Бирюза','Лайм','Янтарь','Сирень','Роза','Голубой'],b.neon)+'Интерьер'+options('roomPick',['Север','Лофт','Лаванда'],b.theme)+button('saveDesign','Применить','primary')+'<p>Для смены оборудования открой «Вещи». Установленная профильная техника добавляет по 5% к выручке за смену, максимум 25%.</p>'
 }
 function lotAction(op,i){
  if(op==='lot'){chosenLot=i;sub('.exBody').scrollTop=0;render();return}
  if(op==='locate'){
   if(inside||mode!=='city'){sub('#exMsg').textContent='Для маршрута выйди на улицу';return}
   if(!places[8+i])return;
   panel.close();route(8+i);return
  }
  if(op==='designer'){
   workshop=i;selected=0;homePage=2;tab=10;render();return
  }
  const b=premises();
  return sendCivic({verb:'design',lot:b.lot,item:workshop,title:sub('#signage').value,role:+sub('#stylePick').value,color:+sub('#wallPick').value,neon:+sub('#neonPick').value,theme:+sub('#roomPick').value})
 }
 function parcelForm(c,prompts){
  const k=c.target,a=data.civic;
  if(['claim','releaseplot','construct','rush'].includes(c.verb)){
   c.lot=chosenLot;
   if(c.verb==='construct'||c.verb==='rush')c.item=k;
   prompts.claim='Купить участок №'+(chosenLot+1)+' за 40 ₭?';
   prompts.releaseplot='Вернуть участок за 30 ₭?';
   if(c.verb==='construct')prompts.construct='Строить на участке №'+(chosenLot+1)+' за '+(a.buildings[k][1]-40)+' ₭?';
   prompts.rush='Списать 2 титана со склада компании?'
  }
  if(c.verb==='equip'){
   c.lot=premises().lot;c.item=workshop;
   const o=catalogFor()[k];prompts.equip='Купить '+o[0]+' за '+o[1]+' ₭ из казны?'
  }
  prompts.resell='Продать здание вместе с землёй и оборудованием? Отдельной компенсации за оборудование нет.'
 }

 function estate(){
  const a=data.civic,f=a.company,p=data.me,owner=f?.owner===p.code;
  if(!f)return plotsUI()+'<h2>Коммерческая недвижимость</h2>Сначала открой компанию или прими приглашение. '+button('tab:5','Компании');
  return plotsUI()+'<h2>'+f.name+' · казна '+f.cash+' ₭</h2><p>Помещения покупаются компанией. Каждый час предприятие расходует сырьё и выполняет заказ города. Повышенный спрос добавляет 20%. Без сырья выручки нет. Остановка обнуляет текущую смену.</p><div class="exCols">'+block('Склад компании',f.stock.map((n,i)=>'<div class="exRow">'+tag(i)+'　'+n+' шт. <span>У тебя '+p.goods[i]+'</span></div>').join('')+
   (owner?'<select id="supplyItem">'+data.items.map((s,i)=>'<option value="'+i+'">'+s+'</option>').join('')+'</select>'+field('units','Со своего склада',3)+go('supply','Передать сырьё',0,'primary'):'') )+
   a.buildings.map(([name,cost,fee,i,n,gross],k)=>{
    const b=f.sites[k];
    if(!b)return block(name,'Стройка '+(cost-40)+' ₭ · запуск '+fee+' ₭<p>Выбери участок в реестре выше.</p>');
    const bonus=Math.min(25,b.furniture.filter(o=>o.x>=0&&o.kind===15+k).length*5);
    return block(name+' · №'+(b.lot+1),'<p>'+b.sign+' · '+n+' '+tag(i)+' → '+gross+' ₭/ч · техника +'+bonus+'%</p>'+b.status+' · всего '+b.earned+' ₭'+(b.next?'<p>Расчёт '+dt(b.next)+'</p>':'')+'<div class="exPills">'+button('lot:'+b.lot,'Участок')+button('locate:'+b.lot,'Маршрут')+(!owner?'':button('designer:'+k,'Настроить','sell')+(b.ready>data.tick?'Сдача '+dt(b.ready):b.next?go('pause','Остановить',k):go('launch',b.opened?'Продолжить':'Открыть за '+fee+' ₭',k,'primary')+go('resell','Продать за '+Math.floor(cost*.75)+' ₭',k)))+'</div>');
   }).join('')+'</div>';
 }
 function bank(){
  const p=data.me,f=data.civic.company,d=p.deposit,l=f?.loan;
  return '<div class="exCols">'+block('Личный счёт №'+p.code,'Сбережения · '+num(p.savings)+' ₭'+field('savingAmount','Сумма',100)+go('save','Отложить',0,'primary')+go('withdraw','Снять')+
   '<h3>Вклад на 24 часа</h3>'+(d?'Возврат '+d.return+' ₭ · '+dt(d.end):'<p>От 100 ₭. Доход 1% с округлением вниз. Досрочного снятия нет.</p>'+go('deposit','Внести указанную сумму')))+
   block('Перевод ученику',field('recipient','Номер получателя','')+field('transferAmount','Сумма',10)+go('transfer','Перевести',0,'sell')+'<p>Проверь игровой номер. Переводы моментальные. Кредиты нельзя обменять на реальные деньги.</p>')+
   (f&&p.code===f.owner?block('Кредит для бизнеса',l?'К возврату '+l.due+' ₭ · '+dt(l.end)+field('loanAmount','Погасить',l.due)+go('repay','Внести платёж'):'Лимит '+Math.floor(Object.keys(f.sites).reduce((s,i)=>s+data.civic.buildings[i][1],0)/2)+' ₭'+field('loanAmount','Сумма от 10 ₭',50)+go('loan','Получить в казну') ):'')+
   block('Условия кредита','Компания может занять до половины стоимости зданий. Разовая плата 5% с округлением вверх. Через 24 часа начинаются автосписания из казны до полного возврата, без штрафов. До погашения недоступны дивиденды и продажа зданий.')+'</div>';
 }
 let selected=0,homePage=0,disposeRoom=()=>{},pendingOp=null;
 const paints=['#44c4d6','#78bb69','#da975a','#a585ff','#ed687f','#ebe0b8'];
 function apartment(){
  const p=premises(),a={catalog:catalogFor()},obj=p.furniture[selected];
  const inventory=p.furniture.map((o,i)=>button('select:'+i,(o.x<0?'＋ ':'● ')+a.catalog[o.kind][0],selected===i?'selected':'')).join('');
  const store=a.catalog.map(([name,cost,w,h],i)=>i>=15&&i!==15+workshop?'':go(workshop<0?'furnish':'equip','<span>'+name+' · '+w+'×'+h+'</span>'+cost+' ₭',i,'exRow')).join('');
  return '<div id="homeGrid"><div id="roomStage"><canvas id="flatCanvas"></canvas>'+(workshop<0?'<button id="enterFlat" data-act="walk">Войти в квартиру</button>':'')+'<div class="roomTag">'+(workshop<0?'Квартира №'+p.code:p.sign)+'　·　10 × 8</div></div><div id="homeTools"><div class="exPills">'+button('home:0','Вещи',!homePage?'primary':'')+button('home:1','Магазин',homePage===1?'primary':'')+button('home:2',workshop<0?'Отделка':'Фасад',homePage===2?'primary':'')+'</div>'+
   (homePage===1?store:homePage===2?workshop>=0?designPanel():['Северное сияние','Тёплый лофт','Лавандовый вечер'].map((x,i)=>go('theme',x,i,p.theme===i?'primary':'')).join(''):'<h2>'+a.catalog[obj.kind][0]+'</h2>Перетащи вещь или коснись свободной клетки. Плюсом отмечены вещи на хранении.<div class="exPills">'+button('rotate','Повернуть')+(obj.x>=0?button('pack','Убрать'):'')+'</div><div class="exPills">'+paints.map((c,i)=>button('paint:'+i,'<span style="color:'+c+'">●</span>',i===obj.color?'selected':'')).join('')+'</div><div class="exPills">'+inventory+'</div>')+'</div></div>';
 }
 function moveObject(changes){
  const o={...premises().furniture[selected],...changes};
  return sendCivic({verb:workshop<0?'move':'arrange',lot:premises().lot||0,item:Math.max(workshop,0),target:selected,x:o.x,z:o.z,rotation:o.r,color:o.color});
 }
 async function sendCivic(payload){
  if(busy)return;
  busy=true;
  panel.setAttribute('aria-busy','true');
  try{
   const previous=data.me.theme;
   data=await reborn.economy({op:'civic',rev:data.me.rev,...payload});
   let learned=payload.verb==='found'&&data.civic.company&&practice.success('firm')
   if(payload.verb==='save')learned=practice.success('bank')
   if(payload.verb==='construct')learned=practice.success('land')
   if(payload.verb==='move'||(payload.verb==='theme'&&previous!==data.me.theme))learned=practice.success('flat')
   syncLand(data.civic.plots);if(['furnish','equip'].includes(payload.verb)){selected=premises().furniture.length-1;homePage=0}
   msg=learned?'✓ Практика пройдена':payload.verb==='furnish'?'Куплено · коснись пола для размещения':'Сохранено';
   age=Date.now();
  }catch(e){msg=e.message.includes('object Object')?'Проверь введённые данные':e.message}
  finally{busy=false;panel.removeAttribute('aria-busy');if(panel.open)render()}
 }
 function civicAction(verb,target){
  const val=id=>Number(sub('#'+id).value);
  const c={verb,target};
  if(verb==='offer'){const j=data.civic.company.vacancy;return sendCivic({verb:'invite',target,amount:j.wage,role:j.role})}
  if(verb==='publish'){c.role=val('job');c.amount=val('wage')}
  if(verb==='found')c.title=sub('#firmTitle').value;
  if(verb==='invite'){c.target=val('hireCode');c.role=val('job')}
  if(verb==='transfer')c.target=val('recipient');
  if(verb==='supply')c.item=val('supplyItem');
  const id={fund:'firmAmount',dividend:'firmAmount',invite:'wage',supply:'units',loan:'loanAmount',repay:'loanAmount',save:'savingAmount',withdraw:'savingAmount',deposit:'savingAmount',transfer:'transferAmount'}[verb];
  if(id)c.amount=val(id);
  const prompts={transfer:'Перевести '+c.amount+' ₭ на счёт №'+c.target+'?',loan:'Получить кредит с возвратом '+(c.amount+Math.ceil(c.amount*.05))+' ₭?',quit:'Уйти из компании?',fire:'Завершить договор с №'+target+'?',resell:'Продать здание? Затраты на запуск не возвращаются.',deposit:'Заблокировать '+c.amount+' ₭ на 24 часа?',furnish:'Купить '+data.civic.catalog[target]?.[0]+' за '+data.civic.catalog[target]?.[1]+' ₭?',property:'Купить помещение за '+data.civic.buildings[target]?.[1]+' ₭?'};
  parcelForm(c,prompts);
  prompts.dissolve='Закрыть компанию и вернуть остаток казны и склада?';
  if(!prompts[verb])return sendCivic(c);
  pendingOp=c;
  sub('#exMsg').textContent=prompts[verb]+' ';
  sub('#exMsg').insertAdjacentHTML('beforeend',button('yes','Да','primary')+button('no','Отмена'));
 }

 let rendererHome;
 makeApartment=(p,catalog,selected)=>{
  const scene=new T.Scene();
  const wood=['#667d97','#c48f68','#866ba1'][p.theme],wall=['#264869','#744238','#493863'][p.theme],neon=['#46f9ed','#ffc26c','#ff76d8'][p.theme];
  const materials=new Map(),geos=new Set(),things=[];
  function part(parent,col,x,y,z,w,h,d,shape=0){
   const key=col+':'+(shape===3);
   if(!materials.has(key))materials.set(key,shape===3?new T.MeshBasicMaterial({color:col}):new T.MeshStandardMaterial({color:col,roughness:.72}));
   const geo=shape===1?new T.SphereGeometry(.5,12,8):shape===2?new T.CylinderGeometry(.5,.42,1,16):new RoundedBoxGeometry(1,1,1,1,.05);
   geos.add(geo);
   const m=new T.Mesh(geo,materials.get(key));m.scale.set(w,h,d);m.position.set(x,y,z);m.castShadow=shape!==3;m.receiveShadow=true;parent.add(m);return m
  }
  const floor=(...v)=>part(scene,...v);
  floor('#121a33',5,-.24,4,10.36,.4,8.36);
  for(let x=0;x<10;x++)for(let z=0;z<8;z++)floor(wood,x+.5,-.06,z+.5,.987,.11,.987);
  floor(wall,-.09,1.52,4,.18,3.15,8.2);floor(wall,5,1.52,-.09,10,3.15,.18);
  floor(neon,.015,2.95,4,.05,.05,8,3);floor(neon,5,2.95,.015,10,.05,.05,3);
  floor('#10162d',5,1.8,.025,5.8,1.8,.08);
  for(let i=0;i<17;i++){
   const h=.28+1.1*(.5+.5*Math.cos(45*i));
   floor('#27365a',2.4+i*.32,.94+h/2,.095,.3,h,.055);
   for(let j=0;j<h-.18;j+=.23)floor((i+j*10)%3<1?'#ffbf81':neon,2.4+i*.32,1.04+j,.13,.14,.08,.03,3)
  }
  for(const x of [2.12,4,6,7.88])floor('#131e39',x,1.8,.17,.085,1.85,.1);
  for(let i=0;i<3;i++){floor('#101b36',.02,1.8,2+i*1.25,.1,1.47,1);floor(paints[3+i],.09,1.8,2+i*1.25,.05,.95,.64,1)}
  const dark='#142138',white='#eaf2ff';
  floor(dark,5,.12,.08,9.96,.21,.14);floor(dark,.08,.12,4,.14,.21,7.99);
  floor(neon,5,.242,.11,9.88,.022,.035,3);floor(neon,.11,.242,4,.035,.022,7.85,3);
  for(const x of [1,9]){
   for(let j=0;j<6;j++)floor(wood,x-.46+j*.185,1.55,.036,.12,2.52,.092);
   floor(neon,x,1.67,.126,.08,1.36,.06,3)
  }
  for(const z of [1.32,2.75,4.35,6.12,7.28])floor(wood,.04,1.57,z,.06,2.61,.045);
  if(p.kind===undefined&&p.lot===undefined){
   floor('#27395a',3,.003,3,4.76,.013,2.35);
   for(const z of [1.96,4.04])floor('#68cfc9',3,.012,z,4.46,.01,.025)
  }
  if(p.lot!==undefined||p.kind!==undefined){
   for(let z=1;z<8;z++)for(let x=3;x<=6;x++)floor('#375171',x+.5,.003,z+.5,.98,.014,.98);
   if(p.lot!==undefined){floor(dark,5,.44,2,4,.88,.86);floor(neon,5,.92,2,4.08,.06,.94,3)}
  }
  p.furniture.forEach((o,id)=>{
   if(o.x<0)return;
   const g=new T.Group();scene.add(g);things.push(g);g.userData.id=id;
   let [, ,w,d]=catalog[o.kind];if(o.r%2)[w,d]=[d,w];
   g.position.set(o.x+w/2,0,o.z+d/2);g.rotation.y=o.r*Math.PI/2;
   const c=paints[o.color],b=(...v)=>part(g,...v);
   if(id===selected)floor(neon,g.position.x,.014,g.position.z,w-.02,.022,d-.02,3);
   if(o.kind>=15){
    const machine=o.kind-15;
    if(machine===0){
     b(c,0,.49,0,.94,.98,.89);b(dark,0,1.33,-.1,.88,.86,.54);b(c,0,1.73,0,.9,.16,.8);
     for(const x of [-.22,.22]){b(white,x,1.54,.26,.12,.19,.12,2);b('#ffcf89',x,1.18,.27,.25,.27,.25,2)}
     b(neon,0,1.83,.24,.68,.04,.05,3)
    }else if(machine===1){
     b(dark,0,.48,0,1.9,.95,.94);b(c,-.68,1.47,0,.38,1.08,.7);b(c,0,1.95,0,1.73,.26,.71);
     b(white,.4,1.64,0,.27,.53,.27,2);b(neon,.4,1.06,0,.61,.09,.63,3)
    }else if(machine===2){
     b(c,0,.55,0,1.87,1.05,.94);b(dark,0,1.15,0,1.9,.2,.96);
     for(let i=-1;i<=1;i++){b(white,i*.58,1.49,0,.13,.69,.14,2);b(neon,i*.58,1.74,0,.53,.55,.18,1)}
    }else if(machine===3){
     b(dark,0,1.21,0,.93,2.4,.91);for(let n=0;n<9;n++){b(c,0,.24+n*.24,.45,.81,.19,.06);b(neon,.23,.24+n*.24,.5,.21,.045,.02,3)}
    }else{
     b(c,0,.52,0,1.95,.89,.97);for(let n=0;n<8;n++)b(white,n*.23-.81,1,0,.15,.15,.91,2).rotation.x=1.57;
     b('#d69857',0,1.43,0,.78,.72,.74);b(white,0,1.43,0,.14,.74,.76)
    }
   }
else if(o.kind===0||o.kind===8){
    b(c,0,.33,0,w0(),.4,.91);b(c,0,.78,-.356,w0(),.74,.22);
    for(let s of [-1,1])b(c,s*(w0()/2-.1),.59,0,.17,.49,.95);
    for(let i=0;i<w0();i++)b(white,i-(w0()-1)/2,.58,.055,.73,.11,.66);
   }else if(o.kind===1){
    b(c,0,.32,0,.68,.64,.68,2);b('#926854',0,.93,0,.12,1,.12);
    for(let i=0;i<8;i++)b(i%2?'#64cb96':'#218266',.23*Math.sin(i*2),1.35+.19*Math.cos(i),.23*Math.cos(i*2),.36,.93,.32,1).rotation.z=Math.sin(i*2)*.7;
   }else if([2,4,9,11].includes(o.kind)){
    const h=o.kind===2?.5:.84;b(c,0,h,0,1.92,.14,.91);
    for(let s of [-1,1])b(dark,s*.78,h/2,0,.11,h,.78);
    if(o.kind===4){b(dark,0,1.32,-.21,1.34,.83,.15);b(neon,0,1.35,-.12,1.22,.62,.03,3);b(dark,0,.95,.22,.85,.08,.31)}
    if(o.kind===9){b('#127398',0,1.38,0,1.8,.98,.79);b(neon,0,1.9,0,1.87,.08,.85,3);for(let i=0;i<4;i++)b('#ffaa38',i*.36-.6,1.36+.2*Math.cos(i*3),.4,.24,.14,.05,1)}
    if(o.kind===11)for(let i=0;i<14;i++){b(white,i*.13-.85,.95,0,.115,.08,.78);if(i%3)b(dark,i*.13-.79,1,-.15,.07,.07,.42)}
   }else if(o.kind===3){
    b(c,0,.25,0,1.95,.45,2.95);b(white,0,.54,0,1.89,.23,2.85);b(c,0,.69,.38,1.94,.18,2.1);
    for(let s of [-1,1])b(white,s*.45,.73,-1,.78,.2,.52)
   }else if(o.kind===5){
    b(dark,0,.8,0,.84,1.6,.8);for(let y of [.48,1.16]){b(c,0,y,.41,.58,.58,.08,1);b(dark,0,y,.46,.39,.39,.06,1)}
   }else if(o.kind===6){
    b(c,0,1.05,-.28,1.95,2.1,.15);
    for(let i=0;i<4;i++){b(c,0,.15+i*.55,0,1.95,.1,.76);for(let j=0;j<7;j++)b(paints[(i+j)%6],-.8+j*.21,.38+i*.55,.08,.18,.38,.32)}
   }else if(o.kind===7){
    b(dark,0,.06,0,.6,.1,.6,2);b(white,0,1,0,.055,2,.055);b(c,0,1.92,0,.83,.62,.83,2);b('#ffffab',0,1.63,0,.54,.12,.54,3)
   }else if(o.kind===10){
    b(c,0,.27,0,2.93,.54,.75);b(dark,0,1.28,0,2.69,1.5,.18);b('#284782',0,1.28,.1,2.5,1.32,.04);b(neon,0,1.28,.15,.8,.8,.06,1)
   }else if(o.kind===14){
    b(c,0,1,0,.94,2,.78);b(dark,0,1.4,.4,.82,.77,.1);b(neon,0,1.4,.46,.64,.5,.04,3);b(dark,0,.89,.38,.95,.14,.38);b('#ff407a',-.2,1.03,.47,.16,.16,.16,1)
   }else{
    const h=o.kind===12?2:.76;b(c,0,h/2,0,.92,h,.88);b(dark,0,h*.57,.45,.87,.04,.03);b(white,.28,h*.4,.47,.06,.22,.05)
   }
   function w0(){return o.kind===0?2.91:.96}
  });
  scene.add(new T.HemisphereLight('#fffaff','#c0d8ff',1.8));
  const sun=new T.DirectionalLight('#fff2d6',2.3);sun.position.set(9,14,9);sun.target.position.set(5,0,4);scene.add(sun,sun.target);
  sun.castShadow=true;Object.assign(sun.shadow.camera,{left:-8,right:8,top:8,bottom:-8});sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.0006;

  return {scene,geos,materials,things,sun}
 };
  function previewShop(stage,renderer,cv){
  const front=new T.Scene(),eye=new T.PerspectiveCamera(33,1,.1,120);
  const sun=new T.DirectionalLight('#fff0d6',2.4);sun.position.set(6,14,9);
  front.add(sun,new T.HemisphereLight('#cfdeff','#ad95ff',1.72));
  const footprint=new T.Mesh(new T.CylinderGeometry(11,10.6,.55,64),new T.MeshStandardMaterial({color:'#293e57'}));
  footprint.position.y=-.28;front.add(footprint);
  let groupPreview=null,angle=.41,start=null,raf;
  function paint(){
   const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;
   const height=[5,6,5.5,8,6][workshop],radius=Math.max(26+height,35*h/w);
   eye.position.set(Math.sin(angle)*radius,height+radius*.32,Math.cos(angle)*radius);
   eye.aspect=w/h;eye.lookAt(0,height,0);eye.updateProjectionMatrix();renderer.setSize(w,h,false);renderer.render(front,eye)
  }
  function clean(){
   if(!groupPreview)return;
   const local=new Set();
   groupPreview.traverse(o=>{
    if(o.isInstancedMesh)o.dispose();
    if(o.material?.map){local.add(o.material.map);local.add(o.material)}
    if(o.geometry&&o.geometry!==cube&&o.geometry!==ball&&o.geometry!==tube)local.add(o.geometry)
   });
   local.forEach(v=>v.dispose());groupPreview.userData.accent.dispose();front.remove(groupPreview)
  }
  function rebuild(){
   clean();
   const l={...premises(),id:premises().lot,active:!!premises().next,kind:workshop,sign:sub('#signage').value.trim()||'ВЫВЕСКА',style:+sub('#stylePick').value,facade:+sub('#wallPick').value,neon:+sub('#neonPick').value};
   const ink=parcelInk[l.neon],accent=glow(ink);
   groupPreview=group(front);groupPreview.userData.accent=accent;
   buildBranch(l,groupPreview,accent,ink);inst(groupPreview);
   stage.style.setProperty('--swatch',ink);paint()
  }
  const controls=sub('#homeTools');
  const refresh=()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(rebuild)};
  controls.addEventListener('input',refresh);
  const observer=new ResizeObserver(paint);observer.observe(stage);
  cv.onpointerdown=e=>{start=e.clientX;cv.setPointerCapture(e.pointerId)};
  cv.onpointermove=e=>{if(start!==null){angle-=(e.clientX-start)*.012;start=e.clientX;paint()}};
  cv.onpointercancel=cv.onpointerup=()=>start=null;
  stage.querySelector('.roomTag').textContent='Фасад №'+(premises().lot+1)+'　·　Потяни для поворота';
  disposeRoom=()=>{cancelAnimationFrame(raf);observer.disconnect();controls.removeEventListener('input',refresh);clean();footprint.geometry.dispose();footprint.material.dispose();cv.onpointermove=cv.onpointerup=cv.onpointerdown=cv.onpointercancel=null;disposeRoom=()=>{}};
  rebuild()
 }
 function overview(){
  const p=data.me,a=data.civic,f=a.company,plots=a.plots.filter(l=>l.owner===p.code),jobs=Object.keys(a.jobs).length;
  const active=a.plots.filter(l=>l.active).length;
  const overviewCard=(icon,title,sub,action,hue)=>'<button data-act="'+action+'" class="dashCard" style="--hue:'+hue+'"><span>'+icon+'</span><div>'+title+'<small>'+sub+'</small></div><i>↗</i></button>';
  const last=p.log[0];
  return '<div class="dashTop"><div><small>ПРОФИЛЬ　 /　 №'+p.code+'</small><h2>'+num(p.cash)+' <em>₭</em></h2><div>Сбережения '+num(p.savings)+' ₭　·　'+owned().length+' заявок</div></div><div><small>СМЕНА ГОРОДА</small><h3>'+data.event+'</h3><div>Открыто предприятий　'+active+'</div></div></div>'+
   '<div class="dashGrid">'+overviewCard('⌂','Квартира','Вещей '+p.furniture.length+' · гости и интерьер','tab:8','#bcabff')+
   overviewCard('▥','Компания',f?f.name+' · '+num(f.cash)+' ₭':jobs+' вакансий · создать компанию','tab:5','#89e8fa')+
   overviewCard('↗','Биржа','Титан '+data.prices[1]+' ₭ · дрон '+data.prices[4]+' ₭','tab:0','#c9fc70')+
   overviewCard('⬡','Производство',p.lines+' лин. · '+p.status,'tab:1','#ffc27e')+
   overviewCard('▦','Земля и здания',plots.length+' своих · '+a.plots.filter(l=>!l.owner).length+' свободных','tab:6','#73ddc0')+
   overviewCard('◎','Банк',p.deposit?'Вклад до '+dt(p.deposit.end):'Переводы и сбережения','tab:7','#ff94b1')+'</div>'+
   '<div class="exPills">'+button('detail','Графика · '+['Экономная','Обычная','Высокая'][fidelity])+button('nav','Открыть карту ↗')+button('stock','Акции ↗')+'</div>'+
   (last?button('tab:4','<span>'+time(last[0])+'　'+last[1]+'</span>Журнал →','exRow'):'')
 }

 function drawHome(){
  const p=premises(),stage=sub('#roomStage');
  if(!rendererHome){
   rendererHome=new T.WebGLRenderer({antialias:true,alpha:true});
   rendererHome.setPixelRatio(Math.min(2,devicePixelRatio));
   rendererHome.shadowMap.enabled=true;
   rendererHome.shadowMap.type=T.PCFSoftShadowMap;
  }
  const renderer=rendererHome,cv=renderer.domElement;
  cv.id='flatCanvas';sub('#flatCanvas').replaceWith(cv);
  if(workshop>=0&&homePage===2)return previewShop(stage,renderer,cv);
  const camera=new T.OrthographicCamera(-8,8,7,-7,.1,80);
  camera.position.set(13,13,16);camera.lookAt(5,.8,4);
  const {scene,geos,materials,things,sun}=makeApartment(p,catalogFor(),selected);
  function paint(){
   const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;
   const size=Math.max(6.7,7.55*h/w);camera.top=size;camera.bottom=-size;camera.right=size*w/h;camera.left=-camera.right;camera.updateProjectionMatrix();renderer.setSize(w,h,false);renderer.render(scene,camera)
  }
  const observer=new ResizeObserver(paint);observer.observe(stage);paint();
  const ray=new T.Raycaster(),plane=new T.Plane(new T.Vector3(0,1,0),0);
  let drag=null;
  function point(e){
   const r=cv.getBoundingClientRect();ray.setFromCamera({x:2*(e.clientX-r.left)/r.width-1,y:1-2*(e.clientY-r.top)/r.height},camera);
   return ray.ray.intersectPlane(plane,new T.Vector3())
  }
  cv.onpointerdown=e=>{
   if(busy||drag||pendingOp)return;
   e.preventDefault();cv.setPointerCapture(e.pointerId);
   const v=point(e),hit=ray.intersectObjects(things,true)[0]?.object.parent;
   if(hit)selected=hit.userData.id;
   const o=p.furniture[selected];
   drag={id:e.pointerId,v,hit,x:o.x,z:o.z,startX:o.x,startZ:o.z};homePage=0;
  };
  cv.onpointermove=e=>{
   if(drag?.id!==e.pointerId||!drag.hit)return;
   const v=point(e),g=drag.hit;
   drag.x=drag.startX+Math.round(v.x-drag.v.x);drag.z=drag.startZ+Math.round(v.z-drag.v.z);
   const o=p.furniture[selected];let [, ,w,d]=catalogFor()[o.kind];if(o.r%2)[w,d]=[d,w];
   drag.x=Math.max(0,Math.min(10-w,drag.x));drag.z=Math.max(0,Math.min(8-d,drag.z));
   g.position.set(drag.x+w/2,.15,drag.z+d/2);paint()
  };
  cv.onpointerup=e=>{
   if(drag?.id!==e.pointerId)return;
   const {x,z,hit,v,startX,startZ}=drag;drag=null;
   if(hit){if(x===startX&&z===startZ)return render();return moveObject({x,z})}
   if(v.x<0||v.x>=10||v.z<0||v.z>=8)return;
   moveObject({x:Math.floor(v.x),z:Math.floor(v.z)})
  };
  cv.onpointercancel=()=>{drag=null;render()};
  disposeRoom=()=>{observer.disconnect();cv.onpointerdown=cv.onpointermove=cv.onpointerup=cv.onpointercancel=null;for(const g of geos)g.dispose();for(const m of materials.values())m.dispose();sun.shadow.dispose();disposeRoom=()=>{}};
 }

 openDesk=()=>open(9);
 function counter(){
  if(!inside||inside.site<0)return '';
  const i=inside.site,a=data.civic,[name,cost]=a.services[i],end=data.me.boost?.[i]||0;
  return '<h2>'+inside.title+' · '+name+'</h2><p>За '+cost+' ₭ завод выпускает на 1 ед. больше при каждом производстве товара «'+data.items[i]+'» в течение 12 циклов. Предприятие тратит одну единицу сырья и получает оплату.</p>'+
    (end>data.tick?'<p>Услуга действует до '+dt(end)+'</p>':'')+
    (a.shops[i].filter(s=>String(s.code)===inside.owner).map(s=>'<div class="exRow">'+s.name+(s.active&&s.ready?(end>data.tick?'Открыто':button('orderService:'+s.code,'Заказать · '+cost+' ₭','primary')):s.active?'Нет сырья':'Закрыто')+'</div>').join('')||'<p>Пока нет компаний. Здесь можно открыть своё дело.</p>')+
    button('tab:6','Здания и поставки','sell')+button('tab:5','Компании и вакансии')
 }
 function render(){
  disposeRoom();pendingOp=null;
  const scroll=sub('.exBody')?.scrollTop||0;
  panel.dataset.view=tab;
  if(tab===11&&msg==='Данные обновлены')msg='';
  panel.innerHTML='<div class="exHead"><strong>НЕОНОВО <em>5.2</em></strong><span id="exTimer"></span><strong>'+(data?num(data.me.cash)+' ₭':'')+'</strong>'+button('view','↻')+button('close','Закрыть')+'</div>'+
   (data?'<div class="exTabs">'+button('tab:11','Обзор',tab===11?'primary':'')+(inside?.site>=0?[...tabs,'Заказы']:tabs).map((t,i)=>button('tab:'+i,t,i===tab?'primary':'')).join('')+'</div>':'')+
   '<div id="exMsg" role="status"></div><div class="exBody">'+(data?[market,factoryView,storage,cityView,journal,company,estate,bank,apartment,counter,apartment,overview][tab]():'Загрузка рынка…')+'</div>';
  practice.civic(tab,data,sub('.exBody'));if(data&&tab===0){
   sub('.exBody').insertAdjacentHTML('beforeend',automation());
   sub('#exreserve').min=0;sub('#exreserve').setAttribute('aria-label','Оставить на складе');
  }
  if(data&&(tab===8||tab===10))drawHome();
  const active=sub('.exTabs .primary');if(active)active.parentElement.scrollLeft=active.offsetLeft-active.parentElement.clientWidth/2;
  sub('#exMsg').textContent=tab===11&&msg==='Счёт загружен'?'':msg;sub('.exBody').scrollTop=scroll;total();timer();
 }
 function total(){if(sub('#exTotal'))sub('#exTotal').textContent='Сумма по лимиту · '+num(qty*price)+' ₭'}
 function timer(){if(data&&sub('#exTimer')){const s=Math.max(0,Math.ceil((data.tick+1)*data.period-Date.now()/1000));sub('#exTimer').textContent='Цикл '+Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}}
 async function send(op='view',order=0,quiet=false,minimum=1){
  if(busy)return;
  busy=true;panel.setAttribute('aria-busy','true');
  try{
   if(op==='view'&&!reported)op='report';
   const oldPlan=JSON.stringify(data?.me?.plan);data=await reborn.economy(op==='view'||op==='report'?{op}:{op,rev:data.me.rev,item,price:op==='buy'||op==='sell'?price:minimum,qty:op==='buy'||op==='sell'?qty:1,order,plan:op==='plan'?draft:[],reserve:op==='auto'?reserve:0});
   const learned=op==='plan'&&data.me.plan.length&&oldPlan!==JSON.stringify(data.me.plan)&&practice.success('plan');if(op==='report'){
    orbit.accept(data);reported=true;report=data.report;
    if(report?.cycles&&!panel.open&&mode==='city')notify('Завод · '+report.cycles+' циклов · продажи '+report.sales+' ₭ · отчёт на бирже');
   }
   syncLand(data.civic.plots);age=Date.now();build(data.project);
   if(!price)price=data.prices[item];
   if(!quiet)msg=learned?'✓ Практика пройдена · план принят':({auto:'Автопродажа включена',stop:'Автопродажа отключена',report:'Счёт загружен',plan:'План принят',upgrade:'Линия запущена',project:'Дрон доставлен',cancel:'Заявка отменена',view:'Данные обновлены'})[op]||'Исполнено '+data.filled+' шт. · остаток смотри на складе';
   if(panel.open&&(!quiet||!panel.contains(document.activeElement)||document.activeElement.tagName!=='INPUT'))render();
  }catch(e){msg=typeof e.message==='string'&&!e.message.includes('object Object')?e.message:'Проверь количество и цену';if(panel.open)sub('#exMsg').textContent=msg}
  finally{age=Date.now();busy=false;panel.removeAttribute('aria-busy')}
 }
 function open(n){
  release();workshop=-1;selected=0;homePage=0;tab=n;draft=null;msg='';render();panel.showModal();send();
 }
 panel.onchange=e=>{if(e.target.id==='lotPicker'){chosenLot=Number(e.target.value);render()}};
 panel.oninput=e=>{
  if(e.target.id==='exprice')price=Number(e.target.value);
  if(e.target.id==='exqty')qty=Number(e.target.value);
  if(e.target.id==='exreserve')reserve=Number(e.target.value);
  total();
 };
 panel.onclick=e=>{
  const b=e.target.closest('[data-act]');if(!b)return;
  const [op,v]=b.dataset.act.split(':'),i=Number(v);
  if(op==='close')return panel.close();
  if(op==='detail'){
   fidelity=(fidelity+1)%3;try{localStorage.setItem('neoQuality',fidelity)}catch{}
   resize();render();return
  }
  if(op==='stock'){panel.close();orbit.open(6);return}
  if(op==='nav'){if(mode==='city'&&!inside&&!riding){panel.close();if($("#chart").hidden)toggleMap()}else sub('#exMsg').textContent='Карта доступна на улице';return}
  if(op==='walk'){
   if(inside||mode!=='city'||riding||!secret||!$('#chart').hidden){sub('#exMsg').textContent='Вернись на улицу и закрой карту';return}
   panel.close();release();emit({type:'apartment'});return
  }
  if(op==='orderService'&&inside?.site>=0&&!busy){
   const c={verb:'service',target:i,item:inside.site,lot:inside.lot};
   pendingOp=c;sub('#exMsg').textContent='Заказать услугу за '+data.civic.services[c.item][1]+' ₭? ';
   sub('#exMsg').insertAdjacentHTML('beforeend',button('yes','Да','primary')+button('no','Отмена'));return
  }
  if(busy)return;
  msg='';
  if(['lot','locate','designer','saveDesign'].includes(op))return lotAction(op,i);
  if(op==='yes'&&pendingOp){const c=pendingOp;pendingOp=null;return sendCivic(c)}
  if(op==='no'){pendingOp=null;return render()}
  if(op.startsWith('op-'))return civicAction(op.slice(3),i);
  if(op==='home'){homePage=i;return render()}
  if(op==='select'){selected=i;return render()}
  if(op==='paint')return moveObject({color:i});
  if(op==='rotate')return moveObject({r:(premises().furniture[selected].r+1)%4});
  if(op==='pack')return moveObject({x:-1,z:0});
  if(op==='tab'){workshop=-1;selected=0;homePage=0;tab=i;sub('.exBody').scrollTop=0}
  else if(op==='item'||op==='trade'){item=i;price=data.prices[i];reserve=data.me.auto[i]?.reserve??10;tab=0}
  else if(op==='autoSale'){
   const minimum=Number(sub('#exMin').value);
   if(!Number.isInteger(reserve)||reserve<0||reserve>500||!Number.isInteger(minimum)||minimum<1||minimum>10000){
    sub('#exMsg').textContent='Резерв 0–500, цена 1–10 000. Только целые числа.';return
   }
   return send('auto',0,false,minimum)
  }
  else if(op==='price')price=i;
  else if(op==='add'){if(draft.length<12)draft.push(i);else msg='Максимум 12 шагов'}
  else if(op==='del')draft.splice(i,1);
  else if(op==='auto')draft=[0,0,1,1,2,3,4];
  else if(op==='clear')draft=[];
  else{
   if((op==='buy'||op==='sell')&&(!Number.isInteger(price)||!Number.isInteger(qty)||price<1||qty<1||price>10000||qty>500)){
    sub('#exMsg').textContent='Количество 1–500, цена 1–10 000. Только целые числа.';return
   }
   return send(op,i||0)
  }
  render();
 };
 window.addEventListener('keydown',e=>{if(panel.open)e.stopImmediatePropagation()},true);
 panel.onclose=()=>{disposeRoom();pendingOp=null};
 $('#marketBtn').onclick=()=>open(11);$('#marketBtn').openPractice=open;
 rooms.addEventListener('click',e=>{if(e.target.closest('.terminalLink'))open(mode==='shop'?0:1)});
 setInterval(()=>{
  if(document.hidden)return;
  if(panel.open){
   timer();
   if((tab<5||tab===11)&&!pendingOp&&Date.now()-age>15000&&!panel.querySelector('input:focus')&&!busy)send('view',0,true);
  }else if(secret&&Date.now()-age>300000&&!busy){age=Date.now();send('view',0,true)}
 },1000);
})();

const skyline=panorama({city,group,box,orb,inst,glow});
import {wetStreet,createCity50,createCampus50,study50} from './campus.js?v=52';
const kit50={city,box,orb,group,cyl,ring,glow,inst,board,block};
const metropolis=createCity50(kit50);
let campus50,atUni=false;
$('#orbitOpen').insertAdjacentHTML('afterend','<button id="university50">✧ Университет</button>');
$('#university50').onclick=enterUniversity;
function enterUniversity(){
 if(mode!=='city'||inside||riding||transit.flying()||race>=0)return;
 leave();clubTilt=tilt;az=0;tilt=.32;pos=hero.position;pos.set(7.5,0,10.8);hero.rotation.y=pi;vy=0;
 mode='club';seat=-1;near=-1;spinResult=null;
 ui.classList.remove('indoor');ui.classList.add('clubWalk','uni50');rooms.replaceChildren();rooms.hidden=true;
 atUni=true;campus50??=createCampus50(kit50);campus50.world.add(hero);hero.visible=true;weapon.visible=false;enterScene(campus50.world);bloom.strength=.24;
 $('#clubNav span').textContent='';$('#clubList').textContent='Кафедры'
}
function openSeat50(i){if(atUni)campusMenu(Math.max(0,i));else sit35(i)}
import {guide51} from './guide51.js?v=52';
import {practice52} from './practice52.js?v=52';
const tour51=guide51({profileKey,release,route,enterUniversity,practice:()=>practice.show(),stopPractice:()=>practice.stop()});
const practice=practice52(profileKey,{release,notify,pause:tour51.pause,start(id){
 if(atUni)exitRoom()
 if(mode!=='city'||inside||riding||orbit.space()||race>=0||transit.flying())return
 if(id==='battle')return lobby()
 if(id==='robot')return factory()
 const orbitTab={python:5,observe:3,career:10,shares:6,mining:1,fleet:8,project:11}[id]
 if(orbitTab!=null)return orbit.open(orbitTab)
 if(id==='flight'||id==='freight')return orbit.open(id==='flight'?1:0)
 if(id==='race')return route(4)
 const tab={firm:5,flat:8,plan:1,bank:7,land:6}[id]
 if(tab!=null)return $('#marketBtn').openPractice(tab)
 enterUniversity();if(atUni)campusMenu({exam:1,vault:3,science:5}[id])
}})
$('#help51').insertAdjacentHTML('afterend','<button id="learn52">Практика →</button>')
$('#learn52').onclick=practice.show
function campusMenu(i){release();study50(i,reborn,release,(...args)=>{tour51.study(...args);practice.study(...args)})}

const transit=buildCity({city,group,box,orb,cyl,ring,glow,inst,board,solids,cam,arrive:(target,angle)=>{pos.copy(target);az=angle;tilt=.06;vy=0;hero.visible=true;hero.rotation.y=angle+pi;navStamp=0},release,closeChart,notify,resize,canRide:()=>!orbit.space()&&mode==='city'&&!inside&&!riding&&race<0&&login.hidden,setScale:k=>{pixelBudget=k;resize()}});
import {expedition} from './orbit.js?v=52';
const orbit=expedition({practice,city,group,box,orb,cyl,ring,glow,inst,board,cam,release,notify,
 hero:()=>hero,net:v=>reborn.economy(v),lesson:v=>reborn.lesson(v),reborn,
 available:()=>mode==='city'&&!inside&&!riding&&race<0&&login.hidden&&chart.hidden&&!transit.flying(),
 enter:world=>{enterScene(world);bloom.strength=.32},
 arrive:(world,x,z)=>{
  closeChart();near=focus=-1;$('#call').hidden=true;world.add(hero,targetFlag);pathGrid=null;navStamp=0;hero.visible=true;
  pos=hero.position;pos.set(x,0,z);az=0;tilt=.075;vy=0;hero.rotation.y=pi;enterScene(world);
  bloom.strength=.27;cam.fov=70;cam.updateProjectionMatrix();trail();avatars()
 }
});
function walkColony(dt){
 const {walls,planet}=orbit.district();planet.rotation.y=clock*.018;
 const forward=new V(-S(az),0,-C(az)),move=walkVector(forward,new V(C(az),0,-S(az)));
 if(keys.Space&&pos.y===0)vy=7;
 vy-=10*dt;pos.y=Math.max(0,pos.y+vy*dt);
 for(const a of ['x','z']){
  const old=pos[a];pos[a]=clamp(old+move[a]*dt*10,-39,39);
  if(walls.some(b=>Math.abs(pos.x-b.x)<b.r&&Math.abs(pos.z-b.z)<b.r))pos[a]=old
 }
 if(move.lengthSq()){hero.rotation.y=Math.atan2(move.x,move.z);step+=dt*12}
 legs[0].rotation.x=move.length()*.7*S(step);legs[1].rotation.x=-legs[0].rotation.x;
 const pivot=pos.clone().setY(pos.y+2.55),back=forward.clone().multiplyScalar(-C(tilt)).setY(S(tilt));
 let distance=7.6;
 for(let d=.4;d<distance;d+=.3)if(walls.some(b=>Math.abs(pos.x+d*back.x-b.x)<b.r&&Math.abs(pos.z+d*back.z-b.z)<b.r)){distance=d;break}
 hero.visible=distance>1.3;cam.position.copy(pivot).addScaledVector(back,distance);cam.lookAt(pivot);
 cityTime+=dt;navigation(cityTime)
}
let pauseFrame=0,last=performance.now();
function frame(now){
transit.frame(now-last,fidelity,!orbit.space()&&mode==='city'&&!inside,hero,!!(playing&&q));let dt=clamp((now-last)/1000,0,.06);last=now;clock+=dt;gameDelta=dt;syncFrame(dt);orbit.update(dt,az);practice.frame(mode,playing,q||!$('article').hidden&&mode==='arena'&&playing,wonAt!=null,hp/maxHP,atk&&t-atk.start<atk.wait,life);
tour51.frame(!login.hidden?'':atUni?'uni':mode==='city'&&!inside&&!riding&&chart.hidden&&!orbit.space()&&!transit.flying()&&race<0&&channel.hidden?'city':'',pos,az,tilt);if(mode!=="arena"){cityLoop(dt);requestAnimationFrame(frame);return}
if(playing&&(q||coop&&(!squadBattle||squadBattle.pause))){if(now-pauseFrame>200){composer.render(0);pauseFrame=now}requestAnimationFrame(frame);return}
animateScene(dt);
if(playing){if(!coop)t+=dt;update(dt);if(playing&&!coop)quiz()}
else if(wonAt==null)showroom(dt);
else if(clock-wonAt>(hp<=0?1.45:.35))$('#end').hidden=false;
for(let i=bits.length-1;i>=0;i--){let a=bits[i];a.o.position.addScaledVector(a.v,dt);a.v.y-=dt*9;if((a.ttl-=dt)<=0){a.o.removeFromParent();bits.splice(i,1)}}
composer.render();requestAnimationFrame(frame)}
requestAnimationFrame(frame);

setInterval(()=>{if(!document.hidden&&login.hidden)reborn.economy({op:'pulse',role:q||document.getElementById('study50')?.open||document.getElementById('homework40')||document.getElementById('answer36')?0:mode==='city'?1:2}).catch(()=>{})},60000);
