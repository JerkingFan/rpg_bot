import unittest
from collections import deque
from unittest.mock import patch

from fastapi import HTTPException
from webapp import city, economy as e, civic


class Visits(unittest.TestCase):
    def setUp(self):
        self.people = {
            i:dict(id=i,uid=i,name=f"Test {i}",team=False,place="city",x=0,z=28,
                   chat=0,queue=deque(),seen=100)
            for i in [1,2,3]
        }
        ctx=patch.object(city,"players",self.people)
        ctx.start()
        self.addCleanup(ctx.stop)
        self.host,self.guest,self.outside=self.people.values()
        city.enter_space(self.host,"flat:1",dict(code="10001"))

    def test_permission_and_expiry(self):
        city.action(self.guest,dict(type="visit",target=1),101)
        self.assertEqual(self.guest["place"],"city")
        city.action(self.host,dict(type="invite",target=2),102)
        city.action(self.guest,dict(type="visit",target=1),223)
        self.assertEqual(self.guest["place"],"city")
        city.action(self.guest,dict(type="move",place="flat:1"),224)
        self.assertEqual(self.guest["place"],"city")

    def test_private_chat_and_departure(self):
        city.action(self.host,dict(type="invite",target=2),102)
        city.action(self.guest,dict(type="visit",target=1),103)
        self.assertEqual(self.guest["place"],"flat:1")
        city.action(self.guest,dict(type="chat",text="Hello"),104)
        self.assertEqual(self.host["queue"][-1]["text"],"Hello")
        self.assertFalse(self.outside["queue"])
        city.leave_space(self.host)
        self.assertEqual(self.guest["place"],"city")
        self.assertEqual(self.guest["z"],28)

    def test_guest_expulsion_and_disconnect(self):
        city.action(self.host,dict(type="invite",target=2),102)
        city.action(self.guest,dict(type="visit",target=1),103)
        city.action(self.host,dict(type="expel",target=2),104)
        city.action(self.guest,dict(type="visit",target=1),105)
        self.assertEqual(self.guest["place"],"city")
        city.action(self.host,dict(type="invite",target=2),106)
        city.action(self.guest,dict(type="visit",target=1),107)
        self.guest["seen"]=119
        city.advance(120)
        self.assertNotIn(1,self.people)
        self.assertEqual(self.guest["place"],"city")

    def test_site_proximity(self):
        city.action(self.guest,dict(type="site",target=0),103)
        self.assertEqual(self.guest["place"],"city")
        from webapp.parcels import CENTRE
        sites=[dict(id=i,x=x,z=z,owner="10002",kind=i,building=False) for i,(x,z) in enumerate(CENTRE[:5])]
        ctx=patch.object(city,"plots",sites)
        ctx.start()
        self.addCleanup(ctx.stop)
        for i,(x,z) in enumerate(CENTRE[:5]):
            self.guest.update(x=x,z=z)
            city.action(self.guest,dict(type="site",target=i),105)
            self.assertEqual(self.guest["place"],f"site:{i}:10002:{i}")
            city.action(self.guest,dict(type="outside"),106)

    def test_service_paid_to_business_and_expires(self):
        w=e.world(1)
        for uid in ["a","b"]:
            w["accounts"][uid]=e.account()
            civic.register(w,uid)
        def cmd(uid,verb,**kwargs):
            e.apply(w,uid,e.Command(op="civic",verb=verb,rev=w["accounts"][uid]["rev"],**kwargs))
        cmd("a","found",title="Кафе")
        cmd("a","fund",amount=100)
        cmd("a","claim")
        cmd("a","construct")
        e.advance(w,2)
        cmd("a","launch")
        cmd("a","supply",amount=3)
        cmd("b","service",target=10001)
        f=w["companies"]["10001"]
        self.assertEqual((f["cash"],f["stock"][0]),(29,2))
        p=w["accounts"]["b"]
        self.assertEqual(p["cash"],491)
        with self.assertRaises(HTTPException):
            cmd("b","service",target=10001)
        before=p["made"][0]
        e.apply(w,"b",e.Command(op="plan",rev=p["rev"],plan=[0]))
        e.advance(w,15)
        self.assertEqual(p["made"][0]-before,12*7+6)
