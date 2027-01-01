(() => {
  "use strict";

  const tg = window.Telegram?.WebApp;
  const devUser = new URLSearchParams(location.search).get("dev_user_id");
  const view = document.getElementById("view");
  const modal = document.getElementById("modal");
  const modalCard = document.getElementById("modal-card");
  const tabbar = document.getElementById("tabbar");
  const toastEl = document.getElementById("toast");
  const teacherTab = tabbar.querySelector('[data-tab="teacher"]');

  const state = {
    tab: "home",
    me: null,
    tasks: [],
    map: null,
    shop: null,
    wheel: null,
    wheelAngle: 0,
    slot: null,
    slotLastSymbol: "🍒",
    slotSpinning: false,
    titles: null,
    duels: null,
    duelStats: null,
    activeDuel: null,
    sprint: null,
    season: null,
    cards: null,
    cardStats: null,
    boss: null,
    mistakes: null,
    taskStart: {},
    loading: true,
    error: null,
    teacher: {
      section: "overview",
      dashboard: null,
      analytics: null,
      students: [],
      studentQuery: "",
      studentFilter: "all",
      studentSort: "xp",
      studentHistoryDays: 30,
      topics: [],
      allTopics: [],
      topicPage: 0,
      topicPages: 1,
      topicTotal: 0,
      topicQuery: "",
      reviews: [],
      reviewKind: "pending",
      reviewPage: 0,
      reviewPages: 1,
      reviewTotal: 0,
      loading: false,
      loaded: false,
      modal: null,
      lastUpdated: null,
    },
  };

  let toastTimer = null;

  const RANK_ICONS = {
    "Пепел": "🌑",
    "Искра": "✨",
    "Пламя": "🔥",
    "Феникс": "🦅",
    "Апостол": "👑",
  };

  const SPIN_PAID_COST = 20;
  const SEASON_PREMIUM_PRICE = 150;

  function rankIcon(rank) {
    return RANK_ICONS[rank] || "🌑";
  }

  function rankLine(rank) {
    return `${rankIcon(rank)} ${rank || "Пепел"}`;
  }

  // ─────────────────────────── Утилиты ───────────────────────────

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[ch]));
  }

  function pct(value, total) {
    if (!total) return 0;
    return Math.max(0, Math.min(100, Math.round((value / total) * 100)));
  }

  function formatSeconds(seconds) {
    if (seconds === null || seconds === undefined || Number.isNaN(Number(seconds))) {
      return "—";
    }
    const value = Math.max(0, Math.round(Number(seconds)));
    if (value < 60) return `${value} с`;
    const minutes = Math.floor(value / 60);
    const rest = value % 60;
    return rest ? `${minutes} мин ${rest} с` : `${minutes} мин`;
  }

  function haptic(kind) {
    try {
      if (!tg?.HapticFeedback) return;
      if (kind === "success") tg.HapticFeedback.notificationOccurred("success");
      else if (kind === "error") tg.HapticFeedback.notificationOccurred("error");
      else tg.HapticFeedback.impactOccurred("light");
    } catch (_) {}
  }

  function toast(message, kind = "") {
    toastEl.textContent = message;
    toastEl.className = "toast show " + kind;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.className = "toast " + kind;
    }, 2600);
  }

  function applyTheme() {
    if (!tg) return;
    document.body.dataset.theme = tg.colorScheme === "light" ? "light" : "dark";
    try {
      tg.setHeaderColor(tg.colorScheme === "light" ? "#efe8da" : "#08090b");
      tg.setBackgroundColor(tg.colorScheme === "light" ? "#efe8da" : "#08090b");
    } catch (_) {}
  }

  function headers() {
    const result = { "Content-Type": "application/json" };
    if (tg?.initData) result["X-Telegram-Init-Data"] = tg.initData;
    if (devUser) result["X-Dev-User-Id"] = devUser;
    return result;
  }

  async function api(path, options = {}) {
    const response = await fetch(path, {
      ...options,
      headers: { ...headers(), ...(options.headers || {}) },
    });
    let data = {};
    try {
      data = await response.json();
    } catch (_) {}
    if (!response.ok) {
      const error = new Error(data.detail || "Что-то пошло не так");
      error.status = response.status;
      throw error;
    }
    return data;
  }

  function renderMath(element) {
    if (!element || !window.renderMathInElement) return;
    try {
      window.renderMathInElement(element, {
        delimiters: [
          { left: "$$", right: "$$", display: true },
          { left: "$", right: "$", display: false },
          { left: "\\(", right: "\\)", display: false },
          { left: "\\[", right: "\\]", display: true },
        ],
        throwOnError: false,
        strict: false,
      });
    } catch (_) {}
  }

  function difficultyLabel(value) {
    return { easy: "лёгкое", medium: "среднее", hard: "сложное" }[value] || value;
  }

  function statusBadge(status) {
    const map = {
      correct: '<span class="badge correct">✅ верно</span>',
      wrong: '<span class="badge wrong">❌ ошибка</span>',
      review: '<span class="badge review">⏳ на проверке</span>',
      pending: '<span class="badge pending">✏️ ждёт ответа</span>',
    };
    return map[status] || "";
  }

  function historyItemBadge(status) {
    const map = {
      correct: '<span class="badge correct">✅ верно</span>',
      wrong: '<span class="badge wrong">❌ ошибка</span>',
      review: '<span class="badge review">⏳ на проверке</span>',
      pending: '<span class="badge pending">⏳ не решено</span>',
      forgiven: '<span class="badge">🕊 прощено</span>',
    };
    return map[status] || "";
  }

  function historyDayChip(status) {
    const map = {
      done: '<span class="teacher-tag good">✅ всё закрыто</span>',
      partial: '<span class="teacher-tag warn">🟡 частично</span>',
      missed: '<span class="teacher-tag bad">❌ ничего не решал</span>',
      forgiven: '<span class="teacher-tag">🕊 всё прощено</span>',
      no_tasks: '<span class="teacher-tag">— заданий не было</span>',
    };
    return map[status] || map.no_tasks;
  }

  function localIsoDate(value = new Date()) {
    const d = value instanceof Date ? value : new Date(value + "T00:00:00");
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function historyDateLabel(iso) {
    const d = new Date(iso + "T00:00:00");
    const weekdays = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
    const base = `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()} · ${weekdays[d.getDay()]}`;
    const today = localIsoDate();
    const yesterday = localIsoDate(new Date(Date.now() - 86400000));
    if (iso === today) return `Сегодня, ${base}`;
    if (iso === yesterday) return `Вчера, ${base}`;
    return base;
  }

  function historyShortDate(iso) {
    const d = new Date(iso + "T00:00:00");
    return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}`;
  }

  // ─────────────────────────── Загрузка ───────────────────────────

  async function loadAll() {
    state.loading = true;
    state.error = null;
    render();
    try {
      const [me, tasks, map, shop, spin, titles, duels, sprint, season, cards, slot] = await Promise.all([
        api("/api/me"),
        api("/api/tasks"),
        api("/api/map"),
        api("/api/shop"),
        api("/api/spin"),
        api("/api/titles"),
        api("/api/duels"),
        api("/api/sprint"),
        api("/api/season"),
        api("/api/cards"),
        api("/api/slot"),
      ]);
      state.me = me;
      state.tasks = tasks.tasks || [];
      state.map = map;
      state.shop = shop;
      state.wheel = spin;
      state.titles = titles;
      state.duels = duels?.duels || [];
      state.duelStats = duels?.stats || null;
      state.sprint = sprint;
      state.season = season;
      state.cards = cards?.cards || [];
      state.cardStats = cards?.stats || null;
      state.slot = slot;
    } catch (error) {
      state.error = error;
    }
    state.loading = false;
    render();
    if (!state.error && !new URLSearchParams(location.search).has("city")) maybeShowOnboarding();
  }

  async function refreshCore() {
    const [me, tasks, slot] = await Promise.all([
      api("/api/me"),
      api("/api/tasks"),
      api("/api/slot"),
    ]);
    state.me = me;
    state.tasks = tasks.tasks || [];
    state.slot = slot;
  }

  // ─────────────────────────── Рендер ───────────────────────────

  function render() {
    document.getElementById("boot").classList.add("hidden");
    document.getElementById("app").classList.remove("hidden");

    if (state.loading) {
      view.innerHTML = skeletonHtml();
      return;
    }
    if (state.error) {
      view.innerHTML = errorHtml(state.error);
      return;
    }

    updateChips();
    updateTabs();

    if (state.tab === "home") view.innerHTML = homeHtml();
    else if (state.tab === "tasks") view.innerHTML = tasksHtml();
    else if (state.tab === "map") view.innerHTML = mapHtml();
    else if (state.tab === "shop") view.innerHTML = shopHtml();
    else if (state.tab === "teacher") view.innerHTML = teacherHtml();
    else view.innerHTML = heroHtml();

    renderMath(view);
  }

  function updateChips() {
    const user = state.me?.user;
    document.getElementById("chip-coins").textContent = "🪶 " + (user?.coins ?? 0);
    document.getElementById("chip-streak").textContent = "🔥 " + (user?.streak ?? 0);
  }

  function updateTabs() {
    const isTeacher = Boolean(state.me?.is_teacher);
    if (teacherTab) teacherTab.classList.toggle("hidden", !isTeacher);
    tabbar.style.gridTemplateColumns = `repeat(${isTeacher ? 6 : 5}, 1fr)`;
    tabbar.querySelectorAll(".tab").forEach((tab) => {
      tab.classList.toggle("active", tab.dataset.tab === state.tab);
    });
  }

  function skeletonHtml() {
    return `
      <div class="skeleton" style="height:180px"></div>
      <div class="skeleton"></div>
      <div class="skeleton"></div>
      <div class="skeleton"></div>
    `;
  }

  function errorHtml(error) {
    const needStart = error?.status === 404;
    const noAuth = error?.status === 401;
    const title = needStart ? "Ты ещё не зарегистрирован" : noAuth ? "Нужен Telegram" : "Не удалось загрузить";
    const text = needStart
      ? "Вернись в чат с ботом и нажми /start. После этого открой приложение снова."
      : noAuth
        ? "Открой приложение через кнопку в боте — так Telegram подтвердит, кто ты."
        : (error?.message || "Проверь соединение и попробуй ещё раз.");
    return `
      <div class="error-screen">
        <div class="emoji">${needStart ? "👋" : "⚠️"}</div>
        <h2>${esc(title)}</h2>
        <p>${esc(text)}</p>
        <div class="btn-row">
          <button class="btn btn-primary" data-action="retry">Повторить</button>
          <button class="btn btn-ghost" data-action="close-app">Закрыть</button>
        </div>
      </div>
    `;
  }

  function heroCardHtml(compact = false) {
    const user = state.me.user;
    const topic = state.me.topic;
    const cosmetics = state.me.cosmetics || {};
    const frame = cosmetics.frame ? ` frame-${esc(cosmetics.frame)}` : "";
    const xpPct = pct(user.xp_in_level, user.xp_for_level);
    const initial = (user.username || "?").trim().charAt(0).toUpperCase();
    return `
      <section class="card hero-card${frame}">
        <div class="hero-top">
          <div class="avatar">${esc(initial)}${cosmetics.star ? '<span class="avatar-star">⭐</span>' : ""}</div>
          <div>
            ${user.active_title_code ? `
              <div class="hero-title-badge">${esc(state.titles?.titles?.find((t) => t.code === user.active_title_code)?.emoji || "🏅")} ${esc(state.titles?.titles?.find((t) => t.code === user.active_title_code)?.title || "")}</div>
            ` : ""}
            <div class="hero-name">${esc(user.username || "Ученик")}</div>
            <div class="hero-rank">${esc(rankLine(user.rank))} · уровень ${user.level}</div>
          </div>
          <div class="level-badge">⭐ ${user.level}</div>
        </div>
        <div class="xp-line"><span>XP</span><span>${user.xp_in_level} / ${user.xp_for_level}</span></div>
        <div class="bar"><i style="width:${xpPct}%"></i></div>
        ${user.next_rank ? `
          <div class="rank-progress">
            <div class="xp-line"><span>До ${esc(rankIcon(user.next_rank))} ${esc(user.next_rank)}</span><span>${user.xp_to_next_rank} XP</span></div>
            <div class="bar rank"><i style="width:${Math.max(2, user.rank_progress || 0)}%"></i></div>
          </div>
        ` : `<div class="rank-max">👑 Максимальный ранг достигнут</div>`}
        <div class="hero-stats">
          <div class="stat"><b>${user.coins}</b><span>пепел</span></div>
          <div class="stat"><b>${user.streak}</b><span>дней подряд</span></div>
          <div class="stat"><b>${user.week_xp || 0}</b><span>XP за неделю</span></div>
        </div>
        <div class="hero-links">
          <button class="chip-btn" data-action="open-notifications">🔔 Напоминания</button>
          <button class="chip-btn" data-action="open-mistakes">📕 Книга пепла</button>
        </div>
        ${user.premium_active ? `
          <div class="premium-line">🔥 Премиум · +50% XP · ещё ${user.premium_days_left} дн.</div>
        ` : ""}
        ${topic ? `
          <div class="topic-line">
            <span>${esc(topic.emoji || "📚")}</span>
            <div class="grow">
              <b>${esc(topic.title)}</b>
              <small>мастерство ${topic.mastery}%</small>
            </div>
            <span class="badge">${esc(difficultyLabel(topic.difficulty))}</span>
          </div>
        ` : `
          <div class="topic-line">
            <span>🗺</span>
            <div class="grow"><b>Тема пока не назначена</b><small>попроси учителя выбрать тему</small></div>
          </div>
        `}
      </section>
    `;
  }

  function questHtml() {
    const quest = state.me.quest;
    const progress = pct(quest.progress, quest.goal);
    return `
      <section class="card quest-card">
        <div class="quest-head">
          <div>
            <div class="quest-title">🎯 ${esc(quest.title)}</div>
            <div class="quest-desc">${esc(quest.description)}</div>
          </div>
          <div class="quest-reward">+${quest.reward_xp} XP<br>+${quest.reward_coins} 🪶</div>
        </div>
        <div class="quest-progress">
          <div class="xp-line"><span>Прогресс</span><span>${quest.progress} / ${quest.goal}</span></div>
          <div class="bar ${quest.completed ? "good" : ""}"><i style="width:${progress}%"></i></div>
        </div>
      </section>
    `;
  }

  function wheelHtml() {
    const wheel = state.wheel;
    if (!wheel) return "";

    const sectors = Array.isArray(wheel.sectors) ? wheel.sectors : [];
    const count = Math.max(1, sectors.length);
    const step = 360 / count;
    const canFree = Boolean(wheel.can_spin_free);
    const cost = wheel.paid_cost || SPIN_PAID_COST;
    const myCoins = state.me?.user?.coins ?? 0;
    const canAfford = myCoins >= cost;
    const palette = [
      "#8f1d26", "#c9a45c", "#3f6b45", "#cf6a5f",
      "#a8232c", "#7fae7a", "#a56b2c", "#5b3a7e",
    ];
    const gradient = sectors.map((_, i) => {
      const from = (i * step).toFixed(2);
      const to = ((i + 1) * step).toFixed(2);
      return `${palette[i % palette.length]} ${from}deg ${to}deg`;
    }).join(", ");
    const icons = sectors.map((sector, i) => {
      const angle = i * step + step / 2;
      return `
        <span class="wheel-icon" style="transform: rotate(${angle.toFixed(2)}deg) translateY(-76px) rotate(${(-angle).toFixed(2)}deg)">
          ${esc(sector.icon || "✨")}
        </span>
      `;
    }).join("");
    const angle = Number(state.wheelAngle) || 0;
    const note = !canFree && !canAfford
      ? `Не хватает ${cost - myCoins} 🪶 до платного прокрута`
      : canFree
        ? "Сегодня доступен один бесплатный прокрут"
        : `Следующий прокрут стоит ${cost} 🪶`;

    return `
      <section class="card wheel-card">
        <div class="wheel-head">
          <div>
            <div class="wheel-title">🎡 Колесо удачи</div>
            <div class="wheel-sub">${canFree ? "Бесплатный прокрут доступен" : "Платный прокрут"}</div>
          </div>
          <div class="wheel-chip ${canFree ? "free" : ""}">${canFree ? "БЕСПЛАТНО" : `${cost} 🪶`}</div>
        </div>
        <div class="wheel-stage" style="pointer-events:none">
          <div class="wheel-pointer"></div>
          <div class="wheel-disc" id="wheel" style="background: conic-gradient(${gradient || "#8f1d26 0deg 360deg"}); transform: rotate(${angle}deg)">
            ${icons}
            <div class="wheel-hub">🎲</div>
          </div>
        </div>
        <button type="button" class="btn btn-primary wheel-spin-btn" data-action="spin-wheel">
          ${canFree ? "Крутить бесплатно" : `Крутить за ${cost} 🪶`}
        </button>
        <div class="wheel-note">${note}</div>
      </section>
    `;
  }

  function slotHtml() {
    const slot = state.slot;
    if (!slot) return "";

    const spins = Number(slot.spins || 0);
    const symbol = esc(state.slotLastSymbol || "🍒");
    const reels = [0, 1, 2].map((i) => `
      <div class="slot-reel" id="slot-reel-${i}">${symbol}</div>
    `).join("");

    return `
      <section class="card slot-card">
        <div class="wheel-head">
          <div>
            <div class="wheel-title">🎰 Игровой автомат</div>
            <div class="wheel-sub">Прокрут за правильный ответ на задание</div>
          </div>
          <div class="slot-tokens" title="Жетоны прокрута">🎟 ${spins}</div>
        </div>
        <div class="slot-machine">
          <div class="slot-window" id="slot-window">${reels}</div>
        </div>
        <button type="button" class="btn btn-primary wheel-spin-btn" data-action="spin-slot">
          ${spins > 0 ? `Крутить автомат · 🎟 ${spins}` : "Нужен правильный ответ"}
        </button>
        <div class="slot-note">
          ${spins > 0
            ? "Каждый правильный ответ даёт ещё один жетон прокрута"
            : "Ответь правильно на задание — получишь жетон прокрута"}
        </div>
        <div class="slot-prizes">🍒 · 🍋 · 🔔 · 🎁 · 💎 · ⭐ · 🧊 · 👑</div>
      </section>
    `;
  }

  function miniTaskHtml(task) {
    return `
      <div class="card task-card" data-action="go-tasks" style="cursor:pointer">
        <div class="task-head">
          <span class="badge ${esc(task.difficulty)}">${esc(difficultyLabel(task.difficulty))}</span>
          <span class="badge">${esc(task.skill_emoji)} ${esc(task.skill_title)}</span>
          ${statusBadge(task.status)}
        </div>
        <div class="task-text">${esc(task.text)}</div>
      </div>
    `;
  }

  function bossCardHtml() {
    const active = state.me?.boss_active;
    return `
      <div class="boss-card" data-action="open-boss">
        <div class="boss-emoji">🏰</div>
        <div class="boss-info">
          <b>Босс темы</b>
          <small>${active ? "Бой уже идёт — продолжить" : "5 удачных ответов ломают босса"}</small>
        </div>
        <div class="boss-meta">${active ? "⚔️ в бой" : "начать"}</div>
      </div>
    `;
  }

  function dailyReportHtml() {
    const report = state.me?.daily_report;
    if (!report || !report.total) return "";
    const place = report.place;
    const total = report.total;
    const gap = report.gap_xp || 0;
    const nextPlace = report.next_place;
    const isFirst = place === 1;
    const detail = isFirst
      ? "Ты держишь первое место сегодня. Не отдавай его."
      : `До #${nextPlace} не хватает ${gap} XP.`;
    return `
      <section class="card daily-report">
        <div class="report-head">
          <div>
            <div class="report-label">Место в классе сегодня</div>
            <div class="report-place">#${place} <span>из ${total}</span></div>
          </div>
          <div class="report-xp">${report.today_xp} XP</div>
        </div>
        <div class="report-detail">${esc(detail)}</div>
      </section>
    `;
  }

  function weekLeaderboardHtml() {
    const top = state.me?.week_top || [];
    const report = state.me?.week_report;
    if (!top.length) return "";
    const medals = ["🥇", "🥈", "🥉"];
    const myPlace = report ? `Ты #${report.place} из ${report.total}` : "Топ недели";
    return `
      <section class="card week-card">
        <div class="report-head">
          <div>
            <div class="report-label">Топ недели</div>
            <div class="small muted">${esc(myPlace)}${report ? ` · ${report.week_xp} XP` : ""}</div>
          </div>
          <div class="report-xp">🏆</div>
        </div>
        <div class="week-list">
          ${top.slice(0, 5).map((row) => `
            <div class="week-row ${row.is_me ? "me" : ""}">
              <span class="week-place">${medals[row.place - 1] || row.place}</span>
              <span class="week-name">${row.is_me ? "Ты" : esc(row.username ? "@" + row.username : "id:" + row.id)}</span>
              <span class="week-xp">${row.week_xp} XP</span>
            </div>
          `).join("")}
        </div>
        ${report && report.next_place ? `<div class="small muted mt8">До #${report.next_place} не хватает ${report.gap_xp} XP за неделю.</div>` : ""}
      </section>
    `;
  }

  function mistakeBookCardHtml() {
    return `
      <button class="card mistake-card mt12" data-action="open-mistakes">
        <div class="ico">📕</div>
        <div class="grow">
          <b>Книга пепла</b>
          <small>Разбери неверные ответы без штрафа</small>
        </div>
        <span class="arrow">→</span>
      </button>
    `;
  }

  // Город работает внутри текущего Mini App. Подпись Telegram остаётся в заголовках API.
  let cityFrame = null;
  let citySession = "";
  let restoreCityScreen = null;
  function landscapeCity(host) {
    const mobile = ["android", "android_x", "ios"].includes(tg?.platform)
      || matchMedia("(pointer: coarse)").matches;
    const frame = host.querySelector("iframe");
    const nav = host.querySelector(".city-nav");
    const full = document.createElement("button");
    const hint = document.createElement("div");
    if (!mobile) {
      full.id = "city-full";
      nav.querySelector("span").after(full);
      hint.className = "city-hint";
      hint.textContent = "Если окно осталось узким, нажми ⛶ вверху Telegram";
      host.append(hint);
      full.onclick = async () => {
        if (document.fullscreenElement === host) return document.exitFullscreen();
        if (native && tg.isFullscreen) return tg.exitFullscreen();
        try {
          await host.requestFullscreen();
        } catch {
          if (native) { try { tg.requestFullscreen(); } catch {} }
        }
      };
    }
    const native = !!tg?.isVersionAtLeast?.("8.0");
    const requestFull = native && !tg.isFullscreen;
    const orientation = window.screen.orientation;
    let active = true, locked = false, pending = false, useNative = false;
    const events = ["fullscreenChanged", "safeAreaChanged", "contentSafeAreaChanged", "viewportChanged"];
    function layout() {
      if (!active) return;
      const w = window.innerWidth, h = window.innerHeight;
      const turn = mobile && h > w;
      const inset = side => (tg?.safeAreaInset?.[side] || 0) + (tg?.contentSafeAreaInset?.[side] || 0);
      const edges = turn ? ["right", "bottom", "left", "top"] : ["top", "right", "bottom", "left"];
      host.style.width = (turn ? h : w) + "px";
      host.style.height = (turn ? w : h) + "px";
      host.style.transform = turn ? "translateX(" + w + "px) rotate(90deg)" : "none";
      host.style.padding = edges.map(side => "max(env(safe-area-inset-" + side + ", 0px), " + inset(side) + "px)").join(" ");
      if (!mobile) {
        full.textContent = document.fullscreenElement === host || tg?.isFullscreen ? "⛶ Свернуть" : "⛶ На весь экран";
        const css = getComputedStyle(host);
        const width = w - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
        const height = h - nav.offsetHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom);
        const boxed = width < height * 1.3;
        host.classList.toggle("city-boxed", boxed);
        hint.hidden = !boxed;
        if (boxed) {
          const logical = Math.max(900, width);
          frame.style.width = logical + "px";
          frame.style.height = Math.round(logical / 1.6) + "px";
          frame.style.transform = "translate(-50%, -50%) scale(" + width / logical + ")";
        } else {
          frame.style.width = frame.style.height = frame.style.transform = "";
        }
        return;
      }
      if (!turn && native && !tg.isOrientationLocked && !locked) {
        try { tg.lockOrientation(); locked = true; } catch (_) {}
      }
      if (turn && !pending && !useNative && orientation?.lock && (!requestFull || tg.isFullscreen)) {
        pending = true;
        Promise.resolve().then(() => orientation.lock("landscape")).then(() => {
          if (active) useNative = true;
          else orientation.unlock?.();
        }).catch(() => {}).finally(() => { pending = false; });
      }
    }
    host.classList.add("city-wide");
    document.addEventListener("fullscreenchange", layout);
    window.addEventListener("resize", layout);
    if (native) events.forEach(event => tg.onEvent(event, layout));
    layout();
    if (requestFull) { try { tg.requestFullscreen(); } catch (_) {} }
    return () => {
      active = false;
      document.removeEventListener("fullscreenchange", layout);
      if (document.fullscreenElement === host) document.exitFullscreen().catch(() => {});
      window.removeEventListener("resize", layout);
      if (native) events.forEach(event => tg.offEvent(event, layout));
      if (locked) { try { tg.unlockOrientation(); } catch (_) {} }
      if (useNative) { try { orientation.unlock(); } catch (_) {} }
      if (requestFull && tg.isFullscreen) { try { tg.exitFullscreen(); } catch (_) {} }
    };
  }



  async function closeCity(tab = "home") {
    if (!cityFrame) return;
    if (citySession) {
      api("/api/city/sync", {method:"POST", headers:{"X-Player":citySession},
        body:JSON.stringify([{type:"exit"}]), keepalive:true}).catch(()=>{});
    }
    citySession = "";
    restoreCityScreen?.();
    restoreCityScreen = null;
    cityFrame.parentElement.remove();
    cityFrame = null;
    document.getElementById("app").inert = false;
    tg?.BackButton?.offClick(exitCity);
    tg?.BackButton?.hide();
    if (tg?.isVersionAtLeast?.('7.7')) tg.enableVerticalSwipes?.();
    try { await refreshCore(); } catch (_) {}
    await switchTab(tab);
  }
  function exitCity() { closeCity(); }

  async function openCity() {
    if (!state.me?.user || cityFrame) return;
    const host = document.createElement("div");
    host.className = "city-host";
    host.oncontextmenu = e => { if (e.target.closest(".city-nav")) e.preventDefault(); };
    host.innerHTML = '<div class="city-nav"><button id="leave-city">← REBORN</button><span></span><button id="study-city">Задания →</button></div>';
    host.querySelector("span").textContent = "Ур. " + state.me.user.level + " · " + state.me.user.xp + " XP · " + state.me.today.completed + "/" + state.me.today.total;
    host.querySelector("#leave-city").onclick = exitCity;
    host.querySelector("#study-city").onclick = () => closeCity("tasks");
    cityFrame = document.createElement("iframe");
    cityFrame.title = "Неоново";
    cityFrame.allow = "fullscreen; autoplay";
    cityFrame.src = "/city.html?v=52";
    host.append(cityFrame);
    document.getElementById("app").inert = true;
    document.body.append(host);
    restoreCityScreen = landscapeCity(host);
    tg?.expand();
    if (tg?.isVersionAtLeast?.('7.7')) tg.disableVerticalSwipes?.();
    tg?.BackButton?.onClick(exitCity);
    tg?.BackButton?.show();
  }
  async function paths40(){
    const el=document.createElement('dialog');
    el.style.cssText='background:#111c32;color:#eff8ff;border:1px solid #477486;border-radius:20px;max-width:min(760px,96vw);width:100%;max-height:92dvh;overflow:auto;padding:16px;margin:auto';
    document.body.append(el);el.onclose=()=>el.remove();el.showModal();
    const get=x=>el.querySelector('#'+x);
    const endpoint='/api/teacher/pathways';
    let d,selected=0,mode='rule',scope='group',group='',branch=0;
    el.textContent='Загружаем маршруты…';
    function paint(){
      const student=d.students.find(x=>x.id===selected)||d.students[0];
      selected=student?.id||0;
      const groups=[...new Set(d.students.map(x=>x.group).filter(Boolean))];
      const topic=id=>esc(d.topics[id]||'Тема удалена');
      const options=(list,id)=>list.map(([k,t])=>'<option value="'+esc(String(k))+'" '+(String(k)===String(id)?'selected':'')+'>'+esc(t)+'</option>').join('');
      const m=student?.metrics||{},play=student?.play||{};
      const current=d.rules.find(r=>r.kind==='rule'&&r.tech===branch&&r.student===(scope==='student'?selected:0)&&r.group===(scope==='group'?group:''));
      const info=student?'<h3>'+esc(student.name)+' · '+esc(student.group||'Без группы')+'</h3><p>'+esc(student.topic||'Тема не назначена')+' · верно '+(m.correct||0)+' · время ответов '+Math.round((m.seconds||0)/60)+' мин</p><p>Ошибки по темам · '+(Object.entries(m.errors||{}).map(([k,v])=>topic(k)+' × '+v).join(', ')||'нет')+'</p><p>В городе ≈ '+Math.round((play.city||0)/60)+' мин · задачи ≈ '+Math.round((play.study||0)/60)+' · развлечения ≈ '+Math.round((play.games||0)/60)+' мин</p><p>'+esc(student.company||'Без компании')+' · баланс '+student.cash+' ₭ · выплаты за доставку '+student.income+' ₭</p>'+student.paths.map((r,i)=>'<p>'+(student.learned.includes(i)?'✓ ':r.score>=r.need?'Готово · ':'')+esc(r.name)+' · '+r.score+' / '+r.need+'%<br><small>'+r.ids.map(topic).join(' или ')+'</small></p>').join(''):'Нет учеников';
      el.innerHTML=`<style>dialog .p40 :is(select,input:not([type=checkbox]),button){width:100%;background:#213453;padding:10px;border:1px solid #52668a;border-radius:10px;color:white;font:inherit;margin:5px 0}dialog .p40 label{display:block;margin:7px 0}dialog .p40 input[type=checkbox]{width:auto;margin-right:8px;appearance:auto}dialog .p40 p{margin:8px 0;color:#ccdef4}dialog .p40 small{color:#81dfdb}dialog .p40 #save40{background:#96f3da;color:#162037;font-weight:800}</style>
      <div class="p40"><button id="leave40">Закрыть ×</button><h2>НЕОНОВО · маршруты</h2>
      <select id="mode40">${options([['rule','Темы и технологии'],['group','Учебные группы'],['event','Событие'],['season','Сезон для всех классов'],['report','Прогресс ученика']],mode)}</select>
      ${mode==='rule'||mode==='event'?'<select id="scope40">'+options([['group','Для группы'],['student','Для ученика'],['all','Для всех']],scope)+'</select>':''}
      ${scope==='student'||mode==='group'||mode==='report'?'<select id="student40">'+options(d.students.map(x=>[x.id,x.name+' · '+(x.group||x.id)]),selected)+'</select>':''}
      ${mode==='group'?'<label>Группа, например 6А<input id="label40" maxlength="40" value="'+esc(student?.group||'')+'"></label><p>Оставь пустым, чтобы вывести ученика из группы.</p>':mode==='report'?info:mode==='season'?'<label>Название сезона<input id="title40" maxlength="60"></label><label>Длительность, дней<input id="days40" type="number" value="14" min="1" max="90"></label><p>Старт сегодня. Предыдущий сезон завершится. Рейтинг учитывает средний процент верных решений по назначенным заданиям в каждой группе.</p>':
      (scope==='group'?'<select id="group40">'+options([['','Выберите группу'],...groups.map(g=>[g,g])],group)+'</select>':'')+
      (mode==='event'?'<input id="title40" placeholder="Название события" maxlength="60"><label>Срок в днях<input id="days40" type="number" value="7"></label><p>За новые верные домашние задания по выбранным темам участник получит 50 ₭ один раз.</p>':
      '<select id="branch40">'+options(d.tech.map(([name],i)=>[i,name]),branch)+'</select><p>'+esc(d.tech[branch][2])+'</p><p>Достаточно одной отмеченной темы. Без отметок — текущая тема ученика. Приоритет у личного правила, затем у группы, затем у общего. Уже полученные открытия сохраняются.</p>')+
      '<label>'+(mode==='event'?'Количество разных задач':'Порог мастерства, %')+'<input type="number" min="1" max="100" id="need40" value="'+(mode==='event'?3:current?.threshold||d.tech[branch][1])+'"></label><div style="max-height:26vh;overflow:auto">'+Object.entries(d.topics).map(([k,t])=>'<label><input type="checkbox" value="'+k+'" '+(mode==='rule'&&current?.topics.includes(+k)?'checked':'')+'>'+esc(t)+'</label>').join('')+'</div>'}
      ${mode==='report'?'':'<button id="save40">Сохранить</button>'}<p id="msg40" role="status"></p>
      <details><summary>Настройки и события · ${d.rules.length}</summary>${d.rules.map(r=>'<p>'+esc(r.student?d.students.find(u=>u.id===r.student)?.name||String(r.student):r.group||'Все')+' · '+esc(r.title||d.tech[r.tech][0])+' · '+(r.kind==='season'?'':r.threshold)+(r.kind==='rule'?'%':(r.kind==='season'?'сезон до ':' задач до ')+new Date(r.until*300000).toLocaleDateString('ru'))+' · '+(r.kind==='season'?'Все классы':r.topics.map(topic).join(' / ')||'текущая тема')+'</p><button data-rm="'+r.id+'">Удалить</button>').join('')}</details></div>`;
      get('leave40').onclick=()=>el.close();
      for(const [id,set] of Object.entries({mode40:x=>{mode=x;if(mode==='season')scope='all'},student40:x=>selected=+x,group40:x=>group=x,branch40:x=>branch=+x,scope40:x=>scope=x})){
        if(get(id))get(id).onchange=e=>{set(e.target.value);paint()}
      }
      async function save(v){
        try{
          el.inert=true;
          d=await api(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(v)});
          paint();get('msg40').textContent='Сохранено. Изменения применятся при обновлении города.'
        }catch(e){get('msg40').textContent=e.message}finally{el.inert=false}
      }
      el.querySelectorAll('[data-rm]').forEach(b=>b.onclick=()=>{if(b.dataset.sure)save({kind:'remove',remove:+b.dataset.rm});else{b.dataset.sure=1;b.textContent='Подтвердить удаление'}});
      if(get('save40'))get('save40').onclick=()=>{
        if(mode!=='group'&&scope==='group'&&!group){get('msg40').textContent='Сначала создай или выбери группу';return}
        if((mode==='group'||scope==='student')&&!selected)return;
        save({kind:mode,student:mode==='group'||scope==='student'?selected:0,group:mode==='group'?get('label40').value:scope==='group'?group:'',tech:branch,threshold:get('need40')?+get('need40').value:1,title:get('title40')?.value||'',days:get('days40')?+get('days40').value:7,topics:Array.from(el.querySelectorAll('input:checked'),x=>+x.value)})
      }
    }
    try{d=await api(endpoint);paint()}catch(e){el.textContent=e.message;const close=document.createElement('button');close.textContent='Закрыть';close.onclick=()=>el.close();el.append(close)}
  }

  window.rebornCity = {
    shop40:code=>code?api('/api/shop/buy',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code})}):api('/api/shop'),
    tasks40:async()=> (await api('/api/tasks')).tasks.filter(t=>t.status==='pending'),
    async submit40(id,answer,seconds,round_token){
      const r=await api('/api/tasks/'+id+'/answer',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({answer,round_token,seconds:Math.min(7200,Math.floor(seconds))})});
      try{
        const me=await api('/api/me');state.me=me;
        const el=document.querySelector('.city-nav span');
        if(el)el.textContent='Ур. '+me.user.level+' · '+me.user.xp+' XP · '+me.today.completed+'/'+me.today.total;
      }catch{}
      return r
    },
    lesson(data) {
      return api("/api/city/lesson",{method:"POST",headers:{"X-Player":citySession,
        "Content-Type":"application/json"},body:JSON.stringify(data),signal:AbortSignal.timeout(12000)});
    },
    economy(command) {
      return api("/api/city/economy",{method:"POST",body:JSON.stringify(command),
        headers:{"Content-Type":"application/json"},signal:AbortSignal.timeout(20000)});
    },
    scope() { return String(state.me.user.id); },
    profile() { return {level:state.me.user.level, done:state.me.today.completed, total:state.me.today.total}; },
    async enter() {
      const current = cityFrame;
      if (!current) throw new Error("Город закрыт");
      const data = await api("/api/city/enter",{method:"POST"});
      if (cityFrame !== current) throw new Error("Сеанс завершён");
      citySession = data.secret;
      return data;
    },
    sync(batch, key) {
      return api("/api/city/sync",{method:"POST",headers:{"X-Player":key},
        body:JSON.stringify(batch),signal:AbortSignal.timeout(7000)});
    }
  };



  function homeHtml() {
    const today = state.me.today;
    const tasksPreview = state.tasks.slice(0, 3);
    const donePct = pct(today.completed, today.total || 3);
    return `
      ${heroCardHtml()}
      <button class="city-link" data-action="go-city"><strong>Неоново　↗</strong><small>3D-город · общий бой · роботы</small></button>
      <div class="section-title">Сегодня <span class="link" data-action="go-tasks">все задания →</span></div>
      ${dailyReportHtml()}
      ${weekLeaderboardHtml()}
      ${questHtml()}
      ${wheelHtml()}
      ${slotHtml()}
      ${mistakeBookCardHtml()}
      <div class="card" style="margin-top:12px">
        <div class="xp-line"><span>Заданий закрыто</span><span>${today.completed} / ${today.total || 3}</span></div>
        <div class="bar ${donePct >= 100 ? "good" : ""}"><i style="width:${donePct}%"></i></div>
        ${today.debt ? `<div class="small muted mt8">⚠️ Долг за прошлые дни: ${today.debt}</div>` : ""}
      </div>
      <div class="section-title">Твои задания</div>
      ${tasksPreview.length ? tasksPreview.map(miniTaskHtml).join("") : `
        <div class="empty">
          <div class="emoji">📭</div>
          <h3>Заданий пока нет</h3>
          <p>Можно получить задания прямо сейчас.</p>
          <button class="btn btn-primary" data-action="request-tasks">Получить задания</button>
        </div>
      `}
      <div class="section-title">Испытание</div>
      ${bossCardHtml()}
    `;
  }

  function tasksHtml() {
    const tasks = state.tasks;
    const debt = tasks.filter((task) => task.is_debt).length;
    const header = `
      <div class="section-title">
        Задания на сегодня
        <span class="muted small">${tasks.length}${debt ? ` · долг ${debt}` : ""}</span>
      </div>
    `;
    if (!tasks.length) {
      return header + `
        <div class="empty">
          <div class="emoji">📭</div>
          <h3>На сегодня заданий нет</h3>
          <p>Получи три задания и начни зарабатывать XP.</p>
          <button class="btn btn-primary" data-action="request-tasks">Получить задания</button>
        </div>
      `;
    }
    return header + tasks.map(taskCardHtml).join("") + '<button class="btn btn-primary" data-action="go-city">Войти в Неоново</button>';
  }

  function taskCardHtml(task) {
    const isPending = task.status === "pending";
    const hint = task.hint ? `<div class="task-hint">💡 ${esc(task.hint)}</div>` : "";
    let statusLine = "";
    if (task.status === "correct") {
      statusLine = `<div class="status-line correct">✅ Верно! Задание закрыто.</div>`;
    } else if (task.status === "wrong") {
      const penalty = task.penalty_xp ? ` Испытание забрало ${task.penalty_xp} XP.` : "";
      statusLine = `
        <div class="status-line wrong">❌ Ошибка. Попытка была одна.${penalty}</div>
        <div class="task-answer-box">Правильный ответ: <b>${esc(task.correct_answer || "—")}</b></div>
      `;
    } else if (task.status === "review") {
      statusLine = `<div class="status-line review">⏳ Ответ отправлен учителю на проверку.</div>`;
    }

    const actions = isPending ? `
      <div class="attempt-hint">⚠️ Попытка одна${task.penalty_preview ? ` · ошибка −${task.penalty_preview} XP` : ""}.</div>
      <div class="answer-row">
        <input class="input answer-input" data-input="${task.id}" inputmode="text" autocomplete="off" placeholder="Твой ответ">
        <button class="btn btn-primary" data-action="answer" data-id="${task.id}">Ответить</button>
      </div>
      ${task.used_hint ? "" : `<div class="btn-row"><button class="btn btn-soft" data-action="hint" data-id="${task.id}">💡 Подсказка</button></div>`}
    ` : "";

    return `
      <article class="card task-card">
        <div class="task-head">
          <span class="badge ${esc(task.difficulty)}">${esc(difficultyLabel(task.difficulty))}</span>
          <span class="badge">${esc(task.skill_emoji)} ${esc(task.skill_title)}</span>
          ${task.is_debt ? '<span class="badge debt">долг</span>' : ""}
          ${statusBadge(task.status)}
        </div>
        <div class="task-text">${esc(task.text)}</div>
        ${hint}
        ${actions}
        ${statusLine}
      </article>
    `;
  }

  function mapRowsHtml(rows) {
    if (!rows.length) {
      return `<div class="empty"><div class="emoji">🗺</div><h3>Ничего не найдено</h3><p>Попробуй другой запрос.</p></div>`;
    }
    return rows.map((row) => {
      const mark = { current: "📍", mastered: "✅", in_progress: "🔸", available: "🌫" }[row.status] || "🌫";
      return `
        <div class="map-row ${row.status === "current" ? "current" : ""}">
          <div class="map-emoji">${esc(row.emoji || "📚")}</div>
          <div class="map-info">
            <div class="map-title">${esc(row.title)}</div>
            <div class="map-sub">
              <div class="bar ${row.mastery >= 70 ? "good" : ""}"><i style="width:${row.mastery}%"></i></div>
              <span class="map-pct">${row.mastery}%</span>
            </div>
          </div>
          <div class="map-mark">${mark}</div>
        </div>
      `;
    }).join("");
  }

  function mapHtml() {
    const rows = state.map?.rows || [];
    const mastered = rows.filter((row) => row.status === "mastered").length;
    return `
      <div class="section-title">Карта знаний <span class="muted small">${rows.length} тем · ${mastered} пройдено</span></div>
      <input class="input map-search" id="map-search" placeholder="Поиск темы…" autocomplete="off">
      <div id="map-list">${mapRowsHtml(rows)}</div>
    `;
  }

  function shopHtml() {
    const items = state.shop?.items || [];
    const user = state.me?.user || {};
    const coins = user.coins ?? state.shop?.coins ?? 0;
    const premium = Boolean(user.premium_active);
    return `
      <div class="section-title">Магазин <span class="muted small">🪶 ${coins}</span></div>
      ${premium ? `<div class="premium-line">🔥 Премиум · +50% XP · ещё ${user.premium_days_left} дн.</div>` : ""}
      ${items.map((item) => `
        <div class="shop-item">
          <div class="shop-emoji">${esc(item.emoji)}</div>
          <div class="shop-info">
            <b>${esc(item.title)}</b>
            <small>${esc(item.description)}</small>
            ${item.quantity ? `<small class="owned">У тебя: ${item.quantity}</small>` : ""}
            ${item.effect === "premium" && premium ? `<small class="owned">активен ещё ${user.premium_days_left} дн.</small>` : ""}
          </div>
          <div class="shop-buy">
            <div class="price">${item.price} 🪶</div>
            <button class="btn btn-primary btn-sm" data-action="buy" data-code="${esc(item.code)}">${item.effect === "premium" && premium ? "Продлить" : "Купить"}</button>
          </div>
        </div>
      `).join("")}
      <div class="card mt12 small muted">Подсказку можно купить здесь или получить за пепел прямо в задании.</div>
    `;
  }

  function heroHtml() {
    const skills = state.me.skills || [];
    const achievements = state.me.achievements || [];
    return `
      ${heroCardHtml()}
      <div class="section-title">Навыки</div>
      <div class="card skills">
        ${skills.map((skill) => {
          const progress = Math.min(100, Math.round((skill.xp % 100)));
          return `
            <div class="skill-row">
              <div class="skill-head"><b>${esc(skill.emoji)} ${esc(skill.title)}</b><span>ур. ${skill.level} · ${skill.xp} XP</span></div>
              <div class="bar"><i style="width:${progress}%"></i></div>
            </div>
          `;
        }).join("")}
      </div>
      <div class="section-title">Достижения</div>
      ${achievements.length ? achievements.map((achievement) => `
        <div class="achievement">
          <div class="ico">🏆</div>
          <div><b>${esc(achievement.title)}</b><small>${esc(achievement.description)}</small></div>
        </div>
      `).join("") : `
        <div class="empty">
          <div class="emoji">🏆</div>
          <h3>Пока пусто</h3>
          <p>Решай задания — достижения появятся сами.</p>
        </div>
      `}
      <div class="section-title">Квест дня</div>
      ${questHtml()}
      ${titlesHtml()}
      ${duelsHtml()}
      ${sprintHtml()}
      ${seasonHtml()}
      ${cardsHtml()}
    `;
  }

  function titlesHtml() {
    const titlesData = state.titles;
    if (!titlesData) return "";
    const owned = titlesData.titles.filter((t) => t.owned);
    if (!owned.length) return "";

    return `
      <div class="section-title">Титулы</div>
      <div class="card titles-list">
        ${owned.map((t) => `
          <div class="title-row ${t.is_active ? "active" : ""}" data-action="activate-title" data-code="${esc(t.code)}">
            <div class="title-emoji">${esc(t.emoji)}</div>
            <div class="title-info">
              <div class="title-name">${esc(t.title)}</div>
              <div class="title-desc small muted">${esc(t.description || "")}</div>
            </div>
            ${t.is_active ? `<span class="title-active-badge">АКТИВЕН</span>` : `<button class="btn btn-soft btn-sm">Надеть</button>`}
          </div>
        `).join("")}
      </div>
    `;
  }

  function duelsHtml() {
    const stats = state.duelStats || { wins: 0, losses: 0, total_stake_won: 0, total_duels: 0 };
    const pending = state.duels?.filter((d) => d.status === "pending" || d.status === "accepted") || [];
    const recent = state.duels?.filter((d) => d.status === "finished") || [];

    return `
      <div class="section-title">⚔️ Дуэли</div>
      <div class="card duel-stats">
        <div class="duel-stat"><b>${stats.wins}</b><span>побед</span></div>
        <div class="duel-stat"><b>${stats.losses}</b><span>поражений</span></div>
        <div class="duel-stat"><b>${stats.total_stake_won}</b><span>пепла выигр.</span></div>
      </div>
      <div class="card duel-challenge">
        <div class="duel-challenge-head">
          <input class="input" type="number" id="duel-opponent-id" placeholder="ID соперника" min="1">
          <input class="input" type="number" id="duel-stake" placeholder="Ставка 🪶" min="1" value="10">
          <button class="btn btn-primary btn-sm" data-action="challenge-duel">Вызвать</button>
        </div>
        <div class="small muted">Узнай ID одноклассника в разделе «Ученики» или спроси у учителя.</div>
      </div>
      ${pending.length ? `
        <div class="section-title">Активные вызовы</div>
        ${pending.map((d) => `
          <div class="card duel-card ${d.status === 'pending' ? 'duel-pending' : 'duel-accepted'}">
            <div class="duel-head">
              <span class="badge">${d.stake_coins} 🪶</span>
              <span class="badge">${d.status === 'pending' ? 'Ожидает' : 'Принята'}</span>
            </div>
            <div class="duel-info">
              ${d.status === 'pending'
                ? `<button class="btn btn-primary btn-sm" data-action="accept-duel" data-id="${d.id}">Принять вызов</button>`
                : `<span class="small muted">Ждём ответа соперника...</span>`}
            </div>
          </div>
        `).join("")}
      ` : `
        <div class="empty">
          <div class="emoji">⚔️</div>
          <h3>Нет активных дуэлей</h3>
          <p>Вызови одноклассника на поединок за пепел!</p>
        </div>
      `}
      ${recent.length ? `
        <div class="section-title">Недавние поединки</div>
        ${recent.slice(0, 5).map((d) => {
          const won = d.winner_id === state.me?.id;
          return `
          <div class="card duel-result ${won ? 'duel-won' : 'duel-lost'}">
            <div class="duel-result-head">
              <span class="duel-result-outcome">${won ? '🏆 Победа' : '💀 Поражение'}</span>
              <span class="duel-result-stake">${d.stake_coins} 🪶</span>
            </div>
          </div>
          `;
        }).join("")}
      ` : ""}
    `;
  }

  function sprintHtml() {
    const sprint = state.sprint;
    if (!sprint || !sprint.top || sprint.top.length === 0) return "";

    const meIdx = sprint.top.findIndex((t) => t.is_me);
    const meRow = meIdx >= 0 ? sprint.top[meIdx] : null;
    const leader = sprint.top[0];

    return `
      <div class="section-title">🏁 Спринт дня</div>
      <div class="card sprint-card">
        <div class="sprint-head">
          <span class="sprint-label">Гонка за сегодня</span>
          <span class="sprint-leader">${leader ? `${leader.rank_icon} ${esc(leader.username)} — ${leader.xp} XP` : "—"}</span>
        </div>
        <div class="sprint-list">
          ${sprint.top.slice(0, 6).map((t, i) => {
            const isMe = t.is_me;
            const medal = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i + 1}.`;
            return `
              <div class="sprint-row ${isMe ? "sprint-me" : ""}">
                <span class="sprint-place">${medal}</span>
                <span class="sprint-name">${t.rank_icon} ${esc(t.username)}</span>
                <span class="sprint-xp">${t.xp} XP</span>
                <div class="sprint-bar">
                  <i class="${isMe ? "sprint-me-bar" : ""}" style="width:${t.pct}%"></i>
                </div>
              </div>
            `;
          }).join("")}
        </div>
        ${meRow ? `
          <div class="sprint-my-place">
            Твоё место: <b>#${meRow.place}</b> · ${meRow.xp} XP · до лидера ${Math.max(0, leader.xp - meRow.xp)} XP
          </div>
        ` : ""}
      </div>
    `;
  }

  function seasonHtml() {
    const season = state.season;
    if (!season || !season.tiers) return "";

    const claimedIds = new Set(season.tiers.filter((t) => t.claimed).map((t) => t.id));
    const unlockedIds = new Set(season.newly_unlocked?.map((t) => t.id) || []);
    const premiumTiers = season.tiers.filter((t) => t.is_premium_only);
    const freeTiers = season.tiers.filter((t) => !t.is_premium_only);

    const totalXP = season.season_xp || 0;
    const maxTier = season.tiers.reduce((max, t) => t.tier_level > max ? t.tier_level : max, 0);

    return `
      <div class="section-title">🎫 Сезонный пропуск</div>
      <div class="card season-card">
        <div class="season-head">
          <span class="season-title">${season.season_xp !== undefined ? "❄️ Зимний сезон 2026" : "Сезон"}</span>
          <span class="season-xp">XP сезона: <b>${totalXP}</b></span>
        </div>
        ${!season.has_premium ? `
          <div class="season-premium-prompt">
            <span>Купить премиум-пропуск за ${SEASON_PREMIUM_PRICE} 🪶 — открыть платные награды tier 8-10</span>
            <button class="btn btn-primary btn-sm" data-action="buy-season-premium">Купить пропуск</button>
          </div>
        ` : `<div class="season-premium-active">✅ Премиум-пропуск активен</div>`}
        <div class="season-tiers">
          <div class="season-tier-row">
            <strong>Бесплатный трек</strong>
            <span class="season-tier-count">${freeTiers.filter((t) => claimedIds.has(t.id)).length}/${freeTiers.length}</span>
          </div>
          ${freeTiers.map((t) => `
            <div class="season-tier ${claimedIds.has(t.id) ? "claimed" : ""} ${unlockedIds.has(t.id) ? "unlocked" : ""}" data-action="claim-season-tier" data-tier-id="${t.id}">
              <span class="season-tier-emoji">${t.emoji}</span>
              <span class="season-tier-level">Тир ${t.tier_level}</span>
              <span class="season-tier-required">${t.required_xp} XP</span>
              <span class="season-tier-reward">
                ${t.reward_xp ? `+${t.reward_xp} XP` : ""}
                ${t.reward_coins ? `+${t.reward_coins} 🪶` : ""}
                ${t.reward_item_code ? `+предмет` : ""}
                ${t.reward_title_code ? `+титул` : ""}
              </span>
              ${claimedIds.has(t.id) ? `<span class="season-tier-status claimed-badge">Получено</span>` : unlockedIds.has(t.id) ? `<button class="btn btn-soft btn-sm">Забрать</button>` : `<span class="season-tier-status locked">Закрыто</span>`}
            </div>
          `).join("")}
          ${season.has_premium ? `
            <div class="season-tier-row">
              <strong>Премиум трек</strong>
              <span class="season-tier-count">${premiumTiers.filter((t) => claimedIds.has(t.id)).length}/${premiumTiers.length}</span>
            </div>
            ${premiumTiers.map((t) => `
              <div class="season-tier ${claimedIds.has(t.id) ? "claimed" : ""} ${unlockedIds.has(t.id) ? "unlocked" : ""}" data-action="claim-season-tier" data-tier-id="${t.id}">
                <span class="season-tier-emoji">${t.emoji}</span>
                <span class="season-tier-level">Тир ${t.tier_level} ★</span>
                <span class="season-tier-required">${t.required_xp} XP</span>
                <span class="season-tier-reward">
                  ${t.reward_xp ? `+${t.reward_xp} XP` : ""}
                  ${t.reward_coins ? `+${t.reward_coins} 🪶` : ""}
                  ${t.reward_item_code ? `+предмет` : ""}
                  ${t.reward_title_code ? `+титул` : ""}
                </span>
                ${claimedIds.has(t.id) ? `<span class="season-tier-status claimed-badge">Получено</span>` : unlockedIds.has(t.id) ? `<button class="btn btn-soft btn-sm">Забрать</button>` : `<span class="season-tier-status locked">Закрыто</span>`}
              </div>
            `).join("")}
          ` : ""}
        </div>
      </div>
    `;
  }

  function cardsHtml() {
    const cards = state.cards;
    const stats = state.cardStats;
    if (!cards || cards.length === 0) return "";

    const owned = cards.filter((c) => c.owned);
    const rarityEmoji = { common: "⚪", rare: "🔵", epic: "🟣", legendary: "🟡" };

    return `
      <div class="section-title">🃏 Коллекция карточек</div>
      <div class="card card-collection">
        <div class="collection-stats">
          <div class="collection-stat"><b>${stats?.owned || 0}</b><span>из ${stats?.total || 0} карт</span></div>
          <div class="collection-stat"><b>${stats?.percent || 0}%</b><span>завершено</span></div>
        </div>
        <div class="cards-grid">
          ${cards.map((c) => `
            <div class="card-item ${c.owned ? "owned" : "missing"}">
              <div class="card-item-emoji">${c.emoji}</div>
              <div class="card-item-info">
                <div class="card-item-title">${rarityEmoji[c.rarity]} ${esc(c.title)}</div>
                <div class="card-item-desc small muted">${esc(c.description || "")}</div>
              </div>
              ${c.owned ? `<span class="card-item-owned">✅</span>` : `<span class="card-item-locked">🔒</span>`}
            </div>
          `).join("")}
        </div>
      </div>
    `;
  }

  // ─────────────────────────── Учительская панель ───────────────────────────

  function teacherStat(label, value, cls = "") {
    return `<div class="teacher-stat ${cls}"><b>${value}</b><span>${esc(label)}</span></div>`;
  }

  function teacherPager(page, pages, action, extra = "") {
    if (!pages || pages <= 1) return "";
    return `
      <div class="pager">
        <button class="btn btn-soft btn-sm" data-action="${action}" data-page="${page - 1}" ${extra} ${page <= 0 ? "disabled" : ""}>← Назад</button>
        <span>${page + 1} / ${pages}</span>
        <button class="btn btn-soft btn-sm" data-action="${action}" data-page="${page + 1}" ${extra} ${page >= pages - 1 ? "disabled" : ""}>Вперёд →</button>
      </div>
    `;
  }

  function teacherNavHtml() {
    const pending = state.teacher.dashboard?.pending_review;
    const items = [
      ["overview", "📊 Табло"],
      ["reviews", `📨 Проверка${pending ? ` (${pending})` : ""}`],
      ["students", "👨‍🎓 Ученики"],
      ["topics", "📚 Темы"],
      ["analytics", "📈 Аналитика"],
    ];
    return `<button class="btn btn-block" data-action="paths40">Неоново · учебные маршруты</button><div class="segmented">${items.map(([code, label]) => `
      <button class="${state.teacher.section === code ? "active" : ""}" data-action="teacher-section" data-section="${code}">${label}</button>
    `).join("")}</div>`;
  }

  function teacherHtml() {
    if (!state.me?.is_teacher) {
      return `
        <div class="empty">
          <div class="emoji">🔒</div>
          <h3>Только для учителя</h3>
          <p>Этот раздел доступен аккаунтам из ADMIN_IDS.</p>
        </div>
      `;
    }
    let body = "";
    if (state.teacher.loading) {
      body = `<div class="skeleton" style="height:90px"></div><div class="skeleton"></div><div class="skeleton"></div>`;
    } else if (state.teacher.section === "students") {
      body = teacherStudentsHtml();
    } else if (state.teacher.section === "topics") {
      body = teacherTopicsHtml();
    } else if (state.teacher.section === "reviews") {
      body = teacherReviewsHtml();
    } else if (state.teacher.section === "analytics") {
      body = teacherAnalyticsHtml();
    } else {
      body = teacherOverviewHtml();
    }
    return `${teacherNavHtml()}${body}`;
  }

  function teacherStatusChip(status) {
    const map = {
      done: '<span class="teacher-tag good">✅ закрыл</span>',
      partial: '<span class="teacher-tag warn">🟡 частично</span>',
      none: '<span class="teacher-tag bad">⏳ не начинал</span>',
      no_tasks: '<span class="teacher-tag">— нет заданий</span>',
    };
    return map[status] || map.no_tasks;
  }

  function teacherName(student) {
    return student.username ? "@" + student.username : "id:" + student.id;
  }

  function teacherBoardRow(student) {
    return `
      <button class="teacher-row" data-action="teacher-student" data-id="${student.id}">
        <div class="ico">${student.level >= 5 ? "🧙" : "👤"}</div>
        <div class="grow">
          <b>${esc(teacherName(student))}</b>
          <small>${esc(student.topic_title || "тема не назначена")} · ${esc(difficultyLabel(student.difficulty))}</small>
          <small>${student.today_completed}/${student.today_total} сегодня${student.debt ? ` · долг ${student.debt}` : ""}${student.pending ? ` · проверка ${student.pending}` : ""}</small>
          <small>${student.last_activity ? `последний ответ: ${esc(student.last_activity.slice(0, 16).replace("T", " "))}` : "ещё не отвечал"}</small>
          ${student.unreviewed_mistakes ? `<small class="bad">📕 не разобрано ошибок: ${student.unreviewed_mistakes}</small>` : ""}
        </div>
        <div class="right">${teacherStatusChip(student.status)}<small>Lv.${student.level} · ${student.xp} XP</small></div>
      </button>
    `;
  }

  function teacherWeekHtml(week) {
    if (!week || !week.length) return "";
    const max = Math.max(1, ...week.map((day) => day.assigned));
    const names = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
    return `
      <div class="chart">
        ${week.map((day) => {
          const date = new Date(day.date + "T00:00:00");
          const height = Math.round((day.completed / max) * 100);
          return `
            <div class="chart-col" title="${esc(day.date)}: выдано ${day.assigned}, закрыто ${day.completed}">
              <div class="chart-bar"><i style="height:${day.completed ? Math.max(height, 6) : 0}%"></i></div>
              <b>${day.completed}</b>
              <span>${names[date.getDay()]}</span>
            </div>
          `;
        }).join("")}
      </div>
    `;
  }

  function teacherTopHtml(items) {
    if (!items || !items.length) {
      return `<div class="teacher-hint">Пока нет данных за сегодня.</div>`;
    }
    const medals = ["🥇", "🥈", "🥉"];
    return items.map((student, index) => `
      <button class="teacher-row" data-action="teacher-student" data-id="${student.id}">
        <div class="ico">${medals[index] || "🏅"}</div>
        <div class="grow">
          <b>${esc(teacherName(student))}</b>
          <small>${student.today_completed}/${student.today_total} сегодня · ${student.streak} 🔥</small>
        </div>
        <div class="right"><b>+${student.daily_xp} XP</b><small>${student.xp} всего</small></div>
      </button>
    `).join("");
  }

  function teacherWeakHtml(items) {
    if (!items || !items.length) {
      return `<div class="teacher-hint">Ошибок пока нет — отлично.</div>`;
    }
    return items.map((topic) => `
      <button class="teacher-row" data-action="teacher-topic" data-id="${topic.id}">
        <div class="ico">📉</div>
        <div class="grow">
          <b>${esc(topic.title)}</b>
          <small>верно ${topic.correct} · ошибок ${topic.wrong}</small>
        </div>
        <div class="right"><span class="teacher-tag bad">${topic.wrong}</span></div>
      </button>
    `).join("");
  }

  function teacherStuckHtml(items) {
    if (!items || !items.length) {
      return `<div class="teacher-hint">Застрявших нет — все разбирают долги.</div>`;
    }
    return items.map((student) => `
      <button class="teacher-row" data-action="teacher-student" data-id="${student.id}">
        <div class="ico">🌫</div>
        <div class="grow">
          <b>${esc(teacherName(student))}</b>
          <small>${esc(student.topic_title || "тема не назначена")} · долг ${student.debt}</small>
          <small>${student.days_inactive === null ? "ещё не решал задания" : `${student.days_inactive} дн. без активности`}${student.unreviewed_mistakes ? ` · 📕 ${student.unreviewed_mistakes}` : ""}</small>
        </div>
        <div class="right"><span class="teacher-tag bad">${student.debt}</span></div>
      </button>
    `).join("");
  }

  function teacherRecentHtml(items) {
    if (!items || !items.length) {
      return `<div class="teacher-hint">Пока нет ответов.</div>`;
    }
    return items.map((item) => `
      <button class="teacher-row" data-action="teacher-review" data-id="${item.id}">
        <div class="ico">${item.status === "review" ? "📨" : item.status === "wrong" ? "❌" : "✅"}</div>
        <div class="grow">
          <b>${esc(item.username ? "@" + item.username : "id:" + item.student_id)}</b>
          <small>${esc((item.task_text || "").slice(0, 80))}</small>
        </div>
        <div class="right"><small>${item.answered_at ? esc(item.answered_at.slice(11, 16)) : "—"}</small></div>
      </button>
    `).join("");
  }

  function teacherOverviewHtml() {
    const o = state.teacher.dashboard;
    if (!o) return `<div class="skeleton" style="height:120px"></div><div class="skeleton"></div>`;
    const active = o.active_topic;
    const top = o.board.slice(0, 12);
    const updated = state.teacher.lastUpdated
      ? `<span class="muted small">${esc(state.teacher.lastUpdated)}</span>`
      : "";
    return `
      <div class="section-title">Табло класса <span class="link" data-action="teacher-refresh">обновить</span> ${updated}</div>
      <div class="teacher-stats">
        ${teacherStat("учеников", o.students)}
        ${teacherStat("активны сегодня", o.active_today, o.active_today ? "good" : "")}
        ${teacherStat("на проверке", o.pending_review, o.pending_review ? "warn" : "")}
        ${teacherStat("долг", o.debt_total, o.debt_total ? "bad" : "")}
        ${teacherStat("ошибок", o.wrong_total, o.wrong_total ? "bad" : "")}
        ${teacherStat("не разобрано", o.unreviewed_total ?? 0, o.unreviewed_total ? "warn" : "")}
        ${teacherStat("среднее время", o.avg_time_seconds != null ? formatSeconds(o.avg_time_seconds) : "—")}
        ${teacherStat("заданий", o.tasks)}
      </div>
      <div class="card">
        <div class="xp-line"><span>Закрыто сегодня</span><span>${o.today_completed} / ${o.today_total}</span></div>
        <div class="bar ${o.today_total && o.today_completed >= o.today_total ? "good" : ""}"><i style="width:${pct(o.today_completed, o.today_total || 1)}%"></i></div>
        <div class="xp-line mt8"><span>Верно · ошибки · на проверке</span><span>${o.today_correct} · ${o.today_wrong} · ${o.today_pending}</span></div>
      </div>
      <div class="teacher-card mt12">
        <h3>${active ? "✅ Активная тема" : "Активная тема не выбрана"}</h3>
        <p>${active ? esc(active.title) : "Выбери тему во вкладке «Темы»."}</p>
      </div>
      <div class="section-title">Активность за 7 дней</div>
      ${teacherWeekHtml(o.week)}
      <div class="section-title">Табло класса <span class="muted small">${o.board.length}</span></div>
      ${top.length ? top.map(teacherBoardRow).join("") : `
        <div class="empty">
          <div class="emoji">👨‍🎓</div>
          <h3>Учеников пока нет</h3>
          <p>Они появятся здесь после /start в боте.</p>
        </div>
      `}
      ${o.board.length > top.length ? `<button class="btn btn-soft btn-block mt8" data-action="teacher-section" data-section="students">Показать всех (${o.board.length})</button>` : ""}
      <div class="section-title">Топ сегодня</div>
      ${teacherTopHtml(o.top_students)}
      <div class="section-title">Слабые темы</div>
      ${teacherWeakHtml(o.weak_topics)}
      <div class="section-title">Застряли</div>
      ${teacherStuckHtml(o.stuck)}
      <div class="section-title">Последние ответы</div>
      ${teacherRecentHtml(o.recent)}
      <div class="section-title">Действия</div>
      <div class="grid-2">
        <button class="btn btn-primary" data-action="teacher-assign-all">📤 Выдать задания всем</button>
        <button class="btn btn-soft" data-action="teacher-broadcast">📣 Рассылка</button>
        <button class="btn btn-soft" data-action="teacher-bulk-lesson">👥 Тема всему классу</button>
        <button class="btn btn-soft" data-action="teacher-bulk-premium">🔥 Премиум всем</button>
        <button class="btn btn-soft" data-action="teacher-bulk-forgive">🕊 Снять долг</button>
        <button class="btn btn-soft" data-action="teacher-import">📥 Импорт TXT</button>
        <button class="btn btn-soft" data-action="teacher-seed">🌱 Дополнить базу</button>
        <button class="btn btn-ghost" data-action="teacher-export-students">⬇️ Ученики CSV</button>
        <button class="btn btn-ghost" data-action="teacher-export-reviews">⬇️ Ответы CSV</button>
        <button class="btn btn-ghost" data-action="teacher-backup">💾 Скачать бэкап</button>
        <button class="btn btn-ghost" data-action="teacher-integrity">🧪 Проверить базу</button>
      </div>
      ${o.backup ? `<div class="teacher-hint mt12">Резервных копий: ${o.backup.count}. Последняя: ${o.backup.latest_at ? esc(new Date(o.backup.latest_at).toLocaleString("ru-RU")) : "—"}. Копии создаются ежедневно и при каждом запуске.</div>` : `<div class="teacher-hint mt12">Резервных копий пока нет — они появятся после первого запуска.</div>`}
      <div class="teacher-hint mt12">Табло обновляется само каждые 30 секунд. Импорт и наполнение только добавляют данные и не трогают прогресс.</div>
    `;
  }

  function teacherStudentsHtml() {
    const t = state.teacher;
    const items = t.students;
    const filters = [
      ["all", "Все"],
      ["today_open", "Не закрыли"],
      ["debt", "Долг"],
      ["pending", "На проверке"],
      ["active_today", "Активные"],
      ["inactive", "Не заходили"],
    ];
    const sorts = [
      ["xp", "По XP"],
      ["debt", "По долгу"],
      ["pending", "По проверке"],
      ["level", "По уровню"],
      ["today", "По сегодня"],
      ["name", "По имени"],
    ];
    return `
      <div class="section-title">Ученики <span class="muted small">${items.length}</span></div>
      <div class="teacher-toolbar">
        <input class="input" id="teacher-student-query" placeholder="Поиск по имени или id…" value="${esc(t.studentQuery)}" autocomplete="off">
        <button class="btn btn-soft" data-action="teacher-student-search">Найти</button>
      </div>
      <div class="filters">
        ${filters.map(([code, label]) => `
          <button class="filter ${t.studentFilter === code ? "active" : ""}" data-action="teacher-student-filter" data-filter="${code}">${label}</button>
        `).join("")}
      </div>
      <div class="teacher-toolbar">
        <select class="select" id="teacher-student-sort">
          ${sorts.map(([code, label]) => `<option value="${code}" ${t.studentSort === code ? "selected" : ""}>${label}</option>`).join("")}
        </select>
      </div>
      ${items.length ? items.map(teacherBoardRow).join("") : `
        <div class="empty">
          <div class="emoji">👨‍🎓</div>
          <h3>Никого не найдено</h3>
          <p>Измени фильтр или поиск.</p>
        </div>
      `}
    `;
  }

  function teacherTopicsHtml() {
    const t = state.teacher;
    return `
      <div class="section-title">Темы <span class="muted small">${t.topicTotal || ""}</span></div>
      <div class="teacher-toolbar">
        <input class="input" id="teacher-topic-query" placeholder="Поиск темы…" value="${esc(t.topicQuery)}" autocomplete="off">
        <button class="btn btn-soft" data-action="teacher-topic-search">Найти</button>
      </div>
      <div class="grid-2">
        <button class="btn btn-primary" data-action="teacher-new-topic">➕ Новая тема</button>
        <button class="btn btn-soft" data-action="teacher-import">📥 Загрузить TXT</button>
        <button class="btn btn-ghost" data-action="teacher-seed">🌱 Дополнить базу</button>
      </div>
      <div class="mt12">
        ${t.topics.length ? t.topics.map((topic) => `
          <button class="teacher-row" data-action="teacher-topic" data-id="${topic.id}">
            <div class="ico">${esc(topic.emoji || "📚")}</div>
            <div class="grow">
              <b>${esc(topic.title)}</b>
              <small>${topic.tasks_count} заданий${topic.is_active ? " · активная" : ""}</small>
            </div>
            <div class="right">${topic.is_active ? '<span class="teacher-tag active">✅</span>' : ""}</div>
          </button>
        `).join("") : `
          <div class="empty">
            <div class="emoji">📚</div>
            <h3>Тем не найдено</h3>
            <p>Измени запрос или создай новую тему.</p>
          </div>
        `}
      </div>
      ${teacherPager(t.topicPage, t.topicPages, "teacher-topic-page")}
    `;
  }

  function teacherReviewsHtml() {
    const t = state.teacher;
    const kinds = [
      ["pending", "⏳ На проверке"],
      ["wrong", "❌ Ошибки"],
      ["all", "Все"],
    ];
    return `
      <div class="section-title">Проверка ответов <span class="muted small">${t.reviewTotal}</span></div>
      <div class="segmented">
        ${kinds.map(([code, label]) => `
          <button class="${t.reviewKind === code ? "active" : ""}" data-action="teacher-review-kind" data-kind="${code}">${label}</button>
        `).join("")}
      </div>
      ${t.reviews.length ? t.reviews.map((review) => `
        <button class="teacher-row" data-action="teacher-review" data-id="${review.id}">
          <div class="ico">${review.status === "review" ? "📨" : "❌"}</div>
          <div class="grow">
            <b>${esc(review.username ? "@" + review.username : "id:" + review.student_id)}</b>
            <small>${esc((review.task_text || "").slice(0, 90))}</small>
            <small>${review.answered_at ? esc(review.answered_at.slice(0, 16).replace("T", " ")) : "—"}</small>
          </div>
          <div class="right">${review.status === "review"
            ? '<span class="teacher-tag warn">проверить</span>'
            : '<span class="teacher-tag bad">ошибка</span>'}</div>
        </button>
      `).join("") : `
        <div class="empty">
          <div class="emoji">🎉</div>
          <h3>Здесь пусто</h3>
          <p>Ответы, которым нужна проверка, появятся тут.</p>
        </div>
      `}
      ${teacherPager(t.reviewPage, t.reviewPages, "teacher-review-page")}
    `;
  }

  function teacherAnalyticsHtml() {
    const a = state.teacher.analytics;
    if (!a) {
      return `<div class="skeleton" style="height:120px"></div><div class="skeleton"></div><div class="skeleton"></div>`;
    }
    const heat = a.heatmap || [];
    const difficulty = a.by_difficulty || [];
    const stuck = a.stuck || [];
    const unreviewed = a.unreviewed_mistakes || [];
    const rec = a.recommendation;
    return `
      <div class="section-title">Аналитика за ${a.days} дней <span class="muted small">с ${esc(a.since)}</span></div>
      <div class="teacher-stats">
        ${teacherStat("среднее время", a.avg_time_seconds != null ? formatSeconds(a.avg_time_seconds) : "—")}
        ${teacherStat("не разобрано", unreviewed.reduce((sum, row) => sum + row.count, 0), unreviewed.length ? "warn" : "")}
        ${teacherStat("застряли", stuck.length, stuck.length ? "bad" : "")}
        ${teacherStat("тем с ошибками", heat.filter((row) => row.wrong > 0).length, heat.some((row) => row.wrong) ? "warn" : "")}
      </div>
      ${rec ? `
        <div class="teacher-card recommendation">
          <h3>💡 Что повторить</h3>
          <p>${esc(rec.text)}</p>
          <button class="btn btn-soft btn-sm mt8" data-action="teacher-topic" data-id="${rec.topic_id}">Открыть тему</button>
        </div>
      ` : `<div class="teacher-hint">Пока мало данных для рекомендации.</div>`}
      <div class="section-title">Тепловая карта ошибок</div>
      ${heat.length ? heat.map((row) => {
        const level = row.wrong_rate >= 50 ? "hot" : row.wrong_rate >= 25 ? "warm" : "cool";
        return `
          <button class="teacher-row heat-row" data-action="teacher-topic" data-id="${row.id}">
            <div class="grow">
              <b>${esc(row.title)}</b>
              <div class="heat-bar"><i class="${level}" style="width:${Math.max(2, row.wrong_rate)}%"></i></div>
              <small>верно ${row.correct} · ошибок ${row.wrong} · всего ${row.total}</small>
            </div>
            <div class="right"><span class="teacher-tag ${row.wrong_rate >= 50 ? "bad" : row.wrong_rate >= 25 ? "warn" : "good"}">${row.wrong_rate}%</span></div>
          </button>
        `;
      }).join("") : `<div class="teacher-hint">За период ответов ещё нет.</div>`}
      <div class="section-title">Среднее время на задачу</div>
      <div class="teacher-stats">
        ${difficulty.length ? difficulty.map((row) => teacherStat(difficultyLabel(row.difficulty), formatSeconds(row.avg_seconds))).join("") : teacherStat("нет данных", "—")}
      </div>
      <div class="section-title">Кто не разобрал ошибки</div>
      ${unreviewed.length ? unreviewed.map((row) => `
        <button class="teacher-row" data-action="teacher-student" data-id="${row.id}">
          <div class="ico">📕</div>
          <div class="grow">
            <b>${esc(row.username ? "@" + row.username : "id:" + row.id)}</b>
            <small>${row.last_wrong_at ? "последняя ошибка: " + esc(row.last_wrong_at.slice(0, 16).replace("T", " ")) : "—"}</small>
          </div>
          <div class="right"><span class="teacher-tag bad">${row.count}</span></div>
        </button>
      `).join("") : `<div class="teacher-hint">Все ошибки разобраны.</div>`}
      <div class="section-title">Застрявшие ученики</div>
      ${teacherStuckHtml(stuck)}
    `;
  }


  function teacherModalHead(title, sub = "") {
    return `
      <div class="modal-head">
        <div>
          <div class="modal-title">${title}</div>
          ${sub ? `<div class="modal-sub">${esc(sub)}</div>` : ""}
        </div>
        <button class="icon-btn" data-action="close-modal">✕</button>
      </div>
    `;
  }

  async function loadTeacherSection(section, options = {}) {
    if (!state.me?.is_teacher) return;
    const t = state.teacher;
    const target = section || "overview";
    if (!options.silent) {
      t.section = target;
      t.loading = true;
      render();
    }
    try {
      if (target === "overview") {
        t.dashboard = await api("/api/teacher/dashboard");
        t.lastUpdated = new Date().toLocaleTimeString("ru-RU", {
          hour: "2-digit",
          minute: "2-digit",
        });
      } else if (target === "students") {
        const params = new URLSearchParams({
          query: t.studentQuery,
          filter: t.studentFilter,
          sort: t.studentSort,
        });
        const data = await api(`/api/teacher/students?${params.toString()}`);
        t.students = data.students || [];
      } else if (target === "topics") {
        const data = await api(`/api/teacher/topics?query=${encodeURIComponent(t.topicQuery)}&page=${t.topicPage}&per_page=30`);
        t.topics = data.items || [];
        t.topicPage = data.page;
        t.topicPages = data.pages;
        t.topicTotal = data.total;
      } else if (target === "reviews") {
        const data = await api(`/api/teacher/reviews?kind=${t.reviewKind}&page=${t.reviewPage}&per_page=30`);
        t.reviews = data.items || [];
        t.reviewPage = data.page;
        t.reviewPages = data.pages;
        t.reviewTotal = data.total;
      } else if (target === "analytics") {
        t.analytics = await api("/api/teacher/analytics?days=14");
      }
      t.loaded = true;
    } catch (error) {
      if (!options.silent) toast(error.message, "bad");
    }
    if (options.silent) {
      if (state.tab === "teacher" && t.section === "overview") render();
      return;
    }
    t.loading = false;
    if (state.tab === "teacher") render();
  }

  async function openTeacherStudent(id, historyDays = state.teacher.studentHistoryDays) {
    try {
      const days = [7, 14, 30, 60, 90].includes(Number(historyDays))
        ? Number(historyDays)
        : 30;
      state.teacher.studentHistoryDays = days;
      const topicsPromise = state.teacher.allTopics.length
        ? Promise.resolve({ items: state.teacher.allTopics })
        : api("/api/teacher/topics?per_page=500");
      const [detail, topics] = await Promise.all([
        api(`/api/teacher/students/${id}?history_days=${days}`),
        topicsPromise,
      ]);
      state.teacher.allTopics = topics.items || [];
      state.teacher.modal = { type: "student", detail };
      renderTeacherStudentModal();
    } catch (error) {
      toast(error.message, "bad");
    }
  }

  function teacherHistoryItemHtml(item) {
    const meta = [];
    if (item.topic_title) meta.push(esc(item.topic_title));
    meta.push(esc(difficultyLabel(item.difficulty)));
    if (item.used_hint) meta.push("💡 подсказка");
    const answered = item.answered_at
      ? `Отвечено: ${esc(item.answered_at.slice(0, 16).replace("T", " "))}`
      : item.forgiven ? "Прощено учителем" : "Ответа не было";
    return `
      <div class="teacher-task-row history-item">
        <div class="task-head">
          ${historyItemBadge(item.status)}
          ${meta.map((part) => `<span class="teacher-tag">${part}</span>`).join("")}
        </div>
        <div class="txt">${esc(item.task_text)}</div>
        ${item.student_answer ? `<div class="small muted mt8">Ответ ученика: ${esc(item.student_answer)}</div>` : ""}
        ${item.correct_answer ? `<div class="ans">Правильный ответ: ${esc(item.correct_answer)}</div>` : ""}
        <div class="small muted mt8">${answered}${item.time_spent_seconds ? ` · ${formatSeconds(item.time_spent_seconds)}` : ""}</div>
      </div>
    `;
  }

  function teacherHistoryHtml(student, history, summary) {
    const days = state.teacher.studentHistoryDays;
    const rangeButtons = [7, 14, 30, 60, 90].map((value) => `
      <button class="filter ${days === value ? "active" : ""}" data-action="teacher-history-days" data-id="${student.id}" data-days="${value}">${value} дн.</button>
    `).join("");
    const missed = summary?.missed_dates || [];
    const summaryHtml = summary ? `
      <div class="card history-summary">
        <div class="xp-line"><span>Период</span><span>${esc(summary.since)} — ${esc(localIsoDate())}</span></div>
        <div class="xp-line mt8"><span>Дней с ответами</span><b>${summary.active_days}</b></div>
        <div class="xp-line"><span>Дней без ответов (задания были)</span><b class="${summary.missed_days ? "bad" : "good"}">${summary.missed_days}</b></div>
        <div class="xp-line"><span>Дней без выданных заданий</span><b>${summary.idle_days}</b></div>
        <div class="xp-line"><span>Заданий выдано / закрыто</span><span>${summary.assigned_total} / ${summary.completed_total}</span></div>
        ${summary.assigned_total ? `<div class="xp-line"><span>Верно · ошибки · на проверке · ждут</span><span>${summary.correct_total} · ${summary.wrong_total} · ${summary.review_total} · ${summary.pending_total}</span></div>` : ""}
        ${missed.length ? `<div class="teacher-hint mt8">❌ Ничего не решал, хотя задания были: ${missed.slice().reverse().map((date) => esc(historyShortDate(date))).join(", ")}</div>` : ""}
      </div>
    ` : "";
    const daysHtml = history.length ? history.map((day) => `
      <div class="history-day day-${day.status}">
        <div class="history-day-head">
          <div>
            <b>${esc(historyDateLabel(day.date))}</b>
            <small>${day.assigned ? `Выдано: ${day.assigned} · закрыто: ${day.completed}${day.pending ? ` · не решено: ${day.pending}` : ""}${day.forgiven ? ` · прощено: ${day.forgiven}` : ""}` : "Заданий не выдавалось"}</small>
          </div>
          ${historyDayChip(day.status)}
        </div>
        ${day.items.length ? `<div class="history-day-items">${day.items.map(teacherHistoryItemHtml).join("")}</div>` : ""}
      </div>
    `).join("") : `<div class="teacher-hint">Заданий ещё не выдавалось — история появится после первого назначения.</div>`;
    return `
      <div class="section-title">История заданий по дням</div>
      <div class="filters">${rangeButtons}</div>
      ${summaryHtml}
      ${daysHtml}
    `;
  }

  function renderTeacherStudentModal() {
    const data = state.teacher.modal;
    if (!data || data.type !== "student") return;
    const { student, recent } = data.detail;
    const history = data.detail.history || [];
    const summary = data.detail.history_summary || null;
    const options = state.teacher.allTopics.map((topic) => `
      <option value="${topic.id}" ${topic.id === student.topic_id ? "selected" : ""}>${esc(topic.title)}</option>
    `).join("");
    const difficulties = ["easy", "medium", "hard"].map((code) => `
      <option value="${code}" ${code === student.difficulty ? "selected" : ""}>${esc(difficultyLabel(code))}</option>
    `).join("");
    const name = student.username ? "@" + student.username : "id:" + student.id;
    modalCard.innerHTML = `
      ${teacherModalHead("👤 " + esc(name), `${rankLine(student.rank)} · уровень ${student.level}`)}
      <div class="teacher-stats">
        ${teacherStat("верно", student.correct, "good")}
        ${teacherStat("ошибок", student.wrong, "bad")}
        ${teacherStat("на проверке", student.pending, "warn")}
        ${teacherStat("долг", student.debt)}
        ${teacherStat("не разобрано", student.unreviewed_mistakes ?? 0, student.unreviewed_mistakes ? "warn" : "")}
      </div>
      <div class="card">
        <div class="xp-line"><span>XP</span><span>${student.xp_in_level} / ${student.xp_for_level}</span></div>
        <div class="bar"><i style="width:${pct(student.xp_in_level, student.xp_for_level)}%"></i></div>
        <div class="xp-line mt8"><span>Сегодня</span><span>${student.today_completed} / ${student.today_total}</span></div>
        <div class="bar good"><i style="width:${pct(student.today_completed, student.today_total || 1)}%"></i></div>
        <div class="small muted mt8">Тема: ${esc(student.topic_title || "не назначена")}</div>
        <div class="small muted">За сегодня: +${student.daily_xp} XP, +${student.daily_coins} 🪶</div>
      </div>
      <div class="section-title">Занятие</div>
      <div class="card teacher-form">
        <label>Тема</label>
        <select class="select" id="teacher-topic-select">${options || '<option value="">Нет тем</option>'}</select>
        <label>Сложность</label>
        <select class="select" id="teacher-difficulty-select">${difficulties}</select>
        <button class="btn btn-primary" data-action="teacher-save-lesson" data-id="${student.id}">Сохранить тему</button>
      </div>
      <div class="grid-2 mt12">
        <button class="btn btn-soft" data-action="teacher-assign" data-id="${student.id}">📤 Выдать задания</button>
        <button class="btn btn-soft" data-action="teacher-individual" data-id="${student.id}">✏️ Индивидуальное</button>
        <button class="btn btn-soft" data-action="teacher-bonus-student" data-id="${student.id}">🎁 XP/пепел</button>
        <button class="btn btn-soft" data-action="teacher-message" data-id="${student.id}">✉️ Написать</button>
      </div>
      ${teacherHistoryHtml(student, history, summary)}
      ${history.length ? "" : (recent.length ? `
        <div class="section-title">Последние задания</div>
        ${recent.map((item) => `
          <div class="teacher-task-row">
            <div class="task-head">
              ${statusBadge(item.status)}
              <span class="teacher-tag">${esc(item.assigned_date)}</span>
            </div>
            <div class="txt">${esc(item.task_text)}</div>
            ${item.student_answer ? `<div class="small muted mt8">Ответ: ${esc(item.student_answer)}</div>` : ""}
            ${item.correct_answer ? `<div class="ans">Правильно: ${esc(item.correct_answer)}</div>` : ""}
          </div>
        `).join("")}
      ` : "")}
    `;
    showModal();
    renderMath(modalCard);
  }

  async function saveTeacherLesson(id, button) {
    const topicId = Number(document.getElementById("teacher-topic-select")?.value);
    const difficulty = document.getElementById("teacher-difficulty-select")?.value || "medium";
    if (!topicId) {
      toast("Выбери тему", "bad");
      return;
    }
    button.disabled = true;
    try {
      await api(`/api/teacher/students/${id}/lesson`, {
        method: "POST",
        body: JSON.stringify({ topic_id: topicId, difficulty }),
      });
      state.teacher.dashboard = null;
      toast("Тема назначена", "good");
      haptic("success");
      await openTeacherStudent(id);
    } catch (error) {
      toast(error.message, "bad");
      button.disabled = false;
    }
  }

  async function assignTeacherTasks(id, button) {
    button.disabled = true;
    try {
      const result = await api(`/api/teacher/students/${id}/assign`, { method: "POST" });
      state.teacher.dashboard = null;
      toast(result.assigned ? `Выдано заданий: ${result.assigned}` : "На сегодня уже всё выдано", "good");
      haptic("success");
      await openTeacherStudent(id);
    } catch (error) {
      toast(error.message, "bad");
      button.disabled = false;
    }
  }

  function openTeacherIndividual(id) {
    state.teacher.modal = { type: "individual", studentId: id };
    renderTeacherIndividualModal();
  }

  function renderTeacherIndividualModal() {
    const data = state.teacher.modal;
    if (!data || data.type !== "individual") return;
    const difficulties = ["easy", "medium", "hard"].map((code) => `
      <option value="${code}" ${code === "medium" ? "selected" : ""}>${esc(difficultyLabel(code))}</option>
    `).join("");
    modalCard.innerHTML = `
      ${teacherModalHead("✏️ Индивидуальное задание", "Только для этого ученика")}
      <div class="teacher-form">
        <label>Текст задания</label>
        <textarea class="textarea" id="teacher-individual-text" placeholder="Например: Реши уравнение $x^2-5x+6=0$"></textarea>
        <label>Ответ (необязательно)</label>
        <input class="input" id="teacher-individual-answer" placeholder="2, 3" autocomplete="off">
        <label>Сложность</label>
        <select class="select" id="teacher-individual-difficulty">${difficulties}</select>
        <button class="btn btn-primary" data-action="teacher-create-individual" data-id="${data.studentId}">Создать задание</button>
      </div>
    `;
    showModal();
    renderMath(modalCard);
  }

  async function createTeacherIndividual(id, button) {
    const text = document.getElementById("teacher-individual-text")?.value.trim() || "";
    const answer = document.getElementById("teacher-individual-answer")?.value.trim() || "";
    const difficulty = document.getElementById("teacher-individual-difficulty")?.value || "medium";
    if (!text) {
      toast("Напиши текст задания", "bad");
      return;
    }
    button.disabled = true;
    try {
      await api(`/api/teacher/students/${id}/individual`, {
        method: "POST",
        body: JSON.stringify({ text, answer: answer || null, difficulty }),
      });
      toast("Индивидуальное задание создано", "good");
      haptic("success");
      await openTeacherStudent(id);
    } catch (error) {
      toast(error.message, "bad");
      button.disabled = false;
    }
  }

  async function openTeacherTopic(id, page = 0) {
    try {
      const data = await api(`/api/teacher/topics/${id}/tasks?page=${page}&per_page=30`);
      state.teacher.modal = { type: "topic", data };
      renderTeacherTopicModal();
    } catch (error) {
      toast(error.message, "bad");
    }
  }

  function renderTeacherTopicModal() {
    const data = state.teacher.modal;
    if (!data || data.type !== "topic") return;
    const topic = data.data.topic;
    const page = data.data;
    const difficulties = ["easy", "medium", "hard"].map((code) => `
      <option value="${code}" ${code === "medium" ? "selected" : ""}>${esc(difficultyLabel(code))}</option>
    `).join("");
    modalCard.innerHTML = `
      ${teacherModalHead("📚 " + esc(topic.title), `${page.total} заданий`)}
      <div class="btn-row">
        ${topic.is_active
          ? '<button class="btn btn-good" disabled>✅ Активная тема</button>'
          : `<button class="btn btn-soft" data-action="teacher-topic-activate" data-id="${topic.id}">Сделать активной</button>`}
        <button class="btn btn-ghost btn-sm" data-action="teacher-delete-topic" data-id="${topic.id}">🗑 Удалить тему</button>
      </div>
      <div class="section-title">Добавить задание</div>
      <div class="teacher-form">
        <label>Текст</label>
        <textarea class="textarea" id="teacher-task-text" placeholder="Текст задания, можно с формулами $...$"></textarea>
        <label>Ответ (необязательно)</label>
        <input class="input" id="teacher-task-answer" placeholder="Эталонный ответ" autocomplete="off">
        <label>Сложность</label>
        <select class="select" id="teacher-task-difficulty">${difficulties}</select>
        <button class="btn btn-primary" data-action="teacher-add-task" data-id="${topic.id}">Добавить задание</button>
      </div>
      <div class="section-title">Задания темы</div>
      ${page.items.length ? page.items.map((task) => `
        <div class="teacher-task-row">
          <div class="task-head">
            <b>#${task.id}</b>
            <span class="teacher-tag">${esc(difficultyLabel(task.difficulty))}</span>
            ${task.target_user_id ? '<span class="teacher-tag warn">индивидуальное</span>' : ""}
            <span class="task-actions">
              <button class="icon-btn" title="Редактировать" data-action="teacher-edit-task" data-id="${topic.id}" data-task="${task.id}">✏️</button>
              <button class="icon-btn" title="Удалить" data-action="teacher-delete-task" data-id="${topic.id}" data-task="${task.id}">🗑</button>
            </span>
          </div>
          <div class="txt">${esc(task.text)}</div>
          ${task.answer ? `<div class="ans">Ответ: ${esc(task.answer)}</div>` : '<div class="small muted mt8">Без эталона — уйдёт на проверку</div>'}
        </div>
      `).join("") : `<div class="teacher-hint">В этой теме пока нет заданий.</div>`}
      ${teacherPager(page.page, page.pages, "teacher-topic-tasks-page", `data-id="${topic.id}"`)}
    `;
    showModal();
    renderMath(modalCard);
  }

  async function activateTeacherTopic(id, button) {
    button.disabled = true;
    try {
      await api(`/api/teacher/topics/${id}/activate`, { method: "POST" });
      state.teacher.dashboard = null;
      toast("Тема стала активной", "good");
      haptic("success");
      await loadTeacherSection("topics");
      await openTeacherTopic(id);
    } catch (error) {
      toast(error.message, "bad");
      button.disabled = false;
    }
  }

  async function addTeacherTask(id, button) {
    const text = document.getElementById("teacher-task-text")?.value.trim() || "";
    const answer = document.getElementById("teacher-task-answer")?.value.trim() || "";
    const difficulty = document.getElementById("teacher-task-difficulty")?.value || "medium";
    if (!text) {
      toast("Напиши текст задания", "bad");
      return;
    }
    button.disabled = true;
    try {
      const currentPage = state.teacher.modal?.data?.page || 0;
      await api(`/api/teacher/topics/${id}/tasks`, {
        method: "POST",
        body: JSON.stringify({ text, answer: answer || null, difficulty }),
      });
      state.teacher.dashboard = null;
      toast("Задание добавлено", "good");
      haptic("success");
      await openTeacherTopic(id, currentPage);
    } catch (error) {
      toast(error.message, "bad");
      button.disabled = false;
    }
  }

  function openTeacherNewTopic() {
    state.teacher.modal = { type: "new-topic" };
    modalCard.innerHTML = `
      ${teacherModalHead("➕ Новая тема")}
      <div class="teacher-form">
        <label>Название темы</label>
        <input class="input" id="teacher-new-topic-title" placeholder="Например: Квадратные уравнения" autocomplete="off">
        <label class="checkline"><input type="checkbox" id="teacher-new-topic-active" checked> Сразу сделать активной</label>
        <button class="btn btn-primary" data-action="teacher-create-topic">Создать тему</button>
      </div>
    `;
    showModal();
  }

  async function createTeacherTopic(button) {
    const title = document.getElementById("teacher-new-topic-title")?.value.trim() || "";
    const activate = Boolean(document.getElementById("teacher-new-topic-active")?.checked);
    if (!title) {
      toast("Введи название темы", "bad");
      return;
    }
    button.disabled = true;
    try {
      await api("/api/teacher/topics", {
        method: "POST",
        body: JSON.stringify({ title, activate }),
      });
      state.teacher.dashboard = null;
      toast("Тема создана", "good");
      haptic("success");
      closeModal();
      state.teacher.topicPage = 0;
      await loadTeacherSection("topics");
    } catch (error) {
      toast(error.message, "bad");
      button.disabled = false;
    }
  }

  function importPreviewHtml(stats) {
    const sample = stats.sample || [];
    return `
      <div class="card mt12">
        <div class="xp-line"><span>Найдено заданий</span><b>${stats.tasks_total}</b></div>
        <div class="xp-line"><span>Новых</span><b>${stats.tasks_new}</b></div>
        ${stats.tasks_existing ? `<div class="xp-line"><span>Уже есть (пропустим)</span><b>${stats.tasks_existing}</b></div>` : ""}
        ${stats.topics_new ? `<div class="xp-line"><span>Новых тем</span><b>${stats.topics_new}</b></div>` : ""}
        ${stats.individual_sections ? `<div class="xp-line"><span>Индивидуальных секций</span><b>${stats.individual_sections}</b></div>` : ""}
        ${sample.length ? `
          <div class="small muted mt8">Примеры:</div>
          ${sample.slice(0, 5).map((item) => `
            <div class="import-sample">
              <small>${esc(item.topic)} · ${esc(difficultyLabel(item.difficulty))}</small>
              <div>${esc((item.text || "").slice(0, 160))}</div>
              ${item.answer ? `<small>→ <code>${esc(item.answer)}</code></small>` : ""}
            </div>
          `).join("")}
        ` : ""}
        ${stats.errors?.length ? `<div class="teacher-hint mt8">⚠️ ${stats.errors.map(esc).join("<br>")}</div>` : ""}
      </div>
    `;
  }

  function openTeacherImport() {
    state.teacher.modal = { type: "import" };
    modalCard.innerHTML = `
      ${teacherModalHead("📥 Импорт заданий", "TXT-файл или текст · только добавление")}
      <div class="teacher-hint">
        Можно загрузить <b>.txt</b> файл с заданиями (UTF-8 или Windows-1251) или вставить текст вручную.
        Поддерживается строгий формат (<b>[topic] Название | medium</b>, затем задания, <b>= ответ</b>, разделитель <b>---</b>)
        и простой список: пустая строка между заданиями, ответ — <b>= ответ</b> / <b>Ответ: ...</b>,
        сложность — <b>[easy]</b>, <b>[medium]</b>, <b>[hard]</b>.
      </div>
      <label class="import-file-box" for="teacher-import-file">
        <input type="file" id="teacher-import-file" accept=".txt,text/plain" hidden>
        <span class="import-file-icon">📄</span>
        <span class="import-file-text">
          <b>Загрузить .txt файл с заданиями</b>
          <small id="teacher-import-file-status">Нажми, чтобы выбрать файл — текст появится ниже</small>
        </span>
      </label>
      <input class="input mt8" id="teacher-import-topic" placeholder="Тема для свободного текста (необязательно)">
      <textarea class="textarea mt8" id="teacher-import-content" placeholder="[topic] Математика | medium&#10;Найди $2x+3y$&#10;= 16&#10;---&#10;Реши $x^2-5x+6=0$&#10;= 2, 3"></textarea>
      <div id="teacher-import-preview"></div>
      <div class="btn-row mt12">
        <button class="btn btn-soft" data-action="teacher-import-preview">🔎 Предпросмотр</button>
        <button class="btn btn-primary" data-action="teacher-import-submit">✅ Импортировать</button>
      </div>
    `;
    showModal();
  }

  function readTaskFileBuffer(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error || new Error("Не удалось прочитать файл"));
      reader.readAsArrayBuffer(file);
    });
  }

  async function decodeTaskFile(file) {
    const buffer = await readTaskFileBuffer(file);
    let text = "";
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
    } catch (_) {
      try {
        text = new TextDecoder("windows-1251").decode(buffer);
      } catch (_) {
        text = new TextDecoder("utf-8").decode(buffer);
      }
    }
    return text.replace(/^\uFEFF/, "");
  }

  async function loadTeacherImportFile(file) {
    if (!file) return;
    const status = document.getElementById("teacher-import-file-status");
    try {
      const content = await decodeTaskFile(file);
      if (!content.trim()) {
        toast("Файл пустой", "bad");
        return;
      }
      if (content.length > 200_000) {
        toast("Файл слишком большой: максимум 200 000 символов", "bad");
        return;
      }
      const textarea = document.getElementById("teacher-import-content");
      if (textarea) textarea.value = content;
      const topicInput = document.getElementById("teacher-import-topic");
      if (topicInput && !topicInput.value.trim()) {
        const topicFromName = file.name
          .replace(/\.[^.]+$/, "")
          .replace(/[_-]+/g, " ")
          .trim()
          .slice(0, 120);
        if (topicFromName) topicInput.value = topicFromName;
      }
      if (status) {
        status.textContent = `📄 ${file.name} · ${Math.max(1, Math.round(content.length / 1024))} КБ`;
      }
      toast("Файл загружен — проверь предпросмотр", "good");
      const previewBtn = modalCard.querySelector('[data-action="teacher-import-preview"]');
      if (previewBtn) await previewTeacherImport(previewBtn);
    } catch (error) {
      toast(error.message || "Не удалось прочитать файл", "bad");
    }
  }

  function onModalChange(event) {
    if (event.target.id === "teacher-import-file") {
      loadTeacherImportFile(event.target.files?.[0]);
    }
  }

  function teacherImportPayload() {
    const content = document.getElementById("teacher-import-content")?.value || "";
    const defaultTopic =
      document.getElementById("teacher-import-topic")?.value.trim() || null;
    return { content, defaultTopic };
  }

  async function previewTeacherImport(button) {
    const { content, defaultTopic } = teacherImportPayload();
    if (!content.trim()) {
      toast("Вставь текст или загрузи .txt файл", "bad");
      return;
    }
    button.disabled = true;
    try {
      const stats = await api("/api/teacher/import/preview", {
        method: "POST",
        body: JSON.stringify({
          content,
          default_topic: defaultTopic,
          skip_existing: true,
        }),
      });
      const box = document.getElementById("teacher-import-preview");
      if (box) box.innerHTML = importPreviewHtml(stats);
    } catch (error) {
      toast(error.message, "bad");
    } finally {
      button.disabled = false;
    }
  }

  async function submitTeacherImport(button) {
    const { content, defaultTopic } = teacherImportPayload();
    if (!content.trim()) {
      toast("Вставь текст или загрузи .txt файл", "bad");
      return;
    }
    button.disabled = true;
    try {
      const stats = await api("/api/teacher/import/apply", {
        method: "POST",
        body: JSON.stringify({
          content,
          default_topic: defaultTopic,
          skip_existing: true,
        }),
      });
      toast(`Тем: ${stats.topics_created}, заданий: ${stats.tasks_added}${stats.tasks_skipped ? `, пропущено: ${stats.tasks_skipped}` : ""}`, "good");
      const refreshSection = state.teacher.section === "topics" ? "topics" : "overview";
      state.teacher.dashboard = null;
      closeModal();
      await loadTeacherSection(refreshSection);
    } catch (error) {
      toast(error.message, "bad");
      button.disabled = false;
    }
  }

  async function seedTeacher(button) {
    button.disabled = true;
    try {
      const stats = await api("/api/teacher/seed", { method: "POST" });
      state.teacher.dashboard = null;
      toast(`Добавлено тем: ${stats.topics_created}, заданий: ${stats.tasks_added}`, "good");
      await loadTeacherSection(state.teacher.section);
    } catch (error) {
      toast(error.message, "bad");
    } finally {
      button.disabled = false;
    }
  }

  async function assignAll(button) {
    button.disabled = true;
    try {
      const result = await api("/api/teacher/assign-all", { method: "POST" });
      state.teacher.dashboard = null;
      toast(`Выдано: ${result.sent} из ${result.total}${result.errors ? `, ошибок: ${result.errors}` : ""}`, result.errors ? "bad" : "good");
      await loadTeacherSection("overview");
    } catch (error) {
      toast(error.message, "bad");
    } finally {
      button.disabled = false;
    }
  }

  // ─────────────────────────── Массовые действия ───────────────────────────

  async function openBulkLesson() {
    try {
      let topics = state.teacher.allTopics || [];
      if (!topics.length) {
        const data = await api("/api/teacher/topics?per_page=500");
        topics = data.items || [];
        state.teacher.allTopics = topics;
      }
      if (!topics.length) {
        toast("Сначала создай хотя бы одну тему", "bad");
        return;
      }
      modalCard.innerHTML = `
        ${teacherModalHead("👥 Тема всему классу", "Назначение темы и сложности")}
        <div class="small muted">Тема</div>
        <select class="select mt8" id="bulk-lesson-topic">
          ${topics.map((topic) => `<option value="${topic.id}">${esc(topic.title)}</option>`).join("")}
        </select>
        <div class="small muted mt12">Сложность</div>
        <select class="select mt8" id="bulk-lesson-difficulty">
          <option value="easy">🟢 Легко</option>
          <option value="medium" selected>🟡 Средне</option>
          <option value="hard">🔴 Сложно</option>
        </select>
        <label class="checkline mt12">
          <input type="checkbox" id="bulk-lesson-assign">
          <span>Сразу выдать задания на сегодня</span>
        </label>
        <button class="btn btn-primary btn-block mt12" data-action="teacher-bulk-lesson-submit">Назначить всем</button>
      `;
      showModal();
    } catch (error) {
      toast(error.message, "bad");
    }
  }

  async function submitBulkLesson(button) {
    button.disabled = true;
    try {
      const result = await api("/api/teacher/bulk/lesson", {
        method: "POST",
        body: JSON.stringify({
          topic_id: Number(document.getElementById("bulk-lesson-topic")?.value),
          difficulty: document.getElementById("bulk-lesson-difficulty")?.value || "medium",
          assign: Boolean(document.getElementById("bulk-lesson-assign")?.checked),
        }),
      });
      toast(
        `Тема назначена: ${result.updated} ученикам${result.assigned ? `, задания выданы: ${result.assigned}` : ""}`,
        "good",
      );
      state.teacher.dashboard = null;
      closeModal();
      await loadTeacherSection("overview");
    } catch (error) {
      toast(error.message, "bad");
      button.disabled = false;
    }
  }

  function openBulkPremium() {
    modalCard.innerHTML = `
      ${teacherModalHead("🔥 Премиум всему классу", "Продление от текущей даты")}
      <div class="small muted">На сколько дней</div>
      <input class="input mt8" id="bulk-premium-days" type="number" min="1" max="365" value="7">
      <div class="teacher-hint mt8">Премиум даёт +50% XP. Если премиум уже активен, дни добавляются к текущему сроку.</div>
      <button class="btn btn-primary btn-block mt12" data-action="teacher-bulk-premium-submit">Продлить всем</button>
    `;
    showModal();
  }

  async function submitBulkPremium(button) {
    button.disabled = true;
    try {
      const days = Math.max(1, Math.min(365, Number(document.getElementById("bulk-premium-days")?.value || 7)));
      const result = await api("/api/teacher/bulk/premium", {
        method: "POST",
        body: JSON.stringify({ days }),
      });
      toast(`Премиум продлён: ${result.updated} ученикам на ${result.days} дн.`, "good");
      state.teacher.dashboard = null;
      closeModal();
      await loadTeacherSection("overview");
    } catch (error) {
      toast(error.message, "bad");
      button.disabled = false;
    }
  }

  function openBulkForgive() {
    modalCard.innerHTML = `
      ${teacherModalHead("🕊 Снять долг", "Прошлые незакрытые задания")}
      <div class="teacher-hint">Долг перестанет считаться в табло и рассылках. Сами задания и прогресс не удаляются.</div>
      <label class="checkline mt12">
        <input type="checkbox" id="bulk-forgive-today">
        <span>Включить сегодняшние незакрытые задания</span>
      </label>
      <button class="btn btn-primary btn-block mt12" data-action="teacher-bulk-forgive-submit">Снять долг у всех</button>
    `;
    showModal();
  }

  async function submitBulkForgive(button) {
    button.disabled = true;
    try {
      const result = await api("/api/teacher/bulk/forgive", {
        method: "POST",
        body: JSON.stringify({
          include_today: Boolean(document.getElementById("bulk-forgive-today")?.checked),
        }),
      });
      toast(`Снято долгов: ${result.forgiven}`, "good");
      state.teacher.dashboard = null;
      closeModal();
      await loadTeacherSection("overview");
    } catch (error) {
      toast(error.message, "bad");
      button.disabled = false;
    }
  }

  function changeReviewKind(kind) {
    state.teacher.reviewKind = kind;
    loadTeacherSection("reviews");
  }

  function teacherTopicSearch() {
    state.teacher.topicQuery = document.getElementById("teacher-topic-query")?.value.trim() || "";
    state.teacher.topicPage = 0;
    loadTeacherSection("topics");
  }

  function changeTopicPage(page) {
    state.teacher.topicPage = Math.max(0, page);
    loadTeacherSection("topics");
  }

  async function openTeacherReview(id) {
    try {
      const detail = await api(`/api/teacher/reviews/${id}`);
      state.teacher.modal = { type: "review", detail };
      renderTeacherReviewModal();
    } catch (error) {
      toast(error.message, "bad");
    }
  }

  function renderTeacherReviewModal() {
    const data = state.teacher.modal;
    if (!data || data.type !== "review") return;
    const review = data.detail;
    const name = review.username ? "@" + review.username : "id:" + review.student_id;
    const canAccept = review.status !== "correct";
    modalCard.innerHTML = `
      ${teacherModalHead(
        review.status === "review" ? "📨 Ответ на проверку" : "❌ Ошибка",
        `${name} · ${review.assigned_date}`,
      )}
      <div class="card">
        <div class="task-text">${esc(review.task_text)}</div>
        <div class="review-answer">Ответ ученика: <span class="wrong">${esc(review.student_answer || "—")}</span></div>
        <div class="review-answer">Эталон: <b>${esc(review.correct_answer || "—")}</b></div>
        ${review.manually_accepted ? '<div class="status-line correct">✅ Уже засчитано вручную</div>' : ""}
      </div>
      <div class="btn-row">
        ${canAccept
          ? `<button class="btn btn-good" data-action="teacher-accept" data-id="${review.id}">✅ Засчитать</button>`
          : '<button class="btn btn-good" disabled>✅ Засчитано</button>'}
        <button class="btn btn-soft" data-action="teacher-bonus" data-id="${review.id}">🎁 Бонус</button>
      </div>
      <div class="teacher-hint mt12">«Засчитать» начислит XP и пепел как за правильный ответ. «Бонус» — только награда за усилие.</div>
    `;
    showModal();
    renderMath(modalCard);
  }

  async function acceptTeacherReview(id, button) {
    button.disabled = true;
    try {
      const result = await api(`/api/teacher/reviews/${id}/accept`, { method: "POST" });
      toast(`Засчитано: +${result.reward.xp} XP, +${result.reward.coins} 🪶`, "good");
      haptic("success");
      state.teacher.dashboard = null;
      closeModal();
      await loadTeacherSection("reviews");
    } catch (error) {
      toast(error.message, "bad");
      button.disabled = false;
    }
  }

  async function bonusTeacherReview(id, button) {
    button.disabled = true;
    try {
      const result = await api(`/api/teacher/reviews/${id}/bonus`, { method: "POST" });
      toast(`Бонус: +${result.xp} XP, +${result.coins} 🪶`, "good");
      haptic("success");
      closeModal();
      await loadTeacherSection("reviews");
    } catch (error) {
      toast(error.message, "bad");
      button.disabled = false;
    }
  }

  // ── Награды, сообщения и рассылка ──

  function confirmAction(message) {
    try {
      if (tg?.initData && tg?.showConfirm) {
        return new Promise((resolve) => {
          tg.showConfirm(message, (ok) => resolve(Boolean(ok)));
        });
      }
    } catch (_) {}
    return Promise.resolve(window.confirm(message));
  }

  function teacherFindStudent(id) {
    const t = state.teacher;
    const list = [...(t.dashboard?.board || []), ...t.students];
    return list.find((student) => student.id === id) || null;
  }

  function teacherStudentLabel(id) {
    const modalStudent = state.teacher.modal?.detail?.student;
    const student = modalStudent?.id === id ? modalStudent : teacherFindStudent(id);
    return student?.username ? "@" + student.username : "id:" + id;
  }

  function openTeacherBonus(studentId) {
    const label = teacherStudentLabel(studentId);
    state.teacher.modal = { type: "bonus", studentId };
    modalCard.innerHTML = `
      ${teacherModalHead("🎁 Награда", label)}
      <div class="teacher-form">
        <label>XP</label>
        <input class="input" id="teacher-bonus-xp" type="number" min="0" step="1" value="10" inputmode="numeric">
        <label>Монеты</label>
        <input class="input" id="teacher-bonus-coins" type="number" min="0" step="1" value="0" inputmode="numeric">
        <label>Комментарий (необязательно)</label>
        <input class="input" id="teacher-bonus-comment" placeholder="За что награда" autocomplete="off">
        <button class="btn btn-primary" data-action="teacher-bonus-submit" data-id="${studentId}">Начислить</button>
      </div>
      <div class="teacher-hint mt12">Награда не создаёт выполненных заданий и не влияет на достижения. Ученик получит сообщение в боте.</div>
    `;
    showModal();
  }

  async function submitTeacherBonus(studentId, button) {
    const xp = Number(document.getElementById("teacher-bonus-xp")?.value || 0);
    const coins = Number(document.getElementById("teacher-bonus-coins")?.value || 0);
    const comment = document.getElementById("teacher-bonus-comment")?.value.trim() || "";
    if (!Number.isFinite(xp) || !Number.isFinite(coins) || (xp <= 0 && coins <= 0)) {
      toast("Укажи XP или пепел", "bad");
      return;
    }
    button.disabled = true;
    try {
      const result = await api(`/api/teacher/students/${studentId}/bonus`, {
        method: "POST",
        body: JSON.stringify({
          xp: Math.max(0, Math.round(xp)),
          coins: Math.max(0, Math.round(coins)),
          comment: comment || null,
        }),
      });
      toast(`Начислено: +${result.xp} XP, +${result.coins} 🪶`, "good");
      haptic("success");
      state.teacher.dashboard = null;
      await openTeacherStudent(studentId);
    } catch (error) {
      toast(error.message, "bad");
      button.disabled = false;
    }
  }

  function openTeacherMessage(studentId) {
    const label = teacherStudentLabel(studentId);
    state.teacher.modal = { type: "message", studentId };
    modalCard.innerHTML = `
      ${teacherModalHead("✉️ Сообщение", label)}
      <div class="teacher-form">
        <label>Текст</label>
        <textarea class="textarea" id="teacher-message-text" placeholder="Например: Ты хорошо поработал сегодня, но повтори дроби"></textarea>
        <button class="btn btn-primary" data-action="teacher-message-submit" data-id="${studentId}">Отправить</button>
      </div>
      <div class="teacher-hint mt12">Сообщение придёт ученику в бот от имени бота.</div>
    `;
    showModal();
  }

  async function submitTeacherMessage(studentId, button) {
    const text = document.getElementById("teacher-message-text")?.value.trim() || "";
    if (!text) {
      toast("Напиши текст сообщения", "bad");
      return;
    }
    button.disabled = true;
    try {
      const result = await api(`/api/teacher/students/${studentId}/message`, {
        method: "POST",
        body: JSON.stringify({ text }),
      });
      toast(result.notified ? "Сообщение отправлено" : "Сохранено, но бот недоступен", result.notified ? "good" : "bad");
      haptic("success");
      await openTeacherStudent(studentId);
    } catch (error) {
      toast(error.message, "bad");
      button.disabled = false;
    }
  }

  function openTeacherBroadcast() {
    state.teacher.modal = { type: "broadcast" };
    modalCard.innerHTML = `
      ${teacherModalHead("📣 Рассылка", "Сообщение ученикам в бот")}
      <div class="teacher-form">
        <label>Кому</label>
        <select class="select" id="teacher-broadcast-audience">
          <option value="all">Всем ученикам</option>
          <option value="today_open">Кто не закрыл задания сегодня</option>
          <option value="debt">У кого долг</option>
          <option value="pending">У кого ответы на проверке</option>
        </select>
        <label>Текст</label>
        <textarea class="textarea" id="teacher-broadcast-text" placeholder="Например: Завтра контрольная, повторите формулы"></textarea>
        <button class="btn btn-primary" data-action="teacher-broadcast-submit">Отправить</button>
      </div>
      <div class="teacher-hint mt12">Рассылка уходит от имени бота. В локальном режиме без бота она не отправится.</div>
    `;
    showModal();
  }

  async function submitTeacherBroadcast(button) {
    const text = document.getElementById("teacher-broadcast-text")?.value.trim() || "";
    const audience = document.getElementById("teacher-broadcast-audience")?.value || "all";
    if (!text) {
      toast("Напиши текст рассылки", "bad");
      return;
    }
    button.disabled = true;
    try {
      const result = await api("/api/teacher/broadcast", {
        method: "POST",
        body: JSON.stringify({ text, audience }),
      });
      if (!result.notified) {
        toast(`Получателей: ${result.total}. Бот недоступен, сообщения не отправлены`, "bad");
      } else {
        toast(`Отправлено: ${result.sent} из ${result.total}${result.errors ? `, ошибок: ${result.errors}` : ""}`, result.errors ? "bad" : "good");
      }
      haptic("success");
      closeModal();
    } catch (error) {
      toast(error.message, "bad");
      button.disabled = false;
    }
  }

  // ── Экспорт CSV ──

  async function checkBackupStatus() {
    try {
      const status = await api("/api/teacher/backup/status");
      if (status.ok) {
        toast(`База цела. Резервных копий: ${status.count}`, "good");
      } else {
        toast(`Проверка базы: ${status.integrity}`, "bad");
      }
    } catch (error) {
      toast(error.message, "bad");
    }
  }

  async function downloadCsv(path, filename) {    try {
      const response = await fetch(path, { headers: headers() });
      if (!response.ok) {
        let detail = "Не удалось скачать файл";
        try {
          detail = (await response.json()).detail || detail;
        } catch (_) {}
        throw new Error(detail);
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast("Файл скачан", "good");
    } catch (error) {
      toast(error.message, "bad");
    }
  }

  // ── Редактирование и удаление заданий ──

  function openTeacherTaskEdit(topicId, taskId) {
    const data = state.teacher.modal?.data;
    const task = (data?.items || []).find((item) => item.id === taskId);
    if (!task) {
      toast("Задание не найдено", "bad");
      return;
    }
    state.teacher.modal = {
      type: "task-edit",
      topicId,
      taskId,
      page: data.page || 0,
      task,
    };
    const difficulties = ["easy", "medium", "hard"].map((code) => `
      <option value="${code}" ${code === task.difficulty ? "selected" : ""}>${esc(difficultyLabel(code))}</option>
    `).join("");
    modalCard.innerHTML = `
      ${teacherModalHead("✏️ Задание #" + taskId, "Редактирование")}
      <div class="teacher-form">
        <label>Текст</label>
        <textarea class="textarea" id="teacher-edit-text">${esc(task.text)}</textarea>
        <label>Ответ (необязательно)</label>
        <input class="input" id="teacher-edit-answer" value="${esc(task.answer || "")}" autocomplete="off">
        <label>Сложность</label>
        <select class="select" id="teacher-edit-difficulty">${difficulties}</select>
        <button class="btn btn-primary" data-action="teacher-edit-task-submit" data-id="${topicId}" data-task="${taskId}">Сохранить</button>
      </div>
      <div class="teacher-hint mt12">Изменения увидят только те, кому задание выдадут после правки. Уже выданные ответы не меняются.</div>
    `;
    showModal();
    renderMath(modalCard);
  }

  async function submitTeacherTaskEdit(topicId, taskId, button) {
    const text = document.getElementById("teacher-edit-text")?.value.trim() || "";
    const answer = document.getElementById("teacher-edit-answer")?.value.trim() || "";
    const difficulty = document.getElementById("teacher-edit-difficulty")?.value || "medium";
    if (!text) {
      toast("Текст задания пустой", "bad");
      return;
    }
    button.disabled = true;
    try {
      await api(`/api/teacher/topics/${topicId}/tasks/${taskId}`, {
        method: "PATCH",
        body: JSON.stringify({ text, answer: answer || null, difficulty }),
      });
      const page = state.teacher.modal?.page || 0;
      toast("Задание обновлено", "good");
      haptic("success");
      state.teacher.dashboard = null;
      await openTeacherTopic(topicId, page);
    } catch (error) {
      toast(error.message, "bad");
      button.disabled = false;
    }
  }

  async function deleteTeacherTask(topicId, taskId, button) {
    const ok = await confirmAction(`Удалить задание #${taskId}? Это действие нельзя отменить.`);
    if (!ok) return;
    button.disabled = true;
    try {
      const page = state.teacher.modal?.data?.page || 0;
      await api(`/api/teacher/topics/${topicId}/tasks/${taskId}`, { method: "DELETE" });
      toast("Задание удалено", "good");
      haptic("success");
      state.teacher.dashboard = null;
      await openTeacherTopic(topicId, page);
    } catch (error) {
      toast(error.message, "bad");
      button.disabled = false;
    }
  }

  async function deleteTeacherTopic(topicId, button) {
    const ok = await confirmAction("Удалить тему? Это можно сделать только для пустой темы, которая не использовалась учениками.");
    if (!ok) return;
    button.disabled = true;
    try {
      await api(`/api/teacher/topics/${topicId}`, { method: "DELETE" });
      toast("Тема удалена", "good");
      haptic("success");
      state.teacher.dashboard = null;
      closeModal();
      state.teacher.topicPage = 0;
      await loadTeacherSection("topics");
    } catch (error) {
      toast(error.message, "bad");
      button.disabled = false;
    }
  }

  // ── Фильтры и страницы ──

  function changeStudentFilter(filter) {
    state.teacher.studentFilter = filter;
    loadTeacherSection("students");
  }

  function teacherStudentSearch() {
    state.teacher.studentQuery = document.getElementById("teacher-student-query")?.value.trim() || "";
    loadTeacherSection("students");
  }

  function changeStudentSort(sort) {
    state.teacher.studentSort = sort;
    loadTeacherSection("students");
  }

  function changeReviewPage(page) {
    state.teacher.reviewPage = Math.max(0, page);
    loadTeacherSection("reviews");
  }

  // ── Автообновление табло ──

  let teacherTimer = null;

  function startTeacherAutoRefresh() {
    if (teacherTimer) return;
    teacherTimer = setInterval(() => {
      if (state.tab !== "teacher") return;
      if (state.teacher.section !== "overview") return;
      if (!modal.classList.contains("hidden")) return;
      if (state.teacher.loading) return;
      loadTeacherSection("overview", { silent: true });
    }, 30_000);
  }

  // ─────────────────────────── Действия ───────────────────────────

  async function switchTab(tab) {
    state.tab = tab;
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
    haptic("light");

    // Карта и магазин могли устареть после ответов и покупок.
    try {
      if (tab === "map") {
        state.map = await api("/api/map");
        if (state.tab === "map") render();
      } else if (tab === "shop") {
        state.shop = await api("/api/shop");
        if (state.tab === "shop") render();
      } else if (tab === "teacher") {
        await loadTeacherSection(state.teacher.section);
      }
    } catch (_) {}
  }

  async function requestTasks(button) {
    button.disabled = true;
    try {
      const data = await api("/api/tasks/request", { method: "POST" });
      state.tasks = data.tasks || [];
      const me = await api("/api/me");
      state.me = me;
      toast("Задания получены", "good");
      haptic("success");
      render();
    } catch (error) {
      toast(error.message, "bad");
      button.disabled = false;
    }
  }

  async function submitAnswer(assignmentId, button) {
    const input = view.querySelector(`[data-input="${assignmentId}"]`);
    const answer = (input?.value || "").trim();
    if (!answer) {
      toast("Напиши ответ", "bad");
      input?.focus();
      return;
    }
    const task = state.tasks.find((item) => item.id === assignmentId);
    const penalty = task?.penalty_preview || 0;
    const warning = penalty
      ? `Попытка одна. Ошибка −${penalty} XP.`
      : "Попытка одна, изменить ответ будет нельзя.";
    const ok = await confirmAction(`${warning}\n\nОтправить ответ «${answer}»?`);
    if (!ok) {
      button.disabled = false;
      return;
    }
    button.disabled = true;
    try {
      const started = state.taskStart[assignmentId];
      const seconds = started
        ? Math.max(1, Math.round((Date.now() - started) / 1000))
        : null;
      const result = await api(`/api/tasks/${assignmentId}/answer`, {
        method: "POST",
        body: JSON.stringify(seconds ? { answer, seconds } : { answer }),
      });
      delete state.taskStart[assignmentId];
      if (result.status === "correct") {
        haptic("success");
        const reward = result.reward || {};
        let message = `+${reward.xp || 0} XP, +${reward.coins || 0} 🪶`;
        if (reward.quest_reward) message += " · квест выполнен!";
        if (reward.slot_spin) message += " · 🎰 +1 прокрут автомата!";
        toast(message, "good");
      } else if (result.status === "wrong") {
        haptic("error");
        const penalty = result.penalty_xp ? ` −${result.penalty_xp} XP.` : "";
        toast(`Неверно.${penalty} Правильный ответ: ${result.correct_answer || "—"}`, "bad");
      } else {
        toast(result.message || "Ответ отправлен на проверку");
      }
      await refreshCore();
      render();
    } catch (error) {
      if (error.status === 409) {
        toast("Задание уже закрыто", "bad");
        await refreshCore();
        render();
        return;
      }
      toast(error.message, "bad");
      button.disabled = false;
    }
  }

  async function useHint(assignmentId, button) {
    button.disabled = true;
    try {
      const result = await api(`/api/tasks/${assignmentId}/hint`, { method: "POST" });
      const task = state.tasks.find((item) => item.id === assignmentId);
      if (task) {
        task.hint = result.hint;
        task.used_hint = true;
      }
      if (state.me?.user) state.me.user.coins = result.coins;
      toast(result.paid_with === "item" ? "Подсказка из предмета" : `Списано ${result.price} 🪶`);
      render();
    } catch (error) {
      toast(error.message, "bad");
      button.disabled = false;
    }
  }

  async function buyItem(code, button) {
    button.disabled = true;
    try {
      const result = await api("/api/shop/buy", {
        method: "POST",
        body: JSON.stringify({ code }),
      });
      if (state.shop) {
        state.shop.items = result.items || state.shop.items;
        state.shop.coins = result.coins;
        state.shop.premium_active = result.premium_active;
        state.shop.premium_until = result.premium_until;
        state.shop.premium_days_left = result.premium_days_left;
      }
      if (state.me?.user) {
        state.me.user.coins = result.coins;
        state.me.user.premium_active = result.premium_active;
        state.me.user.premium_until = result.premium_until;
        state.me.user.premium_days_left = result.premium_days_left;
      }
      if (code === "premium_week") {
        toast(`Премиум: +50% XP · ещё ${result.premium_days_left} дн.`, "good");
      } else {
        toast(`Куплено: ${result.item}`, "good");
      }
      haptic("success");
      render();
    } catch (error) {
      toast(error.message, "bad");
      button.disabled = false;
    }
  }

  async function spinWheel(button) {
    const wheel = state.wheel;
    if (!wheel || state.wheelSpinning) return;

    const paid = !wheel.can_spin_free;
    const cost = wheel.paid_cost || SPIN_PAID_COST;
    const myCoins = state.me?.user?.coins ?? 0;
    if (paid && myCoins < cost) {
      toast(`Не хватает пепла: нужно ${cost} 🪶, у тебя ${myCoins} 🪶`, "bad");
      return;
    }

    const originalLabel = button.textContent;
    state.wheelSpinning = true;
    button.dataset.spinning = "1";
    button.disabled = true;
    button.textContent = "Крутим…";

    try {
      const result = await api("/api/spin", {
        method: "POST",
        body: JSON.stringify({ paid }),
      });

      if (!result.ok) {
        throw new Error(result.error || "Не удалось крутнуть");
      }

      const sectors = Array.isArray(wheel.sectors) ? wheel.sectors : [];
      const step = 360 / Math.max(1, sectors.length);
      const sector = result.sector || {};
      let sectorIndex = sectors.findIndex((s) => s.id === sector.id);
      if (sectorIndex < 0 && typeof sector.id === "number") sectorIndex = sector.id;
      if (sectorIndex < 0) sectorIndex = 0;

      const sectorCenter = sectorIndex * step + step / 2;
      const desiredAngle = (360 - sectorCenter) % 360;
      const startAngle = Number(state.wheelAngle) || 0;
      const delta = ((desiredAngle - (startAngle % 360)) + 360) % 360;
      const spinAngle = startAngle + 360 * 5 + delta;
      const finalAngle = spinAngle % 360;

      const wheelEl = document.getElementById("wheel");
      if (wheelEl) {
        wheelEl.style.transition = "transform 3.6s cubic-bezier(0.12, 0.72, 0.18, 1)";
        // Форсируем перерисовку перед сменой transform, чтобы анимация
        // гарантированно стартовала с текущего угла.
        void wheelEl.offsetWidth;
        wheelEl.style.transform = `rotate(${spinAngle}deg)`;
      }

      window.setTimeout(async () => {
        state.wheelAngle = finalAngle;
        const currentWheel = document.getElementById("wheel");
        if (currentWheel) {
          currentWheel.style.transition = "none";
          currentWheel.style.transform = `rotate(${finalAngle}deg)`;
        }
        showWheelReward(result);
        haptic("success");
        state.wheelSpinning = false;
        button.dataset.spinning = "";
        button.disabled = false;
        button.textContent = originalLabel;
        await loadAll();
      }, 3600);
    } catch (error) {
      state.wheelSpinning = false;
      toast(error.message, "bad");
      button.dataset.spinning = "";
      button.disabled = false;
      button.textContent = originalLabel;
    }
  }

  function showWheelReward(result) {
    const sector = result.sector;
    let msg = "";
    if (sector.type === "coins") msg = `+${sector.value} 🪶 пепла!`;
    else if (sector.type === "xp") msg = `+${sector.value} XP!`;
    else if (sector.type === "item") msg = `Предмет: ${sector.label}`;
    else if (sector.type === "jackpot") msg = `👑 ДЖЕКПОТ! +${sector.value} 🪶 и +${sector.value} XP!`;

    toast(`${sector.label} — ${msg}`, "good");
  }

  async function spinSlot(button) {
    const slot = state.slot;
    if (!slot || state.slotSpinning) return;

    const spins = Number(slot.spins || 0);
    if (spins <= 0) {
      toast("Нет жетонов прокрута. Ответь правильно на задание — получишь жетон!", "bad");
      return;
    }

    const originalLabel = button.textContent;
    state.slotSpinning = true;
    button.dataset.spinning = "1";
    button.disabled = true;
    button.textContent = "Крутим…";

    const symbols = ["🍒", "🍋", "🔔", "🎁", "💎", "⭐", "🧊", "👑"];
    const reels = [0, 1, 2].map((i) => document.getElementById(`slot-reel-${i}`));
    const timers = reels.map((reel, idx) => {
      if (!reel) return null;
      let cursor = idx;
      return window.setInterval(() => {
        cursor = (cursor + 1) % symbols.length;
        reel.textContent = symbols[cursor];
      }, 70 + idx * 20);
    });

    try {
      const result = await api("/api/slot/spin", { method: "POST" });
      if (!result.ok) {
        throw new Error(result.error || "Не удалось крутить автомат");
      }
      await new Promise((resolve) => window.setTimeout(resolve, 1800));
      timers.forEach((timer) => timer && window.clearInterval(timer));

      const reward = result.reward || {};
      const symbol = reward.symbol || "✨";
      reels.forEach((reel) => {
        if (!reel) return;
        reel.textContent = symbol;
        reel.classList.add("win");
      });
      state.slotLastSymbol = symbol;
      showSlotReward(result);
      haptic("success");

      state.slotSpinning = false;
      button.dataset.spinning = "";
      button.disabled = false;
      button.textContent = originalLabel;
      await loadAll();
    } catch (error) {
      timers.forEach((timer) => timer && window.clearInterval(timer));
      state.slotSpinning = false;
      toast(error.message, "bad");
      button.dataset.spinning = "";
      button.disabled = false;
      button.textContent = originalLabel;
    }
  }

  function showSlotReward(result) {
    const reward = result.reward || {};
    const symbol = reward.symbol || "✨";
    let msg = "";
    if (reward.type === "coins") msg = `+${reward.value} 🪶 пепла!`;
    else if (reward.type === "xp") msg = `+${reward.value} XP!`;
    else if (reward.type === "item") msg = "предмет в инвентарь!";
    else if (reward.type === "premium") msg = "премиум активен 24 часа!";
    toast(`${symbol} ${reward.label || "Приз"} — ${msg}`, "good");
  }

  async function activateTitle(code) {
    try {
      const result = await api("/api/titles/activate", {
        method: "POST",
        body: JSON.stringify({ code }),
      });
      if (result.ok) {
        state.me.active_title_code = result.active_code;
        toast(`Титул надет: ${code}`, "good");
        render();
      }
    } catch (error) {
      toast(error.message, "bad");
    }
  }

  async function acceptDuel(duelId) {
    try {
      const result = await api(`/api/duels/${duelId}/accept`, {
        method: "POST",
      });
      if (result.ok) {
        toast("Вызов принят! Ждём задачи для дуэли.", "good");
        loadAll();
      }
    } catch (error) {
      toast(error.message, "bad");
    }
  }

  async function challengeStudent(studentId, stake = 10) {
    try {
      const result = await api("/api/duels/create", {
        method: "POST",
        body: JSON.stringify({ opponent_id: studentId, stake }),
      });
      if (result.ok) {
        toast(`Вызов отправлен! Ставка ${stake} 🪶`, "good");
        loadAll();
      }
    } catch (error) {
      toast(error.message, "bad");
    }
  }

  async function challengeDuelFromInput() {
    const opponentInput = document.getElementById("duel-opponent-id");
    const stakeInput = document.getElementById("duel-stake");
    if (!opponentInput || !stakeInput) return;
    const opponentId = parseInt(opponentInput.value, 10);
    const stake = parseInt(stakeInput.value, 10) || 10;
    if (!opponentId) {
      toast("Введите ID соперника", "bad");
      return;
    }
    await challengeStudent(opponentId, stake);
  }

  async function buySeasonPremium() {
    try {
      const result = await api("/api/season/premium", {
        method: "POST",
      });
      if (result.ok) {
        toast(`Премиум-пропуск сезона куплен! ${result.premium_price} 🪶`, "good");
        loadAll();
      }
    } catch (error) {
      toast(error.message, "bad");
    }
  }

  async function claimSeasonTier(tierId) {
    try {
      const result = await api("/api/season/claim", {
        method: "POST",
        body: JSON.stringify({ tier_id: parseInt(tierId, 10) }),
      });
      if (result.ok) {
        let msg = `Тир ${result.tier_level}: +${result.reward_xp} XP, +${result.reward_coins} 🪶`;
        if (result.item_gained) msg += `, предмет: ${result.item_gained}`;
        if (result.title_gained) msg += `, титул: ${result.title_gained}`;
        toast(msg, "good");
        loadAll();
      }
    } catch (error) {
      toast(error.message, "bad");
    }
  }

  // ─────────────────────────── Книга пепла ───────────────────────────

  async function openMistakes() {
    try {
      state.mistakes = await api("/api/mistakes");
      renderMistakesModal();
    } catch (error) {
      toast(error.message, "bad");
    }
  }

  function mistakeRowHtml(item) {
    return `
      <article class="card task-card mistake-item">
        <div class="task-head">
          <span class="badge ${esc(item.difficulty)}">${esc(difficultyLabel(item.difficulty))}</span>
          <span class="badge">${esc(item.topic || "—")}</span>
          ${item.reviewed
            ? '<span class="badge correct">✅ разобрано</span>'
            : '<span class="badge wrong">📕 не разобрано</span>'}
        </div>
        <div class="task-text">${esc(item.text)}</div>
        <div class="mistake-answer">
          Твой ответ: <code>${esc(item.student_answer || "—")}</code><br>
          Верный: <code>${esc(item.correct_answer || "—")}</code>
        </div>
        <div class="answer-row mt8">
          <input class="input" data-mistake-input="${item.id}" placeholder="Повтори верный ответ" autocomplete="off">
          <button class="btn btn-soft" data-action="practice-mistake" data-id="${item.id}">Тренировать</button>
        </div>
        ${item.reviewed ? "" : `<button class="btn btn-ghost btn-sm mt8" data-action="mark-mistake" data-id="${item.id}">Разобрал(а) без тренировки</button>`}
      </article>
    `;
  }

  function renderMistakesModal() {
    const data = state.mistakes;
    if (!data) return;
    const items = data.items || [];
    modalCard.innerHTML = `
      <div class="modal-head">
        <div>
          <div class="modal-title">📕 Книга пепла</div>
          <div class="modal-sub">Ошибок: ${data.total} · не разобрано: ${data.unreviewed}</div>
        </div>
        <button class="icon-btn" data-action="close-modal">✕</button>
      </div>
      <div class="teacher-hint">Тренировка не даёт XP и пепла и не меняет статус задания. Она нужна, чтобы разобраться без штрафа.</div>
      ${items.length ? items.map(mistakeRowHtml).join("") : `
        <div class="empty">
          <div class="emoji">🕊</div>
          <h3>Ошибок пока нет</h3>
          <p>Так держать. Если ошибка появится — она будет здесь.</p>
        </div>
      `}
    `;
    showModal();
    renderMath(modalCard);
  }

  async function practiceMistake(id, button) {
    const input = modalCard.querySelector(`[data-mistake-input="${id}"]`);
    const answer = (input?.value || "").trim();
    if (!answer) {
      toast("Напиши ответ", "bad");
      input?.focus();
      return;
    }
    button.disabled = true;
    try {
      const result = await api(`/api/mistakes/${id}/practice`, {
        method: "POST",
        body: JSON.stringify({ answer }),
      });
      haptic(result.correct ? "success" : "error");
      toast(result.message, result.correct ? "good" : "bad");
      state.mistakes = await api("/api/mistakes");
      renderMistakesModal();
    } catch (error) {
      toast(error.message, "bad");
      button.disabled = false;
    }
  }

  async function markMistakeReviewed(id, button) {
    button.disabled = true;
    try {
      await api(`/api/mistakes/${id}/reviewed`, { method: "POST" });
      state.mistakes = await api("/api/mistakes");
      renderMistakesModal();
      toast("Отмечено как разобранное", "good");
    } catch (error) {
      toast(error.message, "bad");
      button.disabled = false;
    }
  }

  // ─────────────────────────── Напоминания ───────────────────────────

  function hourOptions(selected) {
    return Array.from({ length: 24 }, (_, hour) => {
      const value = String(hour).padStart(2, "0") + ":00";
      return `<option value="${hour}" ${Number(selected) === hour ? "selected" : ""}>${value}</option>`;
    }).join("");
  }

  function openNotificationSettings() {
    const user = state.me?.user || {};
    const from = user.quiet_from ?? 0;
    const to = user.quiet_to ?? 0;
    modalCard.innerHTML = `
      <div class="modal-head">
        <div>
          <div class="modal-title">🔔 Напоминания</div>
          <div class="modal-sub">Когда бот может писать</div>
        </div>
        <button class="icon-btn" data-action="close-modal">✕</button>
      </div>
      <label class="checkline">
        <input type="checkbox" id="notify-enabled" ${user.notify_enabled === false ? "" : "checked"}>
        <span>Присылать напоминания о заданиях</span>
      </label>
      <div class="grid-2 mt12">
        <div>
          <div class="small muted">Тихие часы с</div>
          <select class="select" id="quiet-from">${hourOptions(from)}</select>
        </div>
        <div>
          <div class="small muted">до</div>
          <select class="select" id="quiet-to">${hourOptions(to)}</select>
        </div>
      </div>
      <div class="teacher-hint mt8">Если начало и конец совпадают, тихие часы выключены. Окно может переходить через полночь, например 22:00 → 08:00.</div>
      <button class="btn btn-primary btn-block mt12" data-action="save-notifications">Сохранить</button>
    `;
    showModal();
  }

  async function saveNotificationSettings(button) {
    button.disabled = true;
    try {
      const result = await api("/api/settings/notifications", {
        method: "POST",
        body: JSON.stringify({
          notify_enabled: document.getElementById("notify-enabled")?.checked ?? true,
          quiet_from: Number(document.getElementById("quiet-from")?.value || 0),
          quiet_to: Number(document.getElementById("quiet-to")?.value || 0),
        }),
      });
      if (state.me?.user) {
        state.me.user.notify_enabled = result.notify_enabled;
        state.me.user.quiet_from = result.quiet_from;
        state.me.user.quiet_to = result.quiet_to;
      }
      toast("Настройки напоминаний сохранены", "good");
      closeModal();
    } catch (error) {
      toast(error.message, "bad");
      button.disabled = false;
    }
  }

  // ─────────────────────────── Онбординг ───────────────────────────

  const ONBOARDING_KEY = "reborn_onboarding_v1";
  const ONBOARDING_STEPS = [
    {
      emoji: "🎯",
      title: "Одна попытка",
      text: "У каждого задания только один ответ. Проверь себя перед отправкой: изменить ответ нельзя.",
    },
    {
      emoji: "🕯",
      title: "Цена ошибки",
      text: "Ошибка забирает часть XP за задание. Но это не конец: ошибку можно разобрать в «Книге пепла» без штрафа.",
    },
    {
      emoji: "🔥",
      title: "Премиум и пепел",
      text: "Пепел — валюта магазина. Премиум даёт +50% XP. Боссы дают награду только за первую победу по теме, дальше — мастерство.",
    },
  ];

  function maybeShowOnboarding() {
    if (!state.me || state.me.is_teacher) return;
    try {
      if (localStorage.getItem(ONBOARDING_KEY)) return;
    } catch (_) {
      return;
    }
    state.onboardingStep = 0;
    renderOnboarding();
  }

  function renderOnboarding() {
    const step = ONBOARDING_STEPS[state.onboardingStep] || ONBOARDING_STEPS[0];
    const last = state.onboardingStep >= ONBOARDING_STEPS.length - 1;
    modalCard.innerHTML = `
      <div class="onboarding">
        <div class="onboarding-emoji">${step.emoji}</div>
        <h2>${esc(step.title)}</h2>
        <p>${esc(step.text)}</p>
        <div class="onboarding-dots">
          ${ONBOARDING_STEPS.map((_, index) => `<i class="${index === state.onboardingStep ? "active" : ""}"></i>`).join("")}
        </div>
        <div class="btn-row">
          ${state.onboardingStep > 0
            ? '<button class="btn btn-ghost" data-action="onboarding-prev">Назад</button>'
            : '<button class="btn btn-ghost" data-action="onboarding-done">Пропустить</button>'}
          <button class="btn btn-primary" data-action="${last ? "onboarding-done" : "onboarding-next"}">${last ? "Начать" : "Дальше"}</button>
        </div>
      </div>
    `;
    showModal();
  }

  function onboardingStep(delta) {
    state.onboardingStep = Math.max(
      0,
      Math.min(ONBOARDING_STEPS.length - 1, state.onboardingStep + delta),
    );
    renderOnboarding();
  }

  function finishOnboarding() {
    try {
      localStorage.setItem(ONBOARDING_KEY, "1");
    } catch (_) {}
    closeModal();
  }

  // ─────────────────────────── Босс ───────────────────────────

  async function openBoss() {
    try {
      state.boss = await api("/api/boss");
      renderBossModal();
    } catch (error) {
      toast(error.message, "bad");
    }
  }

  function showModal() {
    modal.classList.remove("hidden");
  }

  function closeModal() {
    modal.classList.add("hidden");
    state.boss = null;
    state.teacher.modal = null;
  }

  function renderBossModal() {
    const boss = state.boss;
    if (!boss) return;

    if (!boss.active) {
      modalCard.innerHTML = `
        <div class="modal-head">
          <div>
            <div class="modal-title">🏰 Босс темы</div>
            <div class="modal-sub">${esc(boss.topic || "—")}</div>
          </div>
          <button class="icon-btn" data-action="close-modal">✕</button>
        </div>
        <p class="muted">5 удачных ответов ломают босса. 3 ошибки — и бой проигран. Подсказок в бою нет.</p>
        ${boss.can_start
          ? '<button class="btn btn-primary btn-block mt12" data-action="start-boss">⚔️ Начать бой</button>'
          : '<div class="empty mt12"><div class="emoji">🗺</div><h3>Тема не назначена</h3><p>Попроси учителя выбрать тему.</p></div>'}
      `;
      showModal();
      return;
    }

    const fight = boss.fight;
    const task = boss.task;
    if (!task) {
      modalCard.innerHTML = `
        <div class="modal-head">
          <div><div class="modal-title">🏰 Босс темы</div><div class="modal-sub">${esc(boss.topic || "—")}</div></div>
          <button class="icon-btn" data-action="close-modal">✕</button>
        </div>
        <p class="muted">Задачи босса закончились. Попробуй начать бой заново.</p>
        <button class="btn btn-primary btn-block mt12" data-action="start-boss">⚔️ Начать заново</button>
      `;
      showModal();
      return;
    }

    modalCard.innerHTML = `
      <div class="modal-head">
        <div>
          <div class="modal-title">🏰 Босс темы</div>
          <div class="modal-sub">${esc(boss.topic || "—")}</div>
        </div>
        <button class="icon-btn" data-action="close-modal">✕</button>
      </div>
      <div class="boss-stats">
        <div class="boss-stat"><b class="hearts">${"❤️".repeat(Math.max(0, fight.hearts))}${"🖤".repeat(Math.max(0, 3 - fight.hearts))}</b><span>сердца</span></div>
        <div class="boss-stat"><b>${fight.hp} / ${fight.total}</b><span>HP босса</span></div>
        <div class="boss-stat"><b>${fight.current_index + 1} / ${fight.total}</b><span>задание</span></div>
      </div>
      <div class="card task-card">
        <div class="task-head">
          <span class="badge ${esc(task.difficulty)}">${esc(difficultyLabel(task.difficulty))}</span>
          <span class="badge">${esc(task.skill_title)}</span>
        </div>
        <div class="task-text">${esc(task.text)}</div>
        <div class="answer-row">
          <input class="input" id="boss-answer" placeholder="Твой ответ" autocomplete="off">
          <button class="btn btn-primary" data-action="boss-answer" data-id="${fight.id}">Ответить</button>
        </div>
      </div>
    `;
    showModal();
    renderMath(modalCard);
  }

  async function startBoss(button) {
    button.disabled = true;
    try {
      state.boss = await api("/api/boss/start", { method: "POST" });
      haptic("success");
      renderBossModal();
    } catch (error) {
      toast(error.message, "bad");
      button.disabled = false;
    }
  }

  async function answerBoss(fightId, button) {
    const input = document.getElementById("boss-answer");
    const answer = (input?.value || "").trim();
    if (!answer) {
      toast("Напиши ответ", "bad");
      input?.focus();
      return;
    }
    button.disabled = true;
    try {
      const result = await api(`/api/boss/${fightId}/answer`, {
        method: "POST",
        body: JSON.stringify({ answer }),
      });
      haptic(result.is_correct ? "success" : "error");

      if (result.status === "active") {
        state.boss = {
          active: true,
          fight: result.fight,
          task: result.next_task,
          topic: state.boss?.topic || "",
        };
        renderBossModal();
        toast(result.is_correct ? "✅ Точное попадание!" : "❌ Мимо! Босс забирает сердце.", result.is_correct ? "good" : "bad");
        return;
      }

      if (result.status === "won") {
        state.boss = { active: false, topic: state.boss?.topic || "" };
        modalCard.innerHTML = `
          <div class="modal-head">
            <div><div class="modal-title">🏆 Босс повержен!</div><div class="modal-sub">${esc(state.boss.topic || "")}</div></div>
            <button class="icon-btn" data-action="close-modal">✕</button>
          </div>
          <div class="card center">
            <div style="font-size:44px">🏆</div>
            <h3>Победа</h3>
            <p class="muted">${result.reward?.practice
              ? "Тренировочная победа: +0 XP, +0 🪶"
              : `+${result.reward?.xp || 0} XP, +${result.reward?.coins || 0} 🪶`}</p>
            ${result.reward?.practice ? '<p class="small muted">Повторная победа даёт только мастерство темы. XP и пепел не начисляются — так босса нельзя фармить.</p>' : ""}
            <button class="btn btn-primary btn-block mt12" data-action="close-modal">Забрать награду</button>
          </div>
        `;
        showModal();
        await refreshCore();
        render();
        return;
      }

      if (result.status === "lost") {
        modalCard.innerHTML = `
          <div class="modal-head">
            <div><div class="modal-title">💀 Босс выстоял</div><div class="modal-sub">${esc(state.boss?.topic || "")}</div></div>
            <button class="icon-btn" data-action="close-modal">✕</button>
          </div>
          <div class="card center">
            <div style="font-size:44px">💀</div>
            <h3>В этот раз не вышло</h3>
            <p class="muted">${esc(result.reason || "Сердца закончились.")}</p>
            <p class="small muted">Потренируйся и возвращайся.</p>
            <button class="btn btn-primary btn-block mt12" data-action="close-modal">Закрыть</button>
          </div>
        `;
        showModal();
        await refreshCore();
        render();
      }
    } catch (error) {
      toast(error.message, "bad");
      button.disabled = false;
    }
  }

  // ─────────────────────────── События ───────────────────────────

  async function onViewClick(event) {
    const target = event.target.closest("[data-action]");
    if (!target) return;
    const action = target.dataset.action;

    if (action === "go-city") return openCity();
    if (action === "go-tasks") return switchTab("tasks");
    if (action === "go-map") return switchTab("map");
    if (action === "go-shop") return switchTab("shop");
    if (action === "go-hero") return switchTab("hero");
    if (action === "retry") return loadAll();
    if (action === "close-app") { try { tg?.close(); } catch (_) {} return; }
    if (action === "request-tasks") return requestTasks(target);
    if (action === "answer") return submitAnswer(Number(target.dataset.id), target);
    if (action === "hint") return useHint(Number(target.dataset.id), target);
    if (action === "buy") return buyItem(target.dataset.code, target);
    if (action === "open-boss") return openBoss();
    if (action === "open-mistakes") return openMistakes();
    if (action === "open-notifications") return openNotificationSettings();
    if (action === "spin-wheel") return spinWheel(target);
    if (action === "spin-slot") return spinSlot(target);
    if (action === "activate-title") return activateTitle(target.dataset.code);
    if (action === "accept-duel") return acceptDuel(Number(target.dataset.id));
    if (action === "challenge-duel") return challengeDuelFromInput();
    if (action === "buy-season-premium") return buySeasonPremium();
    if (action === "claim-season-tier") return claimSeasonTier(target.dataset.tierId);

    // ── Учительская панель ──
    if(action==="paths40")return paths40();
    if (action === "teacher-section") return loadTeacherSection(target.dataset.section);
    if (action === "teacher-refresh") return loadTeacherSection(state.teacher.section);
    if (action === "teacher-assign-all") return assignAll(target);
    if (action === "teacher-import") return openTeacherImport();
    if (action === "teacher-seed") return seedTeacher(target);
    if (action === "teacher-broadcast") return openTeacherBroadcast();
    if (action === "teacher-student") return openTeacherStudent(Number(target.dataset.id));
    if (action === "teacher-topic") return openTeacherTopic(Number(target.dataset.id));
    if (action === "teacher-topic-search") return teacherTopicSearch();
    if (action === "teacher-new-topic") return openTeacherNewTopic();
    if (action === "teacher-topic-page") return changeTopicPage(Number(target.dataset.page));
    if (action === "teacher-review-kind") return changeReviewKind(target.dataset.kind);
    if (action === "teacher-review") return openTeacherReview(Number(target.dataset.id));
    if (action === "teacher-review-page") return changeReviewPage(Number(target.dataset.page));
    if (action === "teacher-student-search") return teacherStudentSearch();
    if (action === "teacher-student-filter") return changeStudentFilter(target.dataset.filter);
    if (action === "teacher-export-students") return downloadCsv("/api/teacher/export/students.csv", "students.csv");
    if (action === "teacher-export-reviews") return downloadCsv("/api/teacher/export/reviews.csv", "reviews.csv");
    if (action === "teacher-backup") return downloadCsv("/api/teacher/backup", "reborn-backup.db");
    if (action === "teacher-integrity") return checkBackupStatus();
    if (action === "teacher-bulk-lesson") return openBulkLesson();
    if (action === "teacher-bulk-premium") return openBulkPremium();
    if (action === "teacher-bulk-forgive") return openBulkForgive();
  }

  async function onModalClick(event) {
    const target = event.target.closest("[data-action]");
    if (!target) return;
    const action = target.dataset.action;

    if (action === "close-modal") return closeModal();
    if (action === "start-boss") return startBoss(target);
    if (action === "boss-answer") return answerBoss(Number(target.dataset.id), target);
    if (action === "practice-mistake") return practiceMistake(Number(target.dataset.id), target);
    if (action === "mark-mistake") return markMistakeReviewed(Number(target.dataset.id), target);
    if (action === "save-notifications") return saveNotificationSettings(target);
    if (action === "onboarding-next") return onboardingStep(1);
    if (action === "onboarding-prev") return onboardingStep(-1);
    if (action === "onboarding-done") return finishOnboarding();

    // ── Учительская панель ──
    if (action === "teacher-save-lesson") return saveTeacherLesson(Number(target.dataset.id), target);
    if (action === "teacher-history-days") return openTeacherStudent(Number(target.dataset.id), Number(target.dataset.days));
    if (action === "teacher-assign") return assignTeacherTasks(Number(target.dataset.id), target);
    if (action === "teacher-individual") return openTeacherIndividual(Number(target.dataset.id));
    if (action === "teacher-create-individual") return createTeacherIndividual(Number(target.dataset.id), target);
    if (action === "teacher-bonus-student") return openTeacherBonus(Number(target.dataset.id));
    if (action === "teacher-bonus-submit") return submitTeacherBonus(Number(target.dataset.id), target);
    if (action === "teacher-message") return openTeacherMessage(Number(target.dataset.id));
    if (action === "teacher-message-submit") return submitTeacherMessage(Number(target.dataset.id), target);
    if (action === "teacher-broadcast-submit") return submitTeacherBroadcast(target);
    if (action === "teacher-topic-activate") return activateTeacherTopic(Number(target.dataset.id), target);
    if (action === "teacher-add-task") return addTeacherTask(Number(target.dataset.id), target);
    if (action === "teacher-edit-task") return openTeacherTaskEdit(Number(target.dataset.id), Number(target.dataset.task));
    if (action === "teacher-edit-task-submit") return submitTeacherTaskEdit(Number(target.dataset.id), Number(target.dataset.task), target);
    if (action === "teacher-delete-task") return deleteTeacherTask(Number(target.dataset.id), Number(target.dataset.task), target);
    if (action === "teacher-delete-topic") return deleteTeacherTopic(Number(target.dataset.id), target);
    if (action === "teacher-topic-tasks-page") return openTeacherTopic(Number(target.dataset.id), Number(target.dataset.page));
    if (action === "teacher-create-topic") return createTeacherTopic(target);
    if (action === "teacher-import-submit") return submitTeacherImport(target);
    if (action === "teacher-import-preview") return previewTeacherImport(target);
    if (action === "teacher-bulk-lesson-submit") return submitBulkLesson(target);
    if (action === "teacher-bulk-premium-submit") return submitBulkPremium(target);
    if (action === "teacher-bulk-forgive-submit") return submitBulkForgive(target);
    if (action === "teacher-accept") return acceptTeacherReview(Number(target.dataset.id), target);
    if (action === "teacher-bonus") return bonusTeacherReview(Number(target.dataset.id), target);
  }

  function onViewInput(event) {
    if (event.target.matches(".answer-input")) {
      const id = Number(event.target.dataset.input);
      if (id && !state.taskStart[id]) state.taskStart[id] = Date.now();
    }
    if (event.target.id !== "map-search") return;
    const query = event.target.value.trim().toLowerCase();
    const rows = (state.map?.rows || []).filter((row) => row.title.toLowerCase().includes(query));
    const list = document.getElementById("map-list");
    if (list) list.innerHTML = mapRowsHtml(rows);
  }

  function onViewChange(event) {
    if (event.target.id === "teacher-student-sort") {
      changeStudentSort(event.target.value);
    }
  }

  function onViewKeydown(event) {
    if (event.key !== "Enter") return;
    if (event.target.id === "teacher-topic-query") {
      event.preventDefault();
      teacherTopicSearch();
      return;
    }
    if (event.target.id === "teacher-student-query") {
      event.preventDefault();
      teacherStudentSearch();
      return;
    }
    if (!event.target.matches(".answer-input")) return;
    const assignmentId = Number(event.target.dataset.input);
    const button = view.querySelector(`[data-action="answer"][data-id="${assignmentId}"]`);
    if (button) submitAnswer(assignmentId, button);
  }

  function onModalKeydown(event) {
    if (event.key !== "Enter") return;
    const id = event.target.id;
    const click = (selector) => {
      const button = modalCard.querySelector(selector);
      if (button && !button.disabled) button.click();
    };
    if (id === "teacher-new-topic-title") {
      event.preventDefault();
      click('[data-action="teacher-create-topic"]');
    } else if (id === "teacher-individual-answer") {
      event.preventDefault();
      click('[data-action="teacher-create-individual"]');
    } else if (id === "teacher-task-answer") {
      event.preventDefault();
      click('[data-action="teacher-add-task"]');
    } else if (id === "teacher-edit-answer") {
      event.preventDefault();
      click('[data-action="teacher-edit-task-submit"]');
    } else if (id === "teacher-bonus-comment") {
      event.preventDefault();
      click('[data-action="teacher-bonus-submit"]');
    }
  }

  async function init() {
    if (tg) {
      tg.ready();
      tg.expand();
      applyTheme();
      tg.onEvent?.("themeChanged", applyTheme);
    }
    tabbar.addEventListener("click", (event) => {
      const tab = event.target.closest(".tab");
      if (tab) switchTab(tab.dataset.tab);
    });
    view.addEventListener("click", onViewClick);
    // Страховка: если поверх кнопки спина окажется перекрывающий элемент,
    // всё равно запускаем прокрут по координатам клика в пределах кнопки.
    document.addEventListener("click", (event) => {
      if (cityFrame) return;
      const clickedAction = event.target?.closest?.("[data-action]")?.dataset?.action;
      if (clickedAction === "spin-wheel" || clickedAction === "spin-slot") return;
      for (const action of ["spin-wheel", "spin-slot"]) {
        const btn = view.querySelector(`[data-action="${action}"]`);
        if (!btn || btn.disabled) continue;
        const r = btn.getBoundingClientRect();
        if (r.width && r.height &&
            event.clientX >= r.left && event.clientX <= r.right &&
            event.clientY >= r.top && event.clientY <= r.bottom) {
          if (action === "spin-wheel") spinWheel(btn);
          else spinSlot(btn);
          return;
        }
      }
    }, true);
    view.addEventListener("input", onViewInput);
    view.addEventListener("change", onViewChange);
    view.addEventListener("keydown", onViewKeydown);
    modal.addEventListener("click", onModalClick);
    modal.addEventListener("change", onModalChange);
    modal.addEventListener("keydown", onModalKeydown);
    startTeacherAutoRefresh();
    await loadAll();
    if (!state.error && new URLSearchParams(location.search).get("city") === "1") await openCity();
  }

  init();
})();
