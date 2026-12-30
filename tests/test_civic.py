import json
import unittest

from fastapi import HTTPException

from webapp import civic
from webapp import economy as e


class CivicTests(unittest.TestCase):
    def setUp(self):
        self.w = e.world(0)
        for u in ("alice", "bob", "chris"):
            self.w["accounts"][u] = e.account()
            civic.register(self.w,u)
        self.alice, self.bob = (self.w["accounts"][k] for k in ("alice","bob"))

    def cmd(self, verb, user="alice", target=0, amount=1, **kwargs):
        p = self.w["accounts"][user]
        e.apply(self.w,user,e.Command(op="civic",rev=p["rev"],verb=verb,
                                      target=target,amount=amount,**kwargs))

    def hire(self):
        self.cmd("found",title="Орбита")
        self.cmd("invite",target=10002,amount=12)
        self.assertEqual(self.bob["firm"],"")
        self.cmd("accept","bob",10001)
        return self.w["companies"]["10001"]

    def test_payroll_offline_and_early_exit(self):
        f = self.hire()
        self.assertEqual(f["cash"],88)
        e.advance(self.w,12)
        self.assertEqual((self.bob["cash"],f["cash"]),(512,76))
        e.advance(self.w,17)
        self.cmd("quit","bob")
        self.assertEqual((self.bob["cash"],f["cash"]),(517,83))
        self.assertFalse(f["team"])
        self.assertFalse(self.bob["firm"])
        self.cmd("dissolve")
        self.assertEqual(self.alice["cash"],483)

    def test_unfunded_shift_restart(self):
        f = self.hire()
        self.cmd("dividend",amount=88)
        e.advance(self.w,40)
        self.assertEqual(self.bob["cash"],512)
        self.assertEqual(f["team"]["10002"]["end"],0)
        self.cmd("fund",amount=24)
        e.advance(self.w,53)
        self.assertEqual(self.bob["cash"],524)
        self.cmd("fire",target=10002)
        self.assertFalse(self.bob["firm"])

    def test_no_access_to_company_cash(self):
        f = self.hire()
        for u in ["bob","chris"]:
            for verb in ["dividend","claim","construct","fire","loan","dissolve"]:
                with self.assertRaises(HTTPException):
                    self.cmd(verb,u)
        self.assertEqual(f["cash"],88)
        with self.assertRaises(HTTPException):
            self.cmd("found","chris",title="орбита")
        with self.assertRaises(HTTPException):
            self.cmd("found","chris",title="<svg>")
        self.assertNotIn("alice",json.dumps(e.snapshot(self.w,"bob")))

    def test_site_production_loan_and_sale(self):
        self.cmd("found",title="Delta")
        self.cmd("fund",amount=100)
        self.cmd("claim")
        self.cmd("construct")
        e.advance(self.w,1)
        self.cmd("launch")
        self.cmd("supply",amount=3,item=0)
        self.cmd("loan",amount=70)
        f=self.w["companies"]["10001"]
        self.assertEqual(f["loan"]["due"],74)
        with self.assertRaises(HTTPException):
            self.cmd("dividend")
        e.advance(self.w,289)
        self.assertEqual(f["stock"][0],0)
        self.assertIsNone(f["loan"])
        self.assertEqual(f["sites"]["0"]["earned"],33)
        self.assertEqual(f["cash"],49)
        self.cmd("pause")
        self.cmd("resell")
        self.assertEqual(f["cash"],154)

    def test_transfer_savings_and_deposit(self):
        self.cmd("transfer",target=10002,amount=50)
        self.cmd("save",amount=30)
        self.cmd("withdraw",amount=10)
        self.cmd("deposit",amount=200)
        e.advance(self.w,287)
        self.assertEqual((self.bob["cash"],self.alice["cash"]),(550,230))
        e.advance(self.w,300)
        self.assertEqual(self.alice["cash"],432)
        self.assertEqual(self.alice["savings"],20)
        with self.assertRaises(HTTPException):
            self.cmd("transfer",target=10002,amount=1000)

    def test_home_ownership_collision_rotation_and_storage(self):
        self.cmd("furnish",target=4)
        self.assertEqual(self.alice["cash"],375)
        self.assertEqual(len(self.bob["furniture"]),4)
        self.cmd("move",target=4,x=9,z=2,rotation=1,color=2)
        for x,z in [(9,2),(7,4),(1,1)]:
            with self.assertRaises(HTTPException):
                self.cmd("move",target=4,x=x,z=z)
        self.assertEqual(self.alice["furniture"][4]["color"],2)
        self.cmd("move",target=4,x=-1)
        self.assertEqual(self.alice["furniture"][4]["x"],-1)
        self.cmd("theme",target=2)
        self.assertEqual(self.bob["theme"],0)

    def test_legacy_account_keeps_progress(self):
        p=e.account()
        p.update(cash=888,lines=3)
        self.w["accounts"]["old"]=p
        civic.register(self.w,"old")
        civic.register(self.w,"old")
        self.assertEqual((p["cash"],p["lines"],p["code"]),(888,3,"10004"))

    def test_job_board(self):
        self.cmd("found",title="Порт")
        self.cmd("publish",amount=6,role=1)
        self.cmd("apply","bob",10001)
        self.assertTrue(e.snapshot(self.w,"bob")["civic"]["jobs"]["10001"]["sent"])
        self.cmd("retract","bob",10001)
        self.cmd("apply","bob",10001)
        self.cmd("invite",target=10002,amount=6,role=1)
        self.assertFalse(self.bob["firm"])
        self.cmd("accept","bob",10001)
        self.assertNotIn("applicants",e.snapshot(self.w,"bob")["civic"]["company"])
        self.cmd("unlist")
        self.assertFalse(e.snapshot(self.w,"chris")["civic"]["jobs"])
