import json
import time
import unittest
from collections import deque
from unittest.mock import patch,AsyncMock
from fastapi import HTTPException
from sqlalchemy.ext.asyncio import async_sessionmaker,create_async_engine
from database.models import Base,User,Task,Topic,DailyAssignment,CityEconomy
from webapp import city,api,economy as e,federation as fed,civic,parcels
from services.rpg import ensure_rpg_defaults
from utils.time import local_today


class Union(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        engine=create_async_engine("sqlite+aiosqlite://")
        self.addAsyncCleanup(engine.dispose)
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        self.factory=async_sessionmaker(engine,expire_on_commit=False)
        for mod in (e,city,api):
            self.enterContext(patch.object(mod,"async_session",self.factory))
        self.enterContext(patch.object(city,"players",{}))
        self.enterContext(patch.object(city,"battle",None))
        async with self.factory() as db:
            await ensure_rpg_defaults(db)
        async with self.factory.begin() as db:
            for i in [1,2]:
                db.add(Topic(id=i,title=str(i)))
                db.add(User(id=i,current_topic_id=i,coins=43,username=str(i)))
                db.add(Task(id=i,topic_id=i,answer=str(i),text=f"Задание {i}",difficulty="easy",skill="algebra"))
                db.add(DailyAssignment(id=i,user_id=i,task_id=i,assigned_date=local_today()))
            w=e.world(int(time.time())//300)
            w["accounts"]["1"]=dict(e.account(),cash=125)
            db.add(CityEconomy(id=1,payload=json.dumps(w)))

    async def test_merge_and_spend(self):
        for _ in range(2):
            r=await e.run(1,e.Command(op="manifest"))
            self.assertEqual(r["me"]["cash"],168)
        cmd=e.Command(op="gear",target=0,rev=0)
        await e.run(1,cmd)
        with self.assertRaises(HTTPException):
            await e.run(1,cmd)
        async with self.factory.begin() as db:
            u=await db.get(User,1)
            self.assertEqual(u.coins,18)
            u.coins+=11
        self.assertEqual((await e.run(1,e.Command()))["me"]["cash"],29)
        await e.run()
        self.assertEqual((await e.run(1,e.Command(op="manifest")))["me"]["cash"],29)

    async def test_team_homework(self):
        app=api.create_app()
        submit=next(r.endpoint for r in app.routes if getattr(r,"name","")=="api_answer")
        for i in [1,2]:
            p=city.players[i]=dict(uid=i,id=i,team=False,name=str(i),secret=str(i),queue=deque())
            city.enter(p,{})
        for _ in range(110):
            city.tick(.05)
        cards={}
        for i in [1,2]:
            request=AsyncMock()
            request.headers={"x-player":str(i)}
            request.json.return_value=dict(round=1,id=city.battle["id"])
            cards[i]=await city.lesson(request,i)
            self.assertEqual(cards[i]["assignment"],i)
            self.assertNotIn("expected",cards[i])
        with self.assertRaises(HTTPException):
            await submit(1,api.AnswerIn(answer="1",round_token=cards[2]["token"]),1)
        for i in [1,2]:
            token=cards[i]["token"]
            msg=dict(type="answer",round=1,v=str(i),token=token)
            city.action(city.players[i],msg,10)
            self.assertFalse(city.players[i]["done"])
            body=api.AnswerIn(answer="1",round_token=token)
            result=await submit(i,body,i)
            self.assertEqual(result["status"],"correct" if i==1 else "wrong")
            self.assertNotIn("reward",await submit(i,body,i))
            # The second network request never reached the game server.
            city.settle_round(10)
            p=city.players[i]
            self.assertTrue(p["done"])
            p["queue"].clear()
            city.settle_round(11)
            self.assertEqual(p["receipt"]["round"],1)
            self.assertEqual(p["receipt"]["ok"],i==1)
            self.assertTrue(p["receipt"]["homework"])
            self.assertFalse(p["queue"])
            city.action(p,msg,12)
        self.assertFalse(city.battle["pause"])
        self.assertEqual(city.players[1]["good"],1)
        self.assertEqual(city.players[2]["bad"],1)
        async with self.factory() as db:
            for i in [1,2]:
                a=await db.get(DailyAssignment,i)
                self.assertTrue(a.is_completed)
                self.assertEqual(a.is_correct,i==1)

    async def test_all_projects(self):
        w=e.world(0)
        parcels.migrate(w)
        p=w["accounts"]["1"]=e.account()
        civic.register(w,"1")
        f=w["companies"][p["code"]]=dict(owner=p["code"],team={},cash=50000,stock=[200]*5,log=[])
        for i,x in enumerate(fed.options(w,f)):
            fed.build(w,p,i,x["cost"])
            with self.assertRaises(HTTPException):
                fed.build(w,p,i,x["cost"])
        f["stock"]=[50]*5
        w["tick"]=12
        fed.tick(w)
        self.assertTrue(all(fed.active(f,i) for i in range(8)))
        self.assertEqual(f["stock"],[48,52,50,51,50])
        w["tick"]=36
        fed.tick(w)
        self.assertTrue(fed.active(f,8))
        self.assertEqual(f["stock"][4],51)
