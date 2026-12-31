"""Teacher-defined alternatives. Only server-side mastery and REBORN data grant perks."""
import json
from sqlalchemy import select, func
from database.models import (CityPath, Topic, TopicProgress, UserCard, UserAchievement,
    BossFight, DailyAssignment, User, CityEconomy, Task)
from fastapi import HTTPException

# No syllabus assumptions: by default every branch follows the assigned topic.
TECH = [
 ("Торговля",10,"+1 ₭ за доставку"),
 ("Архитектор",25,"−1 титана при строительстве базы"),
 ("Автоматизация",30,"+1 энергии за производственный запуск энергии"),
 ("Инженер",40,"+1 титана за производственный запуск титана"),
 ("Оптимизация",45,"+1 кварца за производственный запуск кварца"),
 ("Энергетик",50,"ещё +1 энергии за выпуск"),
 ("Навигатор",55,"+1 кварца при добыче"),
 ("Финансист",60,"+2 ₭ за личную доставку"),
 ("Программист",65,"+3 ₭ за доставку роботом"),
 ("Кораблестроитель",70,"−1 титана на верфи директора"),
 ("Страхование",75,"ремонт флота директора вдвое дешевле"),
 ("Колонизация",85,"−2 энергии при основании поселения"),
 ("Мегаструктуры",100,"−1 схемы при улучшении базы"),
]
SPECIALISTS=[1,3,6,7,8]


def resolve(rows,uid,topic,scores):
    groups={r.student:r.label for r in rows if r.kind=="group"}
    group=groups.get(uid,"")
    result=[]
    for i,(name,base,desc) in enumerate(TECH):
        candidates=[r for r in rows if r.kind=="rule" and r.tech==i and
                    (r.student==uid or (not r.student and (not r.label or r.label==group)))]
        rule=max(candidates,key=lambda r:(bool(r.student),bool(r.label),r.id),default=None)
        ids=json.loads(rule.topics) if rule else []
        ids=ids or ([topic] if topic else [])
        score=max((scores.get(k,0) for k in ids),default=0)
        result.append(dict(name=name,desc=desc,ids=ids,score=score,need=rule.threshold if rule else base))
    return group,result


def crew(w,f):
    if not f:
        return []
    members=[w["accounts"].get(w["directory"].get(c),{}) for c in [f["owner"],*f["team"]]]
    return [i for i in SPECIALISTS if not any(i in m.get("tech",[]) for m in members)]


async def sync(db,user,w,p,academy):
    uid=user.id
    rows=list(await db.scalars(select(CityPath).where(CityPath.student.in_([0,uid]))))
    scores=dict((await db.execute(select(TopicProgress.topic_id,TopicProgress.mastery)
                                 .where(TopicProgress.user_id==uid))).all())
    group,paths=resolve(rows,uid,user.current_topic_id,scores)
    learned=set(p.get("tech",[]))
    learned.update(i for i,r in enumerate(paths) if r["score"]>=r["need"])
    p["tech"]=sorted(learned)
    badges=(await db.execute(select(
        select(func.count()).select_from(UserCard).where(UserCard.user_id==uid).scalar_subquery(),
        select(func.count()).select_from(UserAchievement).where(UserAchievement.user_id==uid).scalar_subquery(),
        select(func.count()).select_from(BossFight).where(BossFight.user_id==uid,BossFight.status=="won").scalar_subquery()
    ))).one()
    cards,awards,wins=badges
    from database.models import Title
    title=await db.scalar(select(Title.title).where(Title.code==user.active_title_code)) if user.active_title_code else None
    p["perks"]=dict(level=user.level,streak=user.streak,cards=cards,awards=awards,wins=wins,title=title)
    # Bind rewards to distinct approved homework, never to client requests.
    for field,count,item in [("contracts",academy["daily"],0),("blueprints",wins,3),("decor",awards,2)]:
        old=p.get(field,0)
        delta=max(0,min(count-old,500-p["goods"][item]))
        p["goods"][item]+=delta
        p[field]=old+delta
    names=dict((await db.execute(select(Topic.id,Topic.title))).all())
    for r in paths:
        r["topics"]=[names.get(k,"Тема удалена") for k in r.pop("ids")]
    events=[]
    for r in rows:
        if r.kind!="event" or (not r.student and r.label and r.label!=group):
            continue
        if w["tick"]>=r.until:
            continue
        n=await db.scalar(select(func.count(func.distinct(Task.id))).select_from(DailyAssignment)
            .join(Task,DailyAssignment.task_id==Task.id).where(DailyAssignment.user_id==uid,
            DailyAssignment.is_correct.is_(True),DailyAssignment.is_completed.is_(True),
            DailyAssignment.completed_at>=r.started,Task.topic_id.in_(json.loads(r.topics))))
        claimed=p.setdefault("events40",[])
        if n>=r.threshold and r.id not in claimed:
            p["cash"]+=50
            claimed.append(r.id)
        events.append(dict(title=r.title,done=n,need=r.threshold,until=r.until,paid=r.id in claimed))
    return dict(group=group,paths=paths,events=events,xp=user.xp,coins=user.coins)


