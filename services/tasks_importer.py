"""Импорт заданий из текста.

Поддерживаются два формата:

1. Строгий, с секциями:

   ```
   [topic] Математика | medium
   Найди $2x+3y$
   = 16
   ---
   Реши $x^2-5x+6=0$
   = 2, 3
   ```

2. Свободный текст: задания разделяются пустой строкой или строкой `---`,
   ответ задаётся строкой `= ответ` (или `Ответ: ...`), сложность —
   маркером `[easy]` / `[medium]` / `[hard]`.

Свободный формат позволяет учителю просто прислать список задач сообщением,
не размечая темы и служебные заголовки.
"""
from __future__ import annotations

import re

from sqlalchemy import func, select

from database.base import async_session
from database.models import Task, Topic, User
from services.rpg import skill_for_topic

DIFFICULTIES = {"easy", "medium", "hard"}
NUMBER_RE = re.compile(r"^\s*(?:\d+[.)]|[-•])\s+")
ANSWER_RE = re.compile(r"^(?:ответ|answer)\s*[:\-]\s*(.+)$", re.IGNORECASE)


def _clean_difficulty(value: str | None, fallback: str = "medium") -> str:
    cleaned = (value or "").strip().lower()
    return cleaned if cleaned in DIFFICULTIES else fallback


def _parse_section_header(line: str) -> tuple[str, str | None]:
    """'[topic] Математика | medium' -> ('Математика', 'medium')"""
    body = line.split("]", 1)[1].strip()
    difficulty = None
    if "|" in body:
        name, diff = body.split("|", 1)
        return name.strip(), diff.strip().lower()
    return body, None


def _answer_from_line(line: str) -> str | None:
    """Вернуть ответ, если строка выглядит как `= ответ` или `Ответ: ...`."""
    stripped = line.strip()
    if not stripped:
        return None
    if stripped.startswith("="):
        return stripped[1:].strip()
    match = ANSWER_RE.match(stripped)
    if match:
        return match.group(1).strip()
    return None


def parse_tasks_file(content: str) -> list[dict]:
    sections: list[dict] = []
    current: dict | None = None
    buf: list[str] = []
    buf_answer: str | None = None
    buf_difficulty: str | None = None

    def flush_task():
        nonlocal buf, buf_answer, buf_difficulty
        if current is None:
            buf, buf_answer, buf_difficulty = [], None, None
            return
        text = "\n".join(buf).strip()
        if text:
            current["tasks"].append({
                "text": text,
                "answer": buf_answer,
                "difficulty": buf_difficulty,
            })
        buf, buf_answer, buf_difficulty = [], None, None

    def flush_section():
        nonlocal current
        flush_task()
        if current is not None and current["tasks"]:
            sections.append(current)
        current = None

    for raw in content.split("\n"):
        line = raw.rstrip()

        if line.startswith("[topic]"):
            flush_section()
            name, diff = _parse_section_header(line)
            current = {
                "type": "topic",
                "name": name,
                "difficulty": _clean_difficulty(diff),
                "tasks": [],
            }
            continue

        if line.startswith("[individual]"):
            flush_section()
            body = line[len("[individual]"):].strip()
            topic_name = None
            if "|" in body:
                user_part, topic_name = body.split("|", 1)
                user_part = user_part.strip()
                topic_name = topic_name.strip()
            else:
                user_part = body
            username = user_id = None
            if user_part.startswith("@"):
                username = user_part[1:]
            elif user_part.startswith("id:"):
                try:
                    user_id = int(user_part[3:])
                except ValueError:
                    pass
            else:
                username = user_part
            current = {
                "type": "individual",
                "username": username,
                "user_id": user_id,
                "topic_name": topic_name,
                "difficulty": "medium",
                "tasks": [],
            }
            continue

        if line.strip() == "---":
            flush_task()
            continue

        if current is not None:
            stripped = line.strip()
            # построчная сложность: [easy] / [medium] / [hard]
            if stripped.lower() in ("[easy]", "[medium]", "[hard]"):
                buf_difficulty = stripped.strip("[]").lower()
                continue
            if stripped.startswith("="):
                buf_answer = stripped[1:].strip()
                continue
            buf.append(line)

    flush_section()
    return sections


