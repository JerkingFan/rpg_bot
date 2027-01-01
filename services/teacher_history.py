"""История заданий ученика по дням для учительской панели.

Панель показывает учителю:
* какие задания выдавались в каждый день;
* что ученик решил, ошибся, отправил на проверку или не сделал;
* в какие дни задания были, но ученик ничего не решал;
* в какие дни заданий вообще не выдавалось.

Здесь только чтение: сервис не меняет данные и не требует миграций.
"""
from __future__ import annotations

from datetime import date, timedelta

from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from database.models import DailyAssignment, Task, Topic


def history_item_status(assignment: DailyAssignment) -> str:
    """Статус одного задания для истории."""
    if assignment.is_completed:
        if assignment.is_correct is True:
            return "correct"
        if assignment.is_correct is False:
            return "wrong"
        return "review"
    if assignment.forgiven:
        return "forgiven"
    return "pending"


def _history_item(
    assignment: DailyAssignment,
    task: Task,
    topic_title: str | None,
) -> dict:
    return {
        "id": assignment.id,
        "task_id": task.id,
        "task_text": task.text,
        "topic_id": task.topic_id,
        "topic_title": topic_title,
        "difficulty": task.difficulty,
        "status": history_item_status(assignment),
        "is_completed": bool(assignment.is_completed),
        "is_correct": assignment.is_correct,
        "forgiven": bool(assignment.forgiven),
        "manually_accepted": bool(assignment.manually_accepted),
        "student_answer": assignment.student_answer,
        "correct_answer": task.answer,
        "used_hint": bool(assignment.used_hint),
        "answered_at": (
            assignment.answered_at.isoformat()
            if assignment.answered_at
            else None
        ),
        "completed_at": (
            assignment.completed_at.isoformat()
            if assignment.completed_at
            else None
        ),
        "time_spent_seconds": assignment.time_spent_seconds,
    }


def _day_status(assigned: int, completed: int, pending: int) -> str:
    if assigned <= 0:
        return "no_tasks"
    if completed <= 0:
        return "forgiven" if pending <= 0 else "missed"
    if pending <= 0:
        return "done"
    return "partial"


