"""Corporate fleets and regional exchanges. One turn is five minutes."""
from webapp.federation import active
from webapp.civic import require, ledger

PORTS = [0, 1, 2, 8, 9, 10, 11, 12]
NAMES = ["Земля", "Луна", "Марс", "Веста", "Ирис", "Криос", "Аврора", "Базальт"]
PRODUCT = [0, 2, 1, 1, 2, 0, 3, 4]
BASE = [5, 12, 16, 54, 160]
# price, materials, capacity, combat, hull, build time
HULLS = [
    (35, [2, 2, 1, 0, 0], 24, 1, 5, 1),
    (55, [2, 3, 1, 1, 0], 6, 6, 8, 2),
    (120, [4, 6, 3, 2, 1], 12, 15, 20, 4),
]


def state(w):
    return w.setdefault("armada", dict(ports={}, orders=[], control={}, wars={}, events=[], serial=0))


def dock(f):
    return f.setdefault("navy", dict(groups=[], queue=[], stores={}))


def stock(f, port):
    if port == 0:
        return f["stock"]
    return dock(f)["stores"].setdefault(str(port), [0]*5)


def market(s, port):
    return s["ports"].setdefault(str(port), [28 if i == PRODUCT[PORTS.index(port)] else 10 for i in range(5)])


