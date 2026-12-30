import asyncio
import json
import tempfile
import time
import unittest
from unittest.mock import patch

from fastapi import HTTPException
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from database.models import Base, User
from webapp import city, civic, parcels, freight, economy as e


class Routes(unittest.TestCase):
    def setUp(self):
        self.w = e.world(0)
        parcels.migrate(self.w)
        self.enterContext(patch.object(city, "players", {}))
        for i in range(1,7):
            p = self.w["accounts"][str(i)] = e.account()
            civic.register(self.w,str(i))
            if i == 6:
                continue
            self.act("found",str(i),"civic",title=f"Цех {i}")
            f = self.w["companies"][p["code"]]
            f.update(cash=2000,stock=[30]*5)
            b = f["sites"][str(i-1)] = dict(next=12,earned=0)
            parcels.decorate(f,i-1,b,i-1)
            self.w["plots"][str(i-1)] = p["code"]
            self.act("line",str(i),item=i-1)
        self.p = self.w["accounts"]["6"]

    def act(self,verb,uid="6",op="freight",**kw):
        e.apply(self.w,uid,e.Command(op=op,verb=verb,rev=self.w["accounts"][uid]["rev"],**kw))

    def move(self,i):
        n = freight.nodes(self.w)[i]
        city.players[6] = dict(x=n["x"],z=n["z"],place=freight.PLACES[n["zone"]],seen=time.monotonic())
        self.p["planet"] = n["zone"]

    def load(self,src,dst):
        self.move(src)
        o = next(x for x in freight.view(self.w,"6")["offers"] if x["src"]==src and x["dst"]==dst)
        self.act("load",lot=src,target=dst,order=o["item"],price=o["price"])
        return o

    def deliver(self,src,dst):
        self.load(src,dst)
        self.move(dst)
        with patch("webapp.freight.time.time",return_value=time.time()+5):
            self.act("drop")

    def test_supply_chain_with_offline_cycles(self):
        self.deliver(3,100)
        self.deliver(4,101)
        self.deliver(4,102)
        e.advance(self.w,3)
        self.deliver(101,103)
        self.deliver(102,103)
        self.deliver(100,104)
        e.advance(self.w,6)
        self.assertEqual(freight.nodes(self.w)[104]["store"]["stock"][6],0)
        self.deliver(103,104)
        e.advance(self.w,9)
        self.deliver(104,0)
        self.assertEqual(self.p["shipments"],8)
        self.assertEqual(freight.nodes(self.w)[0]["store"]["stock"][6],1)
        with self.assertRaises(HTTPException):
            self.act("drop")

    def test_return_and_expiry_after_restart(self):
        buyer = self.w["companies"]["10001"]
        self.load(3,100)
        self.assertLess(buyer["cash"],2000)
        with self.assertRaises(HTTPException):
            self.act("line","1",item=0)
        self.act("return")
        self.assertEqual(buyer["cash"],2000)
        self.load(3,100)
        self.w=json.loads(json.dumps(self.w))
        e.advance(self.w,7)
        self.assertEqual(self.w["companies"]["10001"]["cash"],2000)
        self.assertEqual(self.w["freight"]["jobs"],{})
        self.assertEqual(self.w["freight"]["ports"][3]["stock"][0],12)

    def test_physical_pickup_and_space(self):
        self.move(0)
        with self.assertRaises(HTTPException):
            self.act("load",lot=3,target=0,price=7)
        self.act("fly",target=1)
        self.assertEqual(self.p["planet"],1)
        self.load(3,0)
        with self.assertRaises(HTTPException),patch("webapp.freight.time.time",return_value=time.time()+4):
            self.act("drop")
        with self.assertRaises(HTTPException):
            self.act("load",lot=3,target=0,price=7)
        self.act("observe",title="4")
        with self.assertRaises(HTTPException):
            self.act("observe",title="4")


class ParallelDelivery(unittest.IsolatedAsyncioTestCase):
    async def test_duplicate_delivery_pays_once(self):
        with tempfile.TemporaryDirectory() as tmp:
            engine = create_async_engine("sqlite+aiosqlite:///"+tmp+"/test.db")
            factory = async_sessionmaker(engine,expire_on_commit=False)
            try:
                async with engine.begin() as conn:
                    await conn.run_sync(Base.metadata.create_all)
                async with factory.begin() as s:
                    s.add(User(id=81,username="pilot"))
                live = dict(place="city",x=0,z=40,seen=time.monotonic())
                with patch.object(city,"players",{81:live}),patch.object(e,"async_session",factory),patch.object(city,"publish_plots"):
                    async def run(verb,rev,**kw):
                        return await e.run(81,e.Command(op="freight",verb=verb,rev=rev,**kw))
                    await run("fly",0,target=1)
                    live.update(place="selene",x=-22,z=-22)
                    await run("load",1,lot=3,target=0,order=0,price=7)
                    live.update(x=0,z=20)
                    await run("fly",2,target=0)
                    live.update(place="city",z=40)
                    with patch("webapp.freight.time.time",return_value=time.time()+3):
                        results=await asyncio.gather(run("drop",3),run("drop",3),return_exceptions=True)
                    self.assertEqual(sum(isinstance(r,HTTPException) for r in results),1)
                    state=await e.run(81,e.Command(op="manifest"))
                    self.assertEqual(state["me"]["cash"],508)
                    self.assertEqual(state["freight"]["delivered"],1)
                    self.assertFalse(state["freight"]["job"])
            finally:
                await engine.dispose()
