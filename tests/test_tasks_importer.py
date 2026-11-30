"""Тесты парсеров импорта заданий."""
import unittest

from services.tasks_importer import parse_any, parse_loose_tasks, parse_tasks_file


class LooseParserTests(unittest.TestCase):
    def test_numbered_tasks_and_answers(self):
        content = """1. Найди $2x+3y$
= 16

2) Реши $x^2-5x+6=0$
Ответ: 2, 3

3. Вычисли 2+2
= 4
"""
        sections = parse_loose_tasks(content, default_topic="Алгебра")
        self.assertEqual(len(sections), 1)
        section = sections[0]
        self.assertEqual(section["name"], "Алгебра")
        self.assertEqual(len(section["tasks"]), 3)
        self.assertEqual(section["tasks"][0]["text"], "Найди $2x+3y$")
        self.assertEqual(section["tasks"][0]["answer"], "16")
        self.assertEqual(section["tasks"][1]["answer"], "2, 3")
        self.assertEqual(section["tasks"][2]["answer"], "4")

    def test_difficulty_markers(self):
        content = """[easy] Вычисли 1+1
= 2

[hard]
Докажи теорему
"""
        section = parse_loose_tasks(content)[0]
        self.assertEqual(section["tasks"][0]["difficulty"], "easy")
        self.assertEqual(section["tasks"][1]["difficulty"], "hard")
        self.assertIsNone(section["tasks"][1]["answer"])

    def test_dashes_split_tasks(self):
        content = "Первое\n= 1\n---\nВторое\n= 2"
        section = parse_loose_tasks(content)[0]
        self.assertEqual(len(section["tasks"]), 2)


class ParserSelectionTests(unittest.TestCase):
    def test_strict_format_detected(self):
        content = """[topic] Геометрия | hard
Найди площадь
= 28.26
"""
        sections = parse_any(content, default_topic="Игнор")
        self.assertEqual(len(sections), 1)
        self.assertEqual(sections[0]["name"], "Геометрия")
        self.assertEqual(sections[0]["difficulty"], "hard")
        self.assertEqual(sections[0]["tasks"][0]["answer"], "28.26")

    def test_loose_format_uses_default_topic(self):
        sections = parse_any("Задача\n= 5", default_topic="Физика")
        self.assertEqual(sections[0]["name"], "Физика")
        self.assertEqual(sections[0]["tasks"][0]["text"], "Задача")

    def test_strict_parser_keeps_individual_section(self):
        content = """[individual] @student | Алгебра
Индивидуальная задача
= 7
"""
        sections = parse_tasks_file(content)
        self.assertEqual(len(sections), 1)
        self.assertEqual(sections[0]["type"], "individual")
        self.assertEqual(sections[0]["username"], "student")


if __name__ == "__main__":
    unittest.main()