def parse_loose_tasks(
    content: str,
    *,
    default_topic: str = "Импорт",
    default_difficulty: str = "medium",
) -> list[dict]:
    """Разобрать свободный текст в одну секцию темы.

    Задания разделяются пустой строкой или `---`. Нумерация `1.` / `1)`
    и маркеры списка удаляются. Строка `= ответ` / `Ответ: ...` задаёт
    эталонный ответ для текущего задания.
    """
    tasks: list[dict] = []
    buf: list[str] = []
    answer: str | None = None
    difficulty = _clean_difficulty(default_difficulty)

    def flush():
        nonlocal buf, answer, difficulty
        text = "\n".join(buf).strip()
        if text:
            tasks.append({
                "text": text,
                "answer": answer,
                "difficulty": difficulty,
            })
        buf, answer, difficulty = [], None, _clean_difficulty(default_difficulty)

    for raw in content.splitlines():
        stripped = raw.strip()

        if not stripped or stripped == "---":
            flush()
            continue

        lowered = stripped.lower()
        if lowered in ("[easy]", "[medium]", "[hard]"):
            difficulty = lowered.strip("[]")
            continue

        inline = re.match(r"^\[(easy|medium|hard)\]\s*", stripped, re.IGNORECASE)
        if inline:
            difficulty = inline.group(1).lower()
            stripped = stripped[inline.end():].strip()
            if not stripped:
                continue

        # Заголовок темы внутри свободного текста: используем его как маркер
        # новой темы нельзя, поэтому просто пропускаем служебную строку.
        if stripped.startswith("[topic]") or stripped.startswith("[individual]"):
            continue

        answer_value = _answer_from_line(stripped)
        if answer_value is not None:
            answer = answer_value
            continue

        if buf and NUMBER_RE.match(stripped):
            flush()
        stripped = NUMBER_RE.sub("", stripped, count=1)
        if stripped:
            buf.append(stripped)

    flush()
    return [{
        "type": "topic",
        "name": (default_topic or "Импорт").strip() or "Импорт",
        "difficulty": _clean_difficulty(default_difficulty),
        "tasks": tasks,
    }]


def parse_any(
    content: str,
    *,
    default_topic: str | None = None,
    default_difficulty: str = "medium",
) -> list[dict]:
    """Выбрать строгий или свободный парсер по содержимому."""
    if "[topic]" in content or "[individual]" in content:
        sections = parse_tasks_file(content)
        # Секции без явной сложности получают сложность по умолчанию.
        for section in sections:
            section["difficulty"] = _clean_difficulty(
                section.get("difficulty"), _clean_difficulty(default_difficulty),
            )
        return sections
    return parse_loose_tasks(
        content,
        default_topic=default_topic or "Импорт",
        default_difficulty=default_difficulty,
    )


async def _find_topic(session, title: str) -> Topic | None:
    result = await session.execute(select(Topic).where(Topic.title == title))
    return result.scalar_one_or_none()


async def _resolve_individual_user(session, section: dict) -> User | None:
    if section.get("user_id"):
        return await session.get(User, section["user_id"])
    username = section.get("username")
    if not username:
        return None
    result = await session.execute(select(User).where(User.username == username))
    return result.scalar_one_or_none()


