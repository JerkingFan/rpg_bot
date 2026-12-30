"""RPG-слой: персонаж, пепел, навыки, мастерство, квесты, магазин и боссы.

Главный принцип: RPG-награды выдаются только за реально решённые задачи.
Повторное решение той же задачи не даёт XP — иначе появляется ферма.
"""
from __future__ import annotations

import html
import random
from datetime import date, datetime, timedelta

from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from database.models import (
    User, Topic, Task, DailyAssignment, CompletedTask, SkillProgress,
    TopicProgress, Quest, UserQuest, Item, Inventory, BossFight,
    Title, UserTitle, Duel, DuelWin,
    Season, SeasonTier, UserSeasonProgress, SeasonClaim,
    Card, UserCard,
)
from services.answer_checker import check_answer
from services.gamification import (
    check_achievements, check_and_apply_level_up, update_streak, LEVEL_UP_XP,
)
from services.locks import user_lock
from utils.time import local_today, utcnow, period_key


# ─────────────────────────── Константы ───────────────────────────

RANKS = [
    (1, "Пепел"),
    (5, "Искра"),
    (10, "Пламя"),
    (15, "Феникс"),
    (25, "Апостол"),
]

RANK_ICONS = {
    "Пепел": "🌑",
    "Искра": "✨",
    "Пламя": "🔥",
    "Феникс": "🦅",
    "Апостол": "👑",
}

SKILLS = {
    "algebra": "Алгебра",
    "geometry": "Геометрия",
    "trigonometry": "Тригонометрия",
    "derivatives": "Производные",
}

SKILL_EMOJI = {
    "algebra": "🧮",
    "geometry": "📐",
    "trigonometry": "🌊",
    "derivatives": "📈",
}

XP_BY_DIFFICULTY = {"easy": 10, "medium": 15, "hard": 25}
COINS_BY_DIFFICULTY = {"easy": 5, "medium": 8, "hard": 12}

DAILY_XP_CAP = 120
DAILY_COIN_CAP = 40
DAILY_QUEST_GOAL = 3

BOSS_HP = 5
BOSS_HEARTS = 3
BOSS_TASKS = 7
BOSS_REWARD_XP = 100
BOSS_REWARD_COINS = 50
BOSS_MASTERY = 20
BOSS_REPLAY_MASTERY = 5

SPIN_SECTORS = [
    {"id": 0, "label": "+15 Пепла", "type": "coins", "value": 15, "icon": "🪶", "weight": 25},
    {"id": 1, "label": "+30 XP", "type": "xp", "value": 30, "icon": "✨", "weight": 20},
    {"id": 2, "label": "+1 Подсказка", "type": "item", "item_code": "hint", "value": 1, "icon": "💡", "weight": 15},
    {"id": 3, "label": "+30 Пепла", "type": "coins", "value": 30, "icon": "🪶", "weight": 15},
    {"id": 4, "label": "+50 XP", "type": "xp", "value": 50, "icon": "✨", "weight": 10},
    {"id": 5, "label": "+1 Заморозка", "type": "item", "item_code": "streak_freeze", "value": 1, "icon": "🧊", "weight": 8},
    {"id": 6, "label": "+50 Пепла", "type": "coins", "value": 50, "icon": "🪶", "weight": 5},
    {"id": 7, "label": "ДЖЕКПОТ!", "type": "jackpot", "value": 100, "icon": "👑", "weight": 2},
]
SPIN_PAID_COST = 20

# Игровой автомат: другие призы и своя механика — прокрут за правильный ответ.
SLOT_REWARDS = [
    {"id": 0, "symbol": "🍒", "label": "Вишня", "type": "coins", "value": 10, "weight": 28, "rarity": "common"},
    {"id": 1, "symbol": "🍋", "label": "Лимон", "type": "xp", "value": 15, "weight": 24, "rarity": "common"},
    {"id": 2, "symbol": "🔔", "label": "Колокол", "type": "coins", "value": 25, "weight": 18, "rarity": "uncommon"},
    {"id": 3, "symbol": "🎁", "label": "Подарок", "type": "item", "item_code": "hint", "value": 1, "weight": 12, "rarity": "uncommon"},
    {"id": 4, "symbol": "💎", "label": "Алмаз", "type": "xp", "value": 40, "weight": 8, "rarity": "rare"},
    {"id": 5, "symbol": "⭐", "label": "Звезда", "type": "item", "item_code": "avatar_star", "value": 1, "weight": 5, "rarity": "rare"},
    {"id": 6, "symbol": "🧊", "label": "Ледяной куб", "type": "item", "item_code": "streak_freeze", "value": 1, "weight": 3, "rarity": "epic"},
    {"id": 7, "symbol": "👑", "label": "Премиум на 24 часа", "type": "premium", "value": 1, "weight": 2, "rarity": "legendary"},
]

PREMIUM_ITEM_CODE = "premium_week"
PREMIUM_DAYS = 7
PREMIUM_XP_MULTIPLIER = 1.5
WRONG_PENALTY_RATE = 0.10

# Дуэли
DUEL_DEFAULT_STAKE = 10
DUEL_EXPIRE_MINUTES = 30
DUEL_TITLE_WINS_CONDITION = 10  # за 10 побед даём титул "Дуэлянт"



# ─────────────────────────── Вспомогательное ───────────────────────────

def premium_active(user: User, now: datetime | None = None) -> bool:
    """Активен ли премиум. Не меняет данные и безопасен для старых записей."""
    if not user.premium_until:
        return False
    return user.premium_until > (now or utcnow())


def premium_days_left(user: User, now: datetime | None = None) -> int:
    if not premium_active(user, now):
        return 0
    delta = user.premium_until - (now or utcnow())
    return max(0, delta.days + (1 if delta.seconds else 0))


def wrong_penalty_xp(task: Task) -> int:
    """−10% от базовой награды задания, минимум 1 XP."""
    base = XP_BY_DIFFICULTY.get(task.difficulty, 15)
    return max(1, int(base * WRONG_PENALTY_RATE))


def skill_for_topic(title: str | None) -> str:
    t = (title or "").lower()
    if "производн" in t or "дифференц" in t:
        return "derivatives"
    if any(x in t for x in ("тригон", "sin", "cos", "tg", "ctg", "синус", "косинус", "тангенс", "котангенс", "аркфункц")):
        return "trigonometry"
    if "геометр" in t:
        return "geometry"
    return "algebra"


def rank_for_level(level: int) -> str:
    title = RANKS[0][1]
    for min_level, rank_title in RANKS:
        if level >= min_level:
            title = rank_title
    return title


def next_rank_info(level: int) -> tuple[str | None, int | None, int | None]:
    """Следующий ранг и минимальный уровень для него.

    Возвращает (название, уровень, минимальный уровень текущего ранга).
    Для максимального ранга — (None, None, минимальный уровень).
    """
    current_min = RANKS[0][0]
    for min_level, title in RANKS:
        if level >= min_level:
            current_min = min_level
        else:
            return title, min_level, current_min
    return None, None, current_min


def rank_progress(user: User) -> dict:
    """Сколько XP осталось до следующего ранга и процент пути."""
    next_title, next_level, current_min = next_rank_info(user.level)
    xp_in_level = user.xp % LEVEL_UP_XP
    if next_level is None:
        return {
            "next_rank": None,
            "next_rank_icon": None,
            "next_rank_level": None,
            "xp_to_next_rank": 0,
            "rank_progress": 100,
        }
    levels_span = max(1, next_level - current_min)
    levels_done = (user.level - current_min) + xp_in_level / LEVEL_UP_XP
    return {
        "next_rank": next_title,
        "next_rank_icon": RANK_ICONS.get(next_title, "✨"),
        "next_rank_level": next_level,
        "xp_to_next_rank": max(
            0,
            (next_level - user.level) * LEVEL_UP_XP - xp_in_level,
        ),
        "rank_progress": max(
            0, min(100, int(round(levels_done / levels_span * 100))),
        ),
    }


