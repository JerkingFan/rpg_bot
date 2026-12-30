"""Bounded Python AST interpreter. Programs produce intents, never access world objects."""
import ast
import operator
from functools import lru_cache

from fastapi import HTTPException
from webapp import freight

OPS = {ast.Add:operator.add, ast.Sub:operator.sub, ast.Mult:operator.mul,
       ast.FloorDiv:operator.floordiv, ast.Mod:operator.mod,
       ast.Eq:operator.eq, ast.NotEq:operator.ne, ast.Lt:operator.lt,
       ast.LtE:operator.le, ast.Gt:operator.gt, ast.GtE:operator.ge}
CALLS = {"stock":1,"price":1,"produce":1,"deliver":1,"print":1,"demand":1,"range":1}
ALLOWED = (ast.Module,ast.Expr,ast.If,ast.For,ast.Assign,ast.Name,ast.Load,ast.Store,
           ast.Constant,ast.BinOp,ast.UnaryOp,ast.USub,ast.Not,ast.BoolOp,ast.And,ast.Or,
           ast.Compare,ast.Call,ast.Pass,*OPS)


def error(node, message):
    raise ValueError(f"Строка {getattr(node,'lineno',1)} · {message}")


@lru_cache(maxsize=128)
def parse(code):
    if not code.strip() or len(code)>1800:
        raise ValueError("Нужно от 1 до 1800 символов")
    try:
        tree=ast.parse(code)
    except SyntaxError as exc:
        raise ValueError(f"Строка {exc.lineno} · проверь синтаксис и отступы") from None
    for i,n in enumerate(ast.walk(tree)):
        if i>240 or type(n) not in ALLOWED:
            error(n,"Слишком длинная программа или недоступная конструкция")
        if isinstance(n,ast.Constant) and (type(n.value) not in (int,bool) or abs(n.value)>10**9):
            error(n,"Используй целые числа до миллиарда")
        if isinstance(n,ast.Call) and (not isinstance(n.func,ast.Name) or
                n.func.id not in CALLS or n.keywords or len(n.args)!=1):
            error(n,"Разрешены только команды из справочника с одним аргументом")
        if isinstance(n,ast.Assign) and (len(n.targets)!=1 or not isinstance(n.targets[0],ast.Name)):
            error(n,"Присвой значение одной переменной")
        if isinstance(n,ast.For) and (not isinstance(n.target,ast.Name) or
                not isinstance(n.iter,ast.Call) or not isinstance(n.iter.func,ast.Name)
                or n.iter.func.id!="range" or n.orelse):
            error(n,"Используй for i in range(5):")
    return tree.body


