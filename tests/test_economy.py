import asyncio
import json
import tempfile
import unittest
from unittest.mock import patch

from fastapi import HTTPException
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from database.models import CityEconomy, User, Base
from webapp import economy as e


class Market(unittest.TestCase):
    def setUp(self):
        self.w = e.world(0)
        for o in self.w["orders"][:]:
            e.refund(self.w, o)
        for uid in "abc":
            self.w["accounts"][uid] = e.account()

    def test_fifo_partial_refund(self):
        w = self.w
        e.order(w, "a", "sell", 1, 3, 10)
        e.order(w, "b", "sell", 1, 4, 10)
        e.order(w, "c", "buy", 1, 5, 15)
        self.assertEqual([w["accounts"][u]["cash"] for u in "abc"], [530,520,450])
        self.assertEqual(w["orders"][0]["qty"], 2)
        oid = w["orders"][0]["id"]
        with self.assertRaises(HTTPException):
            e.apply(w, "a", e.Command(op="cancel", rev=0, order=oid))
        e.apply(w, "b", e.Command(op="cancel", rev=0, order=oid))
        self.assertEqual(sum(w["accounts"][u]["goods"][1] for u in "abc"),18)

    def test_offline_equivalence(self):
        w = self.w
        e.order(w, "a", "buy", 2, 4, 1)
        w["accounts"]["a"]["plan"] = []
        clone = json.loads(json.dumps(w))
        for tick in range(1, 577):
            e.advance(w, tick)
        e.advance(clone, 576)
        self.assertEqual(w,clone)
        self.assertEqual(w["accounts"]["a"]["cash"],500)
        self.assertGreater(w["accounts"]["b"]["goods"][4], 20)
        self.assertEqual(len(w["history"]),144)
        self.assertTrue(w["tape"])
        for p in w["accounts"].values():
            self.assertGreaterEqual(min(p["goods"]+[p["cash"]]),0)

    def test_upgrade_project_and_replay(self):
        w = self.w
        p = w["accounts"]["a"]
        p["goods"][4] = 2
        e.apply(w, "a", e.Command(op="upgrade",rev=0))
        c = e.Command(op="project",rev=1)
        e.apply(w, "a", c)
        with self.assertRaises(HTTPException):
            e.apply(w, "a", c)
        self.assertEqual((p["lines"],p["cash"],p["goods"][4],w["project"]),(2,300,0,1))

    def test_auto_sales_have_reserve_and_price_floor(self):
        w = self.w
        e.apply(w, "a", e.Command(op="auto",rev=0,item=1,reserve=3,price=12))
        e.order(w, "b", "buy", 1, 4, 11)
        e.sell_surplus(w)
        self.assertEqual(w["accounts"]["a"]["goods"][1],6)
        e.order(w, "c", "buy", 1, 4, 13)
        e.sell_surplus(w)
        self.assertEqual(w["accounts"]["a"]["goods"][1],3)
        self.assertEqual(w["accounts"]["a"]["cash"],539)
        self.assertEqual(w["accounts"]["c"]["goods"][1],9)
        e.apply(w,"a",e.Command(op="stop",rev=1,item=1))
        self.assertFalse(w["accounts"]["a"]["auto"])


class PersistentMarket(unittest.IsolatedAsyncioTestCase):
    async def test_server_lifespan_without_requests(self):
        with tempfile.TemporaryDirectory() as tmp:
            engine = create_async_engine("sqlite+aiosqlite:///"+tmp+"/clock.db")
            factory = async_sessionmaker(engine,expire_on_commit=False)
            try:
                async with engine.begin() as conn:
                    await conn.run_sync(Base.metadata.create_all)
                w=e.world(100)
                w["accounts"]["42"]=e.account()
                async with factory.begin() as db:
                    db.add(CityEconomy(id=1,payload=json.dumps(w)))
                with patch.object(e,"async_session",factory), patch.object(e,"time") as clock:
                    clock.time.return_value=101*300
                    async with e.lifespan(None):
                        for _ in range(100):
                            await asyncio.sleep(.025)
                            async with factory() as db:
                                saved=json.loads((await db.get(CityEconomy,1)).payload)
                            if saved["tick"]==101:
                                break
                        self.assertEqual(saved["accounts"]["42"]["made"][0],6)
            finally:
                await engine.dispose()

    async def test_no_clients_and_concurrent_fill(self):
        with tempfile.TemporaryDirectory() as tmp:
            engine = create_async_engine("sqlite+aiosqlite:///"+tmp+"/test.db")
            factory = async_sessionmaker(engine,expire_on_commit=False)
            try:
                async with engine.begin() as conn:
                    await conn.run_sync(Base.metadata.create_all)
                async with factory.begin() as db:
                    db.add_all([User(id=i,username="player"+str(i)) for i in [31,32,33]])
                with patch.object(e,"async_session",factory), patch.object(e,"time") as clock:
                    clock.time.return_value=30000
                    for i in [31,32,33]:
                        await e.run(i,e.Command())
                    async with factory.begin() as db:
                        row=await db.get(CityEconomy,1)
                        w=json.loads(row.payload)
                        for o in w["orders"][:]:
                            e.refund(w,o)
                        row.payload=json.dumps(w)
                    await e.run(31,e.Command(op="sell",item=1,qty=1,price=10,rev=0))
                    buy=e.Command(op="buy",item=1,qty=1,price=10,rev=0)
                    await asyncio.gather(e.run(32,buy),e.run(33,buy))
                    seller=await e.run(31,e.Command())
                    self.assertEqual(seller["me"]["cash"],510)
                    self.assertEqual(len(seller["book"]),1)
                    self.assertEqual(seller["book"][0]["uid"],"player")
                    await e.run(31,e.Command(op="report"))
                    await engine.dispose()
                    clock.time.return_value+=300*600
                    await e.run()
                    async with factory() as db:
                        w=json.loads((await db.get(CityEconomy,1)).payload)
                        self.assertEqual(w["tick"],700)
                        self.assertGreater(w["accounts"]["31"]["made"][4],0)
                    result=await e.run(31,e.Command(op="report"))
                    self.assertEqual(result["report"]["cycles"],600)
                    self.assertEqual(result["report"]["made"],result["me"]["made"])
            finally:
                await engine.dispose()
