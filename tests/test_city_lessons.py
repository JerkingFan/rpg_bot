import unittest
from collections import deque
from unittest.mock import AsyncMock, patch

from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from fastapi import HTTPException
from database.models import Base, Topic, User, Task
from webapp import city


class Lessons(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        engine = create_async_engine("sqlite+aiosqlite://")
        self.addAsyncCleanup(engine.dispose)
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        self.factory = async_sessionmaker(engine, expire_on_commit=False)
        async with self.factory.begin() as s:
            s.add_all([Topic(id=1, title="Дроби"), Topic(id=2, title="Куб")])
            s.add_all([User(id=i, username=str(i), current_topic_id=i) for i in [1, 2]])
            s.add_all([Task(topic_id=1,text="Половина",answer="1/2"),
                       Task(topic_id=1,text="Приватное",answer="17",target_user_id=2),
                       Task(topic_id=2,text="Ребро 3",answer="27",target_user_id=2),
                       Task(topic_id=2,text="Без ответа",answer=" ")])
        self.enterContext(patch.object(city, "async_session", self.factory))
        self.enterContext(patch.object(city, "battle", None))
        self.enterContext(patch.object(city, "players", {
            i: dict(uid=i,id=i,team=False,name=str(i),secret=str(i),queue=deque()) for i in [1,2]
        }))

    async def ask(self, uid, **data):
        request = AsyncMock()
        request.headers = {"x-player": str(uid)}
        request.json.return_value = data
        return await city.lesson(request, uid)

    async def test_practice_and_reassignment(self):
        for i in range(4):
            card = await self.ask(1, nonce=i)
            self.assertEqual(set(card), {"text", "topic", "token"})
            self.assertEqual(card["text"], "Половина")
        with self.assertRaises(HTTPException):
            await self.ask(2, token=card["token"], value="0.5")
        self.assertTrue((await self.ask(1, token=card["token"], value="0,5"))["ok"])
        self.assertTrue((await self.ask(1, token=card["token"], value="100"))["ok"])
        async with self.factory.begin() as s:
            (await s.get(User, 1)).current_topic_id = 2
        self.assertNotIn("text", await self.ask(1, nonce="new"))
        async with self.factory.begin() as s:
            s.add(Task(topic_id=2, text="Заменено", answer="21"))
        self.assertEqual((await self.ask(1, nonce="next"))["text"], "Заменено")

    async def test_teacher_assignment_has_priority_without_consuming_it(self):
        from database.models import DailyAssignment
        async with self.factory.begin() as s:
            task = Task(topic_id=1,text="На сегодня",answer="17")
            s.add(task)
            await s.flush()
            daily = DailyAssignment(user_id=1,task_id=task.id)
            s.add(daily)
        preview = await self.ask(1,preview=True)
        self.assertEqual(preview,{"topic":"Дроби","empty":False})
        card = await self.ask(1,nonce="a")
        self.assertEqual(card["text"],"На сегодня")
        self.assertTrue((await self.ask(1,token=card["token"],value="17"))["ok"])
        self.assertEqual((await self.ask(1,nonce="b"))["text"],"Половина")
        async with self.factory() as s:
            self.assertFalse((await s.get(DailyAssignment,daily.id)).is_completed)

    async def test_team_personal_round(self):
        for p in city.players.values():
            city.enter(p, {})
        for _ in range(110):
            city.tick(.05)
        cards = [await self.ask(i, id=city.battle["id"], round=1) for i in [1, 2]]
        self.assertEqual([c["topic"] for c in cards], ["Дроби", "Куб"])
        a, b = city.players.values()
        msg = dict(type="answer", round=1, v="1/2", numeric=134)
        city.action(a, dict(msg, token=cards[1]["token"]), 10)
        self.assertFalse(a["done"])
        city.action(a, dict(msg, token=cards[0]["token"]), 10)
        self.assertEqual(a["good"], 1)
        self.assertTrue(city.battle["pause"])
        city.action(b, dict(msg, token=cards[1]["token"]), 10)
        self.assertEqual(b["bad"], 1)
        self.assertFalse(city.battle["pause"])
