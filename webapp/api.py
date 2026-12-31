"""HTTP API для Telegram Mini App.

Использует ту же базу и ту же бизнес-логику, что и бот: XP, монеты,
мастерство, квесты, магазин и боссы. Клиент не может влиять на проверку
ответов — она всегда выполняется на сервере.
"""
from __future__ import annotations

import logging
from pathlib import Path

from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from aiogram import Bot

from database.base import async_session
from database.models import (
    Achievement, BossFight, Card, DailyAssignment, Duel, DuelWin, Inventory,
    Item, Season, SeasonTier, SkillProgress, Task, Title, Topic, TopicProgress,
    User, UserAchievement, UserCard, UserTitle,
)
from services.answer_checker import check_answer
from services.daily_tasks import assign_daily_tasks
from services.gamification import LEVEL_UP_XP
from services.rpg import (
    DAILY_COIN_CAP,
    DAILY_XP_CAP,
    RANK_ICONS,
    SKILL_EMOJI,
    SKILLS,
    SPIN_PAID_COST,
    SPIN_SECTORS,
    SLOT_REWARDS,
    spin_slot_machine,
    answer_boss,
    boss_current_task,
    buy_item,
    complete_task,
    ensure_daily_reset,
    ensure_week_reset,
    get_daily_quest,
    map_data,
    premium_active,
    premium_days_left,
    rank_for_level,
    rank_progress,
    register_wrong_attempt,
    spin_wheel,
    start_boss,
    submit_for_review,
    use_hint,
    week_start_for,
    wrong_penalty_xp,
    check_and_award_titles,
    ensure_titles_defaults,
    create_duel,
    accept_duel,
    answer_duel,
    get_user_duels,
    get_duel_stats,
    get_duel_task,
    DUEL_DEFAULT_STAKE,
    add_season_xp,
    claim_season_tier,
    buy_season_premium,
    get_or_create_user_season,
    award_card,
    check_card_conditions,
    get_user_cards,
    get_collection_stats,
    ensure_season_defaults,
    ensure_cards_defaults,
)
from utils.time import local_today, utcnow
from webapp.deps import current_user_id, is_teacher
from webapp.deps import require_user as _require_user
from webapp.city import router as city_router
from webapp.teacher import router as teacher_router

logger = logging.getLogger(__name__)

STATIC_DIR = Path(__file__).resolve().parent / "static"


# ─────────────────────────── Модели запросов ───────────────────────────

class AnswerIn(BaseModel):
    round_token: str | None = Field(default=None,max_length=64)
    answer: str = Field(min_length=1, max_length=1000)
    seconds: int | None = Field(default=None, ge=0, le=7200)


class BuyIn(BaseModel):
    code: str = Field(min_length=1, max_length=50)


class NotifyIn(BaseModel):
    notify_enabled: bool = True
    quiet_from: int = Field(0, ge=0, le=23)
    quiet_to: int = Field(0, ge=0, le=23)


# ─────────────────────────── Сериализация ───────────────────────────

def _user_stats(user: User) -> dict:
    rank = rank_for_level(user.level)
    rank_meta = rank_progress(user)
    return {
        "id": user.id,
        "username": user.username,
        "xp": user.xp,
        "level": user.level,
        "rank": rank,
        "rank_icon": RANK_ICONS.get(rank, "🌑"),
        "xp_in_level": user.xp % LEVEL_UP_XP,
        "xp_for_level": LEVEL_UP_XP,
        **rank_meta,
        "week_xp": user.week_xp or 0,
        "coins": user.coins,
        "streak": user.streak,
        "daily_xp": user.daily_xp,
        "daily_xp_cap": DAILY_XP_CAP,
        "daily_coins": user.daily_coins,
        "daily_coins_cap": DAILY_COIN_CAP,
        "premium_active": premium_active(user),
        "premium_until": user.premium_until.isoformat() if user.premium_until else None,
        "premium_days_left": premium_days_left(user),
        "notify_enabled": bool(user.notify_enabled),
        "quiet_from": int(user.quiet_from or 0),
        "quiet_to": int(user.quiet_to or 0),
        "last_spin_date": user.last_spin_date.isoformat() if user.last_spin_date else None,
        "slot_spins": int(user.slot_spins or 0),
        "active_title_code": user.active_title_code,
    }


def _assignment_status(assignment: DailyAssignment) -> str:
    if not assignment.is_completed:
        return "pending"
    if assignment.is_correct is True:
        return "correct"
    if assignment.is_correct is False:
        return "wrong"
    return "review"


def _task_payload(assignment: DailyAssignment, task: Task) -> dict:
    status = _assignment_status(assignment)
    today = local_today()
    return {
        "id": assignment.id,
        "task_id": task.id,
        "text": task.text,
        "difficulty": task.difficulty,
        "skill": task.skill,
        "skill_title": SKILLS.get(task.skill or "algebra", task.skill or "Алгебра"),
        "skill_emoji": SKILL_EMOJI.get(task.skill or "algebra", "🧮"),
        "status": status,
        "is_debt": assignment.assigned_date < today,
        "assigned_date": assignment.assigned_date.isoformat(),
        "used_hint": assignment.used_hint,
        "penalty_xp": assignment.penalty_xp or 0,
        "penalty_preview": wrong_penalty_xp(task),
        "hint": task.hint if assignment.used_hint else None,
        "correct_answer": task.answer if assignment.is_completed else None,
        "student_answer": assignment.student_answer,
        "answer_available": bool((task.answer or "").strip()),
    }


