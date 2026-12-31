"""Shared mining claims, orbital installations and persistent inhabited worlds."""
import math
import time
from webapp.freight import BODIES, need, nearby

NAMES = ["Веста", "Ирис", "Криос", "Аврора", "Базальт"]
YIELDS = [[0,4,1,0,0],[0,1,4,0,0],[6,2,2,0,0]]
STATION = [3,4,2,1,0]
BASE = [5,6,3,1,1]
UPGRADE = [3,5,4,1,0]


def state(w):
    return w.setdefault("frontier",dict(ore=[40]*3,sites=[]))


def spend(p,cost):
    need(all(a>=b for a,b in zip(p["goods"],cost)), "Недостаточно материалов на складе")
    for i,n in enumerate(cost):
        p["goods"][i]-=n


def check_range(p,uid,i):
    from webapp.city import players
    live=players.get(int(uid),{})
    if p.get("planet")==i and i>=11 and live.get("place")!="flight":
        nearby(uid,p,dict(zone=i,x=0,z=20))
        return
    need("departure" in p and live.get("place")=="flight" and live.get("craft")
         and time.monotonic()-live["seen"]<6, "Выйди в свободный полёт")
    start=BODIES[p.get("planet",0)]
    end=BODIES[i]
    need(math.dist(live["craft"][:3],end[:3])<=end[3]+54 and
         time.time()-p["departure"]>=(math.dist(start[:3],end[:3])-start[3]-end[3]-100)/100,
         "Подлети ближе и дождись синхронизации")


def own(s,p,i):
    return next((b for b in s["sites"] if b["body"]==i and b["owner"]==p["code"]),None)


def act(w,uid,c,note):
    p=w["accounts"][uid]
    s=state(w)
    i=c.target
    need(8<=i<=12,"Выбери астероид или планету")
    b=own(s,p,i)
    asteroid=i<11
    if c.verb=="collect":
        need(b and b["stored"],"Склад базы пуст")
        k=b["product"]
        amount=min(500-p["goods"][k],b["stored"])
        need(amount>0,"Освободи место на личном складе")
        p["goods"][k]+=amount
        b["stored"]-=amount
        msg=f"Выгружено {amount} ед."
    elif c.verb=="fuel":
        need(b and not asteroid,"Нужно поселение")
        need(b["fuel"]+c.qty<=96 and p["goods"][0]>=c.qty,"Проверь запас энергии и лимит 96")
        p["goods"][0]-=c.qty
        b["fuel"]+=c.qty
        msg=f"Запас колонии +{c.qty} энергии"
    else:
        check_range(p,uid,i)
        if c.verb=="mine":
            need(asteroid and s["ore"][i-8]>0,"Жила исчерпана. Дождись нового цикла")
            need(time.time()>=p.get("nextMine",0),"Бур остывает")
            need(p["goods"][0]>=1,"Для бура нужна 1 энергия")
            from webapp.academy import active
            gain=list(YIELDS[i-8])
            if p.get("credits",0)>=3:
                gain[1]+=1
            if 6 in p.get("tech",[]): gain[2]+=1
            need(all(a+n<=500 for a,n in zip(p["goods"],gain)),"На складе мало места")
            p["goods"][0]-=1
            for k,n in enumerate(gain):
                p["goods"][k]+=n
            p["nextMine"]=time.time()+(9 if active(p,1) else 15)
            p["mined"]=p.get("mined",0)+1
            s["ore"][i-8]-=1
            msg=f"Добыча · титан +{gain[1]}, кварц +{gain[2]}, энергия {gain[0]-1:+}"
        elif c.verb=="build":
            need(not b,"Объект уже построен")
            need(i in p.get("atlas",[]),"Сначала просканируй объект")
            if asteroid:
                need(p.get("mined",0)>0,"Сначала добудь ресурсы")
            else:
                need(any(own(s,p,k) for k in range(8,11)),"Сначала построй орбитальную станцию")
            cost=list(STATION if asteroid else BASE)
            if 1 in p.get("tech",[]): cost[1]-=1
            if not asteroid and 11 in p.get("tech",[]): cost[0]-=2
            spend(p,cost)
            s["sites"].append(dict(body=i,owner=p["code"],level=1,product=[1,2,0,3,4][i-8],
                                   stored=0,next=w["tick"]+(3 if asteroid else 12),
                                   people=0 if asteroid else 6,fuel=0 if asteroid else 12))
            msg="Станция введена в строй" if asteroid else "Колония основана · 6 поселенцев"
        elif c.verb=="upgrade":
            need(b and b["level"]<4,"Доступно четыре уровня")
            cost=[v*b["level"] for v in UPGRADE]
            if 12 in p.get("tech",[]): cost[3]=max(0,cost[3]-1)
            spend(p,cost)
            b["level"]+=1
            msg=f'Новый уровень · {b["level"]}'
        else:
            need(False,"Неизвестная операция")
    note(w,uid,NAMES[i-8]+" · "+msg)
    return msg


def tick(w):
    if "frontier" not in w:
        return
    s=state(w)
    s["ore"]=[min(40,x+4) for x in s["ore"]]
    for b in s["sites"]:
        if b["next"]>w["tick"]:
            continue
        level=b["level"]
        planet=b["body"]>=11
        b["next"]=w["tick"]+(12 if planet else 3)
        if planet:
            if b["fuel"]<level:
                continue
            b["fuel"]-=level
            b["people"]=min(30*level,b["people"]+level)
        b["stored"]=min(level*24,b["stored"]+level)


def view(w,p):
    s=state(w)
    return dict(ore=s["ore"],sites=s["sites"],names=NAMES,yields=YIELDS,
                station=STATION,base=BASE,upgrade=UPGRADE,
                cooldown=max(0,math.ceil(p.get("nextMine",0)-time.time())))
