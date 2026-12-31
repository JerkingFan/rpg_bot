"""University sessions live in the locked world, outside public account snapshots."""
import math
import random
import secrets
from datetime import datetime, timedelta, timezone
from fastapi import HTTPException
from sqlalchemy import select, func
from database.models import CityPath, DailyAssignment, Task, Topic, User
from services.answer_checker import check_answer
from utils.time import local_today, LOCAL_TZ

LABS = [
    ("Гелиос", "Ещё 1 единица при производстве энергии"),
    ("Вектор", "Доплата 2 пепла за доставку"),
    ("Спектр", "Ещё 1 единица при выпуске кварца"),
]


def require(ok, msg):
    if not ok:
        raise HTTPException(409,msg)


def puzzle(level, room):
    r=random.SystemRandom()
    n=r.randint(3,10+level*4)
    m=r.randint(2,6)
    if room==0:
        return f"У шлюза {n} ящиков по {m} кристаллов. Сколько всего?",n*m,"Умножь число ящиков на содержимое одного."
    if room==1:
        return f"В баке {n*m} л. Потратили 1/{m} запаса. Сколько литров осталось?",n*(m-1),"Раздели исходный запас на знаменатель и вычти расход."
    if room==2:
        return f"Сеть потребляет {n*m} кВт. Потребление выросло на {m} кВт. Сколько кВт теперь?",n*m+m,"Сложи исходную мощность с приростом."
    if room==3:
        return f"Каждые {m} минут из цеха выходит {n} деталей. Сколько выйдет за {m*4} минут?",4*n,"Найди число производственных циклов."
    return f"Есть {n*m+1} капсул. Платформа вмещает {m}. Сколько минимум рейсов нужно?",n+1,"Неполная загрузка тоже требует рейса."


async def league(db,tick):
    season=await db.scalar(select(CityPath).where(CityPath.kind=="season",CityPath.until>tick)
                           .order_by(CityPath.id.desc()).limit(1))
    date=local_today()
    start=season.started.replace(tzinfo=timezone.utc).astimezone(LOCAL_TZ).date() if season else date-timedelta(days=date.weekday())
    groups=dict((await db.execute(select(CityPath.student,CityPath.label).join(User,User.id==CityPath.student)
        .where(CityPath.kind=="group",CityPath.label!="",User.role=="student"))).all())
    q=select(DailyAssignment.user_id,DailyAssignment.is_correct,Task.difficulty,func.count()).join(
        Task,Task.id==DailyAssignment.task_id).where(DailyAssignment.assigned_date.between(start,date),
        DailyAssignment.forgiven.is_(False)).group_by(DailyAssignment.user_id,DailyAssignment.is_correct,Task.difficulty)
    pupils={}
    for uid,ok,diff,num in await db.execute(q):
        if uid not in groups:
            continue
        a=pupils.setdefault(uid,[0,0])
        weight={"easy":1,"medium":1.25,"hard":1.5}.get(diff,1)
        a[1]+=weight*num
        if ok:
            a[0]+=weight*num
    totals={}
    for uid,(won,total) in pupils.items():
        totals.setdefault(groups[uid],[]).append(won/total)
    scores=sorted([[k,round(100*sum(v)/len(v),1),len(v)] for k,v in totals.items()],key=lambda row:(-row[1],row[0]))
    return dict(name=season.title if season else "Кубок недели",start=start.isoformat(),
                end=season.until if season else None,ranking=scores)


async def overview(db,user,w,state):
    topic=await db.get(Topic,user.current_topic_id) if user.current_topic_id else None
    data=(await db.execute(select(DailyAssignment,Task,Topic.title).join(Task,Task.id==DailyAssignment.task_id)
        .join(Topic,Topic.id==Task.topic_id).where(DailyAssignment.user_id==user.id,
        DailyAssignment.is_correct.is_(False),DailyAssignment.is_completed.is_(True),
        DailyAssignment.forgiven.is_(False)).order_by(DailyAssignment.id.desc()).limit(30))).all()
    mistakes={}
    for a,t,title in data:
        if t.target_user_id not in (None,user.id):
            continue
        row=mistakes.setdefault(t.topic_id,dict(title=title,count=0,task=t.text,
            hint=t.hint or "Выпиши данные, выбери формулу и проверь единицы измерения.",id=t.id))
        row["count"]+=1
    labs=w.setdefault("science",{})
    return dict(topic=topic.title if topic else None,level=user.current_difficulty,
                mistakes=sorted(mistakes.values(),key=lambda x:-x["count"])[:4],
                awards=state.get("awards",[]),points=state.get("points",0),
                league=await league(db,w["tick"]),
                labs=[dict(name=name,desc=desc,count=labs.get(str(i),{}).get("n",0),
                    people=len(labs.get(str(i),{}).get("people",[])),need=8+i*4)
                    for i,(name,desc) in enumerate(LABS)])