def _boss_task_payload(task: Task | None) -> dict | None:
    if task is None:
        return None
    return {
        "task_id": task.id,
        "text": task.text,
        "difficulty": task.difficulty,
        "skill": task.skill,
        "skill_title": SKILLS.get(task.skill or "algebra", task.skill or "Алгебра"),
    }


def _fight_payload(fight: BossFight) -> dict:
    total = len([x for x in (fight.task_ids or "").split(",") if x.strip()])
    return {
        "id": fight.id,
        "hp": fight.hp,
        "hearts": fight.hearts,
        "current_index": fight.current_index,
        "total": total,
        "status": fight.status,
    }


def _inventory_map(rows) -> dict[str, int]:
    return {code: qty for code, qty in rows}


async def _week_leaderboard_payload(session: AsyncSession, user: User) -> dict:
    """Недельный топ. Считается по week_xp, старые недели дают 0."""
    ensure_week_reset(user)
    monday = week_start_for()
    roster = list((await session.execute(
        select(
            User.id, User.username, User.xp, User.level,
            User.week_xp, User.week_start,
        ).where(User.role == "student")
    )).all())
    values = {
        row.id: (row.week_xp if row.week_start == monday else 0)
        for row in roster
    }
    values[user.id] = user.week_xp or 0
    ranked = sorted(
        roster,
        key=lambda row: (-values[row.id], -row.xp, row.id),
    )
    place = next(
        (index + 1 for index, row in enumerate(ranked) if row.id == user.id),
        None,
    )
    report = None
    if place:
        above = ranked[place - 2] if place > 1 else None
        report = {
            "place": place,
            "total": len(ranked),
            "week_xp": values[user.id],
            "next_place": place - 1 if above else None,
            "next_username": above.username if above else None,
            "gap_xp": (
                max(0, values[above.id] - values[user.id] + 1)
                if above else 0
            ),
            "leader_xp": values[ranked[0].id],
        }
    return {
        "week_start": monday.isoformat(),
        "report": report,
        "top": [
            {
                "id": row.id,
                "username": row.username,
                "week_xp": values[row.id],
                "xp": row.xp,
                "level": row.level,
                "place": index + 1,
                "is_me": row.id == user.id,
            }
            for index, row in enumerate(ranked[:10])
        ],
    }



# ─────────────────────────── Данные ───────────────────────────