def execute(code,p,w,offers,busy):
    env=dict(cash=p["cash"], tick=w["tick"], busy=busy)
    plan, routes, output = [], [], []
    budget=600

    def step(n):
        nonlocal budget
        budget-=1
        if budget<0:
            error(n,"Лимит 600 операций за цикл")

    def value(n):
        step(n)
        if isinstance(n,ast.Constant):
            return n.value
        if isinstance(n,ast.Name):
            if n.id not in env:
                error(n,"Переменная не определена: "+n.id)
            return env[n.id]
        if isinstance(n,ast.UnaryOp):
            x=value(n.operand)
            return -x if isinstance(n.op,ast.USub) else not x
        if isinstance(n,ast.BoolOp):
            for part in n.values:
                x=value(part)
                if bool(x)==isinstance(n.op,ast.Or):
                    return x
            return x
        if isinstance(n,ast.BinOp):
            try:
                x=OPS[type(n.op)](value(n.left),value(n.right))
            except ZeroDivisionError:
                error(n,"Деление на ноль")
            if abs(x)>10**9:
                error(n,"Слишком большое число")
            return x
        if isinstance(n,ast.Compare):
            a=value(n.left)
            for op,other in zip(n.ops,n.comparators):
                b=value(other)
                if not OPS[type(op)](a,b):
                    return False
                a=b
            return True
        if isinstance(n,ast.Call):
            fn=n.func.id
            i=value(n.args[0])
            if fn=="print":
                output.append(str(i))
                return 0
            if fn=="range":
                error(n,"range доступен только в цикле")
            if fn=="deliver" and i==-1:
                routes.append(i)
                return len(offers)
            if not 0<=i<(7 if fn in ("demand","deliver") else 5):
                error(n,"Проверь номер товара")
            if fn=="stock":
                return p["goods"][i]
            if fn=="price":
                return w["prices"][i]
            if fn=="produce":
                if len(plan)>=12:
                    error(n,"До 12 команд produce за цикл")
                plan.append(int(i))
                return len(plan)
            if fn=="deliver":
                routes.append(int(i))
            return sum(o["item"]==i for o in offers)
        error(n,"Нужно число или условие")

    def block(body):
        for n in body:
            step(n)
            if isinstance(n,ast.If):
                block(n.body if value(n.test) else n.orelse)
            elif isinstance(n,ast.For):
                limit=value(n.iter.args[0])
                if limit>24:
                    error(n,"Не более 24 повторений")
                for i in range(limit):
                    env[n.target.id]=i
                    block(n.body)
            elif isinstance(n,ast.Assign):
                env[n.targets[0].id]=value(n.value)
            elif isinstance(n,ast.Expr):
                value(n.value)
            elif not isinstance(n,ast.Pass):
                error(n,"Неизвестная инструкция")
    block(parse(code))
    offer=None
    if not busy:
        for i in routes:
            offer=max((o for o in offers if i<0 or o["item"]==i),key=lambda o:o["fee"],default=None)
            if offer:
                break
    return dict(plan=plan,offer=offer,output=output[:10])


def command(w,uid,c):
    p=w["accounts"][uid]
    if c.verb=="stop":
        if p.get("robot"):
            p["robot"]["on"]=False
        return
    freight.need(c.verb in ("test","start"),"Нет такой программы")
    try:
        result=execute(c.program,p,w,freight.offers(w),"bot:"+uid in freight.network(w)["jobs"])
    except (ValueError,RecursionError) as exc:
        raise HTTPException(422,str(exc)) from None
    if c.verb=="start":
        p["robot"]=dict(code=c.program,on=True,log=p.get("robot",{}).get("log",[]))
    return result


def tick(w,note,produce):
    t=w["tick"]
    n=freight.network(w)
    active=[uid for uid,p in w["accounts"].items() if p.get("robot",{}).get("on")]
    if not active:
        return
    # Rotate first pick. Each reservation invalidates the available freight quotes.
    start=t%len(active)
    offers=None
    for uid in active[start:]+active[:start]:
        p=w["accounts"][uid]
        bot=p["robot"]
        key="bot:"+uid
        if offers is None:
            offers=freight.offers(w)
        try:
            result=execute(bot["code"],p,w,offers,key in n["jobs"])
        except (ValueError,RecursionError) as exc:
            bot["on"]=False
            note(w,uid,"Робот остановлен · "+str(exc))
            bot["log"].insert(0,[t,str(exc)])
            del bot["log"][10:]
            produce(p,t)
            continue
        plan=result["plan"]
        if plan:
            old=p["plan"],p["cursor"]
            p["plan"],p["cursor"]=plan,bot.get("cursor",0)%len(plan)
            produce(p,t)
            bot["cursor"]=p["cursor"]
            p["plan"],p["cursor"]=old
        else:
            produce(p,t)
        msg=[p["status"],*result["output"]]
        offer=result["offer"]
        if offer:
            stops=freight.nodes(w)
            src,dst=stops[offer["src"]],stops[offer["dst"]]
            duration=3 if src["zone"]!=dst["zone"] else 1
            freight.reserve(n,key,offer,src,dst,t)
            n["jobs"][key].update(robot=uid,start=t,arrive=t+duration)
            offers=None
            msg.append("В пути · "+freight.GOODS[offer["item"]])
        bot["log"].insert(0,[t," · ".join(msg)])
        del bot["log"][10:]
