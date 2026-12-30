import json
import time
from unittest import TestCase
from unittest.mock import patch
from fastapi import HTTPException
from webapp import economy as e, civic, parcels, city, freight


class Exchange(TestCase):
    def setUp(self):
        self.w=e.world(10)
        parcels.migrate(self.w)
        for i in ("1","2","3"):
            self.w["accounts"][i]=e.account()
            civic.register(self.w,i)
        self.act("1","found",op="civic",title="Альфа")
        self.f=self.w["companies"]["10001"]
        b=self.f["sites"]["0"]=dict(next=22,earned=0)
        parcels.decorate(self.f,0,b,0)
        self.f["stock"][0]=30
        self.act("1","ipo",qty=40,price=5)

    def act(self,u,v,op="shares",**kw):
        return e.apply(self.w,u,e.Command(op=op,verb=v,target=10001,rev=self.w["accounts"][u]["rev"],**kw))

    def test_fill_price_priority_and_cancellation(self):
        self.act("2","bid",qty=10,price=8)
        self.assertEqual(self.f["cash"],150)
        p=self.w["accounts"]["2"]
        self.assertEqual(p["cash"],450)
        self.act("2","ask",qty=7,price=3)
        self.act("3","bid",qty=10,price=6)
        self.assertEqual(self.f["cash"],165)
        self.assertEqual(p["cash"],471)
        self.assertEqual(p["shares"]["10001"]["realized"],-14)
        self.assertEqual(self.w["accounts"]["3"]["cash"],464)
        self.act("3","bid",qty=2,price=1)
        order=self.w["equities"]["10001"]["orders"][0]
        with self.assertRaises(HTTPException):
            self.act("2","cancel",order=order["id"])
        self.act("3","cancel",order=order["id"])
        self.assertEqual(self.w["accounts"]["3"]["cash"],464)

    def test_locked_shares_and_dividends(self):
        self.act("2","bid",qty=40,price=5)
        self.act("2","ask",qty=40,price=7)
        with self.assertRaises(HTTPException):
            self.act("2","ask",qty=1,price=6)
        with self.assertRaises(HTTPException):
            self.act("1","ask",qty=10,price=7)
        self.act("1","dividend",op="civic",amount=51)
        self.assertEqual(self.w["accounts"]["2"]["cash"],320)
        self.assertEqual(self.w["accounts"]["1"]["cash"],431)
        self.assertEqual(self.f["cash"],249)
        self.act("1","policy",reserve=50)
        e.advance(self.w,22)
        self.assertGreater(self.w["equities"]["10001"]["paid"],51)
        self.assertEqual(self.w["equities"]["10001"]["revenue"],0)

    def test_replay_and_expiry(self):
        c=e.Command(op="shares",verb="bid",target=10001,price=3,qty=5,rev=0)
        e.apply(self.w,"2",c)
        with self.assertRaises(HTTPException):
            e.apply(self.w,"2",c)
        e.advance(self.w,298)
        self.assertEqual(self.w["accounts"]["2"]["cash"],500)
        self.assertFalse(self.w["equities"]["10001"]["orders"])


class Pioneer(TestCase):
    def test_mine_station_colony(self):
        w=e.world(0)
        p=w["accounts"]["1"]=e.account()
        civic.register(w,"1")
        live=dict(place="flight",seen=time.monotonic(),craft=[0,0,0,0,0])
        self.enterContext(patch.object(city,"players",{1:live}))
        p.update(departure=time.time()-60,goods=[100]*5)
        def act(verb,i,op="frontier"):
            e.apply(w,"1",e.Command(op=op,verb=verb,target=i,rev=p["rev"]))
        with self.assertRaises(HTTPException):
            act("mine",8)
        for i in (8,11):
            live["craft"]=[*freight.BODIES[i][:3],0,0]
            act("scan",i,"freight")
            if i==8:
                act("mine",i)
                with self.assertRaises(HTTPException):
                    act("mine",i)
            act("build",i)
            with self.assertRaises(HTTPException):
                act("build",i)
            act("upgrade",i)
        act("dock",11,"freight")
        self.assertEqual(p["planet"],11)
        w=json.loads(json.dumps(w))
        p=w["accounts"]["1"]
        e.advance(w,12)
        station,colony=w["frontier"]["sites"]
        self.assertEqual(station["stored"],8)
        self.assertEqual(colony["people"],8)
        act("collect",8)
        self.assertEqual(station["stored"],0)
        with self.assertRaises(HTTPException):
            act("collect",8)
        e.advance(w,100)
        self.assertEqual(colony["fuel"],0)
        self.assertLessEqual(station["stored"],48)
