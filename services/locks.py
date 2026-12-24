"""Короткие блокировки на пользователя.

Бот и Mini App работают в одном процессе, поэтому один и тот же ученик
может одновременно нажать «Ответить» в приложении и отправить ответ в чат.
Без сериализации два запроса успевают прочитать одно и то же состояние
и начислить награду дважды.

Блокировки живут в памяти процесса и привязаны к event loop. Этого достаточно
для одного контейнера (как на bothost); дополнительно SQLite ждёт освобождения
записи благодаря `PRAGMA busy_timeout`.
"""
from __future__ import annotations

import asyncio
import weakref

_locks: "weakref.WeakKeyDictionary[asyncio.AbstractEventLoop, dict[int, asyncio.Lock]]" = (
    weakref.WeakKeyDictionary()
)


def user_lock(user_id: int) -> asyncio.Lock:
    """Возвращает общий asyncio.Lock для пользователя в текущем event loop."""
    loop = asyncio.get_running_loop()
    per_loop = _locks.get(loop)
    if per_loop is None:
        per_loop = {}
        _locks[loop] = per_loop
    lock = per_loop.get(user_id)
    if lock is None:
        lock = asyncio.Lock()
        per_loop[user_id] = lock
    return lock
