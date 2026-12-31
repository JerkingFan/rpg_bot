"""Freight is settled inside the same locked world row as the exchange."""
import math
import time
from collections import Counter, defaultdict

from fastapi import HTTPException
from webapp import parcels, civic

GOODS = ["Лёд", "Руда", "Провизия", "Каркас", "Линза", "Навигатор", "Зонд"]
COST = [5, 6, 25, 30, 43, 160, 410]
INPUTS = [[0], [1], [1], [3, 4], [2, 5]]
PORTS = [
    ("Неоново · космодром", 0, 0, 40, [], [0, 1, 6]),
    ("Селена · док", 1, 0, 20, [], [1, 2, 5]),
    ("Арес · док", 2, 0, 20, [], [0, 3, 4]),
    ("Селена · ледник", 1, -22, -22, [0], []),
    ("Арес · рудник", 2, 22, -22, [1], []),
]
PLACES = {0:"city",1:"selene",2:"ares",11:"aurora",12:"basalt"}
# x, y, z, radius in game units. A compressed exploration map, not an ephemeris.
BODIES = [(0,0,0,40), (75,20,-260,27), (-265,-34,-530,47),
          (355,42,-640,75), (540,-96,-144,26), (-430,118,155,53),
          (-390,60,-155,12), (90,110,400,60),
          (-105,16,-145,18),(273,-45,-220,23),(-180,62,260,21),
          (-501,15,-441,49),(432,70,289,54)]


