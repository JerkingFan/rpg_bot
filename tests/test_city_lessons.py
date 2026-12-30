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


    async def test_academy_replay_and_new_topic(self):
        from webapp import academy
        from database.models import DailyAssignment
        card=await self.ask(1,academy=True)
        self.assertEqual(set(card),{"topic","text","token"})
        self.assertFalse((await self.ask(1,academy=True,token=card["token"],value="77"))["ok"])
        for _ in range(2):
            self.assertTrue((await self.ask(1,academy=True,token=card["token"],value="1/2"))["ok"])
        self.assertTrue((await self.ask(1,academy=True))["empty"])
        async with self.factory.begin() as s:
            user=await s.get(User,1)
            p={}
            await academy.sync(s,user,p)
            self.assertEqual(p["credits"],1)
            s.add(DailyAssignment(user_id=1,task_id=1,is_completed=True,is_correct=True))
            user.current_topic_id=2
            await s.flush()
            info=await academy.sync(s,user,p)
            self.assertEqual(p["credits"],1)
            self.assertEqual((info["solved"],info["topic"]),(0,"Куб"))

    async def test_changed_topic_invalidates_card(self):
        card=await self.ask(1,academy=True)
        async with self.factory.begin() as s:
            (await s.get(User,1)).current_topic_id=2
        with self.assertRaises(HTTPException):
            await self.ask(1,academy=True,token=card["token"],value="0.5")

    async def test_bot_and_perks(self):
        from webapp import academy, economy as e
        from database.models import DailyAssignment
        w=e.world(10)
        p=w["accounts"]["1"]=e.account()
        async with self.factory.begin() as s:
            s.add(DailyAssignment(user_id=1,task_id=1,is_completed=True,is_correct=True))
            await s.flush()
            await academy.sync(s,await s.get(User,1),p)
            self.assertTrue(academy.active(p,0))
        c=e.Command(op="career",role=2,rev=p["rev"])
        with self.assertRaises(HTTPException):
            e.apply(w,"1",c)
        p.update(credits=6,plan=[0],lines=1)
        e.apply(w,"1",c)
        before=p["goods"][0]
        e.produce(p)
        self.assertEqual(p["goods"][0]-before,2*(e.RECIPES[0][0]+1))
        w["directory"]={"10":"1"}
        self.assertEqual(academy.research(w,dict(owner="10",team={})),6)

    def test_company_research_and_flight(self):
        from webapp import economy as e, civic, parcels, armada
        w=e.world(10)
        parcels.migrate(w)
        for uid in ("1","2"):
            w["accounts"][uid]=e.account()
            civic.register(w,uid)
        p=w["accounts"]["1"]
        def act(verb,op="armada",**kw):
            e.apply(w,"1",e.Command(op=op,verb=verb,rev=p["rev"],**kw))
        act("found",op="civic",title="Альфа")
        f=w["companies"][p["code"]]
        f.update(stock=[100]*5,cash=1000)
        p["credits"]=7
        w["accounts"]["2"]["credits"]=8
        f["team"]["10002"]={}
        act("build",theme=2)
        self.assertEqual(f["navy"]["queue"][0]["due"],13)
        w["tick"]=13
        armada.tick(w)
        act("send",target=1,item=2,reserve=24)
        f["team"].clear()
        w["tick"]=14
        armada.tick(w)
        self.assertEqual(armada.stock(f,1)[2],24)
        with self.assertRaises(HTTPException):
            act("send",target=0,item=2,reserve=24)

    async def test_solo_credit_is_unique(self):
        from webapp.academy import sync
        for n in range(2):
            card=await self.ask(1,nonce=n)
            await self.ask(1,token=card["token"],value="1/2")
        async with self.factory.begin() as s:
            p={}
            await sync(s,await s.get(User,1),p)
            self.assertEqual(p["credits"],1)
