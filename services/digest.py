"""Еженедельный дайджест для учителя.

Собирает короткий отчёт по данным, которые уже есть в базе: кто заработал
больше XP, где больше всего ошибок и кто давно не заходил. Ничего не
изменяет и не рассылает ученикам.
"""
from __future__ import annotations

import html
from datetime import timedelta

from sqlalchemy import desc, func, select

from config import ADMIN_IDS
from database.base import async_session
from database.models import CompletedTask, DailyAssignment, Task, Topic, User
from utils.time import local_today, utcnow


async def build_weekly_digest() -> str:
    since = utcnow() - timedelta(days=7)
    today = local_today()

    async with async_session() as session:
        students_q = select(User.id, User.username).where(User.role == "student")
        if ADMIN_IDS:
            students_q = students_q.where(User.id.notin_(ADMIN_IDS))
        students = {
            row.id: row.username
            for row in (await session.execute(students_q)).all()
        }

        gain_rows = (await session.execute(
            select(
                CompletedTask.user_id,
                func.sum(CompletedTask.xp_earned),
                func.count(),
            )
            .where(CompletedTask.completed_at >= since)
            .group_by(CompletedTask.user_id)
            .order_by(desc(func.sum(CompletedTask.xp_earned)))
            .limit(5)
        )).all()

        last_rows = (await session.execute(
            select(
                DailyAssignment.user_id,
                func.max(DailyAssignment.answered_at),
            ).group_by(DailyAssignment.user_id)
        )).all()
        last_seen = {row[0]: row[1] for row in last_rows}

        wrong_rows = (await session.execute(
            select(Topic.title, func.count())
            .join(Task, Task.topic_id == Topic.id)
            .join(DailyAssignment, DailyAssignment.task_id == Task.id)
            .where(
                DailyAssignment.is_correct.is_(False),
                DailyAssignment.answered_at >= since,
            )
            .group_by(Topic.id)
            .order_by(desc(func.count()))
            .limit(5)
        )).all()

        unreviewed = (await session.execute(
            select(func.count()).select_from(DailyAssignment).where(
                DailyAssignment.is_correct.is_(False),
                DailyAssignment.reviewed_at.is_(None),
            )
        )).scalar() or 0

    lines = [
        "📊 <b>Дайджест недели</b>",
        f"<i>{today - timedelta(days=6):%d.%m} — {today:%d.%m}</i>",
        "",
    ]

    if gain_rows:
        lines.append("🔥 <b>Кто заработал больше XP</b>")
        medals = ["🥇", "🥈", "🥉"]
        for index, (user_id, xp, tasks) in enumerate(gain_rows):
            name = students.get(user_id)
            label = f"@{html.escape(name)}" if name else f"id:{user_id}"
            lines.append(
                f"{medals[index] if index < 3 else '•'} {label} — "
                f"<b>{int(xp or 0)} XP</b> ({int(tasks or 0)} заданий)"
            )
        lines.append("")
    else:
        lines.extend(["🔥 За неделю никто не заработал XP.", ""])

    if wrong_rows:
        lines.append("⚠️ <b>Больше всего ошибок</b>")
        for title, count in wrong_rows:
            lines.append(f"• {html.escape(title)} — <b>{int(count or 0)}</b>")
        lines.append("")
    else:
        lines.extend(["✅ Ошибок за неделю нет — отличная работа.", ""])

    disappeared = [
        (user_id, name)
        for user_id, name in students.items()
        if last_seen.get(user_id) is None or last_seen[user_id] < since
    ]
    if disappeared:
        lines.append("🌫 <b>Пропали с радаров</b>")
        for user_id, name in disappeared[:8]:
            label = f"@{html.escape(name)}" if name else f"id:{user_id}"
            last = last_seen.get(user_id)
            if last is None:
                lines.append(f"• {label} — ещё не решал задания")
            else:
                days = max(1, (utcnow() - last).days)
                lines.append(f"• {label} — {days} дн. без активности")
        lines.append("")

    lines.append(
        f"📝 Неразобранных ошибок: <b>{unreviewed}</b>. "
        "Их видно в учительской панели → «Аналитика»."
    )
    return "\n".join(lines)
