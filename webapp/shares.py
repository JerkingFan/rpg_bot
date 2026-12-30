"""Classroom equity market. All monetary values are integer game credits."""
from fastapi import HTTPException
from webapp.civic import ledger


def require(ok, text):
    if not ok:
        raise HTTPException(409, text)


def book(w):
    return w.setdefault("equities", {})


def portfolio(p, code):
    return p.setdefault("shares", {}).setdefault(code, dict(qty=0,cost=0,income=0,realized=0))


def release(w, listing, order):
    if order["side"] == "bid":
        w["accounts"][w["directory"][order["owner"]]]["cash"] += order["qty"]*order["price"]
    listing["orders"].remove(order)


def distribute(w, code, amount, note):
    f = w["companies"][code]
    listing = book(w)[code]
    require(not f["loan"],"Сначала погаси кредит")
    require(0 < amount <= f["cash"],"Недостаточно денег в казне")
    # Shares on sale still belong to their holder. Unissued shares earn nothing.
    issued = 100-listing["left"]
    payouts = []
    for holder in listing["holders"]:
        uid = w["directory"][holder]
        pos = portfolio(w["accounts"][uid],code)
        q,r = divmod(amount*pos["qty"],issued)
        payouts.append((r,holder,uid,q,pos))
    extra = amount-sum(row[3] for row in payouts)
    f["cash"] -= amount
    for i,(_,holder,uid,q,pos) in enumerate(sorted(payouts,reverse=True)):
        value = q + int(i < extra)
        if value:
            w["accounts"][uid]["cash"] += value
            pos["income"] += value
            note(w,uid,f'{f["name"]} · дивиденды +{value} ₭')
    listing["paid"] += amount
    listing["lastPay"] = [w["tick"],amount,issued]
    ledger(f,w["tick"],f"Акционерам · −{amount} ₭")


