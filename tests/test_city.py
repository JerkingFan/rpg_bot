import unittest
from unittest.mock import patch
from collections import deque

from fastapi import HTTPException

from webapp import city
from webapp.deps import current_user_id
from keyboards.inline import city_kb


class CityTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        city.players.clear()
        city.history.clear()
        city.battle = None
        self.party = []
        for i in [1, 2]:
            p = dict(uid=i, id=i, name=f"Player {i}", team=False, queue=deque(), chat=0)
            self.party.append(p)
            city.players[i] = p

    def tearDown(self):
        city.players.clear()
        city.history.clear()
        city.battle = None

    async def test_no_unsigned_login(self):
        with patch("webapp.deps.WEBAPP_DEV_MODE", False):
            with self.assertRaises(HTTPException) as exc:
                await current_user_id(None, "52")
            self.assertEqual(exc.exception.status_code, 401)

    def test_city_launch(self):
        with patch("keyboards.inline.WEBAPP_URL", "https://example.org"), patch(
            "keyboards.inline.WEBAPP_LAUNCH_URL", "https://example.org?v=123"
        ):
            self.assertEqual(city_kb().inline_keyboard[0][0].web_app.url,
                             "https://example.org?v=123&city=1")

    def test_shared_pause_and_leave(self):
        a, b = self.party
        city.enter(a, {"kind": 3})
        city.enter(b, {"kind": 0})
        self.assertEqual(city.battle["cfg"]["kind"], 3)
        for _ in range(110):
            city.tick(.05)
        self.assertTrue(city.battle["pause"])
        ans = dict(type="answer", numeric=134, round=1)
        city.action(a, ans, 10)
        city.action(a, ans, 10)
        self.assertEqual(a["good"], 1)
        self.assertTrue(city.battle["pause"])
        city.action(b, dict(type="leave"), 10)
        self.assertFalse(city.battle["pause"])

    def test_chat_and_team_victory(self):
        a, b = self.party
        city.action(a, dict(type="chat", text="Hello"), 10)
        self.assertEqual(b["queue"][-1]["text"], "Hello")
        for player in self.party:
            city.enter(player, {})
        city.battle["hp"] = 52
        for player in self.party:
            city.action(player, dict(type="shot", at=[0, 3, -6], d=26), 11)
        self.assertIsNone(city.battle)
        self.assertTrue(all(p["queue"][-1]["win"] for p in self.party))