def build_student_history(
    rows,
    *,
    today: date,
    days: int = 30,
    first_assignment_date: date | str | None = None,
) -> tuple[list[dict], dict]:
    """Собрать историю по дням из строк (DailyAssignment, Task, topic_title).

    Возвращает ``(history, summary)``. ``history`` отсортирована от нового
    дня к старому. В диапазон попадают все календарные дни начиная с
    первого выданного задания (или с запрошенной даты), поэтому видны и
    пропущенные дни, и дни без заданий.
    """
    try:
        days = max(1, min(int(days), 180))
    except (TypeError, ValueError):
        days = 30
    requested_since = today - timedelta(days=days - 1)

    if isinstance(first_assignment_date, str):
        try:
            first_assignment_date = date.fromisoformat(first_assignment_date)
        except ValueError:
            first_assignment_date = None

    all_dates = [
        row[0].assigned_date
        for row in rows
        if getattr(row[0], "assigned_date", None) is not None
    ]
    if first_assignment_date is None and all_dates:
        first_assignment_date = min(all_dates)

    by_date: dict[date, list[dict]] = {}
    for assignment, task, topic_title in rows:
        assigned = assignment.assigned_date
        if assigned is None:
            continue
        if assigned < requested_since or assigned > today:
            continue
        by_date.setdefault(assigned, []).append(
            _history_item(assignment, task, topic_title)
        )

    for items in by_date.values():
        items.sort(key=lambda item: item["id"], reverse=True)

    if first_assignment_date is None and not by_date:
        return [], {
            "days": days,
            "since": requested_since.isoformat(),
            "requested_since": requested_since.isoformat(),
            "first_assignment_date": None,
            "active_days": 0,
            "missed_days": 0,
            "partial_days": 0,
            "done_days": 0,
            "forgiven_days": 0,
            "idle_days": 0,
            "missed_dates": [],
            "idle_dates": [],
            "assigned_total": 0,
            "completed_total": 0,
            "correct_total": 0,
            "wrong_total": 0,
            "review_total": 0,
            "pending_total": 0,
            "forgiven_total": 0,
            "last_activity_date": None,
        }

    start = max(requested_since, first_assignment_date)
    if start > today:
        start = today

    summary = {
        "days": days,
        "since": start.isoformat(),
        "requested_since": requested_since.isoformat(),
        "first_assignment_date": (
            first_assignment_date.isoformat()
            if first_assignment_date
            else None
        ),
        "active_days": 0,
        "missed_days": 0,
        "partial_days": 0,
        "done_days": 0,
        "forgiven_days": 0,
        "idle_days": 0,
        "missed_dates": [],
        "idle_dates": [],
        "assigned_total": 0,
        "completed_total": 0,
        "correct_total": 0,
        "wrong_total": 0,
        "review_total": 0,
        "pending_total": 0,
        "forgiven_total": 0,
        "last_activity_date": None,
    }

    history: list[dict] = []
    cursor = today
    while cursor >= start:
        items = by_date.get(cursor, [])
        assigned = len(items)
        statuses = [item["status"] for item in items]
        completed = sum(
            1 for status in statuses
            if status in ("correct", "wrong", "review")
        )
        correct = statuses.count("correct")
        wrong = statuses.count("wrong")
        review = statuses.count("review")
        pending = statuses.count("pending")
        forgiven = statuses.count("forgiven")
        status = _day_status(assigned, completed, pending)
        iso = cursor.isoformat()

        day_payload = {
            "date": iso,
            "assigned": assigned,
            "completed": completed,
            "correct": correct,
            "wrong": wrong,
            "review": review,
            "pending": pending,
            "forgiven": forgiven,
            "status": status,
            "items": items,
        }
        history.append(day_payload)

        summary["assigned_total"] += assigned
        summary["completed_total"] += completed
        summary["correct_total"] += correct
        summary["wrong_total"] += wrong
        summary["review_total"] += review
        summary["pending_total"] += pending
        summary["forgiven_total"] += forgiven

        if completed > 0 and summary["last_activity_date"] is None:
            summary["last_activity_date"] = iso

        if status == "no_tasks":
            summary["idle_days"] += 1
            summary["idle_dates"].append(iso)
        elif status == "missed":
            summary["missed_days"] += 1
            summary["missed_dates"].append(iso)
        elif status == "partial":
            summary["partial_days"] += 1
        elif status == "done":
            summary["done_days"] += 1
        else:
            summary["forgiven_days"] += 1

        if completed > 0:
            summary["active_days"] += 1

        cursor -= timedelta(days=1)

    return history, summary


async def get_student_history(
    session: AsyncSession,
    user_id: int,
    today: date,
    days: int = 30,
) -> tuple[list[dict], dict]:
    """Загрузить задания ученика за период и сгруппировать по дням."""
    try:
        days = max(1, min(int(days), 180))
    except (TypeError, ValueError):
        days = 30
    requested_since = today - timedelta(days=days - 1)

    first_date = (await session.execute(
        select(func.min(DailyAssignment.assigned_date)).where(
            DailyAssignment.user_id == user_id
        )
    )).scalar()
    if isinstance(first_date, str):
        try:
            first_date = date.fromisoformat(first_date)
        except ValueError:
            first_date = None

    rows = (await session.execute(
        select(DailyAssignment, Task, Topic.title)
        .join(Task, Task.id == DailyAssignment.task_id)
        .outerjoin(Topic, Topic.id == Task.topic_id)
        .where(
            DailyAssignment.user_id == user_id,
            DailyAssignment.assigned_date >= requested_since,
            DailyAssignment.assigned_date <= today,
        )
        .order_by(
            desc(DailyAssignment.assigned_date),
            desc(DailyAssignment.id),
        )
    )).all()

    return build_student_history(
        rows,
        today=today,
        days=days,
        first_assignment_date=first_date,
    )
