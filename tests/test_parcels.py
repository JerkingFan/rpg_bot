import asyncio
import json
import tempfile
import unittest
from unittest.mock import patch

from fastapi import HTTPException
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from database.models import Base, User
from webapp import economy as e, civic, parcels, city


class Plots(unittest.TestCase):
    def setUp(self):
        self.w=e.world(10)
        for i in ("1","2"):
            self.w["accounts"][i]=e.account()
            civic.register(self.w,i)
            self.act("found",i,title="Test "+i)
            self.act("fund",i,amount=250)

    def act(self,verb,uid="1",**kw):
        e.apply(self.w,uid,e.Command(op="civic",verb=verb,rev=self.w["accounts"][uid]["rev"],**kw))

    def test_owner_construction_and_address(self):
        self.act("claim")
        self.act("construct")
        self.act("claim","2",lot=1)
        self.act("construct","2",lot=1)
        with self.assertRaises(HTTPException):
            self.act("launch")
        with self.assertRaises(HTTPException):
            self.act("design","2",lot=0,title="Wrong")
        with self.assertRaises(HTTPException):
            self.act("design",title="<svg>")
        self.act("design",title="Альфа",neon=4,color=3,role=2,theme=2)
        e.advance(self.w,11)
        rows=parcels.directory(self.w)
        self.assertNotEqual(city.site_key(rows[0]),city.site_key(rows[1]))
        self.assertEqual(rows[0]["sign"],"Альфа")
        self.assertFalse(rows[0]["building"])
        self.assertEqual(rows,parcels.directory(json.loads(json.dumps(self.w))))
        self.act("resell")
        self.assertIsNone(parcels.directory(self.w)[0]["owner"])

    def test_layout_and_equipment(self):
        self.act("claim")
        self.act("construct")
        self.act("supply",item=1,amount=2)
        self.act("rush")
        self.act("equip",target=15)
        with self.assertRaises(HTTPException):
            self.act("equip",target=16)
        for x,z in [(1,1),(4,5),(5,2)]:
            with self.assertRaises(HTTPException):
                self.act("arrange",target=3,x=x,z=z)
        self.act("arrange",target=3,x=7,z=3,color=2)
        site=self.w["companies"]["10001"]["sites"]["0"]
        self.assertEqual(parcels.bonus(site,0),10)
        self.act("arrange",target=3,x=-1)
        self.assertEqual(parcels.bonus(site,0),5)

    def test_old_buildings_migrate_once(self):
        self.w.pop("plots")
        for f in self.w["companies"].values():
            f["sites"]["0"]=dict(next=32,opened=True,earned=890,status="Открыто")
        parcels.migrate(self.w)
        self.assertFalse(parcels.migrate(self.w))
        self.assertEqual(len(self.w["plots"]),2)
        self.assertEqual(self.w["companies"]["10002"]["sites"]["0"]["earned"],890)

    def test_expansion(self):
        self.w["plots"]={str(i):"10001" for i in range(14)}
        self.act("claim","2",lot=16)
        self.assertGreater(parcels.directory(self.w)[16]["x"],82)
        length=len(parcels.directory(self.w))
        self.act("releaseplot","2",lot=16)
        self.assertEqual(len(parcels.directory(self.w)),length)


class ConcurrentPurchase(unittest.IsolatedAsyncioTestCase):
    async def test_only_one_debit(self):
        with tempfile.TemporaryDirectory() as tmp:
            engine=create_async_engine("sqlite+aiosqlite:///"+tmp+"/test.db")
            factory=async_sessionmaker(engine,expire_on_commit=False)
            try:
                async with engine.begin() as conn:
                    await conn.run_sync(Base.metadata.create_all)
                async with factory.begin() as session:
                    session.add_all([User(id=i,username="player"+str(i)) for i in [31,32]])
                with patch.object(e,"async_session",factory),patch.object(city,"publish_plots"):
                    for i in [31,32]:
                        await e.run(i,e.Command(op="civic",verb="found",title="Firm "+str(i),rev=0))
                    c=e.Command(op="civic",verb="claim",rev=1,lot=2)
                    result=await asyncio.gather(e.run(31,c),e.run(32,c),return_exceptions=True)
                    self.assertEqual(sum(isinstance(r,HTTPException) for r in result),1)
                    balances=[(await e.run(i,e.Command()))["civic"]["company"]["cash"] for i in (31,32)]
                    self.assertEqual(sorted(balances),[60,100])
            finally:
                await engine.dispose()
