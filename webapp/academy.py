"""One permanent qualification credit per pupil and task, shared by bot and city."""
from sqlalchemy import select, func
from sqlalchemy.exc import IntegrityError
from database.models import User, Topic, Task, DailyAssignment, CityCredit

CAREERS = [(1,"Курьер","Доплата 3 ₭ за личную доставку"),
           (2,"Геолог","Остывание бура 9 секунд вместо 15"),
           (4,"Инженер","Каждый выпуск энергии даёт ещё 1 единицу")]
PERMITS = [(3,"Лицензия на разведку","Дополнительная единица титана при ручной добыче"),
           (6,"Промышленная автоматика","Дополнительная производственная линия для личного плана"),
           (10,"Оператор дронов","Доплата 5 ₭ за каждый рейс робота")]
PROJECTS = [(5,"Расширенная верфь","До 10 кораблей во флоте вместо 8"),
            (9,"Грузовые модули","Ещё 12 мест в трюме каждого флота"),
            (15,"Модульная сборка","Строительство фрегатов и крейсеров на цикл быстрее")]


def active(p, role):
    return p.get("career")==role and p.get("credits",0)>=CAREERS[role][0]


def research(w,f):
    if not f:
        return 0
    return sum(w["accounts"].get(w["directory"].get(c),{}).get("credits",0)
               for c in [f["owner"],*f["team"]])


async def record(factory,uid,card):
    if not card.get("task_id"):
        return False
    async with factory() as db:
        u=await db.get(User,uid)
        task=await db.get(Task,card["task_id"])
        if (not u or not task or u.current_topic_id!=card["topic_id"] or
                task.topic_id!=u.current_topic_id or task.target_user_id not in (None,uid)
                or task.answer!=card["expected"] or task.text!=card["text"]):
            return False
        key=(uid,task.id)
        if await db.get(CityCredit,key):
            return True
        db.add(CityCredit(uid=uid,task_id=task.id,topic_id=task.topic_id))
        try:
            await db.commit()
        except IntegrityError:
            await db.rollback()
            if not await db.get(CityCredit,key):
                raise
        return True


async def sync(db,user,p):
    uid=user.id
    solved=dict((await db.execute(select(CityCredit.task_id,CityCredit.topic_id)
                                  .where(CityCredit.uid==uid))).all())
    daily=dict((await db.execute(select(Task.id,Task.topic_id).join(
        DailyAssignment,DailyAssignment.task_id==Task.id).where(
        DailyAssignment.user_id==uid,DailyAssignment.is_completed.is_(True),
        DailyAssignment.is_correct.is_(True)))).all())
    for k,t in daily.items():
        if k not in solved:
            # A simultaneous arena submission may insert the same credit.
            try:
                async with db.begin_nested():
                    db.add(CityCredit(uid=uid,task_id=k,topic_id=t))
            except IntegrityError:
                if not await db.get(CityCredit,(uid,k)):
                    raise
            solved[k]=t
    p["credits"]=len(solved)
    if solved:
        p.setdefault("career",0)
    topic=await db.get(Topic,user.current_topic_id) if user.current_topic_id else None
    ids=[]
    if topic:
        ids=list(await db.scalars(select(Task.id).where(Task.topic_id==topic.id,
            (Task.target_user_id.is_(None)) | (Task.target_user_id==uid),
            func.length(func.trim(Task.answer))>0,func.length(func.trim(Task.text))>0)))
    return dict(topic=topic.title if topic else None,total=len(ids),
                solved=sum(k in solved for k in ids),daily=len(daily),
                careers=CAREERS,permits=PERMITS,projects=PROJECTS)
