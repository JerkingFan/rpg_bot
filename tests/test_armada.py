from unittest import TestCase
from fastapi import HTTPException
from webapp import economy as e, civic, parcels, armada as a


class Fleet(TestCase):
    def setUp(self):
        self.w=e.world(10)
        parcels.migrate(self.w)
        for u in ("1","2","3"):
            p=self.w["accounts"][u]=e.account()
            civic.register(self.w,u)
            if u!="3":
                self.cmd(u,"found",op="civic",title="Альфа"+u)
                f=self.w["companies"][p["code"]]
                f.update(stock=[30]*5,cash=2000)
        self.f,self.b=self.w["companies"].values()

    def cmd(self,u,v,op="armada",**kw):
        return e.apply(self.w,u,e.Command(op=op,verb=v,rev=self.w["accounts"][u]["rev"],**kw))

    def advance(self,n):
        for _ in range(n):
            self.w["tick"]+=1
            a.tick(self.w)

    def test_build_and_transit(self):
        self.cmd("1","build")
        with self.assertRaises(HTTPException):
            self.cmd("1","send",target=8)
        self.advance(1)
        self.cmd("1","send",target=8,item=1,reserve=12)
        self.assertEqual(self.f["stock"][1],16)
        with self.assertRaises(HTTPException):
            self.cmd("1","send",target=1)
        self.advance(1)
        self.assertEqual(a.stock(self.f,8)[1],0)
        self.advance(1)
        self.assertEqual(a.stock(self.f,8)[1],12)
        self.cmd("1","send",target=0,item=1,reserve=12)
        self.advance(2)
        self.assertEqual(self.f["stock"][1],28)

    def test_contest(self):
        self.cmd("1","build")
        self.cmd("2","build",theme=1)
        self.advance(2)
        for u in ("1","2"):
            self.cmd(u,"send",target=8)
        self.advance(2)
        for u in ("1","2"):
            self.cmd(u,"claim",target=8)
        with self.assertRaises(HTTPException):
            self.cmd("1","standby")
        self.advance(10)
        self.assertEqual(a.state(self.w)["control"]["8"],"10002")
        self.assertEqual(a.stock(self.b,8)[1],1)
        self.assertEqual(self.f["navy"]["groups"][0]["damage"],5)
        self.cmd("1","repair")
        self.cmd("2","standby")
        self.advance(1)
        self.assertFalse(a.state(self.w)["control"])

    def test_escrow(self):
        self.cmd("1","offer",qty=6,price=10)
        with self.assertRaises(HTTPException):
            self.cmd("1","take",order=1)
        self.cmd("2","take",order=1,qty=4)
        self.assertEqual(self.b["cash"],1960)
        self.assertEqual(self.f["cash"],2040)
        self.advance(288)
        self.assertEqual(self.f["stock"][0],26)
        self.assertEqual(self.b["stock"][0],34)
        self.assertFalse(a.state(self.w)["orders"])

    def test_quote_and_access(self):
        with self.assertRaises(HTTPException):
            self.cmd("3","build")
        self.cmd("1","buy",qty=5,order=29)
        with self.assertRaises(HTTPException):
            self.cmd("2","buy",order=29)
        self.cmd("1","sell",qty=5,order=24)
        self.assertLess(self.f["cash"],2000)
        self.assertEqual(self.f["stock"][0],30)