async def _me_payload(session: AsyncSession, user: User) -> dict:
    ensure_daily_reset(user)
    today = local_today()
    quest, user_quest = await get_daily_quest(session, user)

    skills_rows = list((await session.execute(
        select(SkillProgress).where(SkillProgress.user_id == user.id)
    )).scalars().all())
    by_skill = {row.skill: row for row in skills_rows}
    skills = [
        {
            "code": code,
            "title": title,
            "emoji": SKILL_EMOJI.get(code, "✨"),
            "level": by_skill[code].level if code in by_skill else 1,
            "xp": by_skill[code].xp if code in by_skill else 0,
        }
        for code, title in SKILLS.items()
    ]

    topic = None
    if user.current_topic_id:
        topic_row = await session.get(Topic, user.current_topic_id)
        if topic_row:
            progress = (await session.execute(
                select(TopicProgress).where(
                    TopicProgress.user_id == user.id,
                    TopicProgress.topic_id == topic_row.id,
                )
            )).scalar_one_or_none()
            topic = {
                "id": topic_row.id,
                "title": topic_row.title,
                "emoji": topic_row.emoji or "📚",
                "mastery": progress.mastery if progress else 0,
                "difficulty": user.current_difficulty,
            }

    achievements = [
        {"title": title, "description": description}
        for title, description in (await session.execute(
            select(Achievement.title, Achievement.description)
            .join(UserAchievement, UserAchievement.achievement_id == Achievement.id)
            .where(UserAchievement.user_id == user.id)
            .order_by(UserAchievement.unlocked_at.desc())
        )).all()
    ]

    today = local_today()
    today_rows = list((await session.execute(
        select(DailyAssignment).where(
            DailyAssignment.user_id == user.id,
            DailyAssignment.assigned_date == today,
        )
    )).scalars().all())
    debt_count = (await session.execute(
        select(func.count()).select_from(DailyAssignment).where(
            DailyAssignment.user_id == user.id,
            DailyAssignment.is_completed.is_(False),
            DailyAssignment.forgiven.is_(False),
            DailyAssignment.assigned_date < today,
        )
    )).scalar() or 0

    active_boss = (await session.execute(
        select(BossFight).where(
            BossFight.user_id == user.id,
            BossFight.status == "active",
            BossFight.topic_id == user.current_topic_id,
        ).order_by(BossFight.id.desc()).limit(1)
    )).scalar_one_or_none()

    owned_codes = set((await session.execute(
        select(Item.code)
        .join(Inventory, Inventory.item_id == Item.id)
        .where(Inventory.user_id == user.id, Inventory.quantity > 0)
    )).scalars().all())
    frame = (
        "ember" if "frame_ember" in owned_codes
        else "ash" if "frame_ash" in owned_codes
        else None
    )
    cosmetics = {"frame": frame, "star": "avatar_star" in owned_codes}

    daily_report = None
    week_report = None
    week_top: list[dict] = []
    if user.role == "student":
        ensure_week_reset(user)
        roster = list((await session.execute(
            select(
                User.id, User.username, User.daily_xp, User.xp,
                User.daily_reset_date, User.week_xp, User.week_start,
                User.level,
            ).where(User.role == "student")
        )).all())
        today_xp = {
            row.id: (row.daily_xp if row.daily_reset_date == today else 0)
            for row in roster
        }
        today_xp[user.id] = user.daily_xp
        ranked = sorted(roster, key=lambda row: (-today_xp[row.id], -row.xp, row.id))
        place = next(
            (index + 1 for index, row in enumerate(ranked) if row.id == user.id),
            None,
        )
        if place:
            above = ranked[place - 2] if place > 1 else None
            daily_report = {
                "place": place,
                "total": len(ranked),
                "today_xp": today_xp[user.id],
                "next_place": place - 1 if above else None,
                "next_username": above.username if above else None,
                "gap_xp": (
                    max(0, today_xp[above.id] - today_xp[user.id] + 1)
                    if above else 0
                ),
                "leader_xp": today_xp[ranked[0].id],
            }

        week = await _week_leaderboard_payload(session, user)
        week_report = week["report"]
        week_top = week["top"]

    await session.commit()

    return {
        "user": _user_stats(user),
        "is_teacher": is_teacher(user),
        "topic": topic,
        "skills": skills,
        "achievements": achievements,
        "cosmetics": cosmetics,
        "daily_report": daily_report,
        "week_report": week_report,
        "week_top": week_top,
        "quest": {
            "title": quest.title,
            "description": quest.description,
            "progress": user_quest.progress,
            "goal": quest.goal_value,
            "reward_xp": quest.reward_xp,
            "reward_coins": quest.reward_coins,
            "completed": user_quest.claimed_at is not None,
        },
        "today": {
            "total": len(today_rows),
            "completed": sum(1 for row in today_rows if row.is_completed),
            "correct": sum(1 for row in today_rows if row.is_correct is True),
            "wrong": sum(1 for row in today_rows if row.is_correct is False),
            "debt": debt_count,
        },
        "boss_active": active_boss is not None,
    }


async def _tasks_payload(session: AsyncSession, user_id: int) -> list[dict]:
    today = local_today()
    rows = (await session.execute(
        select(DailyAssignment, Task)
        .join(Task, Task.id == DailyAssignment.task_id)
        .where(
            DailyAssignment.user_id == user_id,
            DailyAssignment.forgiven.is_(False),
            or_(
                DailyAssignment.assigned_date == today,
                (
                    (DailyAssignment.assigned_date < today)
                    & (DailyAssignment.is_completed.is_(False))
                ),
            ),
        )
        .order_by(DailyAssignment.assigned_date, DailyAssignment.id)
    )).all()
    return [_task_payload(assignment, task) for assignment, task in rows]


async def _shop_payload(session: AsyncSession, user: User) -> dict:
    items = list((await session.execute(
        select(Item).where(Item.is_active.is_(True)).order_by(Item.price)
    )).scalars().all())
    inventory = _inventory_map((await session.execute(
        select(Item.code, Inventory.quantity)
        .join(Inventory, Inventory.item_id == Item.id)
        .where(Inventory.user_id == user.id)
    )).all())
    return {
        "coins": user.coins,
        "premium_active": premium_active(user),
        "premium_until": user.premium_until.isoformat() if user.premium_until else None,
        "premium_days_left": premium_days_left(user),
        "items": [
            {
                "code": item.code,
                "title": item.title,
                "description": item.description,
                "emoji": item.emoji,
                "price": item.price,
                "effect": item.effect,
                "quantity": inventory.get(item.code, 0),
            }
            for item in items
        ],
    }


# ─────────────────────────── API ───────────────────────────

