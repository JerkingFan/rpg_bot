"""Practice only. Daily assignments, grades and XP stay under bot control."""
import secrets

from sqlalchemy import select, func, or_
from database.models import Task, Topic, DailyAssignment
from services.answer_checker import check_answer


async def draw(session, user, seen, fresh=False):
    topic = await session.get(Topic, user.current_topic_id) if user.current_topic_id else None
    if topic is None:
        return {"topic": "Тренировка · тема не назначена"}
    assigned = select(DailyAssignment.id).where(
        DailyAssignment.user_id == user.id,
        DailyAssignment.task_id == Task.id,
        DailyAssignment.is_completed.is_(False),
    ).exists()
    pool = select(Task.id, Task.text, Task.answer).where(
        Task.topic_id == topic.id,
        or_(Task.target_user_id.is_(None), Task.target_user_id == user.id),
        func.length(func.trim(Task.answer)) > 0,
        func.length(func.trim(Task.text)) > 0,
    ).order_by(assigned.desc(), Task.target_user_id.isnot(None).desc())
    # Keep one shuffled cycle per pupil. Never send solutions or the answer key.
    if fresh:
        from database.models import CityCredit
        pool=pool.where(Task.id.not_in(select(CityCredit.task_id).where(CityCredit.uid==user.id)),
                        Task.id.not_in(select(DailyAssignment.task_id).where(
                            DailyAssignment.user_id==user.id, DailyAssignment.is_correct.is_(True),
                            DailyAssignment.is_completed.is_(True))))
    ids = seen.setdefault(topic.id, [])
    row = (await session.execute(pool.where(Task.id.not_in(ids)).order_by(func.random()).limit(1))).first()
    if row is None:
        ids.clear()
        row = (await session.execute(pool.order_by(func.random()).limit(1))).first()
    if row is None:
        return {"topic": topic.title, "empty": True}
    ids.append(row.id)
    return dict(task_id=row.id, topic_id=topic.id, topic=topic.title, text=row.text, expected=row.answer, token=secrets.token_urlsafe(16))


def grade(card, value):
    if not isinstance(value, str) or not value.strip() or len(value) > 256:
        return False
    return check_answer(value.strip(), card["expected"])[0]


async def homework(session,user):
    from utils.time import local_today
    if not user.current_topic_id:
        return None
    row=(await session.execute(select(DailyAssignment,Task,Topic.title)
        .join(Task,Task.id==DailyAssignment.task_id).join(Topic,Topic.id==Task.topic_id)
        .where(DailyAssignment.user_id==user.id, DailyAssignment.is_completed.is_(False),
            DailyAssignment.forgiven.is_(False),DailyAssignment.assigned_date<=local_today(),
            Task.topic_id==user.current_topic_id,
            or_(Task.target_user_id.is_(None),Task.target_user_id==user.id),
            func.length(func.trim(Task.answer))>0,func.length(func.trim(Task.text))>0)
        .order_by(DailyAssignment.assigned_date,DailyAssignment.id).limit(1))).first()
    if row:
        assignment,task,title=row
        return dict(assignment=assignment.id,topic_id=task.topic_id,task_id=task.id,
            topic=title,text=task.text,expected=task.answer,token=secrets.token_urlsafe(16))
