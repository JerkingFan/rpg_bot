import unittest
import json
from fastapi import HTTPException
from webapp import economy as e, robots, freight, civic


class Robots(unittest.TestCase):
    def setUp(self):
        self.w=e.world(0)
        self.w["accounts"]["12"]=e.account()
        civic.register(self.w,"12")

    @property
    def p(self):
        return self.w["accounts"]["12"]

    def cmd(self,code,verb="start"):
        return e.apply(self.w,"12",e.Command(op="robot",verb=verb,program=code,rev=self.p["rev"]))

    def test_preview_loop(self):
        before=self.p.copy()
        result=self.cmd("for i in range(5):\n    if stock(i) < 10:\n        produce(i)\nprint(12 // 5)\ndeliver(1)","test")
        self.assertEqual(self.p,before)
        self.assertEqual(result["plan"],[1,2,3,4])
        self.assertEqual(result["output"],["2"])
        self.assertEqual(result["offer"]["item"],1)
        self.assertFalse(freight.network(self.w)["jobs"])

    def test_offline_stop(self):
        self.cmd("produce(2)\nif not busy:\n    deliver(0)")
        e.advance(self.w,1)
        self.assertEqual(self.p["made"],[0,0,2,0,0])
        self.assertIn("bot:12",self.w["freight"]["jobs"])
        self.cmd("","stop")
        self.w=json.loads(json.dumps(self.w))
        e.advance(self.w,12)
        self.assertEqual(self.p["robot_runs"],1)
        self.assertEqual(self.p["cash"],508)
        self.assertEqual(self.p["plan"],[0,1,2,3,4])
        self.assertFalse(self.w["freight"]["jobs"])

    def test_bad_programs(self):
        for source in ("while True: pass","import os","print(price(9))","a = 1 // 0",
                       "x = (1).__class__","open(1)","for i in range(25): pass",
                       "for i in range(24):\n    for j in range(24):\n        print(1)"):
            with self.assertRaises(HTTPException):
                self.cmd(source)

    def test_runtime_error(self):
        self.cmd("a = 10 // (1-tick)")
        e.advance(self.w,2)
        self.assertFalse(self.p["robot"]["on"])
        self.assertTrue(sum(self.p["made"]))
