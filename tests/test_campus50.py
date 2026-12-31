import unittest
from unittest.mock import patch
from datetime import datetime, timedelta
from fastapi import HTTPException
from sqlalchemy.ext.asyncio import async_sessionmaker,create_async_engine
from database.models import Base,User,Task,Topic,TopicProgress,DailyAssignment,CityPath
from webapp import pathways as x, teacher, economy as e, civic, parcels


class Campus(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        engine=create_async_engine("sqlite+aiosqlite://")
        self.addAsyncCleanup(engine.dispose)
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        self.factory=async_sessionmaker(engine,expire_on_commit=False)
        self.enterContext(patch.object(teacher,"async_session",self.factory))
        async with self.factory.begin() as db:
            db.add_all([Topic(id=1,title="Дроби"),Topic(id=2,title="Стереометрия"),
                        User(id=1,current_topic_id=1),User(id=2,current_topic_id=2),
                        Task(id=1,topic_id=1,text="1/2",answer="0.5"),
                        TopicProgress(user_id=1,topic_id=1,mastery=35)])
        self.w=e.world(10)
        parcels.migrate(self.w)
        self.p=self.w["accounts"]["1"]=e.account()
        civic.register(self.w,"1")

    async def save(self,**kw):
        return await teacher.paths_put(teacher.PathIn(**kw))

    async def campus(self,verb="",**kw):
        with patch.object(e,"async_session",self.factory):
            return await e.run(1,e.Command(op="campus",verb=verb,**kw))

    async def test_exam(self):
        for i in range(2):
            r=(await self.campus("exam"))["run"]
            self.assertNotIn("key",r)
            a=await self.campus("answer",title=r["token"],response="0.5")
            self.assertTrue(a["summary"]["passed"])
            self.assertEqual(a["points"],1)
            with self.assertRaises(HTTPException):
                await self.campus("answer",title=r["token"],response="0.5")
        a=await self.campus("donate",target=1)
        self.assertEqual(a["labs"][1]["count"],1)
        with self.assertRaises(HTTPException):
            await self.campus("donate",target=1)

    async def test_class(self):
        from utils.time import local_today
        await self.save(kind="group",student=1,group="6А")
        await self.save(kind="season",title="Весна")
        async with self.factory.begin() as db:
            db.add(DailyAssignment(user_id=1,task_id=1,is_completed=True,is_correct=False,assigned_date=local_today()))
        r=(await self.campus("retry",target=1))["run"]
        a=await self.campus("answer",title=r["token"],response="0.5")
        self.assertEqual(a["league"]["name"],"Весна")
        self.assertEqual(a["league"]["ranking"],[["6А",0,1]])
        self.assertEqual(a["mistakes"][0]["count"],1)

    async def test_vault(self):
        from webapp import campus
        with patch.object(campus,"puzzle",return_value=("?",12,"hint")):
            a=await self.campus("vault")
            for i in range(5):
                a=await self.campus("answer",title=a["run"]["token"],response="12")
            self.assertEqual(a["points"],1)
            self.assertEqual(a["summary"]["score"],5)



    def test_science_preserved(self):
        from webapp import campus
        p={"science":19}
        campus.bonuses({"science":{"0":{"n":8},"1":{"n":11}}},p)
        self.assertEqual(p,{"science":19,"campus_tech":[0]})