async def preview_import(
    content: str,
    *,
    default_topic: str | None = None,
    default_difficulty: str = "medium",
    skip_existing: bool = True,
) -> dict:
    """Посчитать, что будет добавлено, ничего не записывая в базу."""
    sections = parse_any(
        content,
        default_topic=default_topic,
        default_difficulty=default_difficulty,
    )
    stats = {
        "sections": len(sections),
        "tasks_total": 0,
        "tasks_new": 0,
        "tasks_existing": 0,
        "topics_new": 0,
        "topics_existing": 0,
        "individual_sections": 0,
        "errors": [],
        "sample": [],
    }

    async with async_session() as session:
        for section in sections:
            if section["type"] == "individual":
                stats["individual_sections"] += 1
                user = await _resolve_individual_user(session, section)
                if not user:
                    stats["errors"].append(
                        "Ученик не найден: @%s"
                        % (section.get("username") or section.get("user_id"))
                    )
                    continue
                topic_title = section.get("topic_name")
                if not topic_title:
                    if not user.current_topic_id:
                        stats["errors"].append(
                            f"@{user.username} без темы — укажи '| Тема'"
                        )
                        continue
                    topic = await session.get(Topic, user.current_topic_id)
                    topic_title = topic.title if topic else None
            else:
                topic_title = section["name"]

            if not topic_title:
                stats["errors"].append("Не удалось определить тему задания")
                continue

            topic = await _find_topic(session, topic_title)
            if topic:
                stats["topics_existing"] += 1
            else:
                stats["topics_new"] += 1

            for item in section["tasks"]:
                stats["tasks_total"] += 1
                exists = False
                if topic and skip_existing:
                    result = await session.execute(
                        select(Task.id).where(
                            Task.topic_id == topic.id,
                            Task.text == item["text"],
                        ).limit(1)
                    )
                    exists = result.scalar_one_or_none() is not None
                if exists:
                    stats["tasks_existing"] += 1
                    continue
                stats["tasks_new"] += 1
                if len(stats["sample"]) < 8:
                    stats["sample"].append({
                        "topic": topic_title,
                        "text": item["text"],
                        "answer": item["answer"],
                        "difficulty": item.get("difficulty")
                        or section.get("difficulty")
                        or default_difficulty,
                    })

    return stats


async def import_from_file(
    content: str,
    *,
    skip_existing: bool = False,
    default_topic: str | None = None,
    default_difficulty: str = "medium",
) -> dict:
    sections = parse_any(
        content,
        default_topic=default_topic,
        default_difficulty=default_difficulty,
    )
    stats = {
        "topics_created": 0,
        "tasks_added": 0,
        "tasks_skipped": 0,
        "errors": [],
    }

    async with async_session() as session:
        async def _task_exists(topic_id: int, text: str) -> bool:
            if not skip_existing:
                return False
            result = await session.execute(
                select(Task.id).where(
                    Task.topic_id == topic_id,
                    Task.text == text,
                ).limit(1)
            )
            return result.scalar_one_or_none() is not None

        for sec in sections:
            if sec["type"] == "topic":
                topic = await _find_topic(session, sec["name"])
                if not topic:
                    topic = Topic(title=sec["name"], is_active=False)
                    session.add(topic)
                    await session.flush()
                    stats["topics_created"] += 1
                for item in sec["tasks"]:
                    if await _task_exists(topic.id, item["text"]):
                        stats["tasks_skipped"] += 1
                        continue
                    session.add(Task(
                        topic_id=topic.id,
                        text=item["text"],
                        answer=item["answer"],
                        difficulty=item.get("difficulty") or sec["difficulty"],
                        target_user_id=None,
                        skill=skill_for_topic(topic.title),
                    ))
                    stats["tasks_added"] += 1

            elif sec["type"] == "individual":
                user = await _resolve_individual_user(session, sec)
                if not user:
                    stats["errors"].append(
                        f"Ученик не найден: @{sec['username'] or sec['user_id']}"
                    )
                    continue

                if sec["topic_name"]:
                    topic = await _find_topic(session, sec["topic_name"])
                    if not topic:
                        topic = Topic(title=sec["topic_name"], is_active=False)
                        session.add(topic)
                        await session.flush()
                        stats["topics_created"] += 1
                else:
                    if not user.current_topic_id:
                        stats["errors"].append(
                            f"@{user.username} без темы — укажи '| Тема'"
                        )
                        continue
                    topic = await session.get(Topic, user.current_topic_id)

                for item in sec["tasks"]:
                    if await _task_exists(topic.id, item["text"]):
                        stats["tasks_skipped"] += 1
                        continue
                    session.add(Task(
                        topic_id=topic.id,
                        text=item["text"],
                        answer=item["answer"],
                        difficulty=item.get("difficulty") or sec["difficulty"],
                        target_user_id=user.id,
                        skill=skill_for_topic(topic.title),
                    ))
                    stats["tasks_added"] += 1

        await session.commit()
    return stats
