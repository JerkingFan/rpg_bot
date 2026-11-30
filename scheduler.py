import html
import logging

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from aiogram import Bot
from sqlalchemy import func, select

from config import (
    ADMIN_IDS,
    BACKUP_TIME,
    DAILY_TASK_TIME,
    DIGEST_DAY,
    DIGEST_TIME,
    TIMEZONE,
)
from database.backup import backup_sqlite_db, check_sqlite_integrity
from database.base import async_session
from database.models import DailyAssignment, User
from services.daily_tasks import assign_daily_tasks
from services.digest import build_weekly_digest
from utils.time import in_quiet_hours, local_now, local_today

logger = logging.getLogger(__name__)
scheduler = AsyncIOScheduler(timezone=TIMEZONE)

# Не больше двух напоминаний в день. Время считается от выдачи заданий:
# +1:30 и +4:00, но не позже 23:59.
REMINDER_TEXTS = [
    "🕯 <b>Пепел ещё тёплый.</b>\n\n"
    "{name}, сегодняшние испытания ждут. Осталось заданий: <b>{pending}</b>.\n"
    "Один верный ответ — и ты ближе к новому рангу.",
    "🌑 <b>День уходит.</b>\n\n"
    "{name}, не оставляй долг на завтра. Осталось: <b>{pending}</b>.\n"
    "Пепел не прощает промедления, но всегда даёт шанс.",
]


def _reminder_times() -> list[tuple[int, int]]:
    base_hour, base_minute = map(int, DAILY_TASK_TIME.split(":"))
    base = base_hour * 60 + base_minute
    result: list[tuple[int, int]] = []
    for offset in (90, 240):
        total = min(base + offset, 23 * 60 + 59)
        slot = divmod(total, 60)
        if slot not in result:
            result.append(slot)
    return result


def _quiet_now(user: User) -> bool:
    """Тихие часы пользователя относительно локального времени."""
    return in_quiet_hours(
        local_now().hour,
        int(user.quiet_from or 0),
        int(user.quiet_to or 0),
    )


async def _send_reminders(bot: Bot, slot: int) -> None:
    today = local_today()
    async with async_session() as session:
        query = select(User).where(User.role == "student")
        if ADMIN_IDS:
            query = query.where(User.id.notin_(ADMIN_IDS))
        students = list((await session.execute(query)).scalars().all())

    for student in students:
        try:
            async with async_session() as session:
                user = await session.get(User, student.id)
                if not user:
                    continue

                if user.notify_date != today:
                    user.notify_date = today
                    user.notify_count = 0

                # Пользователь выключил напоминания или сейчас тихие часы.
                if not user.notify_enabled or _quiet_now(user):
                    await session.commit()
                    continue

                if user.notify_count >= 2:
                    await session.commit()
                    continue

                pending = (await session.execute(
                    select(func.count()).select_from(DailyAssignment).where(
                        DailyAssignment.user_id == user.id,
                        DailyAssignment.is_completed.is_(False),
                    )
                )).scalar() or 0
                if pending <= 0:
                    await session.commit()
                    continue

                name = html.escape(user.username or "воин")
                text = REMINDER_TEXTS[slot % len(REMINDER_TEXTS)].format(
                    name=name, pending=pending,
                )
                try:
                    await bot.send_message(user.id, text, parse_mode="HTML")
                except Exception:
                    # Заблокировал бота или сеть — не считаем напоминание.
                    await session.rollback()
                    continue

                user.notify_count += 1
                await session.commit()
        except Exception as exc:
            logger.exception("Ошибка напоминания ученику %s: %s", student.id, exc)


def setup_scheduler(bot: Bot):
    hour, minute = map(int, DAILY_TASK_TIME.split(":"))

    @scheduler.scheduled_job(
        "cron",
        hour=hour,
        minute=minute,
        max_instances=1,
        coalesce=True,
        misfire_grace_time=3600,
    )
    async def daily_job():
        logger.info("Запуск ежедневной выдачи заданий")
        async with async_session() as session:
            query = select(User).where(User.role == "student")
            if ADMIN_IDS:
                query = query.where(User.id.notin_(ADMIN_IDS))
            students = list((await session.execute(query)).scalars().all())
            notify_map = {
                student.id: (
                    bool(student.notify_enabled) and not _quiet_now(student)
                )
                for student in students
            }

        for student in students:
            try:
                await assign_daily_tasks(
                    bot,
                    student.id,
                    notify=notify_map.get(student.id, True),
                )
            except Exception as e:
                logger.exception(f"Ошибка при выдаче ученику {student.id}: {e}")

    for index, (rem_hour, rem_minute) in enumerate(_reminder_times()):
        def _register(slot: int, h: int, m: int):
            @scheduler.scheduled_job(
                "cron",
                hour=h,
                minute=m,
                max_instances=1,
                coalesce=True,
                misfire_grace_time=3600,
            )
            async def reminder_job():
                logger.info("Напоминание ученикам, слот %s", slot + 1)
                await _send_reminders(bot, slot)

        _register(index, rem_hour, rem_minute)

    backup_hour, backup_minute = map(int, BACKUP_TIME.split(":"))

    @scheduler.scheduled_job(
        "cron",
        hour=backup_hour,
        minute=backup_minute,
        max_instances=1,
        coalesce=True,
        misfire_grace_time=3600,
    )
    async def backup_job():
        ok, message = check_sqlite_integrity()
        if not ok:
            logger.error("Проверка целостности базы: %s", message)
        dest = backup_sqlite_db()
        if dest:
            logger.info("Ежедневная резервная копия: %s", dest)

    digest_hour, digest_minute = map(int, DIGEST_TIME.split(":"))

    @scheduler.scheduled_job(
        "cron",
        day_of_week=DIGEST_DAY,
        hour=digest_hour,
        minute=digest_minute,
        max_instances=1,
        coalesce=True,
        misfire_grace_time=3600,
    )
    async def digest_job():
        if not ADMIN_IDS:
            logger.info("Дайджест пропущен: ADMIN_IDS не заданы")
            return
        try:
            text = await build_weekly_digest()
        except Exception as exc:
            logger.exception("Не удалось собрать еженедельный дайджест: %s", exc)
            return
        for admin_id in ADMIN_IDS:
            try:
                await bot.send_message(admin_id, text, parse_mode="HTML")
            except Exception as exc:
                logger.exception(
                    "Не удалось отправить дайджест админу %s: %s", admin_id, exc,
                )

    scheduler.start()
    reminder_label = ", ".join(f"{h:02d}:{m:02d}" for h, m in _reminder_times())
    logger.info(
        "Планировщик запущен. Выдача в %s, напоминания в %s, бэкап в %s, "
        "дайджест %s в %s (%s).",
        DAILY_TASK_TIME, reminder_label, BACKUP_TIME,
        DIGEST_DAY, DIGEST_TIME, TIMEZONE,
    )