def project(w,p,quoted):
    f=w["companies"].get(p["code"])
    if not f or f.get("relay"):
        raise HTTPException(409,"Нужна своя компания без действующего ретранслятора")
    cost=250+len(crew(w,f))*80
    if cost!=quoted:
        raise HTTPException(409,"Команда изменилась. Обнови стоимость проекта")
    if f["cash"]<cost or f["stock"][1]<5 or f["stock"][3]<2:
        raise HTTPException(409,"Проверь казну, титан и схемы на Земле")
    f["cash"]-=cost
    f["stock"][1]-=5
    f["stock"][3]-=2
    f["relay"]=True
    return "Построен ретранслятор · +8 мест во всех трюмах"


async def dashboard(db):
    users=list(await db.scalars(select(User).where(User.role=="student").order_by(User.id)))
    rows=list(await db.scalars(select(CityPath).order_by(CityPath.id)))
    world=json.loads(await db.scalar(select(CityEconomy.payload).where(CityEconomy.id==1)) or "{}")
    topics=dict((await db.execute(select(Topic.id,Topic.title))).all())
    scores={}
    for uid,k,n in await db.execute(select(TopicProgress.user_id,TopicProgress.topic_id,TopicProgress.mastery)):
        scores.setdefault(uid,{})[k]=n
    metrics={}
    for uid,k,ok,n,sec in await db.execute(select(DailyAssignment.user_id,Task.topic_id,
            DailyAssignment.is_correct,func.count(),func.sum(DailyAssignment.time_spent_seconds))
            .join(Task,Task.id==DailyAssignment.task_id).where(DailyAssignment.is_completed.is_(True))
            .group_by(DailyAssignment.user_id,Task.topic_id,DailyAssignment.is_correct)):
        m=metrics.setdefault(uid,dict(correct=0,seconds=0,errors={}))
        m["seconds"]+=sec or 0
        if ok is True:
            m["correct"]+=n
        elif ok is False:
            m["errors"][k]=n
    students=[]
    for u in users:
        p=world.get("accounts",{}).get(str(u.id),{})
        firm=world.get("companies",{}).get(p.get("firm"),{})
        group,paths=resolve(rows,u.id,u.current_topic_id,scores.get(u.id,{}))
        students.append(dict(id=u.id,name=u.username or str(u.id),group=group,topic=topics.get(u.current_topic_id),
            paths=paths,learned=p.get("tech",[]),metrics=metrics.get(u.id,{}),cash=u.coins+(0 if p.get("wallet41") else p.get("cash",0)),
            company=firm.get("name"),play=p.get("play40",{}),income=p.get("pilot_pay",0)))
    return dict(students=students,topics=topics,tech=TECH,rules=[dict(id=r.id,kind=r.kind,student=r.student,
        group=r.label,tech=r.tech,threshold=r.threshold,topics=json.loads(r.topics),title=r.title,until=r.until)
        for r in rows if r.kind!="group"])
