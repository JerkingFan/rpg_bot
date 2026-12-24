"""Тесты чистых функций RPG-слоя."""
import unittest
from datetime import timedelta

from database.models import Task, User
from services.rpg import (
    DAILY_COIN_CAP,
    DAILY_XP_CAP,
    ensure_week_reset,
    mastery_bar,
    next_rank_info,
    premium_active,
    premium_days_left,
    rank_for_level,
    rank_progress,
    skill_for_topic,
    week_start_for,
    wrong_penalty_xp,
    xp_bar,
)
from utils.time import in_quiet_hours, utcnow


class SkillMappingTests(unittest.TestCase):
    def test_known_skills(self):
        self.assertEqual(skill_for_topic("Алгебра 7кл §1"), "algebra")
        self.assertEqual(skill_for_topic("Геометрия. Треугольники"), "geometry")
        self.assertEqual(skill_for_topic("Тригонометрия: sin и cos"), "trigonometry")
        self.assertEqual(skill_for_topic("Производная функции"), "derivatives")

    def test_unknown_falls_back_to_algebra(self):
        self.assertEqual(skill_for_topic(None), "algebra")
        self.assertEqual(skill_for_topic(""), "algebra")
        self.assertEqual(skill_for_topic("Логика"), "algebra")


class RankTests(unittest.TestCase):
    def test_ranks(self):
        self.assertEqual(rank_for_level(1), "Пепел")
        self.assertEqual(rank_for_level(5), "Искра")
        self.assertEqual(rank_for_level(10), "Пламя")
        self.assertEqual(rank_for_level(15), "Феникс")
        self.assertEqual(rank_for_level(25), "Апостол")
        self.assertEqual(rank_for_level(100), "Апостол")

    def test_next_rank_info(self):
        self.assertEqual(next_rank_info(1), ("Искра", 5, 1))
        self.assertEqual(next_rank_info(5), ("Пламя", 10, 5))
        self.assertEqual(next_rank_info(25), (None, None, 25))

    def test_rank_progress(self):
        user = User(level=4, xp=350)
        info = rank_progress(user)
        self.assertEqual(info["next_rank"], "Искра")
        self.assertEqual(info["xp_to_next_rank"], 50)
        self.assertGreater(info["rank_progress"], 0)
        maximum = rank_progress(User(level=25, xp=9999))
        self.assertIsNone(maximum["next_rank"])
        self.assertEqual(maximum["rank_progress"], 100)


class WeekResetTests(unittest.TestCase):
    def test_week_resets_on_new_monday(self):
        user = User(
            week_xp=120,
            week_start=week_start_for() - timedelta(days=7),
        )
        ensure_week_reset(user)
        self.assertEqual(user.week_xp, 0)
        self.assertEqual(user.week_start, week_start_for())

    def test_same_week_keeps_xp(self):
        user = User(week_xp=120, week_start=week_start_for())
        ensure_week_reset(user)
        self.assertEqual(user.week_xp, 120)


class QuietHoursTests(unittest.TestCase):
    def test_window_across_midnight(self):
        self.assertTrue(in_quiet_hours(23, 22, 8))
        self.assertTrue(in_quiet_hours(7, 22, 8))
        self.assertFalse(in_quiet_hours(8, 22, 8))
        self.assertFalse(in_quiet_hours(12, 22, 8))

    def test_disabled_when_equal(self):
        self.assertFalse(in_quiet_hours(12, 0, 0))
        self.assertFalse(in_quiet_hours(3, 9, 9))

    def test_day_window(self):
        self.assertTrue(in_quiet_hours(9, 8, 22))
        self.assertFalse(in_quiet_hours(22, 8, 22))


class PremiumTests(unittest.TestCase):
    def test_premium_window(self):
        now = utcnow()
        user = User(premium_until=now + timedelta(days=7))
        self.assertTrue(premium_active(user, now))
        self.assertEqual(premium_days_left(user, now), 7)

    def test_expired_or_missing_premium(self):
        now = utcnow()
        self.assertFalse(premium_active(User(premium_until=None), now))
        self.assertEqual(premium_days_left(User(premium_until=None), now), 0)
        expired = User(premium_until=now - timedelta(seconds=1))
        self.assertFalse(premium_active(expired, now))
        self.assertEqual(premium_days_left(expired, now), 0)


class WrongPenaltyTests(unittest.TestCase):
    def test_penalty_is_ten_percent_of_base_reward(self):
        self.assertEqual(wrong_penalty_xp(Task(difficulty="easy")), 1)
        self.assertEqual(wrong_penalty_xp(Task(difficulty="medium")), 1)
        self.assertEqual(wrong_penalty_xp(Task(difficulty="hard")), 2)


class BarTests(unittest.TestCase):
    def test_xp_bar_bounds(self):
        self.assertEqual(len(xp_bar(0)), 10)
        self.assertTrue(xp_bar(0).startswith("░"))
        self.assertEqual(xp_bar(99), "█████████░")
        self.assertEqual(xp_bar(100), "░░░░░░░░░░")

    def test_mastery_bar_clamps(self):
        self.assertEqual(mastery_bar(-10), "░" * 10)
        self.assertEqual(mastery_bar(0), "░" * 10)
        self.assertEqual(mastery_bar(100), "█" * 10)
        self.assertEqual(mastery_bar(150), "█" * 10)


class CapTests(unittest.TestCase):
    def test_caps_are_positive(self):
        self.assertGreater(DAILY_XP_CAP, 0)
        self.assertGreater(DAILY_COIN_CAP, 0)


if __name__ == "__main__":
    unittest.main()
