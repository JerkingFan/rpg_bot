import os
from pathlib import Path

from dotenv import load_dotenv

load_dotenv()

BOT_TOKEN = os.getenv("BOT_TOKEN")
ADMIN_IDS = [int(x) for x in os.getenv("ADMIN_IDS", "").split(",") if x.strip()]
DAILY_TASK_TIME = os.getenv("DAILY_TASK_TIME", "18:00")
BACKUP_TIME = os.getenv("BACKUP_TIME", "04:00")
# Дайджест для учителя: день недели (mon..sun) и время по TIMEZONE.
DIGEST_DAY = os.getenv("DIGEST_DAY", "mon").strip().lower() or "mon"
DIGEST_TIME = os.getenv("DIGEST_TIME", "09:00")
TIMEZONE = os.getenv("TIMEZONE", "Europe/Minsk")

# Mini App: bothost отдаёт его по HTTPS-домену и передаёт порт в PORT.
WEBAPP_URL = os.getenv("WEBAPP_URL", "https://bot676767.bothost.tech").rstrip("/")


def _versioned_webapp_url(url: str) -> str:
    """Добавляет к URL Mini App версию статики, чтобы Telegram WebView
    не открывал закэшированный index.html после обновления кода."""
    if not url:
        return url
    static_dir = Path(__file__).resolve().parent / "webapp" / "static"
    latest = 0
    for name in ("index.html", "app.js", "style.css"):
        try:
            latest = max(latest, (static_dir / name).stat().st_mtime_ns)
        except OSError:
            pass
    if not latest:
        return url
    sep = "&" if "?" in url else "?"
    return f"{url}{sep}v={latest}"


# Именно этот URL отдаём Telegram в кнопках Mini App.
WEBAPP_LAUNCH_URL = _versioned_webapp_url(WEBAPP_URL)
PORT = int(os.getenv("PORT", "8080"))
WEBAPP_DEV_MODE = os.getenv("WEBAPP_DEV_MODE", "").strip().lower() in {
    "1", "true", "yes", "on",
}

# Bothost (и похожие хостинги) сохраняют между деплоями только папку /app/data
# и передают её в DATA_DIR. Всё остальное пересоздаётся из git.

def _persistent_data_dir() -> str:
    configured = os.getenv("DATA_DIR", "").strip()
    if configured:
        return configured
    # Если хостинг не передал DATA_DIR, но постоянный каталог уже существует —
    # используем его, чтобы база не оказалась в пересоздаваемом /app.
    candidate = Path("/app/data")
    if candidate.is_dir():
        return str(candidate)
    return ""


DATA_DIR = _persistent_data_dir()


def _resolve_database_url() -> str:
    """Возвращает URL базы, привязывая относительный SQLite-путь к DATA_DIR.

    Так база не теряется, даже если в панели хостинга остался старый
    `DATABASE_URL=sqlite+aiosqlite:///bot.db`: на постоянном диске она
    окажется в `/app/data/bot.db`.
    """
    raw = os.getenv("DATABASE_URL", "").strip()
    if not raw:
        raw = "sqlite+aiosqlite:///bot.db"

    if DATA_DIR and raw.startswith("sqlite") and ":///" in raw:
        path_part = raw.split(":///", 1)[1]
        if path_part and path_part != ":memory:" and not path_part.startswith("/"):
            raw = f"sqlite+aiosqlite:///{Path(DATA_DIR) / path_part}"
    return raw


DATABASE_URL = _resolve_database_url()


def validate_config() -> None:
    """Падаем сразу и понятно, а не где-то в глубине aiogram."""
    if not BOT_TOKEN:
        raise RuntimeError(
            "BOT_TOKEN не задан. Скопируй .env.example в .env и вставь токен от @BotFather."
        )
    if not ADMIN_IDS:
        raise RuntimeError(
            "ADMIN_IDS пуст. Укажи хотя бы один Telegram ID учителя в .env."
        )
