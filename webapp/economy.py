"""One shared exchange for a classroom. All quantities and prices are integers."""
import asyncio
import json
import logging
import time
from contextlib import asynccontextmanager, suppress
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError

from database.base import async_session
from database.models import CityEconomy
from webapp.deps import current_user_id, require_user
from webapp import campus, federation, pathways, academy, civic, parcels, freight, robots, shares, frontier, armada

router = APIRouter(prefix="/api/city")
PERIOD = 300
ITEMS = ["Энергия", "Титан", "Кварц", "Схема", "Дрон"]
BASE = [5, 12, 16, 54, 160]
# output units, ingredients; one operation per line per cycle
RECIPES = [(6, {}), (2, {0: 1}), (2, {0: 2}), (1, {0: 2, 1: 1, 2: 1}),
           (1, {0: 4, 1: 2, 3: 1})]
EVENTS = ["Обычная смена", "Пик нагрузки", "Стройка порта", "Оптика для метро",
          "Обновление сети", "Служба доставки"]
NPC = "city"
PORT = "port"
PUBLIC = (NPC, PORT)


class Command(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    op: Literal["view", "report", "buy", "sell", "cancel", "plan", "upgrade", "project", "auto", "stop", "civic", "manifest", "freight", "robot", "shares", "frontier","armada","career","relay","pulse","gear","campus"] = "view"
    program: str = Field(default="", max_length=1800)
    verb: str = Field(default="", max_length=16)
    response: str = Field(default="",max_length=256)
    title: str = Field(default="", max_length=24)
    target: int = Field(default=0, ge=0, le=99999999)
    amount: int = Field(default=1, ge=1, le=1000000)
    role: int = Field(default=0, ge=0, le=2)
    x: int = Field(default=-1, ge=-1, le=9)
    z: int = Field(default=0, ge=0, le=7)
    rotation: int = Field(default=0, ge=0, le=3)
    color: int = Field(default=0, ge=0, le=5)
    neon: int = Field(default=0, ge=0, le=5)
    theme: int = Field(default=0, ge=0, le=2)
    lot: int = Field(default=0, ge=0, le=999999)
    rev: int = -1
    item: int = Field(default=0, ge=0, le=4)
    qty: int = Field(default=1, ge=1, le=500)
    price: int = Field(default=1, ge=1, le=10000)
    order: int = Field(default=0, ge=0)
    reserve: int = Field(default=0, ge=0, le=500)
    plan: list[int] = Field(default_factory=list, min_length=0, max_length=12)


def check(test, reason):
    if not test:
        raise HTTPException(409, reason)


def account():
    return dict(cash=500, goods=[20, 6, 4, 1, 0], lines=1, plan=[0, 1, 2, 3, 4],
                cursor=0, rev=0, log=[], made=[0]*5, sales=0, spent=0, donated=0,
                status="Запуск по расписанию", seen=None, auto={})


def note(w, uid, message):
    if uid not in PUBLIC:
        log = w["accounts"][uid]["log"]
        log.insert(0, [w["tick"]*PERIOD, message])
        del log[40:]


def world(tick):
    city = account()
    city.update(cash=20000, goods=[100]*5)
    port = account()
    port.update(cash=3000, goods=[6]*5)
    w = dict(tick=tick, accounts={NPC: city, PORT: port}, orders=[], serial=0, prices=BASE[:],
             history=[], tape=[], volume=[0]*5, project=0, event=0)
    municipal(w)
    return w


def refund(w, o):
    p = w["accounts"][o["uid"]]
    if o["side"] == "buy":
        p["cash"] += o["qty"]*o["price"]
    else:
        p["goods"][o["item"]] += o["qty"]
    w["orders"].remove(o)


def order(w, uid, side, item, qty, price):
    """Match resting price, then FIFO. Both sides escrow the full limit."""
    p = w["accounts"][uid]
    if side == "buy":
        check(p["cash"] >= qty*price, "Недостаточно свободных кредитов")
        p["cash"] -= qty*price
    else:
        check(p["goods"][item] >= qty, "Недостаточно товара на складе")
        p["goods"][item] -= qty
    buy = side == "buy"
    opposite = [o for o in w["orders"] if o["item"] == item and o["side"] != side
                and o["uid"] != uid and (o["price"] <= price if buy else o["price"] >= price)]
    opposite.sort(key=lambda o: (o["price"] if buy else -o["price"], o["id"]))
    for o in opposite:
        n = min(qty, o["qty"])
        cost = n*o["price"]
        buyer, seller = (uid, o["uid"]) if buy else (o["uid"], uid)
        b, s = w["accounts"][buyer], w["accounts"][seller]
        b["goods"][item] += n
        b["spent"] += cost
        if buy:
            b["cash"] += n*(price-o["price"])
        s["cash"] += cost
        s["sales"] += cost
        desc = f"{ITEMS[item]} × {n} по {o['price']} ₭"
        note(w, buyer, "Куплено · "+desc)
        note(w, seller, "Продано · "+desc)
        w["volume"][item] += n
        w["prices"][item] = o["price"]
        kind = "transit" if buyer in PUBLIC and seller in PUBLIC else "city" if buyer in PUBLIC or seller in PUBLIC else "player"
        w["tape"].insert(0, [w["tick"]*PERIOD, item, n, o["price"], kind])
        del w["tape"][24:]
        qty -= n
        o["qty"] -= n
        if not o["qty"]:
            w["orders"].remove(o)
        if not qty:
            return 0
    w["serial"] += 1
    w["orders"].append(dict(id=w["serial"], uid=uid, item=item, qty=qty,
                            price=price, side=side, expires=w["tick"]+288))
    return qty


def municipal(w):
    # A finite municipal warehouse and recurring tax budget keep thin markets liquid.
    p = w["accounts"][NPC]
    p["cash"] = min(20000, p["cash"]+350)
    w["event"] = (w["tick"]//12) % len(EVENTS)
    for i, base in enumerate(BASE):
        rush = w["event"] == i+1
        stock = p["goods"][i]
        need = [10, 5, 4, 2, 1][i]
        # City services consume supplies, public workshops replenish a fraction.
        p["goods"][i] = stock = max(0, stock - (need if rush else 1)) + (2 if stock < 100 else 0)
        mid = max(3, round(base*(1+(100-stock)/180+(.3 if rush else 0))))
        spread = max(1, mid//9)
        ask = min(stock, need)
        bid = min(need*(2 if rush else 1), max(0, 150-stock), p["cash"]//(mid-spread))
        if ask:
            order(w, NPC, "sell", i, ask, mid+spread)
        if bid:
            order(w, NPC, "buy", i, bid, mid-spread)
    # One scheduled freight shipment. Import surplus or provision an outbound vessel.
    port = w["accounts"][PORT]
    port["cash"] = min(3000, port["cash"]+90)
    i = w["tick"] % len(ITEMS)
    if w["tick"]//5 % 2:
        port["goods"][i] = min(10, port["goods"][i]+1)
        order(w, PORT, "sell", i, 1, max(1, BASE[i]*2//3))
    else:
        port["goods"][i] = max(0, port["goods"][i]-1)
        order(w, PORT, "buy", i, 1, BASE[i]*3//2)


def produce(p, tick=0):
    plan = p["plan"]
    if not plan:
        p["status"] = "Пауза"
        return
    jobs = []
    for _ in range(p["lines"] + int(p.get("credits",0)>=6)):
        for _ in range(len(plan)):
            i = plan[p["cursor"]]
            p["cursor"] = (p["cursor"]+1) % len(plan)
            amount, recipe = RECIPES[i]
            tech=p.get("tech",[])
            if i in (0,2) and i in p.get("campus_tech",[]): amount+=1
            if i<3 and i+2 in tech:
                amount+=1
            if i==0:
                amount+=int(5 in tech)+int(p.get("perks",{}).get("streak",0)>=3)
            if i==0 and academy.active(p,2):
                amount+=1
            if tick and p.get("boost",{}).get(str(i),0) >= tick:
                amount += 1
            if p["goods"][i]+amount > 500 or any(p["goods"][k] < v for k,v in recipe.items()):
                continue
            for k,v in recipe.items():
                p["goods"][k] -= v
            p["goods"][i] += amount
            p["made"][i] += amount
            jobs.append(f"+{amount} {ITEMS[i]}")
            break
        else:
            break
    p["status"] = " · ".join(jobs) or "Простой · проверь сырьё и лимит 500"


def sell_surplus(w):
    # Rotate first priority on each shift, only accept already-funded bids.
    traders = [(uid, p) for uid, p in w["accounts"].items() if p.get("auto")]
    if not traders:
        return
    start = w["tick"] % len(traders)
    for uid, p in traders[start:] + traders[:start]:
        for key, rule in p["auto"].items():
            item = int(key)
            surplus = p["goods"][item] - rule["reserve"]
            if surplus <= 0:
                continue
            bids = sum(o["qty"] for o in w["orders"] if o["side"] == "buy" and
                       o["item"] == item and o["price"] >= rule["price"] and o["uid"] != uid)
            if bids:
                order(w, uid, "sell", item, min(bids, surplus), rule["price"])


def advance(w, target):
    while w["tick"] < target:
        w["tick"] += 1
        for o in w["orders"][:]:
            if o["uid"] in PUBLIC or o["expires"] <= w["tick"]:
                refund(w, o)
                note(w, o["uid"], f"Срок заявки №{o['id']} истёк, резерв возвращён")
        for uid, p in w["accounts"].items():
            if uid not in PUBLIC: campus.bonuses(w,p)
            if uid not in PUBLIC and not p.get("robot",{}).get("on"):
                produce(p,w["tick"])
        robots.tick(w,note,produce)
        municipal(w)
        sell_surplus(w)
        civic.tick(w, note)
        freight.tick(w, note)
        shares.tick(w,note)
        frontier.tick(w)
        federation.tick(w)
        armada.tick(w)
        w["history"].append([w["tick"]*PERIOD, w["prices"][:], w["volume"]])
        del w["history"][144:]
        w["volume"] = [0]*5


def apply(w, uid, c):
    p = w["accounts"][uid]
    if c.op in ("view", "report", "manifest"):
        return
    filled = None
    check(c.rev == p["rev"], "Состояние изменилось. Обнови терминал.")
    own = [o for o in w["orders"] if o["uid"] == uid]
    if c.op=="gear":
        prices=[150,220,360,450,550,720]
        owned=p.setdefault("wardrobe",[])
        check(c.target<len(prices) and c.target not in owned,"Предмет уже куплен или недоступен")
        check(p["cash"]>=prices[c.target],"Недостаточно пепла")
        p["cash"]-=prices[c.target]
        owned.append(c.target)
        filled="Предмет добавлен в шкаф"
    elif c.op=="relay":
        filled=federation.build(w,p,c.target,c.amount)
    elif c.op=="career":
        level,title,_=academy.CAREERS[c.role]
        check(p.get("credits",0)>=level,"Сначала реши задачи по назначенной теме")
        p["career"]=c.role
        filled="Профессия · "+title
    elif c.op == "armada":
        filled=armada.act(w,uid,c)
    elif c.op == "shares":
        filled=shares.transact(w,uid,c,note)
    elif c.op == "frontier":
        filled=frontier.act(w,uid,c,note)
    elif c.op == "robot":
        filled = robots.command(w,uid,c)
        if c.verb == "test":
            return filled
    elif c.op == "freight":
        freight.act(w, uid, c, note)
    elif c.op == "civic":
        civic.act(w,uid,c,note)
    elif c.op in ("buy", "sell"):
        check(len(own) < 16, "Лимит 16 открытых заявок")
        check(not any(o["item"] == c.item and o["side"] != c.op and
                      (o["price"] <= c.price if c.op == "buy" else o["price"] >= c.price)
                      for o in own), "Сначала отмени встречную заявку")
        filled = c.qty - order(w, uid, c.op, c.item, c.qty, c.price)
    elif c.op == "cancel":
        o = next((o for o in own if o["id"] == c.order), None)
        check(o, "Заявка уже закрыта")
        refund(w, o)
        note(w, uid, f"Заявка №{o['id']} отменена")
    elif c.op == "plan":
        check(all(0 <= i < len(ITEMS) for i in c.plan), "Неизвестный рецепт")
        p.update(plan=c.plan, cursor=0, status="Новый план принят" if c.plan else "Пауза")
        note(w, uid, p["status"])
    elif c.op == "auto":
        p["auto"][str(c.item)] = dict(price=c.price, reserve=c.reserve)
        note(w, uid, f"Автопродажа · {ITEMS[c.item]} от {c.price} ₭, оставить {c.reserve}")
    elif c.op == "stop":
        p["auto"].pop(str(c.item), None)
        note(w, uid, f"Автопродажа выключена · {ITEMS[c.item]}")
    elif c.op == "upgrade":
        n = p["lines"]
        check(n < 4 and p["cash"] >= n*300 and p["goods"][4] >= n, "Нужны кредиты и дроны")
        p["goods"][4] -= n
        p["cash"] -= n*300
        p["lines"] += 1
        note(w, uid, f"Новая линия · −{n*300} ₭ и {n} дрон.")
    elif c.op == "project":
        check(p["goods"][4] >= c.qty, "Не хватает дронов")
        p["goods"][4] -= c.qty
        p["donated"] += c.qty
        w["project"] += c.qty
        p["cash"] += c.qty*100
        note(w, uid, f"Башня связи · {c.qty} дрон. · +{c.qty*100} ₭")
    p["rev"] += 1
    return filled


def snapshot(w, uid):
    p = w["accounts"][uid]
    book = [{**o, "uid": "me" if o["uid"] == uid else "city" if o["uid"] in PUBLIC else "player"}
            for o in w["orders"]]
    return dict(me=p, civic=civic.view(w,p), book=book, tick=w["tick"], period=PERIOD, items=ITEMS,
                prices=w["prices"], recipes=RECIPES, history=w["history"], tape=w["tape"],
                project=w["project"], event=EVENTS[w["event"]], rush=w["event"]-1)


async def transact(user=None, command=None):
    async with async_session() as db, db.begin():
        if user is not None:
            pupil=await require_user(db, user)
        # Serialize writers in the DB (SQLite and PostgreSQL), including other processes.
        if command and command.op == "view":
            payload = await db.scalar(select(CityEconomy.payload).where(CityEconomy.id == 1))
            if payload:
                cached = json.loads(payload)
                if "plots" in cached and cached["tick"] >= int(time.time())//PERIOD and cached["accounts"].get(str(user),{}).get("wallet41") and "code" in cached["accounts"][str(user)]:
                    cached["accounts"][str(user)]["cash"]=pupil.coins
                    return snapshot(cached, str(user))
        await db.execute(update(CityEconomy).where(CityEconomy.id == 1)
                         .values(id=1))
        row = await db.get(CityEconomy, 1)
        now = int(time.time())//PERIOD
        if row is None:
            row = CityEconomy(id=1, payload=json.dumps(world(now)))
            db.add(row)
        w = json.loads(row.payload)
        migrated=parcels.migrate(w)
        users=await federation.wallets(db,w)
        before = w["tick"]
        advance(w, min(now, before+288))
        if w["tick"] < now:
            federation.flush(w,users)
            row.payload = json.dumps(w, ensure_ascii=False)
            return None
        result = dict(plots=parcels.directory(w))
        if user is not None:
            uid = str(user)
            fresh = uid not in w["accounts"]
            if fresh:
                await db.refresh(pupil,with_for_update=True)
                w["accounts"][uid] = dict(account(),cash=500+pupil.coins,wallet41=True)
                users[uid]=pupil
                note(w, uid, "Открыт промышленный счёт · +500 ₭")
            migration = "code" not in w["accounts"][uid]
            civic.register(w,uid)
            if command.op=="campus":
                result=await campus.play(db,pupil,w,command)
                federation.flush(w,users)
                row.payload=json.dumps(w,ensure_ascii=False)
                return result
            if command.op=="pulse":
                p=w["accounts"][uid]
                federation.flush(w,users)
                clock=p.setdefault("play40",{})
                ts=int(time.time())
                elapsed=min(65,max(0,ts-clock.get("at",ts)))
                key=("study","city","games")[command.role]
                clock[key]=clock.get(key,0)+elapsed
                clock["at"]=ts
                row.payload=json.dumps(w,ensure_ascii=False)
                return {"ok":True}
            profile=await academy.sync(db,pupil,w["accounts"][uid])
            p=w["accounts"][uid]
            passport=await pathways.sync(db,pupil,w,p,profile)
            filled = apply(w, uid, command)
            result = snapshot(w, uid)
            if command.op in ("manifest", "freight", "report", "robot","shares","frontier","armada","career","relay"):
                profile["research"]=academy.research(w,w["companies"].get(result["me"].get("firm")))
                firm=w["companies"].get(p.get("firm"))
                passport.update(projects=federation.options(w,firm),missing=pathways.crew(w,firm),relay=bool(firm and firm.get("relay")))
                result["passport"]=passport
                result["academy"]=profile
                result["armada"] = armada.view(w,result["me"])
                result["freight"] = freight.view(w, uid)
                result["listings"] = shares.view(w,result["me"])
                result["frontier"] = frontier.view(w,result["me"])
            result["filled"] = filled
            if command.op == "report":
                p = w["accounts"][uid]
                last = p["seen"]
                if last:
                    result["report"] = dict(cycles=w["tick"]-last["tick"],
                        made=[x-y for x,y in zip(p["made"],last["made"])],
                        sales=p["sales"]-last["sales"], spent=p["spent"]-last["spent"])
                p["seen"] = dict(tick=w["tick"], made=p["made"][:], sales=p["sales"], spent=p["spent"])
            if fresh or migration or command.op != "view":
                before = -1
        federation.flush(w,users)
        if user is not None and "passport" in result:
            result["passport"]["coins"]=result["me"]["cash"]
        if migrated or before != w["tick"] or users:
            row.payload = json.dumps(w, ensure_ascii=False)
        return result


async def run(user=None, command=None):
    while True:
        try:
            result = await transact(user, command)
        except IntegrityError:
            # Concurrent initial creation: retry once against the committed row.
            result = await transact(user, command)
        if result is not None:
            if command and command.op in ("pulse","campus"):
                return result
            from webapp.city import publish_plots, players
            if user in players and "freight" in result:
                job = result["freight"]["job"]
                players[user]["cargo"] = job["until"] * PERIOD if job else 0
            publish_plots(result["civic"]["plots"] if user is not None else result["plots"])
            return result if user is not None else True
        await asyncio.sleep(.05)


@router.post("/economy")
async def terminal(command: Command, user: int = Depends(current_user_id)):
    if command.op=="civic" and command.verb=="service":
        from webapp.city import players
        check(players.get(user,{}).get("room")==f"site:{command.lot}:{command.target}:{command.item}","Войди в нужное здание")
    return await run(user, command)


async def clock():
    while True:
        try:
            await run()
        except Exception:
            logging.exception("Неоново: цикл экономики")
            await asyncio.sleep(15)
            continue
        await asyncio.sleep(PERIOD - time.time() % PERIOD + .1)


@asynccontextmanager
async def lifespan(app):
    task = asyncio.create_task(clock())
    try:
        yield
    finally:
        task.cancel()
        with suppress(asyncio.CancelledError):
            await task