def create_app(bot: Bot | None = None) -> FastAPI:
    from webapp.economy import router as economy_router, lifespan
    app = FastAPI(
        lifespan=lifespan,
        title="Reborn: Испытание",
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
    )
    # Бот нужен только для уведомлений ученикам из учительской панели.
    # В локальном режиме его может не быть — API продолжит работать.
    app.state.bot = bot
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def no_cache_headers(request, call_next):
        # Telegram WebView агрессивно кэширует статику и ответы Mini App,
        # поэтому HTML и API всегда отдаём без кэша (JS/CSS версионируются
        # через ?v= в index.html).
        response = await call_next(request)
        path = request.url.path
        if path in ("/", "/index.html") or path.endswith((".html", ".js", ".css")):
            response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
            response.headers["Pragma"] = "no-cache"
            response.headers["Expires"] = "0"
        elif path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        return response

    @app.get("/health")
    async def health():
        try:
            async with async_session() as session:
                await session.execute(text("SELECT 1"))
        except Exception:
            logger.exception("Healthcheck: база недоступна")
            return JSONResponse(
                status_code=503,
                content={"ok": False, "db": "down"},
            )
        return {"ok": True, "db": "ok"}

    @app.get("/api/me")
    async def api_me(user_id: int = Depends(current_user_id)):
        async with async_session() as session:
            user = await _require_user(session, user_id)
            return await _me_payload(session, user)

    @app.get("/api/tasks")
    async def api_tasks(user_id: int = Depends(current_user_id)):
        async with async_session() as session:
            await _require_user(session, user_id)
            tasks = await _tasks_payload(session, user_id)
            await session.commit()
            return {"tasks": tasks}

    @app.post("/api/tasks/request")
    async def api_request_tasks(user_id: int = Depends(current_user_id)):
        async with async_session() as session:
            await _require_user(session, user_id)
            today = local_today()
            count = (await session.execute(
                select(func.count()).select_from(DailyAssignment).where(
                    DailyAssignment.user_id == user_id,
                    DailyAssignment.assigned_date == today,
                )
            )).scalar() or 0

        if count == 0:
            await assign_daily_tasks(None, user_id, notify=False)

        async with async_session() as session:
            tasks = await _tasks_payload(session, user_id)
            await session.commit()
            return {"tasks": tasks}

    @app.get("/api/leaderboard")
    async def api_leaderboard(user_id: int = Depends(current_user_id)):
        async with async_session() as session:
            user = await _require_user(session, user_id)
            data = await _week_leaderboard_payload(session, user)
            await session.commit()
            return data

    @app.get("/api/settings/notifications")
    async def api_notifications(user_id: int = Depends(current_user_id)):
        async with async_session() as session:
            user = await _require_user(session, user_id)
            return {
                "notify_enabled": bool(user.notify_enabled),
                "quiet_from": int(user.quiet_from or 0),
                "quiet_to": int(user.quiet_to or 0),
            }

    @app.post("/api/settings/notifications")
    async def api_save_notifications(
        body: NotifyIn,
        user_id: int = Depends(current_user_id),
    ):
        async with async_session() as session:
            user = await _require_user(session, user_id)
            user.notify_enabled = body.notify_enabled
            user.quiet_from = body.quiet_from
            user.quiet_to = body.quiet_to
            await session.commit()
            return {
                "ok": True,
                "notify_enabled": bool(user.notify_enabled),
                "quiet_from": int(user.quiet_from or 0),
                "quiet_to": int(user.quiet_to or 0),
            }

    @app.get("/api/mistakes")
    async def api_mistakes(
        limit: int = Query(50, ge=1, le=200),
        user_id: int = Depends(current_user_id),
    ):
        async with async_session() as session:
            user = await _require_user(session, user_id)
            rows = (await session.execute(
                select(DailyAssignment, Task, Topic)
                .join(Task, Task.id == DailyAssignment.task_id)
                .join(Topic, Topic.id == Task.topic_id)
                .where(
                    DailyAssignment.user_id == user.id,
                    DailyAssignment.is_completed.is_(True),
                    DailyAssignment.is_correct.is_(False),
                )
                .order_by(DailyAssignment.answered_at.desc())
                .limit(limit)
            )).all()
            total = (await session.execute(
                select(func.count()).select_from(DailyAssignment).where(
                    DailyAssignment.user_id == user.id,
                    DailyAssignment.is_completed.is_(True),
                    DailyAssignment.is_correct.is_(False),
                )
            )).scalar() or 0
            unreviewed = (await session.execute(
                select(func.count()).select_from(DailyAssignment).where(
                    DailyAssignment.user_id == user.id,
                    DailyAssignment.is_completed.is_(True),
                    DailyAssignment.is_correct.is_(False),
                    DailyAssignment.reviewed_at.is_(None),
                )
            )).scalar() or 0
            return {
                "total": total,
                "unreviewed": unreviewed,
                "items": [
                    {
                        "id": assignment.id,
                        "task_id": task.id,
                        "text": task.text,
                        "topic": topic.title,
                        "difficulty": task.difficulty,
                        "skill": task.skill,
                        "student_answer": assignment.student_answer,
                        "correct_answer": task.answer,
                        "assigned_date": assignment.assigned_date.isoformat(),
                        "answered_at": (
                            assignment.answered_at.isoformat()
                            if assignment.answered_at else None
                        ),
                        "reviewed": assignment.reviewed_at is not None,
                    }
                    for assignment, task, topic in rows
                ],
            }

    @app.post("/api/mistakes/{assignment_id}/practice")
    async def api_practice_mistake(
        assignment_id: int,
        body: AnswerIn,
        user_id: int = Depends(current_user_id),
    ):
        answer = body.answer.strip()
        if not answer:
            raise HTTPException(status_code=400, detail="Ответ пустой")
        async with async_session() as session:
            user = await _require_user(session, user_id)
            assignment = await session.get(DailyAssignment, assignment_id)
            if (
                not assignment
                or assignment.user_id != user.id
                or assignment.is_correct is not False
            ):
                raise HTTPException(status_code=404, detail="Ошибка не найдена")
            task = await session.get(Task, assignment.task_id)
            if not task or not (task.answer or "").strip():
                raise HTTPException(
                    status_code=400,
                    detail="У этого задания нет эталонного ответа",
                )
            is_correct, _reason = check_answer(answer, task.answer or "")
            if is_correct:
                assignment.reviewed_at = utcnow()
            await session.commit()
            return {
                "correct": is_correct,
                "correct_answer": task.answer,
                "reviewed": is_correct,
                "reward_xp": 0,
                "reward_coins": 0,
                "message": (
                    "Верно! Ошибка разобрана. Наград нет — это тренировка."
                    if is_correct
                    else "Пока мимо. Разбери решение и попробуй ещё раз."
                ),
            }

    @app.post("/api/mistakes/{assignment_id}/reviewed")
    async def api_mark_mistake_reviewed(
        assignment_id: int,
        user_id: int = Depends(current_user_id),
    ):
        async with async_session() as session:
            user = await _require_user(session, user_id)
            assignment = await session.get(DailyAssignment, assignment_id)
            if (
                not assignment
                or assignment.user_id != user.id
                or assignment.is_correct is not False
            ):
                raise HTTPException(status_code=404, detail="Ошибка не найдена")
            if assignment.reviewed_at is None:
                assignment.reviewed_at = utcnow()
                await session.commit()
            return {"ok": True, "reviewed": True}


    @app.post("/api/tasks/{assignment_id}/answer")
    async def api_answer(
        assignment_id: int,
        body: AnswerIn,
        user_id: int = Depends(current_user_id),
    ):
        answer = body.answer.strip()
        if not answer:
            raise HTTPException(status_code=400, detail="Ответ пустой")

        async with async_session() as session:
            user = await _require_user(session, user_id)
            assignment = await session.get(DailyAssignment, assignment_id)
            if not assignment or assignment.user_id != user_id:
                raise HTTPException(status_code=404, detail="Задание не найдено")
            card=None
            if body.round_token:
                from webapp import city
                p=city.players.get(user_id,{})
                card=p.get("team_card",{})
                b=city.battle
                if (not b or not b["pause"] or not p.get("team") or p.get("done")
                    or card.get("key")!=(b["id"],b["round"]) or card.get("token")!=body.round_token
                    or card.get("assignment")!=assignment_id or card.get("topic_id")!=user.current_topic_id
                    or assignment.forgiven or assignment.task_id!=card.get("task_id")):
                    if card.get("token")==body.round_token:
                        p.pop("team_card",None)
                    raise HTTPException(409,"Раунд или тема изменились")
                if assignment.is_completed:
                    card["submitted"]=assignment.is_correct is True
                    return {"status":"correct" if card["submitted"] else "wrong"}
            if assignment.is_completed:
                raise HTTPException(status_code=409, detail="Задание уже закрыто")

            task = await session.get(Task, assignment.task_id)
            if card and (not task or task.topic_id!=user.current_topic_id or task.answer!=card["expected"]
                         or task.text!=card["text"] or task.target_user_id not in (None,user_id)):
                p.pop("team_card",None)
                raise HTTPException(409,"Задание изменилось")
            if not task:
                raise HTTPException(status_code=404, detail="Задание не найдено")

            if not (task.answer or "").strip():
                submitted = await submit_for_review(
                    session, user, assignment, task, answer,
                )
                if not submitted:
                    raise HTTPException(status_code=409, detail="Задание уже закрыто")
                if body.seconds is not None:
                    assignment.time_spent_seconds = body.seconds
                await session.commit()
                return {
                    "status": "review",
                    "message": "Ответ отправлен учителю на проверку.",
                    "user": _user_stats(user),
                }

            is_correct, _reason = check_answer(answer, task.answer or "")
            if is_correct:
                result = await complete_task(session, user, task, assignment)
                if result.get("already_completed"):
                    raise HTTPException(status_code=409, detail="Задание уже закрыто")
                if body.seconds is not None:
                    assignment.time_spent_seconds = body.seconds
                await session.commit()
                if card: card["submitted"]=True
                return {
                    "status": "correct",
                    "correct_answer": task.answer,
                    "reward": {
                        "xp": result["earned_xp"],
                        "coins": result["earned_coins"],
                        "first_clear": result["first_clear"],
                        "skill": result["skill"],
                        "skill_level": result["skill_level"],
                        "mastery": result["mastery"],
                        "leveled_up": result["leveled_up"],
                        "new_level": result["new_level"],
                        "achievements": [a.title for a in result["awarded_achievements"]],
                        "quest_reward": result["quest_reward"],
                        "slot_spin": result.get("slot_spin_earned", 0),
                        "premium_active": result.get("premium_active", False),
                    },
                    "user": _user_stats(user),
                }

            result = await register_wrong_attempt(
                session, user, assignment, task, answer, max_attempts=1,
            )
            if result.get("already_completed"):
                raise HTTPException(status_code=409, detail="Задание уже закрыто")
            if body.seconds is not None:
                assignment.time_spent_seconds = body.seconds
            await session.commit()
            if card: card["submitted"]=False
            return {
                "status": "wrong",
                "correct_answer": task.answer,
                "attempts": result["attempts"],
                "remaining": result["remaining"],
                "penalty_xp": result.get("penalty_xp", 0),
                "user": _user_stats(user),
            }

    @app.post("/api/tasks/{assignment_id}/hint")
    async def api_hint(
        assignment_id: int,
        user_id: int = Depends(current_user_id),
    ):
        async with async_session() as session:
            user = await _require_user(session, user_id)
            assignment = await session.get(DailyAssignment, assignment_id)
            if not assignment or assignment.user_id != user_id:
                raise HTTPException(status_code=404, detail="Задание не найдено")
            if assignment.is_completed:
                raise HTTPException(status_code=409, detail="Задание уже закрыто")

            task = await session.get(Task, assignment.task_id)
            if not task:
                raise HTTPException(status_code=404, detail="Задание не найдено")

            result = await use_hint(session, user, assignment, task)
            await session.commit()
            if not result["ok"]:
                raise HTTPException(status_code=400, detail=result["error"])
            return {
                "hint": result["hint"],
                "paid_with": result["paid_with"],
                "price": result["price"],
                "coins": user.coins,
            }

    @app.get("/api/map")
    async def api_map(
        page: int = Query(0, ge=0),
        user_id: int = Depends(current_user_id),
    ):
        async with async_session() as session:
            user = await _require_user(session, user_id)
            data = await map_data(session, user, page=page, per_page=500)
            await session.commit()
            return {**data, "current_topic_id": user.current_topic_id}

    @app.get("/api/shop")
    async def api_shop(user_id: int = Depends(current_user_id)):
        async with async_session() as session:
            user = await _require_user(session, user_id)
            data = await _shop_payload(session, user)
            await session.commit()
            return data

    @app.post("/api/shop/buy")
    async def api_buy(body: BuyIn, user_id: int = Depends(current_user_id)):
        async with async_session() as session:
            user = await _require_user(session, user_id)
            result = await buy_item(session, user, body.code)
            if not result["ok"]:
                await session.commit()
                raise HTTPException(status_code=400, detail=result["error"])
            await session.commit()
            data = await _shop_payload(session, user)
            return {
                "ok": True,
                "item": result["item"].title,
                "coins": user.coins,
                "premium_active": premium_active(user),
                "premium_until": user.premium_until.isoformat() if user.premium_until else None,
                "premium_days_left": premium_days_left(user),
                "items": data["items"],
            }

    @app.get("/api/boss")
    async def api_boss(user_id: int = Depends(current_user_id)):
        async with async_session() as session:
            user = await _require_user(session, user_id)
            fight = (await session.execute(
                select(BossFight).where(
                    BossFight.user_id == user.id,
                    BossFight.status == "active",
                    BossFight.topic_id == user.current_topic_id,
                ).order_by(BossFight.id.desc()).limit(1)
            )).scalar_one_or_none()

            topic = await session.get(Topic, user.current_topic_id) if user.current_topic_id else None
            if fight:
                task = await boss_current_task(session, fight)
                await session.commit()
                return {
                    "active": True,
                    "fight": _fight_payload(fight),
                    "task": _boss_task_payload(task),
                    "topic": topic.title if topic else "—",
                }

            await session.commit()
            return {
                "active": False,
                "fight": None,
                "task": None,
                "topic": topic.title if topic else "—",
                "can_start": bool(topic),
            }

    @app.post("/api/boss/start")
    async def api_boss_start(user_id: int = Depends(current_user_id)):
        async with async_session() as session:
            user = await _require_user(session, user_id)
            result = await start_boss(session, user)
            if not result["ok"]:
                await session.commit()
                raise HTTPException(status_code=400, detail=result["error"])

            fight = result["fight"]
            task = await boss_current_task(session, fight)
            topic = await session.get(Topic, fight.topic_id)
            await session.commit()
            return {
                "ok": True,
                "fight": _fight_payload(fight),
                "task": _boss_task_payload(task),
                "topic": topic.title if topic else "—",
                "resumed": result.get("resumed", False),
            }

    @app.post("/api/boss/{fight_id}/answer")
    async def api_boss_answer(
        fight_id: int,
        body: AnswerIn,
        user_id: int = Depends(current_user_id),
    ):
        answer = body.answer.strip()
        if not answer:
            raise HTTPException(status_code=400, detail="Ответ пустой")

        async with async_session() as session:
            user = await _require_user(session, user_id)
            fight = await session.get(BossFight, fight_id)
            if not fight or fight.user_id != user_id:
                raise HTTPException(status_code=404, detail="Бой не найден")

            result = await answer_boss(session, user, fight, answer)
            await session.commit()
            if not result["ok"]:
                raise HTTPException(status_code=400, detail=result["error"])

            answered = result.get("task")
            payload = {
                "status": result["status"],
                "is_correct": result.get("is_correct"),
                "fight": _fight_payload(fight),
                "answered_task": _boss_task_payload(answered),
                "correct_answer": answered.answer if answered else None,
                "user": _user_stats(user),
            }
            if result["status"] == "active":
                payload["next_task"] = _boss_task_payload(result.get("next_task"))
            elif result["status"] == "won":
                payload["reward"] = {
                    "xp": result["reward_xp"],
                    "coins": result["reward_coins"],
                    "first_win": result["first_win"],
                    "practice": result.get("practice", False),
                }
            elif result["status"] == "lost":
                payload["reason"] = result.get("reason", "Босс выстоял.")
            return payload

    @app.get("/api/spin")
    async def api_spin_info(user_id: int = Depends(current_user_id)):
        async with async_session() as session:
            user = await _require_user(session, user_id)
            today = local_today()
            can_free = user.last_spin_date != today
            return {
                "can_spin_free": can_free,
                "paid_cost": SPIN_PAID_COST,
                "coins": user.coins,
                "sectors": SPIN_SECTORS,
            }

    @app.post("/api/spin")
    async def api_spin(
        body: dict | None = None,
        user_id: int = Depends(current_user_id),
    ):
        paid = bool(body and body.get("paid"))
        async with async_session() as session:
            user = await _require_user(session, user_id)
            result = await spin_wheel(session, user, paid=paid)
            await session.commit()
            if not result["ok"]:
                raise HTTPException(status_code=400, detail=result["error"])

            return {
                "ok": True,
                "sector": result["sector"],
                "is_free": result["is_free"],
                "xp_gained": result.get("xp_gained", 0),
                "coins_gained": result.get("coins_gained", 0),
                "item_gained": result.get("item_gained"),
                "new_coins": result["coins"],
                "new_xp": result["xp"],
                "new_level": user.level,
            }

    @app.get("/api/slot")
    async def api_slot_info(user_id: int = Depends(current_user_id)):
        async with async_session() as session:
            user = await _require_user(session, user_id)
            return {
                "spins": int(user.slot_spins or 0),
                "rewards": SLOT_REWARDS,
            }

    @app.post("/api/slot/spin")
    async def api_slot_spin(user_id: int = Depends(current_user_id)):
        async with async_session() as session:
            user = await _require_user(session, user_id)
            result = await spin_slot_machine(session, user)
            await session.commit()
            if not result["ok"]:
                raise HTTPException(status_code=400, detail=result["error"])
            return result

    @app.get("/api/sprint")
    async def api_sprint(user_id: int = Depends(current_user_id)):
        """Гонка класса по суточному XP: топ учеников для виджет-спринта."""
        async with async_session() as session:
            user = await _require_user(session, user_id)
            today = local_today()
            ensure_week_reset(user)

            roster = list((await session.execute(
                select(
                    User.id, User.username, User.daily_xp, User.xp,
                    User.daily_reset_date, User.level,
                ).where(User.role == "student")
            )).all())

            today_xp = {
                row.id: (row.daily_xp if row.daily_reset_date == today else 0)
                for row in roster
            }
            today_xp[user.id] = user.daily_xp

            ranked = sorted(
                roster,
                key=lambda row: (-today_xp[row.id], -row.xp, row.id),
            )

            leader_xp = today_xp[ranked[0].id] if ranked else 0
            place = next(
                (index + 1 for index, row in enumerate(ranked) if row.id == user.id),
                None,
            )

            top = []
            for index, row in enumerate(ranked[:10]):
                xp = today_xp[row.id]
                pct = int((xp / leader_xp) * 100) if leader_xp > 0 else 0
                top.append({
                    "id": row.id,
                    "username": row.username or f"Ученик #{row.id}",
                    "xp": xp,
                    "level": row.level,
                    "rank": rank_for_level(row.level),
                    "rank_icon": RANK_ICONS.get(rank_for_level(row.level), "🌑"),
                    "place": index + 1,
                    "is_me": row.id == user.id,
                    "pct": min(100, pct),
                })

            return {
                "today": today.isoformat(),
                "leader_xp": leader_xp,
                "place": place,
                "my_xp": today_xp[user.id],
                "top": top,
            }

    @app.get("/api/titles")
    async def api_titles(user_id: int = Depends(current_user_id)):
        async with async_session() as session:
            user = await _require_user(session, user_id)
            # Гарантируем, что базовые титулы существуют.
            await ensure_titles_defaults(session)

            all_titles = list((await session.execute(
                select(Title).where(Title.is_active.is_(True))
            )).scalars().all())

            owned_rows = await session.execute(
                select(UserTitle).where(UserTitle.user_id == user.id)
            )
            owned = {row.title_code: row for row in owned_rows.scalars().all()}

            return {
                "active_code": user.active_title_code,
                "titles": [
                    {
                        "code": t.code,
                        "title": t.title,
                        "description": t.description,
                        "emoji": t.emoji,
                        "condition_type": t.condition_type,
                        "condition_value": t.condition_value,
                        "owned": t.code in owned,
                        "unlocked_at": owned[t.code].unlocked_at.isoformat() if t.code in owned else None,
                        "is_active": t.code == user.active_title_code,
                    }
                    for t in all_titles
                ],
            }

    @app.post("/api/titles/activate")
    async def api_activate_title(
        body: dict,
        user_id: int = Depends(current_user_id),
    ):
        code = body.get("code")
        if not code:
            raise HTTPException(status_code=400, detail="Не указан код титула")

        async with async_session() as session:
            user = await _require_user(session, user_id)

            # Проверяем, что титул разблокирован.
            owned = await session.execute(
                select(UserTitle).where(
                    UserTitle.user_id == user.id,
                    UserTitle.title_code == code,
                )
            )
            if not owned.scalar_one_or_none():
                raise HTTPException(status_code=403, detail="Титул ещё не разблокирован")

            user.active_title_code = code
            await session.commit()
            return {"ok": True, "active_code": code}

    @app.get("/api/duels")
    async def api_duels(user_id: int = Depends(current_user_id)):
        async with async_session() as session:
            user = await _require_user(session, user_id)
            duels = await get_user_duels(session, user.id)
            stats = await get_duel_stats(session, user.id)
            return {"duels": duels, "stats": stats}

    @app.post("/api/duels/create")
    async def api_duel_create(
        body: dict,
        user_id: int = Depends(current_user_id),
    ):
        opponent_id = body.get("opponent_id")
        stake = body.get("stake", DUEL_DEFAULT_STAKE)
        if not opponent_id:
            raise HTTPException(status_code=400, detail="Не указан opponent_id")
        try:
            stake = int(stake)
        except (TypeError, ValueError):
            stake = DUEL_DEFAULT_STAKE
        async with async_session() as session:
            user = await _require_user(session, user_id)
            result = await create_duel(session, user, int(opponent_id), stake)
            await session.commit()
            if not result["ok"]:
                raise HTTPException(status_code=400, detail=result["error"])
            return {
                "ok": True,
                "duel_id": result["duel_id"],
                "task": {
                    "id": result["task"].id,
                    "text": result["task"].text,
                    "difficulty": result["task"].difficulty,
                    "skill": result["task"].skill,
                },
                "stake": result["stake"],
                "opponent": {
                    "id": result["opponent"].id,
                    "username": result["opponent"].username,
                },
            }

    @app.post("/api/duels/{duel_id}/accept")
    async def api_duel_accept(
        duel_id: int,
        user_id: int = Depends(current_user_id),
    ):
        async with async_session() as session:
            user = await _require_user(session, user_id)
            result = await accept_duel(session, user, duel_id)
            await session.commit()
            if not result["ok"]:
                raise HTTPException(status_code=400, detail=result["error"])
            return {"ok": True, "duel_id": result["duel_id"], "stake": result["stake"]}

    @app.post("/api/duels/{duel_id}/answer")
    async def api_duel_answer(
        duel_id: int,
        body: AnswerIn,
        user_id: int = Depends(current_user_id),
    ):
        answer = body.answer.strip()
        if not answer:
            raise HTTPException(status_code=400, detail="Ответ пустой")
        async with async_session() as session:
            user = await _require_user(session, user_id)
            result = await answer_duel(session, user, duel_id, answer)
            await session.commit()
            if not result["ok"]:
                raise HTTPException(status_code=400, detail=result["error"])
            return result

    @app.get("/api/duels/stats")
    async def api_duel_stats(user_id: int = Depends(current_user_id)):
        async with async_session() as session:
            user = await _require_user(session, user_id)
            stats = await get_duel_stats(session, user.id)
            return stats

    @app.get("/api/season")
    async def api_season(user_id: int = Depends(current_user_id)):
        async with async_session() as session:
            user = await _require_user(session, user_id)
            await ensure_season_defaults(session)

            result = await add_season_xp(session, user, 0)  # just get current state
            if not result["ok"]:
                raise HTTPException(status_code=404, detail=result["error"])

            return {
                "season_id": result["season_id"],
                "season_xp": result["season_xp"],
                "has_premium": result["has_premium"],
                "tiers": result["tiers"],
                "newly_unlocked": result["newly_unlocked"],
            }

    @app.post("/api/season/claim")
    async def api_season_claim(
        body: dict,
        user_id: int = Depends(current_user_id),
    ):
        tier_id = body.get("tier_id")
        if not tier_id:
            raise HTTPException(status_code=400, detail="Не указан tier_id")
        try:
            tier_id = int(tier_id)
        except (TypeError, ValueError):
            raise HTTPException(status_code=400, detail="Неверный tier_id")

        async with async_session() as session:
            user = await _require_user(session, user_id)
            result = await claim_season_tier(session, user, tier_id)
            await session.commit()
            if not result["ok"]:
                raise HTTPException(status_code=400, detail=result["error"])
            return result

    @app.post("/api/season/premium")
    async def api_season_premium(user_id: int = Depends(current_user_id)):
        async with async_session() as session:
            user = await _require_user(session, user_id)
            result = await buy_season_premium(session, user)
            await session.commit()
            if not result["ok"]:
                raise HTTPException(status_code=400, detail=result["error"])
            return result

    @app.get("/api/cards")
    async def api_cards(user_id: int = Depends(current_user_id)):
        async with async_session() as session:
            user = await _require_user(session, user_id)
            await ensure_cards_defaults(session)
            cards = await get_user_cards(session, user.id)
            stats = await get_collection_stats(session, user.id)
            return {"cards": cards, "stats": stats}

    app.include_router(economy_router)
    app.include_router(city_router)
    app.include_router(teacher_router)

    app.mount("/", StaticFiles(directory=STATIC_DIR, html=True), name="static")
    return app
