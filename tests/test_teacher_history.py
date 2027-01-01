"""Тесты истории заданий ученика по дням для учительской панели."""
import unittest
from datetime import date, datetime, timedelta

from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

from database.models import Base, DailyAssignment, Task, Topic, User
from services.teacher_history import build_student_history, get_student_history


class TeacherHistoryTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.engine = create_async_engine(
            "sqlite+aiosqlite://",
            poolclass=StaticPool,
        )
        async with self.engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        self.session_factory = async_sessionmaker(
            self.engine, expire_on_commit=False,
        )
        async with self.session_factory() as s:
            user = User(id=1, username="student", role="student")
            topic = Topic(title="Алгебра", is_active=True, order_index=1)
            s.add_all([user, topic])
            await s.flush()
            self.topic_id = topic.id
            self.tasks = [
                Task(
                    topic_id=topic.id,
                    text=f"Задание {i}",
                    answer=str(i),
                    difficulty="medium",
                    skill="algebra",
                )
                for i in range(1, 6)
            ]
            s.add_all(self.tasks)
            await s.commit()
            self.task_ids = [task.id for task in self.tasks]

    async def asyncTearDown(self):
        await self.engine.dispose()

    async def _add_assignment(
        self,
        task_id: int,
        assigned_date: date,
        *,
        completed: bool = False,
        correct: bool | None = None,
        forgiven: bool = False,
        answer: str | None = None,
    ) -> int:
        async with self.session_factory() as s:
            row = DailyAssignment(
                user_id=1,
                task_id=task_id,
                assigned_date=assigned_date,
                is_completed=completed,
                is_correct=correct,
                forgiven=forgiven,
                student_answer=answer,
                answered_at=datetime(2026, 1, 1, 10, 0) if completed else None,
                completed_at=datetime(2026, 1, 1, 10, 0) if completed else None,
            )
            s.add(row)
            await s.commit()
            await s.refresh(row)
            return row.id

    async def test_history_groups_by_day_and_marks_missed_and_idle_days(self):
        today = date(2026, 1, 5)
        d0 = today
        d1 = today - timedelta(days=1)
        d2 = today - timedelta(days=2)
        d3 = today - timedelta(days=3)
        d4 = today - timedelta(days=4)

        a_today_ok = await self._add_assignment(
            self.task_ids[0], d0, completed=True, correct=True, answer="1",
        )
        await self._add_assignment(self.task_ids[1], d0)
        await self._add_assignment(self.task_ids[2], d1)
        await self._add_assignment(
            self.task_ids[3], d2, completed=True, correct=True, answer="4",
        )
        await self._add_assignment(
            self.task_ids[4], d2, completed=True, correct=False, answer="0",
        )
        await self._add_assignment(self.task_ids[0], d4, forgiven=True)

        async with self.session_factory() as s:
            history, summary = await get_student_history(s, 1, today, days=5)

        self.assertEqual(
            [day["date"] for day in history],
            [d0.isoformat(), d1.isoformat(), d2.isoformat(),
             d3.isoformat(), d4.isoformat()],
        )
        self.assertEqual(
            [day["status"] for day in history],
            ["partial", "missed", "done", "no_tasks", "forgiven"],
        )

        today_day = history[0]
        self.assertEqual(today_day["assigned"], 2)
        self.assertEqual(today_day["completed"], 1)
        self.assertEqual(today_day["correct"], 1)
        self.assertEqual(today_day["pending"], 1)
        self.assertEqual(len(today_day["items"]), 2)
        by_id = {item["id"]: item for item in today_day["items"]}
        self.assertEqual(by_id[a_today_ok]["status"], "correct")
        self.assertEqual(by_id[a_today_ok]["topic_title"], "Алгебра")
        self.assertEqual(by_id[a_today_ok]["task_text"], "Задание 1")
        self.assertEqual(by_id[a_today_ok]["correct_answer"], "1")
        self.assertEqual(by_id[a_today_ok]["student_answer"], "1")
        self.assertTrue(by_id[a_today_ok]["is_completed"])
        self.assertIsNotNone(by_id[a_today_ok]["answered_at"])

        self.assertEqual(history[1]["assigned"], 1)
        self.assertEqual(history[1]["completed"], 0)
        self.assertEqual(history[1]["status"], "missed")
        self.assertEqual(history[1]["items"][0]["status"], "pending")

        self.assertEqual(history[2]["correct"], 1)
        self.assertEqual(history[2]["wrong"], 1)
        self.assertEqual(history[2]["completed"], 2)

        self.assertEqual(history[3]["assigned"], 0)
        self.assertEqual(history[3]["items"], [])
        self.assertEqual(history[4]["forgiven"], 1)
        self.assertEqual(history[4]["items"][0]["status"], "forgiven")

        self.assertEqual(summary["first_assignment_date"], d4.isoformat())
        self.assertEqual(summary["since"], d4.isoformat())
        self.assertEqual(summary["active_days"], 2)
        self.assertEqual(summary["missed_days"], 1)
        self.assertEqual(summary["missed_dates"], [d1.isoformat()])
        self.assertEqual(summary["partial_days"], 1)
        self.assertEqual(summary["done_days"], 1)
        self.assertEqual(summary["forgiven_days"], 1)
        self.assertEqual(summary["idle_days"], 1)
        self.assertEqual(summary["idle_dates"], [d3.isoformat()])
        self.assertEqual(summary["assigned_total"], 6)
        self.assertEqual(summary["completed_total"], 3)
        self.assertEqual(summary["correct_total"], 2)
        self.assertEqual(summary["wrong_total"], 1)
        self.assertEqual(summary["review_total"], 0)
        self.assertEqual(summary["pending_total"], 2)
        self.assertEqual(summary["forgiven_total"], 1)
        self.assertEqual(summary["last_activity_date"], d0.isoformat())

    async def test_history_without_assignments_is_empty(self):
        today = date(2026, 1, 5)
        async with self.session_factory() as s:
            history, summary = await get_student_history(s, 1, today, days=30)

        self.assertEqual(history, [])
        self.assertIsNone(summary["first_assignment_date"])
        self.assertEqual(summary["assigned_total"], 0)
        self.assertEqual(summary["missed_days"], 0)
        self.assertEqual(summary["idle_days"], 0)
        self.assertEqual(summary["active_days"], 0)
        self.assertIsNone(summary["last_activity_date"])

    async def test_period_fills_idle_days_when_only_older_assignments_exist(self):
        today = date(2026, 1, 20)
        old_day = today - timedelta(days=10)
        await self._add_assignment(self.task_ids[0], old_day)

        async with self.session_factory() as s:
            history, summary = await get_student_history(s, 1, today, days=3)

        self.assertEqual(len(history), 3)
        self.assertTrue(all(day["status"] == "no_tasks" for day in history))
        self.assertEqual(summary["first_assignment_date"], old_day.isoformat())
        self.assertEqual(summary["since"], (today - timedelta(days=2)).isoformat())
        self.assertEqual(summary["idle_days"], 3)
        self.assertEqual(summary["assigned_total"], 0)
        self.assertEqual(summary["missed_days"], 0)

    def test_pure_builder_handles_string_first_date_and_orders_items(self):
        today = date(2026, 1, 5)
        user = User(id=1, username="student")
        task = Task(id=10, topic_id=1, text="2+2", answer="4")
        row1 = DailyAssignment(
            id=1, user_id=1, task_id=10, assigned_date=today,
            is_completed=True, is_correct=True,
        )
        row2 = DailyAssignment(
            id=2, user_id=1, task_id=10, assigned_date=today,
        )
        history, summary = build_student_history(
            [(row1, task, "Алгебра"), (row2, task, "Алгебра")],
            today=today,
            days=7,
            first_assignment_date=today.isoformat(),
        )
        self.assertEqual(len(history), 1)
        self.assertEqual(history[0]["status"], "partial")
        self.assertEqual([item["id"] for item in history[0]["items"]], [2, 1])
        self.assertEqual(summary["since"], today.isoformat())