async def play(db,user,w,c):
    uid=str(user.id)
    state=w.setdefault("campus",{}).setdefault(uid,{})
    result={}
    if c.verb=="donate":
        require(c.target<len(LABS),"Нет проекта")
        lab=w.setdefault("science",{}).setdefault(str(c.target),dict(n=0,people=[]))
        require(state.get("points",0)>0 and lab["n"]<8+c.target*4,"Нет очков или исследование завершено")
        lab["n"]+=1
        state["points"]-=1
        if uid not in lab["people"]:
            lab["people"].append(uid)
        result["feedback"]="Вклад принят"
    elif c.verb in ("exam","vault","retry","lesson"):
        if c.verb=="vault":
            ids=list(range(5))
        else:
            q=select(Task.id).where((Task.target_user_id.is_(None))|(Task.target_user_id==user.id),
                func.length(func.trim(Task.answer))>0,func.length(func.trim(Task.text))>0)
            if c.verb=="retry":
                q=q.where(Task.id==c.target,Task.id.in_(select(DailyAssignment.task_id).where(
                    DailyAssignment.user_id==user.id,DailyAssignment.is_completed.is_(True),
                    DailyAssignment.forgiven.is_(False),DailyAssignment.is_correct.is_(False))))
            else:
                q=q.where(Task.topic_id==user.current_topic_id)
            ids=list(await db.scalars(q.order_by((Task.difficulty==user.current_difficulty).desc(),func.random())
                                      .limit(5 if c.verb=="exam" else 1)))
            require(ids,"Нет доступных задач с автопроверкой. Попроси преподавателя назначить тему.")
        state["run"]=dict(mode=c.verb,ids=ids,index=0,score=0,topic=user.current_topic_id,tries=0)
    run=state.get("run")
    if run and run["topic"]!=user.current_topic_id:
        state.pop("run")
        run=None
    if run and run["mode"]!="vault":
        current=await db.get(Task,run["ids"][run["index"]])
        if (not current or current.target_user_id not in (None,user.id) or
            current.text!=run.get("text",current.text) or current.answer!=run.get("key",current.answer)
            or (run["mode"]!="retry" and current.topic_id!=user.current_topic_id)):
            state.pop("run")
            run=None
    if c.verb=="answer":
        require(run and run.get("token")==c.title and c.response.strip(),"Обнови задание")
        vault=run["mode"]=="vault"
        correct=check_answer(c.response.strip(),run["key"])[0]
        run["tries"]+=1
        result.update(correct=correct,feedback="Верно!" if correct else "Попробуй ещё. "+run["hint"])
        if correct or run["mode"]=="exam":
            if correct:
                run["score"]+=1
            else:
                result["feedback"]="Ошибка. "+run["hint"]
            run["index"]+=1
            run["tries"]=0
            run.pop("token")
            if run["index"]==len(run["ids"]):
                passed=run["score"]>=math.ceil(.8*len(run["ids"]))
                result["summary"]=dict(score=run["score"],total=len(run["ids"]),passed=passed)
                if passed and run["mode"] in ("vault","exam"):
                    day=local_today().isoformat()
                    award="Хранитель глубин" if vault else "Экзамен · "+(await db.get(Topic,run["topic"])).title
                    if award not in state.setdefault("awards",[]):
                        state["awards"].append(award)
                    if state.get(run["mode"])!=day:
                        state[run["mode"]]=day
                        state["points"]=state.get("points",0)+1
                        result["feedback"]+=" +1 очко исследований"
                state.pop("run")
                run=None
    if run:
        if "token" not in run:
            k=run["ids"][run["index"]]
            if run["mode"]=="vault":
                text,value,hint=puzzle({"easy":0,"medium":1,"hard":2}.get(user.current_difficulty,1),k)
                expected=str(value)
            else:
                task=await db.get(Task,k)
                require(task and task.target_user_id in (None,user.id) and task.answer and
                        (run["mode"]=="retry" or task.topic_id==user.current_topic_id),"Начни заново")
                text,expected,hint=task.text,task.answer,task.hint or "Проверь знак, порядок действий и формат ответа."
            run.update(text=text,key=expected,hint=hint,token=secrets.token_urlsafe(12))
        result["run"]={k:run[k] for k in ("mode","index","score","text","token","tries")}
        result["run"]["total"]=len(run["ids"])
        if run["mode"]!="exam":
            result["run"]["hint"]=run["hint"]
    result.update(await overview(db,user,w,state))
    return result


def bonuses(w,p):
    p["campus_tech"]=[i for i in range(len(LABS)) if w.get("science",{}).get(str(i),{}).get("n",0)>=8+i*4]
