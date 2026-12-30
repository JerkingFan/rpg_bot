"""Интеграционный тест RPG-петли на отдельной in-memory SQLite."""
import unittest
from datetime import date, timedelta
from unittest.mock import patch

from sqlalchemy import select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

from database.models import Base, DailyAssignment, Inventory, Item, Task, Topic, User
from services.daily_tasks import assign_daily_tasks
from services.rpg import (
    SLOT_REWARDS,
    answer_boss,
    boss_current_task,
    buy_item,
    complete_task,
    ensure_rpg_defaults,
    get_daily_quest,
    map_data,
    premium_active,
    premium_days_left,
    register_wrong_attempt,
    spin_slot_machine,
    start_boss,
)


class RpgLoopTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.engine = create_async_engine(
            "sqlite+aiosqlite://",
            poolclass=StaticPool,
        )
        async with self.engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        self.session_factory = async_sessionmaker(self.engine, expire_on_commit=False)

        async with self.session_factory() as s:
            await ensure_rpg_defaults(s)
            user = User(id=1, username="tester", role="student")
            topic = Topic(title="Алгебра. Тест", is_active=True, order_index=1)
            s.add_all([user, topic])
            await s.flush()
            user.current_topic_id = topic.id
            user.current_difficulty = "easy"
            self.tasks = [
                Task(topic_id=topic.id, text=f"1+{i}", answer=str(1 + i), difficulty="easy", skill="algebra")
                for i in range(1, 5)
            ]
            s.add_all(self.tasks)
            await s.commit()
            self.user_id = user.id
            self.topic_id = topic.id

    async def asyncTearDown(self):
        await self.engine.dispose()

    async def _complete(self, task, day_offset):
        async with self.session_factory() as s:
            user = await s.get(User, self.user_id)
            a = DailyAssignment(
                user_id=user.id,
                task_id=task.id,
                assigned_date=date.today() - timedelta(days=day_offset),
            )
            s.add(a)
            await s.commit()
            await s.refresh(a)
            result = await complete_task(s, user, task, a)
            await s.commit()
            return result

    async def test_three_tasks_complete_daily_quest(self):
        results = [await self._complete(t, i) for i, t in enumerate(self.tasks[:3])]
        self.assertIsNone(results[0]["quest_reward"])
        self.assertIsNone(results[1]["quest_reward"])
        self.assertIsNotNone(results[2]["quest_reward"])

        async with self.session_factory() as s:
            user = await s.get(User, self.user_id)
            quest, uq = await get_daily_quest(s, user)
            self.assertEqual(uq.progress, quest.goal_value)
            self.assertIsNotNone(uq.claimed_at)
            self.assertEqual(user.coins, 15 + 15)  # 3 задачи + квест
            # 30 XP за задачи + 20 за квест (+ возможные достижения).
            self.assertGreaterEqual(user.xp, 30 + 20)

    async def test_repeat_gives_no_xp(self):
        first = await self._complete(self.tasks[0], 0)
        repeat = await self._complete(self.tasks[0], 1)
        self.assertTrue(first["first_clear"])
        self.assertFalse(repeat["first_clear"])
        self.assertEqual(repeat["earned_xp"], 0)
        self.assertEqual(repeat["earned_coins"], 2)

    async def test_complete_task_is_idempotent(self):
        async with self.session_factory() as s:
            user = await s.get(User, self.user_id)
            task = self.tasks[0]
            a = DailyAssignment(user_id=user.id, task_id=task.id, assigned_date=date.today())
            s.add(a)
            await s.commit()
            await s.refresh(a)

            first = await complete_task(s, user, task, a)
            await s.commit()
            xp_after_first = user.xp
            coins_after_first = user.coins

            second = await complete_task(s, user, task, a)
            await s.commit()

            self.assertTrue(second.get("already_completed"))
            self.assertEqual(second["earned_xp"], 0)
            self.assertEqual(second["earned_coins"], 0)
            self.assertEqual(user.xp, xp_after_first)
            self.assertEqual(user.coins, coins_after_first)
            self.assertEqual(user.slot_spins, 1)
            self.assertGreater(first["earned_xp"], 0)

    async def test_complete_task_gives_slot_spin(self):
        result = await self._complete(self.tasks[0], 0)
        self.assertEqual(result.get("slot_spin_earned"), 1)
        async with self.session_factory() as s:
            user = await s.get(User, self.user_id)
            self.assertEqual(user.slot_spins, 1)

    async def test_slot_machine_consumes_spin_and_rewards(self):
        async with self.session_factory() as s:
            user = await s.get(User, self.user_id)
            user.slot_spins = 1
            await s.commit()
            with patch("services.rpg.random.choices", return_value=[SLOT_REWARDS[0]]):
                result = await spin_slot_machine(s, user)
            await s.commit()

            self.assertTrue(result["ok"])
            self.assertEqual(result["spins"], 0)
            self.assertEqual(result["reward"]["id"], 0)
            self.assertEqual(result["coins_gained"], 10)
            self.assertEqual(user.coins, 10)

            empty = await spin_slot_machine(s, user)
            self.assertFalse(empty["ok"])

    async def test_assign_daily_tasks_is_idempotent(self):
        with patch("services.daily_tasks.async_session", self.session_factory):
            first = await assign_daily_tasks(None, self.user_id, notify=False)
            second = await assign_daily_tasks(None, self.user_id, notify=False)

        self.assertEqual(first, 3)
        self.assertEqual(second, 0)
        async with self.session_factory() as s:
            count = (await s.execute(
                select(DailyAssignment).where(
                    DailyAssignment.user_id == self.user_id,
                    DailyAssignment.assigned_date == date.today(),
                )
            )).scalars().all()
        self.assertEqual(len(count), 3)

    async def test_second_premium_purchase_requires_payment(self):
        async with self.session_factory() as s:
            user = await s.get(User, self.user_id)
            user.coins = 150
            await s.commit()

            first = await buy_item(s, user, "premium_week")
            await s.commit()
            self.assertTrue(first["ok"])
            days_after_first = premium_days_left(user)
            self.assertEqual(user.coins, 0)

            second = await buy_item(s, user, "premium_week")
            await s.commit()
            self.assertFalse(second["ok"])
            self.assertEqual(premium_days_left(user), days_after_first)
            self.assertEqual(user.coins, 0)

    async def test_one_wrong_attempt_closes_task(self):
        async with self.session_factory() as s:
            user = await s.get(User, self.user_id)
            task = self.tasks[0]
            a = DailyAssignment(user_id=user.id, task_id=task.id, assigned_date=date.today())
            s.add(a)
            await s.commit()
            await s.refresh(a)

            result = await register_wrong_attempt(s, user, a, task, "нет")
            await s.commit()

            self.assertTrue(result["final"])
            self.assertEqual(result["attempts"], 1)
            self.assertEqual(result["remaining"], 0)
            self.assertTrue(a.is_completed)
            self.assertFalse(a.is_correct)
            self.assertEqual(user.xp, 0)

    async def test_wrong_attempt_loses_ten_percent_without_going_negative(self):
        async with self.session_factory() as s:
            user = await s.get(User, self.user_id)
            user.xp = 50
            user.daily_xp = 50
            user.daily_reset_date = date.today()
            task = self.tasks[0]
            a = DailyAssignment(user_id=user.id, task_id=task.id, assigned_date=date.today())
            s.add(a)
            await s.commit()
            await s.refresh(a)

            result = await register_wrong_attempt(s, user, a, task, "нет")
            await s.commit()

            self.assertEqual(result["penalty_xp"], 1)
            self.assertEqual(a.penalty_xp, 1)
            self.assertEqual(user.xp, 49)
            self.assertEqual(user.daily_xp, 49)

        async with self.session_factory() as s:
            user = await s.get(User, self.user_id)
            user.xp = 0
            user.daily_xp = 0
            user.daily_reset_date = date.today()
            task = self.tasks[1]
            a = DailyAssignment(user_id=user.id, task_id=task.id, assigned_date=date.today())
            s.add(a)
            await s.commit()
            await s.refresh(a)

            result = await register_wrong_attempt(s, user, a, task, "нет")
            await s.commit()

            self.assertEqual(result["penalty_xp"], 0)
            self.assertEqual(user.xp, 0)
            self.assertEqual(user.daily_xp, 0)

    async def test_premium_purchase_extends_and_boosts_xp(self):
        async with self.session_factory() as s:
            user = await s.get(User, self.user_id)
            user.coins = 300
            await s.commit()
            result = await buy_item(s, user, "premium_week")
            await s.commit()

            self.assertTrue(result["ok"])
            self.assertTrue(premium_active(user))
            self.assertIn(premium_days_left(user), (7,))
            self.assertEqual(user.coins, 150)

        result = await self._complete(self.tasks[0], 0)
        self.assertTrue(result["premium_active"])
        self.assertEqual(result["earned_xp"], 15)  # easy 10 * 1.5

        async with self.session_factory() as s:
            user = await s.get(User, self.user_id)
            result = await buy_item(s, user, "premium_week")
            await s.commit()
            self.assertTrue(result["ok"])
            self.assertEqual(premium_days_left(user), 14)

    async def test_streak_freeze_saves_one_missed_day(self):
        async with self.session_factory() as s:
            user = await s.get(User, self.user_id)
            user.streak = 5
            user.last_completed_date = date.today() - timedelta(days=2)
            item = (await s.execute(
                select(Item).where(Item.code == "streak_freeze")
            )).scalar_one()
            s.add(Inventory(user_id=user.id, item_id=item.id, quantity=1))
            await s.commit()

        await self._complete(self.tasks[0], 0)

        async with self.session_factory() as s:
            user = await s.get(User, self.user_id)
            inv = (await s.execute(
                select(Inventory).where(Inventory.user_id == user.id)
            )).scalars().all()
            self.assertEqual(user.streak, 6)
            self.assertTrue(all(row.quantity == 0 for row in inv))

    async def test_map_pagination_shows_every_topic(self):
        async with self.session_factory() as s:
            for i in range(24):
                s.add(Topic(
                    title=f"Тема {i + 2}",
                    is_active=False,
                    order_index=i + 2,
                ))
            await s.commit()

        seen_ids = set()
        async with self.session_factory() as s:
            user = await s.get(User, self.user_id)
            first = await map_data(s, user, per_page=10)
            self.assertEqual(first["total"], 25)
            self.assertEqual(first["pages"], 3)
            for page in range(first["pages"]):
                data = await map_data(s, user, page=page, per_page=10)
                seen_ids.update(row["id"] for row in data["rows"])
        self.assertEqual(len(seen_ids), 25)

    async def test_changed_topic_never_resumes_previous_fight(self):
        async with self.session_factory() as s:
            user = await s.get(User, self.user_id)
            first = (await start_boss(s,user))["fight"]
            topic = Topic(title="Призма",is_active=True,order_index=2)
            s.add(topic)
            await s.flush()
            user.current_topic_id=topic.id
            for i in range(5):
                s.add(Task(topic_id=topic.id,text=f"Призма {i}",answer="96",target_user_id=user.id))
            await s.commit()
            self.assertFalse((await answer_boss(s,user,first,"96"))["ok"])
            second = (await start_boss(s,user))["fight"]
            self.assertNotEqual(first.id,second.id)
            self.assertEqual((await boss_current_task(s,second)).topic_id,topic.id)

    async def test_first_boss_win_gives_full_reward(self):
        async with self.session_factory() as s:
            user = await s.get(User, self.user_id)
            started = await start_boss(s, user)
            await s.commit()
            self.assertTrue(started["ok"])
            fight = started["fight"]

            for _ in range(7):
                task = await boss_current_task(s, fight)
                if not task:
                    break
                result = await answer_boss(s, user, fight, task.answer or "")
                await s.commit()
                if result["status"] != "active":
                    break

            self.assertEqual(fight.status, "won")
            self.assertTrue(result["first_win"])
            self.assertEqual(result["reward_xp"], 100)
            self.assertEqual(result["reward_coins"], 50)

    async def test_second_boss_win_is_practice_only(self):
        async with self.session_factory() as s:
            user = await s.get(User, self.user_id)
            started = await start_boss(s, user)
            await s.commit()
            fight = started["fight"]
            for _ in range(7):
                task = await boss_current_task(s, fight)
                if not task:
                    break
                result = await answer_boss(s, user, fight, task.answer or "")
                await s.commit()
                if result["status"] != "active":
                    break
            self.assertTrue(result["first_win"])
            xp_after_first = user.xp
            coins_after_first = user.coins

            started = await start_boss(s, user)
            await s.commit()
            self.assertTrue(started["ok"])
            fight = started["fight"]
            for _ in range(7):
                task = await boss_current_task(s, fight)
                if not task:
                    break
                result = await answer_boss(s, user, fight, task.answer or "")
                await s.commit()
                if result["status"] != "active":
                    break

            self.assertFalse(result["first_win"])
            self.assertTrue(result["practice"])
            self.assertEqual(result["reward_xp"], 0)
            self.assertEqual(result["reward_coins"], 0)
            self.assertEqual(user.xp, xp_after_first)
            self.assertEqual(user.coins, coins_after_first)


if __name__ == "__main__":
    unittest.main()