def tick(w,note):
    for code,listing in w.get("equities",{}).items():
        for o in listing["orders"][:]:
            if o["expiry"] <= w["tick"]:
                release(w,listing,o)
                note(w,w["directory"][o["owner"]],"Заявка на акции истекла · резерв снят")
        if w["tick"] >= listing["next"]:
            f=w["companies"][code]
            total=min(f["cash"],listing["revenue"]*listing["rate"]//100)
            listing.update(next=w["tick"]+12,revenue=0)
            if total and not f["loan"]:
                distribute(w,code,total,note)


def transact(w,uid,c,note):
    p=w["accounts"][uid]
    owner=p["code"]
    code=str(c.target)
    f=w.get("companies",{}).get(code)
    require(f,"Компания не найдена")
    t=w["tick"]
    listings=book(w)
    if c.verb in ("ipo","policy","pay"):
        require(code==owner and f["owner"]==owner,"Только основатель")
    if c.verb=="ipo":
        require(code not in listings and c.qty<=49 and not f["loan"],"До 49 акций. Сначала погаси кредит")
        require(any(s["next"] for s in f["sites"].values()),"Сначала открой предприятие")
        listings[code]=dict(left=c.qty,initial=c.qty,price=c.price,last=c.price,orders=[],holders=[owner],
                            trades=[],rate=0,revenue=0,paid=0,next=t+12,volume=0)
        portfolio(p,code)["qty"]=100-c.qty
        ledger(f,t,f"Размещение · {c.qty} акций по {c.price} ₭")
        return "Компания вышла на биржу"
    l=listings.get(code)
    require(l,"Торги ещё не открыты")
    if c.verb=="policy":
        require(c.reserve in (0,10,25,50),"Выбери ставку")
        if l["rate"]!=c.reserve:
            l.update(rate=c.reserve,next=t+12,revenue=0)
            ledger(f,t,f"Дивиденды · {c.reserve}% выручки")
        return "Политика выплат сохранена"
    if c.verb=="pay":
        distribute(w,code,c.amount,note)
        return "Дивиденды распределены"
    orders=l["orders"]
    if c.verb=="cancel":
        o=next((x for x in orders if x["id"]==c.order and x["owner"]==owner),None)
        require(o,"Заявка исполнена или снята")
        release(w,l,o)
        return "Заявка снята"
    require(c.verb in ("bid","ask") and c.qty<=100,"Проверь тип заявки и количество")
    bid=c.verb=="bid"
    own=[o for o in orders if o["owner"]==owner]
    require(len(own)<12,"Лимит 12 заявок на компанию")
    require(not any(o["side"]!=c.verb and (o["price"]<=c.price if bid else o["price"]>=c.price)
                    for o in own),"Сними встречную заявку")
    pos=portfolio(p,code)
    if bid:
        require(p["cash"]>=c.price*c.qty,"Недостаточно свободных средств")
        require(owner!=code or not l["left"] or c.price<l["price"],"Основатель не выкупает первичный выпуск")
        p["cash"]-=c.price*c.qty
    else:
        locked=sum(o["qty"] for o in own if o["side"]=="ask")
        require(pos["qty"]-locked-c.qty >= (51 if owner==code else 0),"Не хватает свободных акций. У основателя остаётся 51")
    matches=[o for o in orders if o["side"]!=c.verb and o["owner"]!=owner and
             (o["price"]<=c.price if bid else o["price"]>=c.price)]
    if bid and l["left"] and l["price"]<=c.price:
        matches.append(dict(id=0,owner=None,price=l["price"],qty=l["left"]))
    remaining=c.qty
    for o in sorted(matches,key=lambda a:(a["price"] if bid else -a["price"],a["id"])):
        n=min(remaining,o["qty"])
        price=o["price"]
        buyer,seller=(owner,o["owner"]) if bid else (o["owner"],owner)
        buyer_uid=w["directory"][buyer]
        bp=w["accounts"][buyer_uid]
        bp["cash"]+=(c.price-price)*n if bid else 0
        holding=portfolio(bp,code)
        holding["qty"]+=n
        holding["cost"]+=price*n
        if buyer not in l["holders"]:
            l["holders"].append(buyer)
        note(w,buyer_uid,f'{f["name"]} · куплено {n} × {price} ₭')
        if seller is None:
            l["left"]-=n
            f["cash"]+=n*price
            ledger(f,t,f"Размещение · +{n*price} ₭")
        else:
            seller_uid=w["directory"][seller]
            sp=w["accounts"][seller_uid]
            sp["cash"]+=n*price
            holding=portfolio(sp,code)
            cost=holding["cost"]*n//holding["qty"]
            holding["cost"]-=cost
            holding["qty"]-=n
            holding["realized"]+=n*price-cost
            if not holding["qty"]:
                l["holders"].remove(seller)
            note(w,seller_uid,f'{f["name"]} · продано {n} × {price} ₭')
        l["last"]=price
        l["volume"]+=n
        l["trades"].insert(0,[t,price,n,seller is None])
        del l["trades"][64:]
        remaining-=n
        o["qty"]-=n
        if not o["qty"] and o["id"]:
            orders.remove(o)
        if not remaining:
            break
    if remaining:
        w["serial"]+=1
        orders.append(dict(id=w["serial"],owner=owner,side=c.verb,qty=remaining,price=c.price,expiry=t+288))
    return f"Исполнено {c.qty-remaining} · в заявке {remaining}"


def view(w,p):
    result=[]
    for code,l in book(w).items():
        f=w["companies"][code]
        result.append(dict(code=code,name=f["name"],cash=f["cash"],debt=(f["loan"] or {}).get("due",0),
                           sites=sum(bool(b["next"]) for b in f["sites"].values()),
                           holders=len(l["holders"]),orders=[dict(id=o["id"],price=o["price"],qty=o["qty"],
                           side=o["side"],expiry=o["expiry"],mine=o["owner"]==p["code"]) for o in l["orders"]],
                           **{k:v for k,v in l.items() if k not in ("orders","holders")}))
    return result
