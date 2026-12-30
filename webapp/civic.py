"""Property, employment, banking and home state in the shared economy transaction."""
import re
from fastapi import HTTPException
from webapp import parcels

# name, purchase, floor footprint x/z
FURNITURE = [
    ("Диван", 65, 3, 1), ("Пальма", 18, 1, 1), ("Журнальный стол", 30, 2, 1),
    ("Кровать", 85, 2, 3), ("Игровой ПК", 125, 2, 1), ("Колонка", 42, 1, 1),
    ("Стеллаж", 55, 2, 1), ("Торшер", 25, 1, 1), ("Кресло", 38, 1, 1),
    ("Аквариум", 96, 2, 1), ("ТВ", 110, 3, 1), ("Синтезатор", 90, 2, 1),
    ("Холодильник", 70, 1, 1), ("Тумба", 23, 1, 1), ("Аркадный автомат", 140, 1, 1)
]
# name, title cost, opening cost, supply ID, units per hour, gross contract income
SITES = [
    ("Кофейня на площади", 140, 40, 0, 3, 27),
    ("Мастерская в порту", 260, 70, 1, 2, 46),
    ("Оптическая студия", 360, 95, 2, 2, 62),
    ("Центр обработки данных", 540, 130, 3, 1, 96),
    ("Служба доставки", 920, 210, 4, 1, 225),
]
ROLES = ["Инженер", "Менеджер", "Логист"]
SERVICES = [("Кофе для смены", 9), ("Настройка станков", 18),
            ("Калибровка оптики", 24), ("Облачные вычисления", 68),
            ("Экспресс-логистика", 185)]


def require(ok, message):
    if not ok:
        raise HTTPException(409, message)


def register(w, uid):
    p = w["accounts"][uid]
    if "code" in p:
        return
    w.setdefault("companies", {})
    w.setdefault("directory", {})
    code = str(10001+len(w["directory"]))
    w["directory"][code] = uid
    p.update(code=code, firm="", offers={}, savings=0, deposit=None, theme=0,
             furniture=[dict(kind=k, x=x, z=z, r=0, color=c)
                        for k,x,z,c in [(0,1,1,0),(1,7,0,1),(2,2,3,2),(3,7,4,3)]])


def validate_room(objects):
    used = set()
    for obj in objects:
        if obj["x"] == -1:
            continue
        _, _, width, depth = FURNITURE[obj["kind"]]
        if obj["r"] % 2:
            width, depth = depth, width
        for x in range(obj["x"], obj["x"]+width):
            for z in range(obj["z"], obj["z"]+depth):
                require(0 <= x < 10 and 0 <= z < 8, "За пределами комнаты")
                require((x,z) not in used, "Это место уже занято")
                used.add((x,z))


def debit(p, n):
    require(p["cash"] >= n, "Недостаточно свободных средств")
    p["cash"] -= n


def ledger(f, tick, msg):
    f["log"].insert(0, [tick*300, msg])
    del f["log"][30:]


def start_shift(f, job, tick):
    if job["end"] or f["cash"] < job["wage"]:
        return
    f["cash"] -= job["wage"]
    job["end"] = tick+12


def settle(w, f, code, note, final=False):
    job = f["team"][code]
    t = w["tick"]
    if job["end"] and (t >= job["end"] or final):
        uid = w["directory"][code]
        pay = (job["wage"] * (12-max(0,job["end"]-t)) + 11)//12
        w["accounts"][uid]["cash"] += pay
        f["cash"] += job["wage"]-pay
        job["end"] = 0
        if pay:
            note(w, uid, f"Зарплата · {f['name']} +{pay} ₭")
            ledger(f,t,f"Зарплата №{code} · {pay} ₭")
    if not final:
        start_shift(f, job, t)


