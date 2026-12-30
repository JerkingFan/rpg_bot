import time
from unittest import TestCase
from unittest.mock import patch

from fastapi import HTTPException
from webapp import city, civic, economy as e, freight


class Exploration(TestCase):
    def setUp(self):
        self.w=e.world(10)
        self.p=self.w["accounts"]["12"]=e.account()
        civic.register(self.w,"12")
        self.live=dict(place="city",x=0,z=40,seen=time.monotonic(),team=False)
        self.enterContext(patch.object(city,"players",{12:self.live}))

    def cmd(self,verb,target=0):
        e.apply(self.w,"12",e.Command(op="freight",verb=verb,target=target,rev=self.p["rev"]))

    def move(self,i):
        x,y,z,r=freight.BODIES[i]
        city.action(self.live,dict(type="move",place="flight",craft=[x,y,z+r+20,0,0]),time.monotonic())

    def test_scan_and_land(self):
        self.cmd("launch")
        self.move(0)
        self.cmd("scan")
        self.cmd("scan")
        self.assertEqual(self.p["atlas"],[0])
        with self.assertRaises(HTTPException):
            self.cmd("dock",1)
        self.move(1)
        with patch("webapp.freight.time.time",return_value=time.time()+9):
            self.cmd("scan",1)
            self.cmd("dock",1)
        self.assertEqual(self.p["planet"],1)
        self.assertEqual(self.p["atlas"],[0,1])
        self.assertNotIn("departure",self.p)

    def test_recall_and_invalid_dock(self):
        self.cmd("launch")
        self.move(4)
        with self.assertRaises(HTTPException):
            self.cmd("dock",4)
        self.cmd("recall")
        self.assertNotIn("departure",self.p)
