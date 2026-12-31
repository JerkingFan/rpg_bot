"""Shared REBORN wallet and corporate infrastructure."""
from sqlalchemy import select
from fastapi import HTTPException
from database.models import User

# title, base price, Earth materials, specialists, construction cycles, effect
PROJECTS = [
 ("Орбитальный ретранслятор",250,[0,5,0,2,0],[1,3,6,7,8],0,"+8 мест каждому флоту"),
 ("Солнечный рой",420,[8,10,5,2,1],[3,5,8],3,"+3 энергии каждые 30 минут до запаса 150"),
 ("Лунный комбинат",540,[10,12,8,4,1],[1,3,4],4,"Каждый час 2 энергии → 2 титана и 1 кварц"),
 ("Орбитальная верфь",700,[12,18,8,5,2],[3,8,9],6,"Постройка корабля на цикл быстрее, минимум один цикл"),
 ("Звёздные врата",900,[15,20,10,6,3],[5,6,12],8,"Перелёты флота на цикл короче, минимум один цикл"),
 ("Страховой фонд",510,[6,8,4,3,1],[7,10],4,"Ремонт за половину цены с округлением вверх"),
 ("Колониальная фабрика",850,[10,18,12,8,2],[3,8,11],6,"Каждый час 3 энергии и 1 кварц → 1 схема"),
 ("Космический лифт",1100,[20,24,16,10,4],[1,6,9,12],12,"+16 мест каждому флоту"),
 ("Орбитальная станция «Орион»",1400,[24,30,18,12,5],[1,3,6,7,8,9],18,"На орбите Земли. Раз в 3 часа 4 энергии и 1 схема → 1 дрон на склад Земли"),
]


async def wallets(db,w):
    # The world row is locked before these rows. No conversion of NPC funds or escrow.
    ids=[int(k) for k in w["accounts"] if k.isdecimal()]
    users={}
    for i in range(0,len(ids),400):
        q=select(User).where(User.id.in_(ids[i:i+400])).order_by(User.id).with_for_update().execution_options(populate_existing=True)
        for u in await db.scalars(q):
            p=w["accounts"][str(u.id)]
            if p.get("wallet41"):
                p["cash"]=u.coins
            else:
                p["cash"]+=u.coins
                p["wallet41"]=True
            users[str(u.id)]=u
    return users


def flush(w,users):
    for uid,u in users.items():
        value=w["accounts"][uid]["cash"]
        if value<0:
            raise HTTPException(409,"Недостаточно пепла")
        if value!=u.coins:
            u.coins=value


def active(f,i):
    return bool(f and (f.get("relay") if i==0 else f.get("works",{}).get(str(i))=="ready"))


def options(w,f):
    skills=set()
    if f:
        for c in [f["owner"],*f["team"]]:
            skills.update(w["accounts"].get(w["directory"].get(c),{}).get("tech",[]))
    result=[]
    for i,(name,base,stock,crew,cycles,effect) in enumerate(PROJECTS):
        missing=[x for x in crew if x not in skills]
        result.append(dict(name=name,cost=base+80*len(missing),stock=stock,crew=crew,missing=missing,
            cycles=cycles,effect=effect,state="ready" if active(f,i) else (f or {}).get("works",{}).get(str(i))))
    return result


def build(w,p,i,quote):
    from webapp.civic import require,ledger
    f=w["companies"].get(p["code"])
    require(f and 0<=i<len(PROJECTS),"Проект доступен директору")
    x=options(w,f)[i]
    require(not x["state"] and quote==x["cost"],"Проект или состав команды изменился")
    require(f["cash"]>=quote and all(a>=b for a,b in zip(f["stock"],x["stock"])),"Проверь казну и склад Земли")
    f["cash"]-=quote
    for j,n in enumerate(x["stock"]):
        f["stock"][j]-=n
    if i==0:
        f["relay"]=True
    else:
        f.setdefault("works",{})[str(i)]=w["tick"]+x["cycles"]
    msg=x["name"]+f" · −{quote} пепла"
    ledger(f,w["tick"],msg)
    return msg


def tick(w):
    from webapp.civic import ledger
    t=w["tick"]
    for f in w.get("companies",{}).values():
        for key,due in f.get("works",{}).items():
            if due!="ready" and t>=due:
                f["works"][key]="ready"
                ledger(f,t,PROJECTS[int(key)][0]+" · введено в строй")
        a=f["stock"]
        if active(f,1) and t%6==0 and a[0]<150:
            a[0]=min(150,a[0]+3)
        if t%12:
            continue
        if active(f,2) and a[0]>=2 and a[1]<=148 and a[2]<150:
            a[0]-=2
            a[1]+=2
            a[2]+=1
        if active(f,6) and a[0]>=3 and a[2] and a[3]<150:
            a[0]-=3
            a[2]-=1
            a[3]+=1
        if active(f,8) and t%36==0 and a[0]>=4 and a[3] and a[4]<150:
            a[0]-=4
            a[3]-=1
            a[4]+=1