def tick(w, note):
    t = w["tick"]
    for uid,p in w["accounts"].items():
        d = p.get("deposit")
        if d and t >= d["end"]:
            p["cash"] += d["return"]
            p["deposit"] = None
            note(w,uid,f"Вклад закрыт · +{d['return']} ₭")
    for f in w.get("companies",{}).values():
        roles = {j["role"] for j in f["team"].values() if j["end"]}
        for key,b in f["sites"].items():
            if b.get("ready")==t:
                b["status"]="Помещение свободно"
                ledger(f,t,"Строительство завершено · "+b["sign"])
            if not b["next"] or b["next"] > t:
                continue
            b["next"] = t+12
            name, _, _, item, qty, income = SITES[int(key)]
            if f["stock"][item] < qty:
                b["status"] = "Простой · мало сырья"
                continue
            f["stock"][item] -= qty
            # One bonus per occupied profession. Municipal orders are a currency source.
            pct = 100+15*len(roles)+(20 if w["event"] == item+1 else 0)+parcels.bonus(b,item)
            gross = income*pct//100
            f["cash"] += gross
            b["earned"] += gross
            listing=w.get("equities",{}).get(f["owner"])
            if listing and listing["rate"]:
                listing["revenue"]+=gross
            b["status"] = f"Выручка +{gross} ₭"
            ledger(f,t,name+" · "+b["status"])
        for code in f["team"]:
            settle(w,f,code,note)
        loan = f["loan"]
        if loan and t >= loan["end"]:
            amount = min(f["cash"],loan["due"])
            loan["due"] -= amount
            f["cash"] -= amount
            if amount:
                ledger(f,t,f"Погашение кредита · {amount} ₭")
            if not loan["due"]:
                f["loan"] = None