def price(i, n):
    return max(2, (BASE[i]*(48-n)+15)//32)


def quote(i, n, q, buy):
    return sum(price(i, n-j) if buy else price(i, n+j+1)*4//5 for j in range(q))


def stats(g):
    return [sum(n*h[k] for h,n in zip(HULLS,g["ships"])) for k in (2,3,4)]


def event(s,t,msg):
    s["events"].insert(0,[t,msg])
    del s["events"][24:]


def battle(w,port):
    units=[]
    for code,f in w["companies"].items():
        for g in f.get("navy",{}).get("groups",[]):
            if g["at"]==port and not g["eta"] and g["guard"]:
                _,power,hp=stats(g)
                units.append((code,g,max(1,power*(hp-g["damage"])//hp)))
    return units


def act(w,uid,c):
    p=w["accounts"][uid]
    code=p["code"]
    f=w["companies"].get(code)
    require(f and f["owner"]==code,"Командовать может директор компании")
    from webapp.academy import research
    tech=research(w,f)
    s,t,n=state(w),w["tick"],dock(f)
    port,v,i,q=c.target,c.verb,c.item,c.qty
    require(port in PORTS,"Неизвестный порт")
    store=stock(f,port)
    key=str(port)
    if v=="supply":
        require(p["goods"][i]>=q,"Не хватает личных материалов")
        p["goods"][i]-=q
        f["stock"][i]+=q
        msg=f"Вклад на Земле +{q} шт."
    elif v=="build":
        require(c.role<=len(n["groups"]) and len(n["queue"])<5,"Выбери действующий или следующий флот. Очередь до 5")
        cost,need,_,_,_,duration=HULLS[c.theme]
        need=need.copy()
        if 9 in p.get("tech",[]): need[1]-=1
        require(f["cash"]>=cost and all(a>=b for a,b in zip(f["stock"],need)),"Проверь казну и материалы на Земле")
        if c.role==len(n["groups"]):
            n["groups"].append(dict(ships=[0]*3,at=0,to=0,eta=0,start=0,damage=0,cargo=[0]*5,guard=False))
        g=n["groups"][c.role]
        require(not g["at"] and not g["eta"] and sum(g["ships"])+sum(x["fleet"]==c.role for x in n["queue"])<(10 if tech>=5 else 8),"Проверь лимит кораблей и верни флот на Землю")
        f["cash"]-=cost
        for j,a in enumerate(need):
            f["stock"][j]-=a
        if tech>=15:
            duration=max(1,duration-1)
        if active(f,3): duration=max(1,duration-1)
        due=(n["queue"][-1]["due"] if n["queue"] else t)+duration
        n["queue"].append(dict(fleet=c.role,hull=c.theme,due=due))
        msg=f"Верфь · флот {c.role+1} · −{cost} ₭"
    elif v in ("buy","sell"):
        m=market(s,port)
        require(c.order==m[i]+1,"Котировка изменилась. Обнови терминал")
        buy=v=="buy"
        require(q <= (m[i] if buy else 36-m[i]),"Недостаточно спроса или предложения")
        total=quote(i,m[i],q,buy)
        require(f["cash"]>=total if buy else store[i]>=q,"Проверь казну и региональный склад")
        delta=q if buy else -q
        store[i]+=delta
        m[i]-=delta
        f["cash"]+=-total if buy else total
        msg=f"Порт · {delta:+} шт. · {-total if buy else total:+} ₭"
    elif v=="offer":
        require(store[i]>=q and sum(o["seller"]==code for o in s["orders"])<12,"Проверь склад и лимит 12 предложений")
        store[i]-=q
        s["serial"]+=1
        s["orders"].append(dict(id=s["serial"],seller=code,port=port,item=i,qty=q,price=c.price,until=t+288))
        msg=f"Зарезервировано {q} шт. на 24 ч"
    elif v in ("take","cancel"):
        o=next((x for x in s["orders"] if x["id"]==c.order and x["port"]==port),None)
        require(o and (o["seller"]==code)==(v=="cancel"),"Предложение недоступно")
        if v=="cancel":
            q=o["qty"]
        else:
            amount=q*o["price"]
            require(q<=o["qty"] and f["cash"]>=amount,"Недостаточно товара или средств")
            seller=w["companies"][o["seller"]]
            seller["cash"]+=amount
            ledger(seller,t,f"Орбитальная продажа +{amount} ₭")
            f["cash"]-=amount
        store[o["item"]]+=q
        o["qty"]-=q
        if not o["qty"]:
            s["orders"].remove(o)
        msg=f"На склад +{q} шт."
    else:
        require(c.role<len(n["groups"]),"Выбери флот")
        g=n["groups"][c.role]
        cap,_,hp=stats(g)
        if f.get("relay"): cap+=8
        if active(f,7): cap+=16
        cap+=min(5,p.get("perks",{}).get("level",0)//3)
        if tech>=9:
            cap+=12
        require(hp and not g["eta"] and not any(x["fleet"]==c.role for x in n["queue"]),"Дождись завершения рейса или строительства")
        src=g["at"]
        require(not (g["guard"] and str(src) in s["wars"]),"До окончания боя флот занят")
        if v=="send":
            fuel=1+abs(PORTS.index(src)-PORTS.index(port))//3
            origin=stock(f,src)
            require(src!=port and g["damage"]<hp,"Проверь маршрут и исправность флота")
            cargo=[0]*5
            cargo[i]=c.reserve
            require(c.reserve<=cap and all(origin[j]>=a for j,a in enumerate(cargo)) and f["cash"]>=fuel*4,"Проверь груз, вместимость и деньги на топливо")
            f["cash"]-=fuel*4
            origin[i]-=c.reserve
            g.update(to=port,start=t,eta=t+max(1,fuel-int(active(f,4))),cargo=cargo,guard=False)
            msg=f"Вылет · топливо −{fuel*4} ₭"
        elif v=="scrap":
            require(src==0 and c.role==len(n["groups"])-1,"Сначала верни последний флот на Землю")
            n["groups"].pop()
            msg="Флот списан"
        elif v=="repair":
            fee=(1 if 10 in p.get("tech",[]) else 2)*g["damage"]
            if active(f,5): fee=(fee+1)//2
            require(fee and f["cash"]>=fee,"Ремонт не требуется или не хватает денег")
            f["cash"]-=fee
            g["damage"]=0
            msg=f"Ремонт −{fee} ₭"
        elif v=="claim":
            require(src==port and port>=8 and g["damage"]<hp and not g["guard"],"Нужен боеспособный флот на внешней орбите")
            g["guard"]=True
            if s["control"].get(key)!=code or key in s["wars"]:
                s["wars"].setdefault(key,t+3)
            msg="Флот занял боевую позицию"
            event(s,t,f'{f["name"]} · {NAMES[PORTS.index(port)]} · мобилизация')
        elif v=="standby":
            g["guard"]=False
            msg="Гарнизон отозван"
        else:
            require(False,"Неизвестный приказ")
    ledger(f,t,msg)
    return msg


def tick(w):
    if "armada" not in w:
        return
    s,t=state(w),w["tick"]
    for o in s["orders"][:]:
        if t>=o["until"]:
            stock(w["companies"][o["seller"]],o["port"])[o["item"]]+=o["qty"]
            s["orders"].remove(o)
    for code,f in w["companies"].items():
        if "navy" not in f:
            continue
        n=dock(f)
        while n["queue"] and n["queue"][0]["due"]<=t:
            x=n["queue"].pop(0)
            n["groups"][x["fleet"]]["ships"][x["hull"]]+=1
            ledger(f,t,"Верфь · корабль введён в строй")
        for g in n["groups"]:
            if g["eta"] and g["eta"]<=t:
                dst=stock(f,g["to"])
                for i,q in enumerate(g["cargo"]):
                    dst[i]+=q
                g.update(at=g["to"],eta=0,cargo=[0]*5)
                ledger(f,t,"Разгрузка · "+NAMES[PORTS.index(g["at"])])
    for j,port in enumerate(PORTS):
        k=str(port)
        if t%6==0:
            m=market(s,port)
            for i,a in enumerate(m):
                m[i]+= (a<28)-(a>28) if i==PRODUCT[j] else (a<10)-(a>10)
        if port<8:
            continue
        units=battle(w,port)
        if k in s["wars"] and t>=s["wars"][k]:
            scores={}
            for code,g,power in units:
                scores[code]=scores.get(code,0)+power
            top=max(scores.values(),default=0)
            leaders=[c for c,a in scores.items() if a==top]
            winner=leaders[0] if len(leaders)==1 else None
            for code,g,power in units:
                loss=sum(scores.values())-scores[code]
                g["damage"]=min(stats(g)[2],g["damage"]+(loss//3 if code==winner else loss))
                g["guard"]=code==winner and g["damage"]<stats(g)[2]
            s["control"].pop(k,None)
            if winner and any(g["guard"] for _,g,_ in units):
                s["control"][k]=winner
            event(s,t,NAMES[j]+" · "+(w["companies"][winner]["name"] if k in s["control"] else "ничья · нейтральная зона"))
            del s["wars"][k]
        owner=s["control"].get(k)
        if owner and not any(c==owner and g["guard"] for c,g,_ in units):
            del s["control"][k]
        elif owner and k not in s["wars"] and t%(36 if port==12 else 12)==0:
            stock(w["companies"][owner],port)[PRODUCT[j]]+=1


def view(w,p):
    s=state(w)
    f=w["companies"].get(p.get("firm"))
    return dict(ports=PORTS,names=NAMES,hulls=HULLS,base=BASE,product=PRODUCT,
                companies={c:a["name"] for c,a in w["companies"].items()},
                control=s["control"],wars=s["wars"],events=s["events"],orders=s["orders"],
                markets=[market(s,k) for k in PORTS],
                units=[[c,g["at"],g["to"],g["start"],g["eta"],g["ships"],g["guard"],g["damage"]]
                       for c,a in w["companies"].items() for g in a.get("navy",{}).get("groups",[]) if sum(g["ships"])],
                company=None if not f else dict(owner=f["owner"],cash=f["cash"],stock=f["stock"],**dock(f)))
