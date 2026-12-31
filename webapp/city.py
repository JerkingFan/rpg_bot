"""One in-memory city per REBORN process. No polling bot or additional port."""
import math
import secrets
import time
from collections import deque
from itertools import count

from fastapi import APIRouter, Depends, HTTPException, Request

from database.base import async_session
from webapp.deps import current_user_id, require_user, is_teacher

router = APIRouter(prefix="/api/city")
players = {}
history = deque(maxlen=30)
serial = count(1)
battle = None
last_tick = 0.0
last_party = 0.0
muted = set()
chat_off = False
plots = []
plot_version = 0


def site_key(lot):
    return f"site:{lot['id']}:{lot['owner']}:{lot['kind']}"


def workplace(lot):
    from webapp.civic import FURNITURE
    from webapp.parcels import MACHINES
    return dict(**lot,catalog=FURNITURE+MACHINES)


def publish_plots(updated):
    global plots, plot_version
    if updated == plots:
        return
    plots = updated
    plot_version += 1
    for p in players.values():
        room=p.get("room") or ""
        if not room.startswith("site:"):
            continue
        index=int(room.split(":")[1])
        if index>=len(plots) or site_key(plots[index])!=room or plots[index].get("building"):
            leave_space(p)
            notice(p,"Здание больше недоступно")
        else:
            p["layout"]=workplace(plots[index])


def notice(p, s):
    p["queue"].append(dict(type="notice", text=s))


def leave_space(p):
    room = p.get("room")
    if not room:
        return
    p.update(room=None,place="city",x=p["street"][0],z=p["street"][1],y=0)
    p.pop("layout",None)
    if room == "flat:"+str(p["id"]):
        for guest in players.values():
            guest.get("invites",{}).pop(p["id"],None)
            if guest.get("room")==room:
                leave_space(guest)
                notice(guest,"Хозяин завершил визит")


def enter_space(p, room, layout=None):
    p.update(room=room,place=room,street=(p["x"],p["z"]),x=10,y=0,z=12)
    if layout:
        p["layout"]=layout
    p["queue"].append(dict(type="inside",room=room,layout=layout))


def space_action(p, m, now):
    if p["team"]:
        return
    op=m["type"]
    room=p.get("room")
    if op=="outside":
        leave_space(p)
        return
    target=m.get("target")
    if type(target) is not int:
        return
    if op=="site" and not room and p["place"]=="city" and 0<=target<len(plots):
        lot=plots[target]
        x,z=lot["x"],lot["z"]
        if lot["kind"]<0 or lot["building"]:
            return notice(p,"Здесь пока нет готового здания")
        if math.hypot(p["x"]-x,p["z"]-z)>5:
            return notice(p,"Подойди к входу")
        return enter_space(p,site_key(lot),workplace(lot))
    other=next((v for v in players.values() if v["id"]==target),None)
    if not other or other is p:
        return notice(p,"Игрок недоступен")
    if op=="visit" and not room and p["place"]=="city":
        until=p.get("invites",{}).pop(target,0)
        if until<=now or other.get("room")!="flat:"+str(target):
            return notice(p,"Приглашение истекло")
        return enter_space(p,other["room"],other["layout"])
    if op=="decline":
        p.get("invites",{}).pop(target,None)
    if room!="flat:"+str(p["id"]):
        return
    if op=="expel" and other.get("room")==room:
        leave_space(other)
        notice(other,"Визит завершён")
    if op=="invite" and other["place"]=="city" and not other["team"]:
        invitations=other.setdefault("invites",{})
        if invitations.get(p["id"],0)>now:
            return notice(p,"Приглашение уже отправлено")
        if p.get("invite_after",0)>now:
            return notice(p,"Подожди пару секунд")
        p["invite_after"]=now+2
        invitations[p["id"]]=now+120
        notice(p,"Приглашение отправлено на 2 минуты")