def act(w,uid,c,note):
    parcels.migrate(w)
    p = w["accounts"][uid]
    code,t,verb,key,n = p["code"],w["tick"],c.verb,str(c.target),c.amount
    firms = w["companies"]
    f = firms.get(p["firm"])
    owner = f and f["owner"] == code
    other = w["directory"].get(key)
    if verb == "service":
        company = firms.get(key)
        i = c.item
        site = company and company["sites"].get(str(i))
        require(site and site["lot"]==c.lot,"Проверь адрес предприятия")
        require(site and site["next"] and company["stock"][i] > 0, "Предприятие сейчас не принимает заказы")
        require(p.get("boost",{}).get(str(i),0)<=t,"Услуга уже активна")
        name,price = SERVICES[i]
        debit(p,price)
        company["stock"][i]-=1
        company["cash"]+=price
        site["earned"]+=price
        p.setdefault("boost",{})[str(i)] = t+12
        ledger(company,t,f"{name} · заказ +{price} ₭")
        note(w,uid,f"{company['name']} · {name} −{price} ₭")
    elif verb == "furnish":
        require(c.target < len(FURNITURE) and len(p["furniture"]) < 100,"Лимит 100 предметов")
        name,price,_,_ = FURNITURE[c.target]
        debit(p,price)
        p["furniture"].append(dict(kind=c.target,x=-1,z=0,r=0,color=0))
        note(w,uid,f"{name} · −{price} ₭")
    elif verb == "move":
        require(c.target < len(p["furniture"]), "Предмет не найден")
        obj = p["furniture"][c.target].copy()
        obj.update(x=c.x,z=c.z,r=c.rotation,color=c.color)
        layout = p["furniture"][:]
        layout[c.target] = obj
        validate_room(layout)
        p["furniture"] = layout
    elif verb == "theme":
        require(c.target < 3,"Нет такой отделки")
        p["theme"] = c.target
    elif verb in ("save","withdraw","deposit","transfer"):
        if verb == "withdraw":
            require(p["savings"] >= n, "Недостаточно на счёте")
            p["savings"] -= n
            p["cash"] += n
            note(w,uid,f"Со счёта +{n} ₭")
        elif verb == "save":
            debit(p,n)
            p["savings"] += n
            note(w,uid,f"На счёт −{n} ₭")
        elif verb == "deposit":
            require(not p["deposit"] and n >= 100,"Один вклад от 100 ₭")
            debit(p,n)
            p["deposit"] = {"end":t+288,"return":n+n//100}
            note(w,uid,f"Срочный вклад −{n} ₭")
        else:
            require(other and uid != other, "Проверь номер получателя")
            debit(p,n)
            w["accounts"][other]["cash"] += n
            note(w,uid,f"Перевод №{key} · −{n} ₭")
            note(w,other,f"От №{code} · +{n} ₭")
    elif verb == "found":
        name = " ".join(c.title.split())
        require(not f and re.fullmatch(r"[а-яА-ЯёЁa-zA-Z0-9][а-яА-ЯёЁa-zA-Z0-9 .-]{2,23}",name),
                "Нужно свободное имя из 3–24 букв, цифр, пробелов, точек или дефисов")
        require(all(name.casefold()!=v["name"].casefold() for v in firms.values()),"Имя занято")
        debit(p,100)
        firms[code] = dict(owner=code,name=name,cash=100,team={},stock=[0]*5,sites={},loan=None,log=[],
                           vacancy=None, applicants=[])
        p["firm"] = code
        p["offers"].clear()
        note(w,uid,"Уставный капитал · −100 ₭")
    elif verb in ("apply","retract"):
        company = firms.get(key)
        require(not f and company and company.get("vacancy"),"Вакансия уже закрыта")
        people = company["applicants"]
        if verb == "apply":
            require(code not in people and len(people)<40 and key not in p["offers"], "Отклик уже отправлен или набор завершён")
            people.append(code)
            note(w,other,f"Отклик на вакансию · №{code}")
        elif code in people:
            people.remove(code)
    elif verb in ("accept","decline"):
        offer = p["offers"].get(key)
        require(offer,"Приглашение отозвано")
        if verb == "accept":
            company = firms.get(key)
            require(not f and company and len(company["team"]) < 12,"Нет свободной вакансии")
            require(company["cash"] >= offer["wage"],"Не хватает средств на смену")
            p["firm"] = key
            p["offers"].clear()
            company["team"][code] = dict(**offer,end=0)
            start_shift(company,company["team"][code],t)
            ledger(company,t,f"Принят №{code}")
            note(w,uid,"Трудоустройство · "+company["name"])
        else:
            del p["offers"][key]
    elif verb in ("quit","fire"):
        if verb=="quit":
            require(f and not owner,"Нет трудового договора")
            key,other = code,uid
        require(f and (owner or key==code) and key in f["team"],"Нет сотрудника")
        settle(w,f,key,note,True)
        del f["team"][key]
        w["accounts"][other]["firm"] = ""
        if uid != other:
            w["accounts"][other]["rev"] += 1
        ledger(f,t,f"Договор закрыт · №{key}")
        note(w,other,"Договор закрыт · "+f["name"])
    else:
        require(owner,"Только директор")
        if verb in ("claim","releaseplot","construct","design","rush","equip","arrange"):
            parcels.manage(w,f,c,SITES,FURNITURE+parcels.MACHINES,debit,ledger)
        elif verb in ("publish","unlist"):
            require(n<=500,"Оклад от 1 до 500 ₭")
            f["vacancy"] = dict(wage=n,role=c.role) if verb=="publish" else None
            f["applicants"] = []
        elif verb == "dissolve":
            navy=f.get("navy",{})
            require(not navy.get("groups") and not any(any(a) for a in navy.get("stores",{}).values())
                    and not any(o["seller"]==code for o in w.get("armada",{}).get("orders",[])),
                    "Освободи склады портов, сними предложения и спиши флоты")
            require(code not in w.get("equities",{}),"Публичную компанию закрыть нельзя")
            require(not (f["team"] or f["sites"] or f["loan"] or code in w["plots"].values()),
                    "Сначала закрой договоры, погаси кредит и продай здания")
            for person in w["accounts"].values():
                if person.get("offers",{}).pop(code,None):
                    person["rev"] += 1
            p["cash"] += f["cash"]
            p["goods"] = [a+b for a,b in zip(p["goods"],f["stock"])]
            p["firm"] = ""
            note(w,uid,f"Компания закрыта · возврат {f['cash']} ₭ и остатка склада")
            del firms[code]
        elif verb in ("invite","revoke"):
            require(other and other!=uid,"Проверь игровой номер")
            person = w["accounts"][other]
            if verb == "revoke":
                if person["offers"].pop(code,None):
                    person["rev"] += 1
                return
            require(not person["firm"] and code not in person["offers"] and len(person["offers"])<8,
                    "Ученик занят или уже приглашён")
            require(n<=500 and c.role<len(ROLES),"Оклад от 1 до 500 ₭")
            person["offers"][code] = dict(role=c.role,wage=n)
            if key in f.get("applicants",[]):
                f["applicants"].remove(key)
            note(w,other,"Предложение работы · "+f["name"])
        elif verb in ("fund","dividend"):
            if verb=="dividend" and code in w.get("equities",{}):
                from webapp.shares import distribute
                distribute(w,code,n,note)
                return
            require(verb=="fund" or not f["loan"],"Сначала погаси кредит")
            src,dst = (p,f) if verb=="fund" else (f,p)
            debit(src,n)
            dst["cash"] += n
            message=("Взнос" if verb=="fund" else "Дивиденды")+f" · {n} ₭"
            note(w,uid,message)
            ledger(f,t,message)
        elif verb=="supply":
            require(p["goods"][c.item]>=n,"Недостаточно сырья")
            p["goods"][c.item]-=n
            f["stock"][c.item]+=n
            ledger(f,t,f"Поставка на склад · №{c.item+1} × {n}")
        elif verb in ("launch","resell","pause"):
            require(c.target<len(SITES),"Нет такого здания")
            name,cost,start,*_ = SITES[c.target]
            b = f["sites"].get(key)
            require(b and b["ready"]<=t,"Стройка ещё не завершена")
            if verb=="resell":
                require(not b.get("line"),"Выключи грузовую линию")
                if b.get("hold"):
                    from webapp.freight import COST
                    f["cash"] += sum(a*b for a,b in zip(COST,b["hold"]["stock"]))
                require(b and not f["loan"] and not b["next"],"Останови работу и погаси кредит")
                w["land_capacity"]=len(parcels.directory(w))
                del f["sites"][key]
                del w["plots"][str(b["lot"])]
                f["cash"]+=cost*3//4
                ledger(f,t,f"{name} · продажа +{cost*3//4} ₭")
            elif verb=="pause":
                require(b,"Сначала купи здание")
                b.update(next=0,status="Пауза")
            else:
                require(b and not b["next"],"Проверь помещение")
                fee=0 if b["opened"] else start
                debit(f,fee)
                b.update(next=t+12,opened=True,status="Идёт смена")
                ledger(f,t,f"{name} · запуск −{fee} ₭")
        elif verb=="loan":
            limit=sum(SITES[int(k)][1] for k in f["sites"])//2
            require(not f["loan"] and 10<=n<=limit,"Проверь кредитный лимит")
            f["cash"]+=n
            f["loan"]=dict(due=n+(n+19)//20,end=t+288)
            ledger(f,t,f"Кредит +{n} ₭")
        elif verb=="repay":
            loan=f["loan"]
            require(loan,"Нет кредита")
            amount=min(n,loan["due"])
            debit(f,amount)
            loan["due"]-=amount
            if not loan["due"]:
                f["loan"]=None
            ledger(f,t,f"Погашение −{amount} ₭")
        else:
            raise HTTPException(422,"Неизвестная операция")
    if verb in ("found","accept"):
        for company in firms.values():
            if code in company.get("applicants",[]):
                company["applicants"].remove(code)


def view(w,p):
    firms=w.get("companies",{})
    f=firms.get(p.get("firm"))
    outgoing=[]
    if f and f["owner"]==p["code"]:
        outgoing=[a["code"] for a in w["accounts"].values() if p["code"] in a.get("offers",{})]
    jobs = {k:dict(**v["vacancy"],sent=p.get("code") in v["applicants"])
            for k,v in firms.items() if v.get("vacancy") and len(v["team"])<12}
    if f and f["owner"] != p["code"]:
        f = {k:v for k,v in f.items() if k != "applicants"}
    shops = [[dict(code=int(k),name=v["name"],active=bool(v["sites"][str(i)]["next"]),
                   ready=v["stock"][i]>0) for k,v in firms.items() if str(i) in v["sites"]]
             for i in range(len(SITES))]
    return dict(company=f, roles=ROLES, catalog=FURNITURE, buildings=SITES, jobs=jobs,
                plots=parcels.directory(w), machines=parcels.MACHINES,
                shops=shops, services=SERVICES,
                names={k:v["name"] for k,v in firms.items()},outgoing=outgoing)
