import unittest
from unittest.mock import patch
from datetime import datetime, timedelta
from fastapi import HTTPException
from sqlalchemy.ext.asyncio import async_sessionmaker,create_async_engine
from database.models import Base,User,Task,Topic,TopicProgress,DailyAssignment,CityPath
from webapp import pathways as x, teacher, economy as e, civic, parcels


class Routes(unittest.IsolatedAsyncioTestCase):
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

    async def sync(self):
        async with self.factory.begin() as db:
            return await x.sync(db,await db.get(User,1),self.w,self.p,dict(daily=1))

    async def test_grade_and_alternatives(self):
        await self.save(kind="rule",tech=9,threshold=70,topics=[2])
        await self.save(kind="group",student=1,group="6А")
        await self.save(kind="rule",group="6А",tech=9,threshold=30,topics=[1,2])
        data=await self.sync()
        self.assertIn(9,self.p["tech"])
        self.assertEqual(data["paths"][9]["score"],35)
        report=await self.save(kind="rule",student=1,tech=9,threshold=80,topics=[2])
        self.assertEqual(report["students"][0]["paths"][9]["need"],80)
        self.assertEqual(report["students"][1]["paths"][9]["need"],70)
        await self.sync()
        self.assertIn(9,self.p["tech"])
        with self.assertRaises(HTTPException):
            await self.save(kind="rule",topics=[999])

    async def test_event_once(self):
        await self.save(kind="event",title="Рейс",topics=[1],student=1)
        async with self.factory.begin() as db:
            db.add(DailyAssignment(user_id=1,task_id=1,is_correct=True,is_completed=True,
                completed_at=datetime.utcnow()+timedelta(seconds=1)))
        cash=self.p["cash"]
        energy=self.p["goods"][0]
        self.assertTrue((await self.sync())["events"][0]["paid"])
        await self.sync()
        self.assertEqual(self.p["cash"],cash+50)
        self.assertEqual(self.p["goods"][0],energy+1)

    async def test_small_team(self):
        p=self.p
        f=self.w["companies"][p["code"]]=dict(owner=p["code"],team={},cash=900,stock=[10]*5)
        p["tech"]=[1,3,7]
        self.assertEqual(x.crew(self.w,f),[6,8])
        with self.assertRaises(HTTPException):
            x.project(self.w,p,250)
        x.project(self.w,p,410)
        self.assertEqual(f["cash"],490)
        with self.assertRaises(HTTPException):
            x.project(self.w,p,410)

    async def test_pulse(self):
        with patch.object(e,"async_session",self.factory):
            self.assertTrue((await e.run(1,e.Command(op="pulse",role=0)))["ok"])
            result=await e.run(1,e.Command(op="manifest"))
            self.assertIn("study",result["me"]["play40"])