ANSWERS = [134, 28, 52*math.sqrt(3), 1368, 90, 4489*math.pi, 57, None, 9*math.sqrt(2), 208*math.pi]


def clipped(value, low, high):
    if type(value) not in (int, float) or not low <= value <= high:
        return low
    return value


def text(value, limit):
    return " ".join(str(value).split())[:limit]


def color(value):
    return value if isinstance(value, str) and len(value) == 7 and value[0] == "#" and all(
        c in "0123456789abcdefABCDEF" for c in value[1:]
    ) else "#2566aa"


def settings(cfg):
    caps = dict(kind=3, crown=4, arms=3, mantle=3, gaze=3, style=3,
                zone=3, sky=3, tile=3, edge=3, weather=3)
    result = {k: int(clipped(cfg.get(k), 0, cap)) for k, cap in caps.items()}
    for key in ("laser", "armor", "alloy", "neon", "trim"):
        if key in cfg:
            result[key] = color(cfg[key])
    for key, lo, hi in (("speed", 65, 145), ("power", 50, 200), ("size", 85, 124),
                        ("fog", 0, 100), ("sun", 60, 165)):
        result[key] = int(clipped(cfg.get(key, 100), lo, hi))
    return result


def broadcast(event):
    for player in players.values():
        player["queue"].append(event)


def team():
    return [p for p in players.values() if p["team"]]


def alive():
    return [p for p in team() if p["life"]]


def check():
    global battle
    b = battle
    if not b:
        return
    if not team():
        battle = None
    elif not alive() or b["hp"] <= 0:
        for p in team():
            p["queue"].append(dict(type="finish", win=b["hp"] <= 0,
                                   points=p["score"], good=p["good"]))
            p.update(team=False, place="arena")
        battle = None
    elif b["pause"] and all(p["done"] for p in alive()):
        b.update(pause=False, questionAt=b["time"] + 7)