def xp_bar(xp: int, width: int = 10) -> str:
    in_level = xp % LEVEL_UP_XP
    filled = min(width, in_level * width // LEVEL_UP_XP)
    return "█" * filled + "░" * (width - filled)


def mastery_bar(mastery: int, width: int = 10) -> str:
    mastery = max(0, min(100, mastery))
    filled = mastery * width // 100
    return "█" * filled + "░" * (width - filled)


def ensure_daily_reset(user: User) -> None:
    today = local_today()
    if user.daily_reset_date != today:
        user.daily_reset_date = today
        user.daily_xp = 0
        user.daily_coins = 0
    ensure_week_reset(user)


def week_start_for(day=None) -> date:
    day = day or local_today()
    return day - timedelta(days=day.weekday())


def ensure_week_reset(user: User) -> None:
    """Недельный XP сбрасывается в понедельник, не трогая общий XP."""
    monday = week_start_for()
    if user.week_start != monday:
        user.week_start = monday
        user.week_xp = 0


async def _first_clear(session: AsyncSession, user_id: int, task_id: int) -> bool:
    result = await session.execute(
        select(CompletedTask.id).where(
            CompletedTask.user_id == user_id,
            CompletedTask.task_id == task_id,
            CompletedTask.first_clear.is_(True),
        ).limit(1)
    )
    return result.scalar_one_or_none() is None


async def _get_skill(session: AsyncSession, user_id: int, skill: str) -> SkillProgress:
    result = await session.execute(
        select(SkillProgress).where(
            SkillProgress.user_id == user_id,
            SkillProgress.skill == skill,
        )
    )
    row = result.scalar_one_or_none()
    if row is None:
        row = SkillProgress(user_id=user_id, skill=skill, xp=0, level=1)
        session.add(row)
        await session.flush()
    return row


async def _add_skill_xp(session: AsyncSession, user_id: int, skill: str, amount: int) -> SkillProgress:
    row = await _get_skill(session, user_id, skill)
    row.xp += max(0, amount)
    row.level = row.xp // 100 + 1
    return row


async def _get_topic_progress(session: AsyncSession, user_id: int, topic_id: int) -> TopicProgress:
    result = await session.execute(
        select(TopicProgress).where(
            TopicProgress.user_id == user_id,
            TopicProgress.topic_id == topic_id,
        )
    )
    row = result.scalar_one_or_none()
    if row is None:
        row = TopicProgress(user_id=user_id, topic_id=topic_id, mastery=0, attempts=0, correct=0)
        session.add(row)
        await session.flush()
    return row


async def _register_topic_attempt(
    session: AsyncSession, user_id: int, topic_id: int, *, correct: bool, first_clear: bool, attempts: int
) -> TopicProgress:
    row = await _get_topic_progress(session, user_id, topic_id)
    row.attempts += 1
    if correct:
        row.correct += 1
        if first_clear:
            row.mastery = min(100, row.mastery + (10 if attempts <= 1 else 5))
    return row


# ─────────────────────────── Квесты и магазин ───────────────────────────

async def ensure_rpg_defaults(session: AsyncSession) -> None:
    """Создаёт базовые предметы и ежедневный квест, если их ещё нет."""
    items = [
        ("hint", "💡 Подсказка", "Показывает подсказку к задаче.", "💡", 15, "hint"),
        ("streak_freeze", "🧊 Заморозка стрика", "Сохраняет серию при одном пропуске.", "🧊", 50, "streak"),
        ("avatar_star", "⭐ Звёздный аватар", "Косметическая рамка для карточки героя.", "⭐", 100, "cosmetic"),
        ("frame_ash", "🌫 Рамка «Пепел»", "Пепельная рамка карточки воина.", "🌫", 80, "cosmetic"),
        ("frame_ember", "🔥 Рамка «Уголь»", "Багровая рамка карточки воина.", "🔥", 120, "cosmetic"),
        (PREMIUM_ITEM_CODE, "🔥 Премиум на 7 дней", "+50% XP за задания на неделю.", "🔥", 150, "premium"),
    ]
    for code, title, desc, emoji, price, effect in items:
        exists = (await session.execute(select(Item).where(Item.code == code))).scalar_one_or_none()
        if not exists:
            session.add(Item(
                code=code, title=title, description=desc,
                emoji=emoji, price=price, effect=effect,
            ))

    quest = (await session.execute(select(Quest).where(Quest.code == "daily_3"))).scalar_one_or_none()
    if not quest:
        session.add(Quest(
            code="daily_3",
            title="Квест дня",
            description="Реши 3 задачи и получи награду.",
            type="daily",
            goal_type="solve_tasks",
            goal_value=DAILY_QUEST_GOAL,
            reward_xp=20,
            reward_coins=15,
        ))
    await session.commit()
    await ensure_cards_defaults(session)
    await ensure_season_defaults(session)
    await ensure_titles_defaults(session)


async def ensure_titles_defaults(session: AsyncSession) -> None:
    """Создаёт базовые титулы, если их ещё нет."""
    base_titles = [
        ("novice", "🌱 Новичок", "Начало пути", "level", 1, "🌱"),
        ("apprentice", "📚 Ученик", "Достигнут 5 уровень", "level", 5, "📚"),
        ("adept", "🧙 Адепт", "Достигнут 10 уровень", "level", 10, "🧙"),
        ("phoenix", "🦅 Феникс", "Достигнут 15 уровень", "level", 15, "🦅"),
        ("apostle", "👑 Апостол", "Достигнут 25 уровень", "level", 25, "👑"),
        ("streak_starter", "⚡ Серийщик", "Стрик 3 дня подряд", "streak", 3, "⚡"),
        ("streak_master", "🔥 Неубиваемый", "Стрик 7 дней подряд", "streak", 7, "🔥"),
        ("task_grinder", "💪 Трудяга", "Выполнено 25 задач", "tasks", 25, "💪"),
        ("task_legend", "🏆 Легенда", "Выполнено 100 задач", "tasks", 100, "🏆"),
    ]
    for code, title, desc, cond_type, cond_val, emoji in base_titles:
        exists = (await session.execute(select(Title).where(Title.code == code))).scalar_one_or_none()
        if not exists:
            session.add(Title(
                code=code, title=title, description=desc,
                emoji=emoji, condition_type=cond_type, condition_value=cond_val,
            ))
    await session.commit()


async def check_and_award_titles(session: AsyncSession, user: User) -> list[Title]:
    """Проверяет условия и выдаёт новые титулы пользователю."""
    awarded: list[Title] = []

    # Собираем статистику пользователя
    completed_count = (
        await session.execute(
            select(func.count()).select_from(CompletedTask).where(
                CompletedTask.user_id == user.id
            )
        )
    ).scalar() or 0

    conditions = [
        ("level", user.level),
        ("streak", user.streak),
        ("tasks", completed_count),
    ]

    all_titles = list((await session.execute(select(Title).where(Title.is_active.is_(True)))).scalars().all())

    owned_result = await session.execute(
        select(UserTitle.title_code).where(UserTitle.user_id == user.id)
    )
    owned_codes = {row[0] for row in owned_result.fetchall()}

    for t in all_titles:
        if t.code in owned_codes:
            continue
        for cond_type, cond_value in conditions:
            if t.condition_type == cond_type and cond_value >= t.condition_value:
                session.add(UserTitle(user_id=user.id, title_code=t.code))
                awarded.append(t)
                owned_codes.add(t.code)
                break

    if awarded:
        await session.flush()

    return awarded
async def get_daily_quest(session: AsyncSession, user: User) -> tuple[Quest, UserQuest]:
    quest = (await session.execute(select(Quest).where(Quest.code == "daily_3"))).scalar_one_or_none()
    if not quest:
        quest = Quest(
            code="daily_3", title="Квест дня",
            description="Реши 3 задачи и получи награду.",
            type="daily", goal_type="solve_tasks", goal_value=DAILY_QUEST_GOAL,
            reward_xp=20, reward_coins=15,
        )
        session.add(quest)
        await session.flush()

    key = period_key()
    result = await session.execute(
        select(UserQuest).where(
            UserQuest.user_id == user.id,
            UserQuest.quest_id == quest.id,
            UserQuest.period_key == key,
        )
    )
    uq = result.scalar_one_or_none()
    if uq is None:
        uq = UserQuest(user_id=user.id, quest_id=quest.id, period_key=key, progress=0)
        session.add(uq)
        await session.flush()
    return quest, uq


async def progress_daily_quest(session: AsyncSession, user: User, amount: int = 1) -> dict | None:
    quest, uq = await get_daily_quest(session, user)
    if uq.claimed_at is not None:
        return None

    uq.progress = min(quest.goal_value, uq.progress + amount)
    if uq.progress < quest.goal_value:
        return None

    uq.completed_at = utcnow()
    uq.claimed_at = utcnow()
    user.xp += quest.reward_xp
    user.coins += quest.reward_coins
    user.daily_xp += quest.reward_xp
    user.daily_coins += quest.reward_coins
    user.week_xp += quest.reward_xp
    await check_and_apply_level_up(user)
    return {
        "title": quest.title,
        "xp": quest.reward_xp,
        "coins": quest.reward_coins,
        "progress": uq.progress,
        "goal": quest.goal_value,
    }


async def buy_item(session: AsyncSession, user: User, code: str) -> dict:
    """Покупка с сериализацией: два клика не спишут пепел дважды."""
    async with user_lock(user.id):
        await session.refresh(user)
        return await _buy_item_locked(session, user, code)


async def _buy_item_locked(session: AsyncSession, user: User, code: str) -> dict:
    item = (await session.execute(
        select(Item).where(Item.code == code, Item.is_active.is_(True))
    )).scalar_one_or_none()
    if not item:
        return {"ok": False, "error": "Такого предмета нет."}
    if user.coins < item.price:
        return {"ok": False, "error": f"Не хватает пепла: нужно {item.price}, у тебя {user.coins}."}

    user.coins -= item.price

    # Премиум не кладём в инвентарь: он продлевает срок действия.
    if item.effect == "premium":
        now = utcnow()
        base = user.premium_until if user.premium_until and user.premium_until > now else now
        user.premium_until = base + timedelta(days=PREMIUM_DAYS)
        return {"ok": True, "item": item, "premium_until": user.premium_until}

    inv = (await session.execute(
        select(Inventory).where(
            Inventory.user_id == user.id,
            Inventory.item_id == item.id,
        )
    )).scalar_one_or_none()
    if inv:
        inv.quantity += 1
    else:
        session.add(Inventory(user_id=user.id, item_id=item.id, quantity=1))
    return {"ok": True, "item": item}


async def _take_inventory_item(session: AsyncSession, user_id: int, code: str) -> Item | None:
    result = await session.execute(
        select(Inventory, Item)
        .join(Item, Item.id == Inventory.item_id)
        .where(Inventory.user_id == user_id, Item.code == code, Inventory.quantity > 0)
        .limit(1)
    )
    row = result.first()
    if not row:
        return None
    inv, item = row
    inv.quantity -= 1
    return item


async def use_hint(session: AsyncSession, user: User, assignment: DailyAssignment, task: Task) -> dict:
    async with user_lock(user.id):
        await session.refresh(user)
        await session.refresh(assignment)
        if assignment.is_completed:
            return {"ok": False, "error": "Задание уже закрыто."}
        return await _use_hint_locked(session, user, assignment, task)


async def _use_hint_locked(session: AsyncSession, user: User, assignment: DailyAssignment, task: Task) -> dict:
    if assignment.used_hint:
        return {"ok": False, "error": "Подсказка к этой задаче уже использована."}

    item = await _take_inventory_item(session, user.id, "hint")
    paid_with = "item"
    price = 0
    if item is None:
        hint_item = (await session.execute(
            select(Item).where(Item.code == "hint", Item.is_active.is_(True))
        )).scalar_one_or_none()
        price = hint_item.price if hint_item else 15
        if user.coins < price:
            return {"ok": False, "error": f"Нужно {price} пепла или предмет «Подсказка»."}
        user.coins -= price
        paid_with = "coins"

    assignment.used_hint = True
    generic = {
        "algebra": "Выпиши, что дано, и попробуй свести выражение к более простому виду.",
        "geometry": "Нарисуй чертёж и отметь на нём все известные величины.",
        "trigonometry": "Вспомни основные тождества и приведи всё к одной функции.",
        "derivatives": "Проверь, какое правило дифференцирования здесь применимо.",
    }.get(task.skill or "algebra", "Разбей задачу на маленькие шаги и запиши, что уже известно.")
    hint = task.hint or generic
    return {"ok": True, "hint": hint, "paid_with": paid_with, "price": price}


# ─────────────────────────── Завершение задачи ───────────────────────────

async def complete_task(
    session: AsyncSession,
    user: User,
    task: Task,
    assignment: DailyAssignment,
    *,
    source: str = "daily",
    manual: bool = False,
) -> dict:
    """Начисляет награду ровно один раз, даже при двойной отправке."""
    async with user_lock(user.id):
        await session.refresh(user)
        await session.refresh(assignment)
        if assignment.is_completed:
            return {
                "earned_xp": 0,
                "earned_coins": 0,
                "first_clear": False,
                "manual": manual,
                "premium_active": premium_active(user),
                "skill": task.skill or "algebra",
                "skill_level": 1,
                "mastery": 0,
                "leveled_up": False,
                "new_level": user.level,
                "awarded_achievements": [],
                "quest_reward": None,
                "slot_spin_earned": 0,
                "already_completed": True,
            }
        return await _complete_task_locked(
            session, user, task, assignment, source=source, manual=manual,
        )


async def _complete_task_locked(
    session: AsyncSession,
    user: User,
    task: Task,
    assignment: DailyAssignment,
    *,
    source: str = "daily",
    manual: bool = False,
) -> dict:
    """Начисляет награду за правильное решение и обновляет весь RPG-прогресс."""
    ensure_daily_reset(user)

    first = await _first_clear(session, user.id, task.id)
    base_xp = XP_BY_DIFFICULTY.get(task.difficulty, 15)
    base_coins = COINS_BY_DIFFICULTY.get(task.difficulty, 8)

    if first:
        xp = base_xp
        coins = base_coins
    else:
        # Повтор — это практика, а не фарм.
        xp = 0
        coins = 2

    if assignment.used_hint:
        xp = int(xp * 0.7)
        coins = int(coins * 0.7)

    premium = premium_active(user)
    if premium and xp > 0:
        xp = int(xp * PREMIUM_XP_MULTIPLIER)

    xp = max(0, min(xp, DAILY_XP_CAP - user.daily_xp))
    coins = max(0, min(coins, DAILY_COIN_CAP - user.daily_coins))

    level_before = user.level
    user.xp += xp
    user.daily_xp += xp
    user.week_xp += xp
    user.coins += coins
    user.daily_coins += coins

    # Заморозка стрика: если пропущен ровно один день, предмет сохраняет серию.
    today = local_today()
    if (
        user.streak > 0
        and user.last_completed_date == today - timedelta(days=2)
        and await _take_inventory_item(session, user.id, "streak_freeze")
    ):
        user.last_completed_date = today - timedelta(days=1)

    await update_streak(user)

    skill = task.skill or "algebra"
    skill_row = await _add_skill_xp(session, user.id, skill, xp)
    topic_row = await _register_topic_attempt(
        session, user.id, task.topic_id,
        correct=True, first_clear=first,
        attempts=max(1, assignment.attempts),
    )

    session.add(CompletedTask(
        user_id=user.id,
        task_id=task.id,
        xp_earned=xp,
        attempts=max(1, assignment.attempts),
        used_hint=assignment.used_hint,
        first_clear=first,
        source=source,
        skill=skill,
        coins_earned=coins,
    ))

    await check_and_apply_level_up(user)
    completed_count = (
        await session.execute(
            select(func.count()).select_from(CompletedTask).where(
                CompletedTask.user_id == user.id,
                CompletedTask.first_clear.is_(True),
            )
        )
    ).scalar() or 0
    awarded = await check_achievements(session, user, completed_count)
    # Достижения могут дать XP — пересчитываем уровень ещё раз.
    await check_and_apply_level_up(user)

    # Выдаём новые титулы за выполненные условия.
    new_titles = await check_and_award_titles(session, user)

    # Начисляем XP в сезон и проверяем карточки.
    season_result = await add_season_xp(session, user, xp)
    new_cards = await check_card_conditions(
        session, user,
        task=task,
        topic_id=task.topic_id,
        mastery=topic_row.mastery if topic_row else None,
    )

    quest_reward = await progress_daily_quest(session, user)

    assignment.is_completed = True
    assignment.is_correct = True
    assignment.completed_at = utcnow()
    assignment.answered_at = utcnow()
    # Правильный ответ даёт жетон прокрута игрового автомата.
    user.slot_spins = int(user.slot_spins or 0) + 1

    return {
        "earned_xp": xp,
        "earned_coins": coins,
        "first_clear": first,
        "manual": manual,
        "premium_active": premium,
        "skill": skill,
        "skill_level": skill_row.level,
        "mastery": topic_row.mastery,
        "leveled_up": user.level > level_before,
        "new_level": user.level,
        "awarded_achievements": awarded,
        "new_titles": [t.title for t in new_titles],
        "season_xp": season_result.get("season_xp", 0) if season_result.get("ok") else 0,
        "season_newly_unlocked": season_result.get("newly_unlocked", []) if season_result.get("ok") else [],
        "new_cards": new_cards,
        "quest_reward": quest_reward,
        "slot_spin_earned": 1,
    }


async def register_wrong_attempt(
    session: AsyncSession,
    user: User,
    assignment: DailyAssignment,
    task: Task,
    student_answer: str,
    *,
    max_attempts: int = 1,
) -> dict:
    async with user_lock(user.id):
        await session.refresh(user)
        await session.refresh(assignment)
        if assignment.is_completed:
            return {
                "final": True,
                "attempts": assignment.attempts,
                "remaining": 0,
                "penalty_xp": 0,
                "already_completed": True,
            }
        return await _register_wrong_attempt_locked(
            session, user, assignment, task, student_answer,
            max_attempts=max_attempts,
        )


async def _register_wrong_attempt_locked(
    session: AsyncSession,
    user: User,
    assignment: DailyAssignment,
    task: Task,
    student_answer: str,
    *,
    max_attempts: int = 1,
) -> dict:
    ensure_daily_reset(user)
    assignment.attempts += 1
    assignment.student_answer = student_answer
    assignment.answered_at = utcnow()

    final = assignment.attempts >= max_attempts
    penalty = 0
    if final:
        assignment.is_completed = True
        assignment.is_correct = False
        assignment.completed_at = utcnow()
        penalty = min(wrong_penalty_xp(task), user.xp)
        if penalty:
            user.xp -= penalty
            user.daily_xp = max(0, user.daily_xp - penalty)
            user.week_xp = max(0, user.week_xp - penalty)
        assignment.penalty_xp = penalty

    await _register_topic_attempt(
        session, user.id, task.topic_id,
        correct=False, first_clear=False, attempts=assignment.attempts,
    )
    return {
        "final": final,
        "attempts": assignment.attempts,
        "remaining": max(0, max_attempts - assignment.attempts),
        "penalty_xp": penalty,
    }


async def submit_for_review(
    session: AsyncSession,
    user: User,
    assignment: DailyAssignment,
    task: Task,
    student_answer: str,
) -> bool:
    async with user_lock(user.id):
        await session.refresh(user)
        await session.refresh(assignment)
        if assignment.is_completed:
            return False
        await _submit_for_review_locked(
            session, user, assignment, task, student_answer,
        )
        return True


async def _submit_for_review_locked(
    session: AsyncSession,
    user: User,
    assignment: DailyAssignment,
    task: Task,
    student_answer: str,
) -> None:
    """Задача без эталонного ответа: не даём XP, отправляем учителю."""
    ensure_daily_reset(user)
    assignment.student_answer = student_answer
    assignment.attempts += 1
    assignment.is_completed = True
    assignment.is_correct = None
    assignment.completed_at = utcnow()
    assignment.answered_at = utcnow()


async def award_bonus(session: AsyncSession, user: User, xp: int = 0, coins: int = 0) -> dict:
    """Бонус от учителя: без CompletedTask, чтобы не накручивать достижения."""
    async with user_lock(user.id):
        await session.refresh(user)
        return await _award_bonus_locked(session, user, xp=xp, coins=coins)


async def _award_bonus_locked(session: AsyncSession, user: User, xp: int = 0, coins: int = 0) -> dict:
    ensure_daily_reset(user)
    level_before = user.level
    user.xp += max(0, xp)
    user.coins += max(0, coins)
    user.week_xp += max(0, xp)
    await check_and_apply_level_up(user)
    return {"xp": xp, "coins": coins, "leveled_up": user.level > level_before, "new_level": user.level}


# ─────────────────────────── Босс ───────────────────────────

async def start_boss(session: AsyncSession, user: User) -> dict:
    async with user_lock(user.id):
        await session.refresh(user)
        return await _start_boss_locked(session, user)


async def _start_boss_locked(session: AsyncSession, user: User) -> dict:
    if not user.current_topic_id:
        return {"ok": False, "error": "Сначала нужно, чтобы учитель назначил тему."}

    active = (await session.execute(
        select(BossFight).where(
            BossFight.user_id == user.id,
            BossFight.status == "active",
            BossFight.topic_id == user.current_topic_id,
        ).order_by(BossFight.id.desc()).limit(1)
    )).scalar_one_or_none()
    if active:
        return {"ok": True, "fight": active, "resumed": True}

    topic = await session.get(Topic, user.current_topic_id)
    if not topic:
        return {"ok": False, "error": "Тема не найдена."}

    tasks = list((await session.execute(
        select(Task)
        .where(
            Task.topic_id == topic.id,
            (Task.target_user_id.is_(None) | (Task.target_user_id == user.id)),
            Task.answer.isnot(None),
            Task.answer != "",
        )
        .order_by(func.random())
        .limit(BOSS_TASKS)
    )).scalars().all())
    if len(tasks) < 3:
        return {"ok": False, "error": "В теме слишком мало задач для босса."}

    fight = BossFight(
        user_id=user.id,
        topic_id=topic.id,
        hp=min(BOSS_HP, len(tasks)),
        hearts=BOSS_HEARTS,
        task_ids=",".join(str(t.id) for t in tasks),
        current_index=0,
        status="active",
    )
    session.add(fight)
    await session.flush()
    return {"ok": True, "fight": fight, "resumed": False}


async def boss_current_task(session: AsyncSession, fight: BossFight) -> Task | None:
    ids = [int(x) for x in (fight.task_ids or "").split(",") if x.strip()]
    if fight.current_index >= len(ids):
        return None
    return await session.get(Task, ids[fight.current_index])


async def _boss_already_won(session: AsyncSession, user_id: int, topic_id: int) -> bool:
    result = await session.execute(
        select(BossFight.id).where(
            BossFight.user_id == user_id,
            BossFight.topic_id == topic_id,
            BossFight.status == "won",
        ).limit(1)
    )
    return result.scalar_one_or_none() is not None


async def answer_boss(
    session: AsyncSession,
    user: User,
    fight: BossFight,
    student_answer: str,
) -> dict:
    async with user_lock(user.id):
        await session.refresh(user)
        await session.refresh(fight)
        if fight.status != "active":
            return {"ok": False, "error": "Этот бой уже завершён."}
        return await _answer_boss_locked(session, user, fight, student_answer)


async def _answer_boss_locked(
    session: AsyncSession,
    user: User,
    fight: BossFight,
    student_answer: str,
) -> dict:
    if fight.topic_id != user.current_topic_id:
        return {"ok": False, "error": "Тема изменилась. Открой бой заново."}
    if fight.status != "active":
        return {"ok": False, "error": "Этот бой уже завершён."}
    ensure_daily_reset(user)

    task = await boss_current_task(session, fight)
    if task is None:
        fight.status = "lost"
        fight.finished_at = utcnow()
        return {"ok": True, "status": "lost", "reason": "Задачи закончились."}

    is_correct, reason = check_answer(student_answer, task.answer or "")
    if is_correct:
        fight.hp -= 1
    else:
        fight.hearts -= 1
    fight.current_index += 1

    if fight.hp <= 0:
        # Считаем до смены статуса: иначе autoflush сделает текущий бой
        # «уже победным» и первая победа получит уменьшенную награду.
        first_win = not await _boss_already_won(session, user.id, fight.topic_id)
        fight.status = "won"
        fight.finished_at = utcnow()
        premium = premium_active(user)
        if first_win:
            reward_xp = BOSS_REWARD_XP
            reward_coins = BOSS_REWARD_COINS
            if premium:
                reward_xp = int(reward_xp * PREMIUM_XP_MULTIPLIER)
            user.xp += reward_xp
            user.coins += reward_coins
            user.week_xp += reward_xp
            await _add_skill_xp(
                session, user.id,
                skill_for_topic((await session.get(Topic, fight.topic_id)).title),
                reward_xp // 2,
            )
            mastery_gain = BOSS_MASTERY
        else:
            # Повторная победа — только тренировка и мастерство.
            # Иначе босса можно переигрывать и бесконечно фармить XP.
            reward_xp = 0
            reward_coins = 0
            mastery_gain = BOSS_REPLAY_MASTERY

        progress = await _get_topic_progress(session, user.id, fight.topic_id)
        progress.mastery = min(100, progress.mastery + mastery_gain)
        if first_win:
            await check_and_apply_level_up(user)
        return {
            "ok": True, "status": "won", "task": task, "is_correct": True,
            "reward_xp": reward_xp, "reward_coins": reward_coins,
            "first_win": first_win, "new_level": user.level,
            "premium_active": premium and first_win,
            "practice": not first_win,
        }

    if fight.hearts <= 0:
        fight.status = "lost"
        fight.finished_at = utcnow()
        return {"ok": True, "status": "lost", "task": task, "is_correct": is_correct, "reason": "Сердца закончились."}

    ids = [int(x) for x in (fight.task_ids or "").split(",") if x.strip()]
    if fight.current_index >= len(ids):
        fight.status = "lost"
        fight.finished_at = utcnow()
        return {"ok": True, "status": "lost", "task": task, "is_correct": is_correct, "reason": "Босс выстоял."}

    next_task = await boss_current_task(session, fight)
    return {
        "ok": True, "status": "active", "task": task, "is_correct": is_correct,
        "reason": reason, "next_task": next_task,
        "hp": fight.hp, "hearts": fight.hearts,
    }


# ─────────────────────────── Карточка и карта ───────────────────────────

async def hero_card(session: AsyncSession, user: User) -> str:
    ensure_daily_reset(user)
    quest, uq = await get_daily_quest(session, user)

    skills = list((await session.execute(
        select(SkillProgress).where(SkillProgress.user_id == user.id)
    )).scalars().all())
    by_skill = {s.skill: s for s in skills}

    topic = await session.get(Topic, user.current_topic_id) if user.current_topic_id else None
    topic_progress = None
    if topic:
        topic_progress = (await session.execute(
            select(TopicProgress).where(
                TopicProgress.user_id == user.id,
                TopicProgress.topic_id == topic.id,
            )
        )).scalar_one_or_none()

    lines = [
        f"🧙 <b>{html.escape(user.username or str(user.id))}</b>",
        f"🏅 Ранг: <b>{RANK_ICONS.get(rank_for_level(user.level), '🌑')} {rank_for_level(user.level)}</b>",
        f"⭐ Уровень: <b>{user.level}</b>   💠 XP: <b>{user.xp}</b>",
        f"<code>{xp_bar(user.xp)}</code> {user.xp % LEVEL_UP_XP}/{LEVEL_UP_XP}",
        f"🪶 Пепел: <b>{user.coins}</b>   🔥 Стрик: <b>{user.streak}</b> дн.",
    ]
    if premium_active(user):
        lines.append(
            f"🔥 <i>Премиум активен: +50% XP ещё {premium_days_left(user)} дн.</i>"
        )

    star = (await session.execute(
        select(Inventory.id)
        .join(Item, Item.id == Inventory.item_id)
        .where(
            Inventory.user_id == user.id,
            Item.code == "avatar_star",
            Inventory.quantity > 0,
        )
        .limit(1)
    )).scalar_one_or_none()
    if star is not None:
        lines.append("⭐ <i>Звёздный аватар активен</i>")

    if topic:
        mastery = topic_progress.mastery if topic_progress else 0
        lines.append(
            f"\n🗺 Локация: <b>{html.escape(topic.title)}</b>\n"
            f"<code>{mastery_bar(mastery)}</code> {mastery}% мастерства"
        )

    lines.append("\n<b>Навыки:</b>")
    for code, title in SKILLS.items():
        row = by_skill.get(code)
        lvl = row.level if row else 1
        xp = row.xp if row else 0
        lines.append(f"{SKILL_EMOJI[code]} {title}: ур. <b>{lvl}</b> ({xp} XP)")

    lines.append(
        f"\n🎯 <b>{html.escape(quest.title)}</b>: {uq.progress}/{quest.goal_value}\n"
        f"Награда: +{quest.reward_xp} XP, +{quest.reward_coins} 🪶"
    )
    return "\n".join(lines)


async def map_data(
    session: AsyncSession,
    user: User,
    page: int | None = None,
    per_page: int = 10,
) -> dict:
    """Постраничная карта: все темы доступны, а не только окно вокруг текущей."""
    topics = list((await session.execute(
        select(Topic).order_by(Topic.order_index, Topic.id)
    )).scalars().all())
    if not topics:
        return {"rows": [], "page": 0, "pages": 1, "total": 0}

    current_idx = 0
    if user.current_topic_id:
        for i, t in enumerate(topics):
            if t.id == user.current_topic_id:
                current_idx = i
                break

    total = len(topics)
    pages = max(1, (total + per_page - 1) // per_page)
    if page is None:
        page = current_idx // per_page
    page = max(0, min(page, pages - 1))

    chunk = topics[page * per_page:(page + 1) * per_page]

    progress_rows = list((await session.execute(
        select(TopicProgress).where(TopicProgress.user_id == user.id)
    )).scalars().all())
    progress_by_topic = {p.topic_id: p for p in progress_rows}

    result = []
    for t in chunk:
        p = progress_by_topic.get(t.id)
        mastery = p.mastery if p else 0
        if t.id == user.current_topic_id:
            status = "current"
        elif mastery >= 70:
            status = "mastered"
        elif mastery > 0:
            status = "in_progress"
        else:
            status = "available"
        result.append({
            "id": t.id, "title": t.title, "emoji": t.emoji or "📚",
            "mastery": mastery, "status": status,
        })
    return {"rows": result, "page": page, "pages": pages, "total": total}


def map_text(data: dict) -> str:
    rows = data.get("rows") or []
    if not rows:
        return "🗺 Карта пуста. Учитель ещё не создал темы."

    lines = [
        "🗺 <b>Карта знаний</b>",
        f"📚 Всего тем: <b>{data['total']}</b> · "
        f"страница <b>{data['page'] + 1}/{data['pages']}</b>\n",
    ]
    for row in rows:
        mark = {
            "current": "📍",
            "mastered": "✅",
            "in_progress": "🔸",
            "available": "🌫",
        }.get(row["status"], "🌫")
        lines.append(
            f"{mark} {row['emoji']} <b>{html.escape(row['title'])}</b>\n"
            f"   <code>{mastery_bar(row['mastery'])}</code> {row['mastery']}%"
        )
    return "\n".join(lines)


async def spin_wheel(session: AsyncSession, user: User, paid: bool = False) -> dict:
    async with user_lock(user.id):
        await session.refresh(user)
        return await _spin_wheel_locked(session, user, paid)


async def _spin_wheel_locked(session: AsyncSession, user: User, paid: bool) -> dict:
    today = local_today()
    is_free = user.last_spin_date != today

    if not is_free and not paid:
        return {
            "ok": False,
            "error": f"Бесплатный прокрут уже использован сегодня. Платный прокрут стоит {SPIN_PAID_COST} 🪶.",
            "can_buy": True,
            "cost": SPIN_PAID_COST,
        }

    if not is_free and paid:
        if user.coins < SPIN_PAID_COST:
            return {
                "ok": False,
                "error": f"Не хватает пепла! Прокрут стоит {SPIN_PAID_COST} 🪶, а у тебя {user.coins} 🪶.",
            }
        user.coins -= SPIN_PAID_COST

    weights = [s["weight"] for s in SPIN_SECTORS]
    chosen_sector = random.choices(SPIN_SECTORS, weights=weights, k=1)[0]

    if is_free:
        user.last_spin_date = today

    reward_type = chosen_sector["type"]
    val = chosen_sector["value"]

    xp_gained = 0
    coins_gained = 0
    item_gained = None

    if reward_type == "coins":
        user.coins += val
        coins_gained = val
    elif reward_type == "xp":
        user.xp += val
        user.week_xp = (user.week_xp or 0) + val
        user.daily_xp += val
        xp_gained = val
        await check_and_apply_level_up(user)
    elif reward_type == "item":
        item_code = chosen_sector["item_code"]
        item_gained = item_code
        item = (await session.execute(
            select(Item).where(Item.code == item_code)
        )).scalar_one_or_none()
        if item:
            inv = (await session.execute(
                select(Inventory).where(
                    Inventory.user_id == user.id,
                    Inventory.item_id == item.id,
                )
            )).scalar_one_or_none()
            if inv:
                inv.quantity += 1
            else:
                session.add(Inventory(user_id=user.id, item_id=item.id, quantity=1))
    elif reward_type == "jackpot":
        user.coins += val
        user.xp += val
        user.week_xp = (user.week_xp or 0) + val
        user.daily_xp += val
        coins_gained = val
        xp_gained = val
        await check_and_apply_level_up(user)

    return {
        "ok": True,
        "sector": chosen_sector,
        "is_free": is_free,
        "coins": user.coins,
        "xp": user.xp,
        "xp_gained": xp_gained,
        "coins_gained": coins_gained,
        "item_gained": item_gained,
        "can_spin_free": False,
        "next_spin_paid_cost": SPIN_PAID_COST,
    }


async def spin_slot_machine(session: AsyncSession, user: User) -> dict:
    """Прокрут игрового автомата за жетон, полученный за правильный ответ."""
    async with user_lock(user.id):
        await session.refresh(user)
        spins = int(user.slot_spins or 0)
        if spins <= 0:
            return {
                "ok": False,
                "error": "Нет жетонов прокрута. Ответь правильно на задание, чтобы получить прокрут.",
            }

        user.slot_spins = spins - 1
        weights = [reward["weight"] for reward in SLOT_REWARDS]
        reward = random.choices(SLOT_REWARDS, weights=weights, k=1)[0]
        reward_type = reward["type"]
        value = reward["value"]

        xp_gained = 0
        coins_gained = 0
        item_gained = None
        premium_gained = False

        if reward_type == "coins":
            user.coins += value
            coins_gained = value
        elif reward_type == "xp":
            user.xp += value
            user.week_xp = (user.week_xp or 0) + value
            user.daily_xp += value
            xp_gained = value
            await check_and_apply_level_up(user)
        elif reward_type == "item":
            item_code = reward["item_code"]
            item_gained = item_code
            item = (await session.execute(
                select(Item).where(Item.code == item_code)
            )).scalar_one_or_none()
            if item:
                inv = (await session.execute(
                    select(Inventory).where(
                        Inventory.user_id == user.id,
                        Inventory.item_id == item.id,
                    )
                )).scalar_one_or_none()
                if inv:
                    inv.quantity += 1
                else:
                    session.add(Inventory(user_id=user.id, item_id=item.id, quantity=1))
        elif reward_type == "premium":
            now = utcnow()
            base = user.premium_until if user.premium_until and user.premium_until > now else now
            user.premium_until = base + timedelta(days=1)
            premium_gained = True

        return {
            "ok": True,
            "reward": reward,
            "spins": user.slot_spins,
            "coins": user.coins,
            "xp": user.xp,
            "level": user.level,
            "xp_gained": xp_gained,
            "coins_gained": coins_gained,
            "item_gained": item_gained,
            "premium_gained": premium_gained,
            "premium_until": user.premium_until.isoformat() if user.premium_until else None,
        }


# ─────────────────────────── Дуэли ───────────────────────────

async def create_duel(session: AsyncSession, challenger: User, opponent_id: int, stake: int) -> dict:
    """Создаёт дуэль: Challenger вызывает Opponent на поединок."""
    async with user_lock(challenger.id):
        await session.refresh(challenger)
        return await _create_duel_locked(session, challenger, opponent_id, stake)


async def _create_duel_locked(session: AsyncSession, challenger: User, opponent_id: int, stake: int) -> dict:
    if stake < 1:
        return {"ok": False, "error": "Ставка должна быть больше 0."}
    if challenger.coins < stake:
        return {"ok": False, "error": f"Не хватает пепла: нужно {stake} 🪶, у тебя {challenger.coins} 🪶."}

    opponent = await session.get(User, opponent_id)
    if not opponent:
        return {"ok": False, "error": "Игрок не найден."}
    if opponent.role != "student":
        return {"ok": False, "error": "Можно duel только с учеником."}
    if opponent_id == challenger.id:
        return {"ok": False, "error": "Нельзя вызвать себя на поединок."}

    # Проверяем, нет ли уже активной дуэли между ними
    existing = await session.execute(
        select(Duel).where(
            ((Duel.challenger_id == challenger.id) & (Duel.opponent_id == opponent_id)) |
            ((Duel.challenger_id == opponent_id) & (Duel.opponent_id == challenger.id)),
            Duel.status.in_(("pending", "accepted")),
        )
    )
    if existing.scalar_one_or_none():
        return {"ok": False, "error": "Между вами уже есть активная дуэль."}

    # Списываем ставку у инициатора
    challenger.coins -= stake

    # Выбираем случайную задачу (не босс, с эталонным ответом)
    task = await _pick_duel_task(session)
    if not task:
        challenger.coins += stake  # возвращаем ставку
        return {"ok": False, "error": "Нет подходящих задач для дуэли."}

    duel = Duel(
        challenger_id=challenger.id,
        opponent_id=opponent_id,
        task_id=task.id,
        stake_coins=stake,
        status="pending",
    )
    session.add(duel)
    await session.flush()

    return {
        "ok": True,
        "duel_id": duel.id,
        "task": task,
        "stake": stake,
        "opponent": opponent,
    }


async def accept_duel(session: AsyncSession, user: User, duel_id: int) -> dict:
    """Принять вызов на дуэль."""
    async with user_lock(user.id):
        await session.refresh(user)
        return await _accept_duel_locked(session, user, duel_id)


async def _accept_duel_locked(session: AsyncSession, user: User, duel_id: int) -> dict:
    duel = await session.get(Duel, duel_id)
    if not duel:
        return {"ok": False, "error": "Дуэль не найдена."}
    if duel.status != "pending":
        return {"ok": False, "error": "Дуэль уже неактивна."}
    if duel.opponent_id != user.id:
        return {"ok": False, "error": "Это не ваш вызов."}

    if user.coins < duel.stake_coins:
        return {"ok": False, "error": f"Не хватает пепла на ставку {duel.stake_coins} 🪶."}

    user.coins -= duel.stake_coins
    duel.status = "accepted"
    await session.flush()

    return {
        "ok": True,
        "duel_id": duel.id,
        "task_id": duel.task_id,
        "stake": duel.stake_coins,
        "opponent_id": duel.challenger_id,
    }


async def answer_duel(
    session: AsyncSession, user: User, duel_id: int, student_answer: str
) -> dict:
    """Ответить на задачу в дуэли."""
    async with user_lock(user.id):
        await session.refresh(user)
        return await _answer_duel_locked(session, user, duel_id, student_answer)


async def _answer_duel_locked(
    session: AsyncSession, user: User, duel_id: int, student_answer: str
) -> dict:
    duel = await session.get(Duel, duel_id)
    if not duel:
        return {"ok": False, "error": "Дуэль не найдена."}
    if duel.status != "accepted":
        return {"ok": False, "error": "Дуэль не принята или уже завершена."}
    if user.id not in (duel.challenger_id, duel.opponent_id):
        return {"ok": False, "error": "Вы не участник этой дуэли."}

    task = await session.get(Task, duel.task_id)
    if not task:
        return {"ok": False, "error": "Задача дуэли не найдена."}

    is_correct, _reason = check_answer(student_answer, task.answer or "")
    now = utcnow()

    if user.id == duel.challenger_id:
        duel.challenger_answer = student_answer.strip()
        duel.challenger_correct = is_correct
        duel.challenger_answered_at = now
    else:
        duel.opponent_answer = student_answer.strip()
        duel.opponent_correct = is_correct
        duel.opponent_answered_at = now

    # Если оба ответили — подводим итог.
    if duel.challenger_answered_at and duel.opponent_answered_at:
        return await _finish_duel(session, duel)

    return {
        "ok": True,
        "status": "waiting_opponent",
        "is_correct": is_correct,
        "message": "Ваш ответ принят. Ждём соперника.",
    }


async def _finish_duel(session: AsyncSession, duel: Duel) -> dict:
    """Подсчитывает результат дуэли после ответов обоих."""
    stake = duel.stake_coins
    challenger = await session.get(User, duel.challenger_id)
    opponent = await session.get(User, duel.opponent_id)

    c_correct = duel.challenger_correct or False
    o_correct = duel.opponent_correct or False
    c_time = duel.challenger_answered_at
    o_time = duel.opponent_answered_at

    # Определяем победителя
    winner_id = None
    if c_correct and o_correct:
        # Оба правильно — быстрее wins
        if c_time and o_time:
            winner_id = duel.challenger_id if c_time < o_time else duel.opponent_id
        elif c_time:
            winner_id = duel.challenger_id
        elif o_time:
            winner_id = duel.opponent_id
        else:
            winner_id = None  # ничья
    elif c_correct:
        winner_id = duel.challenger_id
    elif o_correct:
        winner_id = duel.opponent_id
    # иначе никто не правильно — ничья

    duel.winner_id = winner_id
    duel.status = "finished"
    duel.finished_at = utcnow()

    # Начисления
    result = {"ok": True, "status": "finished", "winner_id": winner_id, "stake": stake}

    if winner_id:
        winner = await session.get(User, winner_id)
        loser_id = duel.opponent_id if winner_id == duel.challenger_id else duel.challenger_id
        winner.coins += stake * 2  # возвращаем свою ставку + забираем ставку противника
        result["winner_coins_gained"] = stake
        result["winner_new_coins"] = winner.coins

        # Статистика побед/поражений
        await _update_duel_stats(session, winner_id, win=True, stake_won=stake)
        await _update_duel_stats(session, loser_id, win=False)
    else:
        # Ничья — возвращаем ставки
        if challenger:
            challenger.coins += stake
        if opponent:
            opponent.coins += stake
        result["draw"] = True

    await check_and_award_titles(session, challenger)
    await check_and_award_titles(session, opponent)

    return result


async def _pick_duel_task(session: AsyncSession) -> Task | None:
    """Выбирает случайную задачу с эталонным ответом для дуэли."""
    result = await session.execute(
        select(Task).where(Task.answer.is_not(None)).order_by(func.random()).limit(1)
    )
    return result.scalar_one_or_none()


async def _update_duel_stats(
    session: AsyncSession, user_id: int, win: bool, stake_won: int = 0
) -> None:
    stats = await session.execute(
        select(DuelWin).where(DuelWin.user_id == user_id)
    )
    row = stats.scalar_one_or_none()
    if not row:
        row = DuelWin(user_id=user_id, wins=0, losses=0, total_stake_won=0)
        session.add(row)
        await session.flush()
    if win:
        row.wins += 1
        row.total_stake_won += stake_won
    else:
        row.losses += 1


async def get_user_duels(session: AsyncSession, user_id: int) -> list[dict]:
    """Возвращает активные и недавние дуэли пользователя."""
    result = await session.execute(
        select(Duel).where(
            (Duel.challenger_id == user_id) | (Duel.opponent_id == user_id)
        ).order_by(Duel.created_at.desc()).limit(20)
    )
    duels = result.scalars().all()
    return [
        {
            "id": d.id,
            "challenger_id": d.challenger_id,
            "opponent_id": d.opponent_id,
            "task_id": d.task_id,
            "stake_coins": d.stake_coins,
            "status": d.status,
            "winner_id": d.winner_id,
            "created_at": d.created_at.isoformat() if d.created_at else None,
        }
        for d in duels
    ]


async def get_duel_stats(session: AsyncSession, user_id: int) -> dict:
    result = await session.execute(
        select(DuelWin).where(DuelWin.user_id == user_id)
    )
    row = result.scalar_one_or_none()
    if not row:
        return {"wins": 0, "losses": 0, "total_stake_won": 0, "total_duels": 0}
    return {
        "wins": row.wins,
        "losses": row.losses,
        "total_stake_won": row.total_stake_won,
        "total_duels": row.wins + row.losses,
    }


async def get_duel_task(session: AsyncSession, duel_id: int) -> Task | None:
    duel = await session.get(Duel, duel_id)
    if not duel:
        return None
    return await session.get(Task, duel.task_id)


# ─────────────────────────── Сезонный пропуск ───────────────────────────

SEASON_CODE = "season_1"
SEASON_TITLE = "Зимний сезон 2026"
SEASON_DESCRIPTION = "Зима 2026: новый путь наград каждые 2 недели."
SEASON_DAYS = 14
SEASON_PREMIUM_PRICE = 150

SEASON_TIERS = [
    # (tier, required_xp, reward_xp, reward_coins, reward_item_code, reward_title_code, is_premium_only, emoji)
    (1, 0, 0, 0, None, None, False, "🥉"),
    (2, 100, 10, 5, None, None, False, "🥉"),
    (3, 250, 20, 10, None, None, False, "🥉"),
    (4, 450, 30, 15, None, None, False, "🥈"),
    (5, 700, 40, 20, None, None, False, "🥈"),
    (6, 1000, 50, 30, None, None, False, "🥈"),
    (7, 1400, 70, 40, "streak_freeze", None, False, "🥇"),
    (8, 1900, 90, 50, None, None, True, "🥇"),
    (9, 2500, 120, 60, None, None, True, "🥇"),
    (10, 3200, 150, 80, None, None, True, "👑"),
]


async def ensure_season_defaults(session: AsyncSession) -> None:
    """Создаёт текущий сезон и его tier'ы, если их ещё нет."""
    now = utcnow()
    from datetime import timedelta
    end_date = now + timedelta(days=SEASON_DAYS)

    season = await session.execute(select(Season).where(Season.code == SEASON_CODE))
    season = season.scalar_one_or_none()
    if not season:
        season = Season(
            code=SEASON_CODE,
            title=SEASON_TITLE,
            description=SEASON_DESCRIPTION,
            emoji="❄️",
            start_date=now,
            end_date=end_date,
            is_active=True,
            premium_price=SEASON_PREMIUM_PRICE,
        )
        session.add(season)
        await session.flush()

    # Создаём tier'ы
    for tier_level, req_xp, r_xp, r_coins, item_code, title_code, is_premium, emoji in SEASON_TIERS:
        exists = await session.execute(
            select(SeasonTier).where(
                SeasonTier.season_id == season.id,
                SeasonTier.tier_level == tier_level,
            )
        )
        if not exists.scalar_one_or_none():
            session.add(SeasonTier(
                season_id=season.id,
                tier_level=tier_level,
                required_xp=req_xp,
                reward_xp=r_xp,
                reward_coins=r_coins,
                reward_item_code=item_code,
                reward_title_code=title_code,
                is_premium_only=is_premium,
                emoji=emoji,
            ))
    await session.commit()


async def get_or_create_user_season(
    session: AsyncSession, user: User
) -> tuple[Season, UserSeasonProgress]:
    """Возвращает текущий сезон и прогресс пользователя в нём."""
    await ensure_season_defaults(session)
    season = await session.execute(
        select(Season).where(Season.code == SEASON_CODE, Season.is_active.is_(True))
    )
    season = season.scalar_one_or_none()
    if not season:
        return None, None

    progress = await session.execute(
        select(UserSeasonProgress).where(
            UserSeasonProgress.user_id == user.id,
            UserSeasonProgress.season_id == season.id,
        )
    )
    progress = progress.scalar_one_or_none()
    if not progress:
        progress = UserSeasonProgress(
            user_id=user.id,
            season_id=season.id,
            season_xp=0,
            has_premium=False,
        )
        session.add(progress)
        await session.flush()

    return season, progress


async def add_season_xp(
    session: AsyncSession, user: User, xp_amount: int
) -> dict:
    """Начисляет XP в сезоне и возвращает новые разблокированные tier'ы."""
    season, progress = await get_or_create_user_season(session, user)
    if not season:
        return {"ok": False, "error": "Сезон не найден"}

    progress.season_xp += xp_amount
    progress.updated_at = utcnow()

    # Проверяем какие tier'ы теперь доступны
    tiers = list((await session.execute(
        select(SeasonTier).where(SeasonTier.season_id == season.id).order_by(SeasonTier.tier_level)
    )).scalars().all())

    claimed = await session.execute(
        select(SeasonClaim.tier_id).where(SeasonClaim.user_progress_id == progress.id)
    )
    claimed_ids = {row[0] for row in claimed.fetchall()}

    newly_unlocked = []
    for tier in tiers:
        if tier.id in claimed_ids:
            continue
        if progress.season_xp >= tier.required_xp:
            newly_unlocked.append(tier)

    return {
        "ok": True,
        "season_xp": progress.season_xp,
        "season_id": season.id,
        "has_premium": progress.has_premium,
        "newly_unlocked": [
            {
                "id": t.id,
                "tier_level": t.tier_level,
                "required_xp": t.required_xp,
                "reward_xp": t.reward_xp,
                "reward_coins": t.reward_coins,
                "reward_item_code": t.reward_item_code,
                "reward_title_code": t.reward_title_code,
                "is_premium_only": t.is_premium_only,
                "emoji": t.emoji,
            }
            for t in newly_unlocked
        ],
        "tiers": [
            {
                "id": t.id,
                "tier_level": t.tier_level,
                "required_xp": t.required_xp,
                "reward_xp": t.reward_xp,
                "reward_coins": t.reward_coins,
                "reward_item_code": t.reward_item_code,
                "reward_title_code": t.reward_title_code,
                "is_premium_only": t.is_premium_only,
                "emoji": t.emoji,
                "claimed": t.id in claimed_ids,
            }
            for t in tiers
        ],
    }


async def claim_season_tier(
    session: AsyncSession, user: User, tier_id: int
) -> dict:
    """Забирает награду за tier сезона."""
    season, progress = await get_or_create_user_season(session, user)
    if not season:
        return {"ok": False, "error": "Сезон не найден"}

    tier = await session.get(SeasonTier, tier_id)
    if not tier or tier.season_id != season.id:
        return {"ok": False, "error": "Tier не найден"}

    # Проверяем что tier разблокирован по XP
    if progress.season_xp < tier.required_xp:
        return {"ok": False, "error": "Недостаточно XP сезона для этого tier"}

    # Проверяем премиум для платных tier'ов
    if tier.is_premium_only and not progress.has_premium:
        return {"ok": False, "error": "Нужен премиум-пропуск сезона"}

    # Проверяем неclaimed уже
    already = await session.execute(
        select(SeasonClaim).where(
            SeasonClaim.user_progress_id == progress.id,
            SeasonClaim.tier_id == tier_id,
        )
    )
    if already.scalar_one_or_none():
        return {"ok": False, "error": "Награда уже получена"}

    session.add(SeasonClaim(user_progress_id=progress.id, tier_id=tier_id))

    # Начисляем награды
    user.xp += tier.reward_xp
    user.coins += tier.reward_coins
    user.daily_xp += tier.reward_xp
    user.daily_coins += tier.reward_coins
    user.week_xp += tier.reward_xp

    item_gained = None
    title_gained = None

    if tier.reward_item_code:
        item = await session.execute(select(Item).where(Item.code == tier.reward_item_code))
        item = item.scalar_one_or_none()
        if item:
            inv = await session.execute(
                select(Inventory).where(
                    Inventory.user_id == user.id,
                    Inventory.item_id == item.id,
                )
            )
            inv = inv.scalar_one_or_none()
            if inv:
                inv.quantity += 1
            else:
                session.add(Inventory(user_id=user.id, item_id=item.id, quantity=1))
            item_gained = tier.reward_item_code

    if tier.reward_title_code:
        # Выдаём титул если ещё нет
        owned = await session.execute(
            select(UserTitle).where(
                UserTitle.user_id == user.id,
                UserTitle.title_code == tier.reward_title_code,
            )
        )
        if not owned.scalar_one_or_none():
            session.add(UserTitle(user_id=user.id, title_code=tier.reward_title_code))
        title_gained = tier.reward_title_code

    await session.flush()
    return {
        "ok": True,
        "tier_level": tier.tier_level,
        "reward_xp": tier.reward_xp,
        "reward_coins": tier.reward_coins,
        "item_gained": item_gained,
        "title_gained": title_gained,
        "new_coins": user.coins,
        "new_xp": user.xp,
    }


async def buy_season_premium(session: AsyncSession, user: User) -> dict:
    """Покупка премиум-пропуска сезона."""
    season, progress = await get_or_create_user_season(session, user)
    if not season:
        return {"ok": False, "error": "Сезон не найден"}

    if progress.has_premium:
        return {"ok": False, "error": "Премиум уже активен в этом сезоне"}

    if user.coins < season.premium_price:
        return {"ok": False, "error": f"Не хватает пепла: нужно {season.premium_price} 🪶"}

    user.coins -= season.premium_price
    progress.has_premium = True
    progress.premium_activated_at = utcnow()
    await session.flush()

    return {
        "ok": True,
        "new_coins": user.coins,
        "premium_price": season.premium_price,
    }


# ─────────────────────────── Коллекция карточек ───────────────────────────

CARD_CONDITION_TASK_FIRST = "task_first_clear"
CARD_CONDITION_TOPIC_MASTERY = "topic_mastery"
CARD_CONDITION_BOSS_WIN = "boss_win"
CARD_CONDITION_STREAK = "streak"


async def ensure_cards_defaults(session: AsyncSession) -> None:
    """Создаёт базовые карточки для коллекции."""
    base_cards = [
        # Тематические карточки
        ("card_algebra_novice", "📐 Алгебра: Новичок", "Первая задача по алгебре", "algebra", None, "task_first_clear", 1, "common"),
        ("card_geometry_novice", "📐 Геометрия: Новичок", "Первая задача по геометрии", "geometry", None, "task_first_clear", 1, "common"),
        ("card_trig_novice", "🌊 Тригонометрия: Новичок", "Первая задача по тригонометрии", "trigonometry", None, "task_first_clear", 1, "common"),
        ("card_deriv_novice", "📈 Производные: Новичок", "Первая задача по производным", "derivatives", None, "task_first_clear", 1, "common"),
        # Мастерство тем
        ("card_algebra_master", "🏆 Алгебра: Мастер", "70% мастерства по алгебре", "algebra", None, "topic_mastery", 70, "rare"),
        ("card_geometry_master", "🏆 Геометрия: Мастер", "70% мастерства по геометрии", "geometry", None, "topic_mastery", 70, "rare"),
        ("card_trig_master", "🏆 Тригонометрия: Мастер", "70% мастерства по тригонометрии", "trigonometry", None, "topic_mastery", 70, "rare"),
        ("card_deriv_master", "🏆 Производные: Мастер", "70% мастерства по производным", "derivatives", None, "topic_mastery", 70, "rare"),
        # Боссы
        ("card_boss_slayer", "🐉 Драконоборец", "Первая победа над боссом", None, None, "boss_win", 1, "epic"),
        ("card_boss_legend", "👑 Легенда боссов", "10 побед над боссами", None, None, "boss_win", 10, "legendary"),
        # Стрики
        ("card_streak_7", "🔥 Неделя подряд", "Стрик 7 дней", None, None, "streak", 7, "rare"),
        ("card_streak_30", "❄️ Месяц подряд", "Стрик 30 дней", None, None, "streak", 30, "legendary"),
    ]

    for code, title, desc, topic_skill, task_id, cond_type, cond_val, rarity in base_cards:
        exists = await session.execute(select(Card).where(Card.code == code))
        if not exists.scalar_one_or_none():
            # Для topic-based карт ищем topic по названию навыка
            topic_id = None
            if topic_skill:
                topic_row = await session.execute(
                    select(Topic).where(Topic.title.ilike(f"%{topic_skill}%")).limit(1)
                )
                topic_row = topic_row.scalar_one_or_none()
                if topic_row:
                    topic_id = topic_row.id

            session.add(Card(
                code=code, title=title, description=desc,
                emoji="🃏", rarity=rarity,
                topic_id=topic_id, task_id=task_id,
                condition_type=cond_type, condition_value=cond_val,
            ))
    await session.commit()


async def award_card(
    session: AsyncSession, user: User, card_code: str
) -> bool:
    """Выдаёт карточку пользователю если её ещё нет."""
    existing = await session.execute(
        select(UserCard).where(
            UserCard.user_id == user.id,
            UserCard.card_code == card_code,
        )
    )
    if existing.scalar_one_or_none():
        return False

    card = await session.execute(select(Card).where(Card.code == card_code))
    card = card.scalar_one_or_none()
    if not card or not card.is_active:
        return False

    session.add(UserCard(user_id=user.id, card_code=card_code))
    await session.flush()
    return True


async def check_card_conditions(
    session: AsyncSession, user: User,
    task: Task | None = None,
    topic_id: int | None = None,
    mastery: int | None = None,
    boss_won: bool = False,
    streak: int | None = None,
) -> list[str]:
    """Проверяет условия для выдачи карточек. Возвращает список кодов новых карт."""
    newly_awarded = []

    all_cards = list((await session.execute(select(Card).where(Card.is_active.is_(True)))).scalars().all())
    owned_result = await session.execute(
        select(UserCard.card_code).where(UserCard.user_id == user.id)
    )
    owned_codes = {row[0] for row in owned_result.fetchall()}

    for card in all_cards:
        if card.code in owned_codes:
            continue

        should_award = False
        if card.condition_type == CARD_CONDITION_TASK_FIRST and task:
            if card.task_id == task.id:
                should_award = True
        elif card.condition_type == CARD_CONDITION_TOPIC_MASTERY and topic_id and mastery is not None:
            if card.topic_id == topic_id and mastery >= card.condition_value:
                should_award = True
        elif card.condition_type == CARD_CONDITION_BOSS_WIN and boss_won:
            if card.condition_value <= 1:  # первая победа
                should_award = True
        elif card.condition_type == CARD_CONDITION_STREAK and streak is not None:
            if streak >= card.condition_value:
                should_award = True

        if should_award:
            session.add(UserCard(user_id=user.id, card_code=card.code))
            newly_awarded.append(card.code)

    if newly_awarded:
        await session.flush()

    return newly_awarded


async def get_user_cards(session: AsyncSession, user_id: int) -> list[dict]:
    """Возвращает все карточки пользователя с информацией о Sammlung."""
    all_cards = list((await session.execute(select(Card).where(Card.is_active.is_(True)))).scalars().all())
    owned_result = await session.execute(
        select(UserCard).where(UserCard.user_id == user_id)
    )
    owned = {row.card_code: row for row in owned_result.scalars().all()}

    rarity_order = {"common": 0, "rare": 1, "epic": 2, "legendary": 3}
    all_cards.sort(key=lambda c: (rarity_order.get(c.rarity, 0), c.code))

    return [
        {
            "code": c.code,
            "title": c.title,
            "description": c.description,
            "emoji": c.emoji,
            "rarity": c.rarity,
            "topic_id": c.topic_id,
            "task_id": c.task_id,
            "owned": c.code in owned,
            "obtained_at": owned[c.code].obtained_at.isoformat() if c.code in owned else None,
        }
        for c in all_cards
    ]


async def get_collection_stats(session: AsyncSession, user_id: int) -> dict:
    """Статистика коллекции карточек."""
    total = await session.execute(select(func.count()).select_from(Card).where(Card.is_active.is_(True)))
    total = total.scalar() or 0

    owned = await session.execute(
        select(func.count()).select_from(UserCard).where(UserCard.user_id == user_id)
    )
    owned = owned.scalar() or 0

    # По редкости
    rarity_stats = {}
    for rarity in ["common", "rare", "epic", "legendary"]:
        total_r = await session.execute(
            select(func.count()).select_from(Card).where(
                Card.rarity == rarity, Card.is_active.is_(True)
            )
        )
        total_r = total_r.scalar() or 0
        owned_r = await session.execute(
            select(func.count()).select_from(UserCard).join(Card, Card.code == UserCard.card_code).where(
                UserCard.user_id == user_id, Card.rarity == rarity
            )
        )
        owned_r = owned_r.scalar() or 0
        rarity_stats[rarity] = {"total": total_r, "owned": owned_r}

    return {
        "total": total,
        "owned": owned,
        "percent": int((owned / total) * 100) if total > 0 else 0,
        "rarity": rarity_stats,
    }
