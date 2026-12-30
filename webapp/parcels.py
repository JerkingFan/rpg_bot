"""Public parcel directory and private construction commands. Runs inside economy transactions."""
import re
from fastapi import HTTPException

CENTRE = [(46,27),(-46,27),(-46,7),(46,-13),(46,7),
          (-46,-13),(62,27),(-62,27),(62,7),(-62,7),(62,-13),(-62,-13),
          (22,-39),(-22,-39),(22,-55),(-22,-55)]
LAND = 40
MACHINES = [("Кофемашина", 35, 1, 1),("Фрезерный станок",60,2,1),
            ("Оптический стенд",80,2,1),("Серверная стойка",100,1,1),
            ("Сортировщик",120,2,1)]


def coords(index):
    if index < len(CENTRE):
        return CENTRE[index]
    col,row = divmod(index-len(CENTRE),6)
    return 92+col*18, (27,7,-13,-39,-55,53)[row]


def ensure(ok, text):
    if not ok:
        raise HTTPException(409,text)


def decorate(f,kind,b,lot,tick=0):
    b.update(lot=lot, sign=f["name"], facade=kind%6, neon=(kind+1)%6, style=kind%3,
             theme=kind%3, ready=tick, furniture=[
                 dict(kind=15+kind,x=1,z=1,r=0,color=(kind+1)%6),
                 dict(kind=1,x=8,z=1,r=0,color=0),
                 dict(kind=[8,13,9,4,6][kind],x=1,z=5,r=0,color=kind%6)])


def migrate(w):
    if "plots" in w:
        return False
    w["plots"]={}
    for code,f in w.get("companies",{}).items():
        for k,b in f["sites"].items():
            lot=len(w["plots"])
            w["plots"][str(lot)] = code
            decorate(f,int(k),b,lot)
    return True


def directory(w):
    plots=w.get("plots",{})
    count=max(len(CENTRE),max(map(int,plots),default=-1)+1)
    if count>len(CENTRE) or len(plots)>=len(CENTRE)-2:
        count=len(CENTRE)+6*((count-len(CENTRE)+5)//6+1)
    count=max(count,w.get("land_capacity",0))
    by_lot={b["lot"]:(int(k),b) for f in w.get("companies",{}).values()
            for k,b in f["sites"].items() if "lot" in b}
    result=[]
    for i in range(count):
        x,z=coords(i)
        code=plots.get(str(i))
        entry=dict(id=i,x=x,z=z,owner=code,kind=-1)
        if code:
            entry["company"]=w["companies"][code]["name"]
        if i in by_lot:
            kind,b=by_lot[i]
            entry.update(kind=kind,active=bool(b["next"]),building=b["ready"]>w["tick"],
                         **{k:b[k] for k in ("sign","style","neon","facade","theme","furniture")})
        result.append(entry)
    return result


def bonus(b,kind):
    return min(25,5*sum(o["x"]>=0 and o["kind"]==15+kind for o in b.get("furniture",[])))


def manage(w,f,c,sites,catalog,debit,ledger):
    plots=w["plots"]
    code=f["owner"]
    lot=c.lot
    key=str(lot)
    t=w["tick"]
    kind=c.item
    b=f["sites"].get(str(kind))
    if c.verb=="claim":
        ensure(lot<len(directory(w)) and key not in plots,"Участок уже занят или не открыт")
        ensure(list(plots.values()).count(code)<len(sites),"Лимит компании — пять участков")
        debit(f,LAND)
        plots[key]=code
        w["land_capacity"]=len(directory(w))
        ledger(f,t,f"Участок №{lot+1} · −{LAND} ₭")
        return
    ensure(plots.get(key)==code,"Этот участок не принадлежит компании")
    if c.verb in ("construct","releaseplot"):
        ensure(not any(s["lot"]==lot for s in f["sites"].values()),"Здесь уже идёт стройка или стоит здание")
        if c.verb=="releaseplot":
            w["land_capacity"]=len(directory(w))
            del plots[key]
            f["cash"]+=30
            ledger(f,t,f"Продажа земли №{lot+1} · +30 ₭")
            return
        ensure(not b,"Предприятие этого типа уже есть")
        cost=sites[kind][1]-LAND
        debit(f,cost)
        b=dict(next=0,earned=0,opened=False,status="Строительство")
        decorate(f,kind,b,lot,t+1)
        f["sites"][str(kind)]=b
        ledger(f,t,f"Стройка №{lot+1} · −{cost} ₭")
        return
    ensure(b and b["lot"]==lot,"Проверь адрес здания")
    if c.verb=="design":
        sign=" ".join(c.title.split())
        ensure(re.fullmatch(r"[а-яА-ЯёЁa-zA-Z0-9][а-яА-ЯёЁa-zA-Z0-9 .-]{0,23}",sign),"Вывеска до 24 символов, буквы и цифры")
        b.update(sign=sign,facade=c.color,neon=c.neon,style=c.role,theme=c.theme)
        ledger(f,t,"Обновлена вывеска · "+sign)
    elif c.verb=="rush":
        ensure(b["ready"]>t and f["stock"][1]>=2,"Нужно 2 титана на складе компании и активная стройка")
        f["stock"][1]-=2
        b.update(ready=t,status="Помещение свободно")
        ledger(f,t,"Досрочная сдача здания · −2 титана")
    elif c.verb=="equip":
        ensure(c.target<len(catalog) and len(b["furniture"])<50,"Лимит 50 предметов")
        ensure(c.target<15 or c.target==15+kind,"Нужна профильная техника")
        name,price,_,_=catalog[c.target]
        debit(f,price)
        b["furniture"].append(dict(kind=c.target,x=-1,z=0,r=0,color=0))
        ledger(f,t,f"{name} · −{price} ₭")
    elif c.verb=="arrange":
        ensure(c.target<len(b["furniture"]),"Предмет не найден")
        layout=b["furniture"][:]
        layout[c.target]=dict(layout[c.target],x=c.x,z=c.z,r=c.rotation,color=c.color)
        used=set()
        for o in layout:
            if o["x"]<0:
                continue
            _,_,dx,dz=catalog[o["kind"]]
            if o["r"]%2:
                dx,dz=dz,dx
            for x in range(o["x"],o["x"]+dx):
                for z in range(o["z"],o["z"]+dz):
                    ensure(x<10 and z<8,"Предмет выходит за стену")
                    ensure(not (3<=x<=6 and z>=1),"Оставь свободными стойку и проход по центру")
                    ensure((x,z) not in used,"Место занято")
                    used.add((x,z))
        b["furniture"]=layout
    else:
        raise HTTPException(422,"Неизвестная операция")