def enter(p, cfg):
    global battle
    if p["team"]:
        return
    n = len(team())
    if n >= 12:
        p["queue"].append(dict(type="notice", text="Отряд заполнен"))
        return
    if battle is None:
        battle = dict(id=next(serial), cfg=settings(cfg), time=0, count=0, round=0,
                      pause=False, questionAt=5, ready=1.75, turn=0, atk=None,
                      boss=dict(x=0, y=0, z=-6, a=0), hazards=[], hp=0, max=0)
    b = battle
    if n >= b["count"]:
        amount = round(67*b["cfg"]["power"]*(.55 if n else 1))
        b["hp"] += amount
        b["max"] += amount
        b["count"] += 1
    p.pop("receipt",None)
    p.pop("team_card",None)
    p.update(team=True, life=100, immune=b["time"]+1, done=not b["pause"],
             buff=-1, until=0, fireAt=0, good=0, bad=0, score=0, place="boss",
             x=(n % 5-2)*2, y=0, z=12+n//5)
    p["queue"].append(dict(type="enter", id=b["id"], cfg=b["cfg"], x=p["x"], z=p["z"]))


def hit(p, amount):
    t = battle["time"]
    if p["immune"] > t or (p["buff"] == 2 and t < p["until"]):
        return
    p.update(immune=t+.85, life=max(0, p["life"]-amount))


def tick(dt):
    b = battle
    if not b or b["pause"] or not alive():
        return
    b["time"] += dt
    t, o, group = b["time"], b["boss"], alive()
    phase = 1 if b["hp"] > b["max"]*2/3 else 2 if b["hp"] > b["max"]/3 else 3
    if t >= b["questionAt"]:
        b.update(pause=True, round=b["round"]+1)
        for p in group:
            p["done"] = False
        return
    target = group[b["turn"] % len(group)]
    if not b["atk"]:
        x, z = target["x"], target["z"]
        o["a"] = math.atan2(x-o["x"], z-o["z"])
        if t < b["ready"]:
            if math.hypot(x-o["x"], z-o["z"]) > 11:
                o["x"] += 2*dt*math.sin(o["a"])
                o["z"] += 2*dt*math.cos(o["a"])
        else:
            cycle = ("0123", "02013", "21230", "31032")[b["cfg"]["style"]]
            kind = int(cycle[b["turn"] % len(cycle)])
            b["turn"] += 1
            if kind == 2:
                x, z = o["x"]+20*math.sin(o["a"]), o["z"]+20*math.cos(o["a"])
            k = max(1, math.hypot(x,z)/15) if kind >= 2 else 1
            b["atk"] = dict(type=kind, x=x/k, z=z/k, sx=o["x"], sz=o["z"],
                            id=next(serial), start=t, wait=(1.65-phase*.14)*100/b["cfg"]["speed"])
    a = b["atk"]
    if a:
        kind, u = a["type"], (t-a["start"])/a["wait"]
        if kind >= 2:
            v = max(0, min(1, u if kind == 3 else (u-1)*a["wait"]/.64))
            for axis in ("x", "z"):
                o[axis] = a["s"+axis]*(1-v)+a[axis]*v
            o["y"] = 7*math.sin(v*math.pi) if kind == 3 else 0
            if kind == 2 and u > 1:
                for p in group:
                    if math.hypot(o["x"]-p["x"], o["z"]-p["z"]) < 4.9:
                        hit(p, 22)
        if u >= 1 and (kind != 2 or (u-1)*a["wait"] >= .64):
            if kind == 0:
                for i in range(-phase, phase+1):
                    angle = o["a"]+i*.2
                    b["hazards"].append(dict(id=next(serial), x=o["x"], z=o["z"],
                        vx=math.sin(angle)*(11+2*phase), vz=math.cos(angle)*(11+2*phase), end=t+3.4))
            if kind in (1, 3):
                for p in group:
                    if math.hypot(a["x"]-p["x"], a["z"]-p["z"]) < (5 if kind == 1 else 3.7):
                        hit(p, 21)
            if kind == 3:
                b["hazards"].append(dict(id=next(serial), x=o["x"], z=o["z"], r=1, end=t+1.7))
            b.update(atk=None, ready=t+(1.72-phase*.31)*100/b["cfg"]["speed"])
    for h in b["hazards"]:
        if "r" in h:
            h["r"] += dt*7
        else:
            h["x"] += h["vx"]*dt
            h["z"] += h["vz"]*dt
        for p in group:
            if abs(math.hypot(h["x"]-p["x"],h["z"]-p["z"])-h.get("r",0)) < (.65 if "r" in h else 1.18):
                hit(p, 14)
    b["hazards"] = [h for h in b["hazards"] if h["end"] > t]
    check()


def action(p, m, now):
    global last_party
    op = m.get("type")
    b = battle
    if op in ("invite","visit","decline","outside","expel","site"):
        return space_action(p,m,now)
    if p.get("room") and op not in ("move","chat","wave"):
        return
    if op == "move":
        if p["team"] and (not p["life"] or b["pause"]):
            return
        if p.get("room") != m.get("room"):
            if p.get("room"):
                p["queue"].append(dict(type="inside",room=p["room"],layout=p.get("layout")))
            return
        r = 19 if p["team"] else 82
        craft = m.get("craft")
        p["craft"] = None
        if (m.get("place") == "flight" and not p["team"] and not p.get("room")
                and isinstance(craft, list) and len(craft) == 5
                and all(type(n) in (float, int) and -1e8 <= n <= 1e8 for n in craft)):
            p["craft"] = craft
        east = r if p["team"] or not plots else max(r,plots[-1]["x"]+9)
        p.update(x=clipped(m.get("x"),-r,east), z=clipped(m.get("z"),-r,r),
                 board=m.get("board") is True and not p["team"] and not p.get("room"), y=clipped(m.get("y"),0,4), a=clipped(m.get("a"),-1e5,1e5),
                 color=color(m.get("color")), hat=color(m.get("hat")))
        if not p["team"] and not p.get("room") and m.get("place") in ("city","arena","shop","lab","music","chance","flight","selene","ares","aurora","basalt"):
            p["place"] = m["place"]
    elif op == "chat" and now-p["chat"] >= .85:
        if p["uid"] in muted or chat_off:
            p["queue"].append(dict(type="notice", text="Чат отключён"))
            return
        p["chat"] = now
        msg = dict(type="chat", id=p["id"], name=p["name"], text=text(m.get("text",""),180))
        if msg["text"]:
            if not p.get("room"):
                history.append(msg)
            for v in players.values():
                if v.get("room")==p.get("room"):
                    v["queue"].append(msg)
    elif op == "wave" and p["waving"] < now:
        p["waving"] = now+3.6
        for other in players.values():
            if (other is not p and other["place"] == p["place"] == "city" and
                other["waving"] > now > last_party+6 and
                math.hypot(other["x"]-p["x"],other["z"]-p["z"]) < 7):
                last_party = now
                broadcast(dict(type="party", x=p["x"], z=p["z"],
                               text=other["name"]+" и "+p["name"]+" дали пять!"))
    elif op == "join" and isinstance(m.get("cfg"), dict):
        enter(p,m["cfg"])
    elif op == "leave":
        p.update(team=False,place="city")
        check()
    elif p["team"] and p["life"] and b:
        t = b["time"]
        if op == "shot" and not b["pause"] and t >= p["fireAt"]:
            if p["buff"] == 5 and p["until"] > t:
                return
            at = m.get("at")
            if not isinstance(at,list) or len(at)!=3 or not all(type(v) in (float,int) and -60<v<60 for v in at):
                return
            if math.hypot(at[0]-b["boss"]["x"],at[2]-b["boss"]["z"]) > 10:
                return
            damage = m.get("d") if m.get("d") in (26,39,104) else 26
            if p["buff"] == 0 and p["until"] > t:
                damage *= 2
            p["fireAt"] = t+.105
            p["score"] += damage
            b["hp"] = max(0,b["hp"]-damage)
            for friend in team():
                friend["queue"].append(dict(type="laser",who=p["id"],at=at,d=damage))
            check()
        if op == "answer" and b["pause"] and not p["done"] and m.get("round")==b["round"]:
            card = p.get("team_card", {})
            if "secret" in p and card.get("key") != (b["id"], b["round"]):
                return
            if card.get("empty"):
                p["done"] = True
                receipt(p,b,skip=True)
                check()
                return
            if card.get("token"):
                from webapp.lessons import grade
                if m.get("token") != card["token"]:
                    return
                if card.get("assignment"):
                    if "submitted" not in card:
                        return
                    ok=card["submitted"]
                else:
                    ok = grade(card, m.get("v"))
                if ok and not card.get("assignment"):
                    p["earned_card"] = card
            else:
                expected = ANSWERS[(b["round"]-1)%len(ANSWERS)]
                val = m.get("numeric")
                if expected is None:
                    ok = text(m.get("v",""),96).lower().replace("ё","е") in (
                        "равносторонний треугольник","правильный треугольник","равносторонний",
                        "треугольник равносторонний","треугольник правильный")
                else:
                    ok = type(val) in (float,int) and -1e8<val<1e8 and abs(val-expected)<=.005
            key = "good" if ok else "bad"
            buff = p[key]%4 + (0 if ok else 4)
            p[key] += 1
            p.update(done=True, buff=buff, until=t+[7,7,5,7,5,3,2,2][buff])
            if buff==7:
                b["hp"]=min(b["max"],b["hp"]+round(b["max"]*.15))
            if ok:
                p["score"]+=670
            receipt(p,b,ok=ok,buff=buff,until=p["until"],homework=bool(card.get("assignment")))
            check()


def receipt(p,b,**result):
    p["receipt"]=dict(type="answered",raid=b["id"],round=b["round"],**result)
    p["queue"].append(p["receipt"])


def settle_round(now):
    # Any teammate's heartbeat can resume combat after the homework commit.
    b=battle
    if not b or not b["pause"]:
        return
    for p in alive():
        card=p.get("team_card",{})
        if (not p["done"] and card.get("key")== (b["id"],b["round"])
                and card.get("assignment") and "submitted" in card):
            action(p,dict(type="answer",round=b["round"],token=card["token"]),now)


def advance(now):
    global last_tick
    settle_round(now)
    for uid, p in list(players.items()):
        if now-p["seen"] > 18:
            leave_space(p)
            del players[uid]
    check()
    remaining = min(.5, max(0, now-last_tick))
    last_tick = now
    while remaining > 0 and battle:
        tick(min(remaining, .05))
        remaining -= .05


@router.post("/lesson")
async def lesson(request: Request, user_id: int = Depends(current_user_id)):
    from webapp.lessons import draw, grade

    p = players.get(user_id)
    if not p or request.headers.get("x-player") != p["secret"]:
        raise HTTPException(409, "Открой город заново")
    data = await request.json()
    if not isinstance(data, dict):
        raise HTTPException(400)
    from webapp.academy import record
    if data.get("academy") is True:
        if "token" in data:
            card=p.get("study_card",{})
            if not card.get("token") or data["token"]!=card["token"]:
                raise HTTPException(409,"Получи новую задачу")
            if not grade(card,data.get("value")):
                return {"ok":False}
            if not await record(async_session,user_id,card):
                raise HTTPException(409,"Задание изменилось. Обнови Академию")
            return {"ok":True}
        async with async_session() as session:
            user=await require_user(session,user_id)
            card=await draw(session,user,p.setdefault("study_seen",{}),fresh=True)
        p["study_card"]=card
        return {k:v for k,v in card.items() if k in ("topic","text","token","empty")}
    if data.get("preview") is True:
        async with async_session() as session:
            user = await require_user(session, user_id)
            card = await draw(session, user, {})
        return {"topic": card["topic"], "empty": card.get("empty", False)}
    if "token" in data:
        card = p.get("solo_card") or {}
        if p["team"] or not card.get("token") or data["token"] != card["token"]:
            raise HTTPException(409, "Задание изменилось")
        if "result" not in card:
            card["result"] = grade(card, data.get("value"))
        if card["result"] and not card.get("credited"):
            card["credited"]=await record(async_session,user_id,card)
        return {"ok": card["result"]}
    team_round = p["team"]
    match = battle if team_round else None
    if team_round and (not match or not match["pause"] or p["done"]
                       or data.get("round") != match["round"] or data.get("id") != match["id"]):
        raise HTTPException(409, "Раунд завершён")
    slot = "team_card" if team_round else "solo_card"
    key = (match["id"], match["round"]) if match else str(data.get("nonce", ""))[:64]
    if p.get(slot, {}).get("key") != key:
        async with async_session() as session:
            user = await require_user(session, user_id)
            from webapp.lessons import homework
            card=await homework(session,user) if team_round else None
            if not card:
                card = await draw(session, user, p.setdefault("seen_tasks", {}))
        if players.get(user_id) is not p or p["team"] != team_round or (
            match and (battle is not match or match["round"] != key[1] or not match["pause"])
        ):
            raise HTTPException(409)
        if p.get(slot, {}).get("key") != key:
            p[slot] = dict(card, key=key)
    return {k: v for k, v in p[slot].items() if k in ("topic", "text", "token", "empty","assignment")}





@router.post("/enter")
async def city_enter(user_id: int = Depends(current_user_id)):
    async with async_session() as session:
        user = await require_user(session, user_id)
        teacher = is_teacher(user)
        level = user.level
    now = time.monotonic()
    advance(now)
    if user_id not in players and len(players) >= 36:
        raise HTTPException(503, "Город заполнен. Попробуй позже.")
    if user_id in players:
        leave_space(players[user_id])
        del players[user_id]
        check()
    i = next(serial)
    name = ("Учитель " if teacher else "Игрок ") + str(i)
    p = dict(uid=user_id, id=i, name=name, teacher=teacher, queue=deque(maxlen=100),
             x=0, y=0, z=28, a=math.pi, place="city", team=False, life=100,
             waving=0, chat=0, done=False, seen=now, secret=secrets.token_urlsafe(24))
    players[user_id] = p
    broadcast(dict(type="chat",name="Город",text=name+" в городе"))
    return dict(type="hello",id=i,name=name,secret=p["secret"],teacher=teacher,
                history=list(history),spawn=len(players)-1,level=level)


@router.post("/sync")
async def city_sync(request: Request, user_id: int = Depends(current_user_id)):
    global chat_off
    raw = await request.body()
    if len(raw) > 8192:
        raise HTTPException(413)
    try:
        payload = await request.json()
    except ValueError:
        raise HTTPException(400)
    if not isinstance(payload,list) or len(payload)>24 or not all(isinstance(m,dict) for m in payload):
        raise HTTPException(400)
    now = time.monotonic()
    advance(now)
    p = players.get(user_id)
    if not p or request.headers.get("x-player") != p["secret"]:
        raise HTTPException(409, "Сеанс завершён. Открой город заново.")
    p["seen"] = now
    for m in payload:
        op = m.get("type")
        if op == "exit":
            leave_space(p)
            del players[user_id]
            check()
            return []
        if op == "apartment" and not p["team"] and p["place"]=="city" and not p.get("room"):
            from webapp.economy import run, Command
            account=(await run(user_id,Command()))["me"]
            if players.get(user_id) is not p:
                raise HTTPException(409,"Сеанс завершён")
            from webapp.civic import FURNITURE
            enter_space(p,"flat:"+str(p["id"]),dict(furniture=account["furniture"],
                        theme=account["theme"],code=account["code"],catalog=FURNITURE))
            continue
        if op == "moderate" and p["teacher"]:
            cmd = m.get("cmd")
            other = next((v for v in players.values() if v["id"] == m.get("id")),None)
            if cmd == "clear":
                history.clear()
                broadcast({"type":"clear"})
            if cmd in ("on","off"):
                chat_off = cmd=="off"
                broadcast(dict(type="chat",name="Город",text="Чат отключён" if chat_off else "Чат включён"))
            if other and not other["teacher"]:
                if cmd == "mute":
                    muted.add(other["uid"])
                if cmd == "unmute":
                    muted.discard(other["uid"])
            continue
        action(p,m,now)
    earned = p.pop("earned_card",None)
    if earned:
        from webapp.academy import record
        await record(async_session,user_id,earned)
    roster = [dict(**{k:v.get(k) for k in ("id","name","x","y","z","a","place","team","life","done","color","hat","board")},
                   craft=v.get("craft") if v["place"]=="flight" else None,
                   cargo=v.get("cargo",0)>time.time(), wave=v["waving"]>now) for v in players.values()]
    raid = dict(kind=battle["cfg"]["kind"],n=len(team())) if battle else None
    data = list(p["queue"])
    p["queue"].clear()
    invites=[v["id"] for v in players.values() if p.get("invites",{}).get(v["id"],0)>now]
    if p.get("plots")!=plot_version:
        data.append(dict(type="plots",version=plot_version,plots=plots))
        p["plots"]=plot_version
    data.append(dict(type="world",roster=roster,raid=raid,b=battle if p["team"] else None,
                     receipt=p.get("receipt") if p["team"] else None,
                     room=p.get("room"),invites=invites))
    return data