def observation(index):
    # Idealized classroom models. All units and constants are in the prompt.
    n = 2 + (index // 4) % 8
    return [
        ("Световой сигнал", f"До станции {n*300000:,} км. Сигнал проходит 300 000 км за секунду. Сколько секунд займёт путь туда и обратно?".replace(",", " "),
         "Время равно удвоенному расстоянию, делённому на скорость света.", n*2),
        ("Орбиты", f"Спутник делает оборот за {n*10} минут. Сколько минут займут три полных оборота?",
         "Период умножаем на число оборотов.", n*30),
        ("Свет звезды", f"Зонд удалился от звезды в {n} раз. Во сколько раз уменьшилась освещённость?",
         "Свет распределяется по сфере. Её площадь пропорциональна квадрату радиуса.", n*n),
        ("Третий закон Кеплера", f"Радиус круговой орбиты в {n*n} раз больше, чем у внутренней планеты той же звезды. Во сколько раз длиннее год?",
         "Для лёгких планет у одной звезды квадрат периода пропорционален кубу радиуса орбиты.", n**3),
    ][index % 4]


def need(test, message):
    if not test:
        raise HTTPException(409, message)


def network(w):
    if "freight" not in w:
        w["freight"] = dict(ports=[
            dict(stock=[8 if i in sells else 0 for i in range(7)], cash=1400)
            for _, _, _, _, sells, _ in PORTS], jobs={}, delivered=0)
    return w["freight"]


def nodes(w):
    n = network(w)
    result = {}
    for i, (name, zone, x, z, sells, buys) in enumerate(PORTS):
        result[i] = dict(id=i, name=name, zone=zone, x=x, z=z, sells=sells,
                         buys=buys, owner="", store=n["ports"][i])
    for owner, firm in w.get("companies", {}).items():
        for k, site in firm["sites"].items():
            if not site.get("line"):
                continue
            x, z = parcels.coords(site["lot"])
            kind = int(k)
            node = site["lot"] + 100
            result[node] = dict(id=node, name=site["sign"]+" №"+str(node-99),
                                zone=0, x=x, z=z, owner=owner, firm=firm,
                                sells=[kind+2], buys=INPUTS[kind], store=site["line"])
    for i,name in ((11,"Аврора"),(12,"Базальт")):
        result[i]=dict(id=i,name=name+" · док",zone=i,x=0,z=20,owner="",sells=[],buys=[],store={})
    return result


def balance(node):
    return node.get("firm", node["store"])


def reserved(n):
    return Counter((j["dst"], j["item"]) for j in n["jobs"].values())


def quote(holds, src, dst, item):
    if src["id"] == dst["id"] or item not in src["sells"] or item not in dst["buys"]:
        return
    if src["owner"] and src["owner"] == dst["owner"]:
        return
    have = dst["store"]["stock"][item] + holds[dst["id"], item]
    if have >= 3 or src["store"]["stock"][item] < 1:
        return
    # Scarcity premium goes to the producer, freight goes to the pilot.
    price = COST[item] + (2-have)*max(1, COST[item]//12)
    fee = 8 if src["zone"] != dst["zone"] else 3 + min(6, int(math.hypot(
        src["x"]-dst["x"], src["z"]-dst["z"])//30))
    if balance(dst)["cash"] >= price+fee:
        return dict(src=src["id"], dst=dst["id"], item=item, price=price, fee=fee)


def refund(w, uid, places, note):
    j = network(w)["jobs"].pop(uid)
    places[j["src"]]["store"]["stock"][j["item"]] += 1
    balance(places[j["dst"]])["cash"] += j["price"]+j["fee"]
    note(w, uid, "Рейс закрыт · груз и деньги возвращены")


def reserve(n,key,offer,src,dst,t):
    src["store"]["stock"][offer["item"]] -= 1
    balance(dst)["cash"] -= offer["price"]+offer["fee"]
    n["jobs"][key] = dict(**offer, until=t+7, ready=time.time()+2)


def settle(w,key,uid,stops,note):
    n = network(w)
    p = w["accounts"][uid]
    job = n["jobs"][key]
    src, dst = stops[job["src"]], stops[job["dst"]]
    dst["store"]["stock"][job["item"]] += 1
    balance(src)["cash"] += job["price"]
    for node, value in [(src,job["price"]), (dst,-job["price"]-job["fee"])]:
        if node["owner"]:
            civic.ledger(node["firm"], w["tick"], f'{GOODS[job["item"]]} · {value:+} ₭')
    from webapp.academy import active
    bonus=(3 if active(p,0) else 0) if key==uid else (5 if p.get("credits",0)>=10 else 0)
    skills=p.get("tech",[])
    bonus+=int(0 in skills)+(2*int(7 in skills) if key==uid else 3*int(8 in skills))
    if 1 in p.get("campus_tech",[]): bonus+=2
    bonus+=int(p.get("perks",{}).get("cards",0)>0)
    p["cash"] += job["fee"]+bonus
    if key != uid:
        p["robot_runs"] = p.get("robot_runs",0)+1
    p["shipments"] = p.get("shipments",0)+1
    p["pilot_pay"] = p.get("pilot_pay",0)+job["fee"]+bonus
    log = n.setdefault("log", [])
    log.insert(0,dict(tick=w["tick"], src=src["name"], dst=dst["name"],
                      item=job["item"], price=job["price"], fee=job["fee"]))
    del log[24:]
    n["delivered"] += 1
    del n["jobs"][key]
    note(w,uid,f'Доставка · +{job["fee"]+bonus} ₭')


def tick(w, note):
    n = network(w)
    places = nodes(w)
    t = w["tick"]
    for uid, j in list(n["jobs"].items()):
        if "robot" in j and t >= j["arrive"]:
            settle(w,uid,j["robot"],places,note)
        elif t >= j["until"]:
            refund(w, uid, places, note)
    for i, (_, _, _, _, sells, buys) in enumerate(PORTS):
        p = n["ports"][i]
        p["cash"] = min(1600, p["cash"]+55)
        for k in sells:
            if p["stock"][k]+sum(j["src"] == i for j in n["jobs"].values()) < 12:
                p["stock"][k] += 1
        for k in buys:
            p["stock"][k] = max(0, p["stock"][k]-1)
    for node in places.values():
        if not node["owner"]:
            continue
        line, f = node["store"], node["firm"]
        out = node["sells"][0]
        if t < line["next"]:
            continue
        line["next"] = t + 3
        if not f["sites"][str(out-2)]["next"]:
            line["status"] = "Предприятие остановлено"
        elif line["stock"][out] >= 6:
            line["status"] = "Нет места для выпуска"
        elif any(not line["stock"][k] for k in node["buys"]):
            line["status"] = "Нужна поставка"
        elif not f["stock"][out-2]:
            line["status"] = "Нужно сырьё с обычного склада"
        else:
            for k in node["buys"]:
                line["stock"][k] -= 1
            f["stock"][out-2] -= 1
            line["stock"][out] += 1
            line["status"] = "Выпуск · "+GOODS[out]
            civic.ledger(f,t,line["status"])


def nearby(uid, p, node):
    from webapp.city import players
    live = players.get(int(uid), {})
    zone = p.get("planet", 0)
    need(zone == node["zone"] and live.get("place") == PLACES[zone]
         and not live.get("room") and not live.get("team")
         and time.monotonic()-live.get("seen", 0) < 6
         and math.hypot(live["x"]-node["x"], live["z"]-node["z"]) <= 5,
         "Подойди к метке и дождись синхронизации")


def act(w, uid, c, note):
    n, p, stops = network(w), w["accounts"][uid], nodes(w)
    job = n["jobs"].get(uid)
    if c.verb == "observe":
        level = p.get("science",0)
        need(c.target == level, "Обнови наблюдение")
        _, _, hint, answer = observation(level)
        need(c.title.strip() == str(answer), hint)
        p["science"] = level+1
        note(w,uid,"Наблюдение принято · +1 к рейтингу пилота")
    elif c.verb == "line":
        f = w["companies"].get(p["firm"])
        need(f and f["owner"] == p["code"], "Только владелец")
        b = f["sites"].get(str(c.item))
        need(b and (b["next"] or b.get("line")), "Сначала запусти предприятие")
        if b.get("line"):
            need(not any(b["lot"]+100 in (j["src"], j["dst"]) for j in n["jobs"].values()),
                 "Подожди завершения рейсов")
            b["hold"] = b.pop("line")
        else:
            b["line"] = b.pop("hold", dict(stock=[0]*7, status="Нужна поставка"))
            b["line"]["next"] = w["tick"]+3
        civic.ledger(f,w["tick"],"Грузовая линия · "+("вкл" if b.get("line") else "выкл"))
    elif c.verb == "launch":
        zone = p.get("planet", 0)
        nearby(uid,p,stops[zone])
        p["departure"] = time.time()
    elif c.verb in ("dock","scan","recall"):
        from webapp.city import players
        zone = p.get("planet",0)
        need("departure" in p, "Сначала взлети с космодрома")
        if c.verb == "recall":
            del p["departure"]
            return
        need(c.target<len(BODIES) and (c.verb!="dock" or c.target in PLACES), "Нет такого объекта")
        if c.verb=="dock" and c.target>=11:
            need(any(b["body"]==c.target for b in w.get("frontier",{}).get("sites",[])),
                 "На планете ещё нет колонии")
        live = players.get(int(uid),{})
        need(live.get("place")=="flight" and live.get("craft")
             and time.monotonic()-live["seen"]<6, "Подожди синхронизации корабля")
        start, end = BODIES[zone], BODIES[c.target]
        limit = 46 if c.verb == "dock" else 70
        need(math.dist(live["craft"][:3],end[:3]) <= end[3]+limit,
             "Подлети ближе и дождись синхронизации")
        distance = math.dist(start[:3],end[:3])-start[3]-end[3]-100
        need(time.time()-p["departure"] >= distance/100, "Корабль ещё не прибыл")
        if c.verb == "dock":
            p["planet"] = c.target
            del p["departure"]
        elif c.target not in p.setdefault("atlas",[]):
            p["atlas"].append(c.target)
    elif c.verb == "fly":
        zone = p.get("planet", 0)
        need(c.target < 3 and c.target != zone, "Выбери другую планету")
        nearby(uid,p,stops[zone])
        p.pop("departure",None)
        p["planet"] = c.target
    elif c.verb == "load":
        need(not job and c.lot in stops and c.target in stops, "Рейс недоступен")
        src, dst = stops[c.lot], stops[c.target]
        nearby(uid,p,src)
        offer = quote(reserved(n),src,dst,c.order)
        need(offer and offer["price"] == c.price, "Условия изменились · обнови рейсы")
        reserve(n,uid,offer,src,dst,w["tick"])
    elif c.verb == "return":
        need(job, "Нет груза")
        refund(w, uid, stops, note)
    elif c.verb == "drop":
        need(job and time.time() >= job["ready"], "Нет груза или слишком рано")
        src, dst = stops[job["src"]], stops[job["dst"]]
        nearby(uid,p,dst)
        settle(w,uid,uid,stops,note)
    else:
        need(False,"Неизвестная операция")


def offers(w):
    n, stops = network(w), nodes(w)
    offers, buyers, holds = [], defaultdict(list), reserved(n)
    for stop in stops.values():
        for item in stop["buys"]:
            buyers[item].append(stop)
    for src in stops.values():
        for item in src["sells"]:
            for dst in buyers[item]:
                offer = quote(holds,src,dst,item)
                if offer:
                    offers.append(offer)
    return offers


def view(w, uid):
    n, stops = network(w), nodes(w)
    p = w["accounts"][uid]
    ranking = sorted(((a.get("shipments",0), a["code"], a.get("science",0))
                      for a in w["accounts"].values() if "code" in a and a.get("shipments")),
                     reverse=True)[:8]
    return dict(job=n["jobs"].get(uid), delivered=n["delivered"], offers=offers(w), robot=n["jobs"].get("bot:"+uid),
                ranking=ranking, log=n.get("log", []), active=len(n["jobs"]),
                supply=[sum(s["store"]["stock"][i] for s in stops.values() if i in s["sells"])
                        for i in range(len(GOODS))],
                observation=observation(p.get("science",0))[:3],
                goods=GOODS, recipes=INPUTS, costs=COST,
                stops=[{k:v for k,v in s.items() if k not in ("store","firm")} for s in stops.values()],
                bodies=BODIES, planet=p.get("planet",0))
