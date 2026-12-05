(() => {
  'use strict';

  const STORAGE_KEY = 'ember_habits_v1';

  const CATEGORIES = [
    { id: 'health', name: 'Health', color: '#f59e0b' },
    { id: 'focus', name: 'Deep Work', color: '#10b981' },
    { id: 'mind', name: 'Mindfulness', color: '#38bdf8' },
    { id: 'learn', name: 'Learning', color: '#f472b6' },
    { id: 'routine', name: 'Routine', color: '#a78bfa' }
  ];

  const ICON_CHOICES = [
    'activity', 'flame', 'book-open', 'brain',
    'code-2', 'droplets', 'dumbbell', 'moon',
    'sun', 'music', 'pen-tool', 'coffee',
    'footprints', 'shield-check', 'target', 'zap'
  ];

  const VIEW_META = {
    overview: { title: 'Overview', icon: 'layout-grid' },
    today: { title: 'Today', icon: 'check-circle-2' },
    habits: { title: 'Habits', icon: 'layers' },
    calendar: { title: 'Calendar', icon: 'calendar-days' }
  };

  // --- Date Helpers ---
  function dateKey(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function addDays(date, delta) {
    const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    copy.setDate(copy.getDate() + delta);
    return copy;
  }

  function formatShortDay(date) {
    return date.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
  }

  function formatMonthDay(date) {
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // --- Seed Data ---
  function buildDemoHabits() {
    const today = new Date();
    const templates = [
      {
        id: 'h-run',
        name: 'Zone 2 Morning Run',
        category: 'health',
        icon: 'footprints',
        target: 5,
        cue: '30 mins before breakfast',
        rate: 0.78
      },
      {
        id: 'h-deep',
        name: 'Deep Work Block',
        category: 'focus',
        icon: 'code-2',
        target: 6,
        cue: '90m phone-free sprint',
        rate: 0.86
      },
      {
        id: 'h-meditate',
        name: 'Breathwork & Stillness',
        category: 'mind',
        icon: 'brain',
        target: 7,
        cue: '10 mins after waking',
        rate: 0.82
      },
      {
        id: 'h-read',
        name: 'Read Technical / Non-Fiction',
        category: 'learn',
        icon: 'book-open',
        target: 6,
        cue: '20 pages before sleep',
        rate: 0.74
      },
      {
        id: 'h-water',
        name: 'Hydrate 2.5L',
        category: 'health',
        icon: 'droplets',
        target: 7,
        cue: '500ml every 3 hours',
        rate: 0.90
      },
      {
        id: 'h-shutdown',
        name: 'Evening Shutdown',
        category: 'routine',
        icon: 'moon',
        target: 7,
        cue: 'Plan tomorrow at 21:30',
        rate: 0.72
      }
    ];

    return templates.map((tpl, idx) => {
      const logs = {};
      for (let i = 45; i >= 0; i--) {
        const d = addDays(today, -i);
        const key = dateKey(d);
        // Deterministic pseudo-random pattern with recent upward momentum
        const seed = Math.sin((i + 1) * (idx + 3) * 12.9898) * 43758.5453;
        const rand = seed - Math.floor(seed);
        const momentum = i < 14 ? 0.1 : 0;
        if (i === 0) {
          // Leave a couple unchecked today so user can interact immediately
          if (idx < 4) logs[key] = true;
        } else if (rand < tpl.rate + momentum) {
          logs[key] = true;
        }
      }
      return {
        id: tpl.id,
        name: tpl.name,
        category: tpl.category,
        icon: tpl.icon,
        target: tpl.target,
        cue: tpl.cue,
        logs
      };
    });
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.habits)) {
          return parsed.habits;
        }
      }
    } catch (_) {
      // Fallback to demo data
    }
    const demo = buildDemoHabits();
    saveHabits(demo);
    return demo;
  }

  function saveHabits(habits) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ habits }));
    } catch (_) {
      // Ignore storage quota errors
    }
  }

  // --- App State ---
  const now = new Date();
  const state = {
    habits: loadState(),
    view: 'overview',
    categoryFilter: null,
    chartMode: 'curves', // 'curves' | 'bars'
    calendarYear: now.getFullYear(),
    calendarMonth: now.getMonth(),
    selectedIcon: ICON_CHOICES[0]
  };

  // --- Metrics ---
  function getCategory(id) {
    return CATEGORIES.find((c) => c.id === id) || CATEGORIES[0];
  }

  function getFilteredHabits() {
    if (!state.categoryFilter) return state.habits;
    return state.habits.filter((h) => h.category === state.categoryFilter);
  }

  function getStreak(habit) {
    const today = new Date();
    let streak = 0;
    let cursor = habit.logs[dateKey(today)] ? today : addDays(today, -1);

    while (habit.logs[dateKey(cursor)]) {
      streak += 1;
      cursor = addDays(cursor, -1);
    }
    return streak;
  }

  function getBestStreak(habit) {
    const keys = Object.keys(habit.logs).filter((k) => habit.logs[k]).sort();
    if (!keys.length) return 0;
    let best = 1;
    let current = 1;
    for (let i = 1; i < keys.length; i++) {
      const prev = new Date(keys[i - 1] + 'T00:00:00');
      const curr = new Date(keys[i] + 'T00:00:00');
      const diff = Math.round((curr - prev) / 86400000);
      if (diff === 1) {
        current += 1;
        if (current > best) best = current;
      } else if (diff > 1) {
        current = 1;
      }
    }
    return best;
  }

  function getRollingRate(habit, days = 30) {
    const today = new Date();
    let done = 0;
    for (let i = 0; i < days; i++) {
      if (habit.logs[dateKey(addDays(today, -i))]) done += 1;
    }
    return Math.round((done / days) * 100);
  }

  function getMonthCompletionStats(habits, year, month) {
    if (!habits.length) return { done: 0, rate: 0, delta: 0 };
    const today = new Date();
    const isCurrentMonth = year === today.getFullYear() && month === today.getMonth();
    const daysElapsed = isCurrentMonth
      ? today.getDate()
      : new Date(year, month + 1, 0).getDate();

    let done = 0;
    for (let d = 1; d <= daysElapsed; d++) {
      const key = dateKey(new Date(year, month, d));
      for (const h of habits) {
        if (h.logs[key]) done += 1;
      }
    }
    const possible = habits.length * Math.max(1, daysElapsed);
    const rate = Math.round((done / possible) * 100);

    // Previous month comparison
    const prevDate = new Date(year, month - 1, 1);
    const prevDays = new Date(prevDate.getFullYear(), prevDate.getMonth() + 1, 0).getDate();
    let prevDone = 0;
    for (let d = 1; d <= prevDays; d++) {
      const key = dateKey(new Date(prevDate.getFullYear(), prevDate.getMonth(), d));
      for (const h of habits) {
        if (h.logs[key]) prevDone += 1;
      }
    }
    const prevRate = Math.round((prevDone / (habits.length * prevDays)) * 100);
    return { done, rate, delta: rate - prevRate };
  }

  function getTodayStats(habits) {
    const key = dateKey(new Date());
    const total = habits.length;
    const done = habits.filter((h) => h.logs[key]).length;
    const pct = total ? Math.round((done / total) * 100) : 0;
    return { done, total, remaining: total - done, pct };
  }

  function getOverallBestStreak(habits) {
    return habits.reduce((max, h) => Math.max(max, getStreak(h)), 0);
  }

  // --- DOM Refs ---
  const appShell = document.getElementById('app-shell');
  const viewContainer = document.getElementById('view-container');
  const categoryNav = document.getElementById('category-nav');
  const clearCategoryBtn = document.getElementById('clear-category-filter');
  const activeCategoryPill = document.getElementById('active-category-pill');
  const activeCategoryDot = document.getElementById('active-category-dot');
  const activeCategoryName = document.getElementById('active-category-name');
  const topbarTitle = document.getElementById('topbar-title');
  const topbarIcon = document.getElementById('topbar-icon');
  const topbarDateText = document.getElementById('topbar-date-text');
  const navTodayBadge = document.getElementById('nav-today-badge');
  const navHabitsCount = document.getElementById('nav-habits-count');

  // Modals
  const habitModal = document.getElementById('habit-modal');
  const habitModalTitle = document.getElementById('habit-modal-title');
  const habitForm = document.getElementById('habit-form');
  const habitIdInput = document.getElementById('habit-id-input');
  const habitNameInput = document.getElementById('habit-name-input');
  const habitCategorySelect = document.getElementById('habit-category-select');
  const habitTargetInput = document.getElementById('habit-target-input');
  const habitNoteInput = document.getElementById('habit-note-input');
  const iconPicker = document.getElementById('icon-picker');
  const saveHabitBtn = document.getElementById('save-habit-btn');

  const searchModal = document.getElementById('search-modal');
  const quickSearchInput = document.getElementById('quick-search-input');
  const searchResults = document.getElementById('search-results');

  // --- Toast ---
  function showToast(message) {
    const container = document.getElementById('toast-container');
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => el.remove(), 2400);
  }

  // --- Sidebar & Topbar Rendering ---
  function renderChrome() {
    const today = new Date();
    topbarDateText.textContent = today.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric'
    });

    const todayStats = getTodayStats(state.habits);
    navTodayBadge.textContent = todayStats.remaining;
    navHabitsCount.textContent = state.habits.length;

    // Nav active state
    document.querySelectorAll('#main-nav .nav-item').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.view === state.view);
    });

    // Topbar breadcrumb
    const meta = VIEW_META[state.view];
    topbarTitle.textContent = meta.title;
    topbarIcon.innerHTML = `<i data-lucide="${meta.icon}"></i>`;

    // Category filter pill
    if (state.categoryFilter) {
      const cat = getCategory(state.categoryFilter);
      activeCategoryPill.hidden = false;
      activeCategoryDot.style.background = cat.color;
      activeCategoryName.textContent = cat.name;
      clearCategoryBtn.hidden = false;
    } else {
      activeCategoryPill.hidden = true;
      clearCategoryBtn.hidden = true;
    }

    // Categories sidebar list
    categoryNav.innerHTML = CATEGORIES.map((cat) => {
      const count = state.habits.filter((h) => h.category === cat.id).length;
      const isActive = state.categoryFilter === cat.id;
      return `
        <button class="nav-item ${isActive ? 'is-active' : ''}" data-category="${cat.id}" type="button">
          <span class="nav-item-left">
            <span class="dot" style="background:${cat.color}"></span>
            <span>${cat.name}</span>
          </span>
          <span class="nav-count">${count}</span>
        </button>
      `;
    }).join('');
  }

  // --- SVG Chart Builders ---
  function smoothPath(points) {
    if (!points.length) return '';
    if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
    let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i === 0 ? i : i - 1];
      const p1 = points[i];
      const p2 = points[i + 1];
      const p3 = points[i + 2 < points.length ? i + 2 : i + 1];
      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = p1.y + (p2.y - p0.y) / 6;
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = p2.y - (p3.y - p1.y) / 6;
      d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }
    return d;
  }

  function renderChartHTML(habits) {
    const today = new Date();

    if (state.chartMode === 'bars') {
      const days = [];
      for (let i = 6; i >= 0; i--) {
        const d = addDays(today, -i);
        const key = dateKey(d);
        const done = habits.filter((h) => h.logs[key]).length;
        const pct = habits.length ? Math.round((done / habits.length) * 100) : 0;
        days.push({ label: formatShortDay(d), fullDate: formatMonthDay(d), done, total: habits.length, pct });
      }

      const w = 720;
      const h = 210;
      const padL = 36;
      const padR = 16;
      const padT = 14;
      const padB = 30;
      const plotW = w - padL - padR;
      const plotH = h - padT - padB;
      const slotW = plotW / days.length;
      const barW = Math.min(44, slotW * 0.46);

      const gridLines = [0, 25, 50, 75, 100].map((val) => {
        const y = padT + plotH - (val / 100) * plotH;
        return `
          <line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="rgba(255,255,255,0.05)" stroke-dasharray="3 4" />
          <text x="${padL - 8}" y="${y + 4}" text-anchor="end" fill="#686873" font-size="10.5">${val}%</text>
        `;
      }).join('');

      const bars = days.map((day, idx) => {
        const cx = padL + slotW * idx + slotW / 2;
        const barH = Math.max(6, (day.pct / 100) * plotH);
        const x = cx - barW / 2;
        const y = padT + plotH - barH;
        const isToday = idx === days.length - 1;
        const fill = isToday ? '#34d399' : 'rgba(255,255,255,0.22)';

        return `
          <g class="chart-bar-group" data-idx="${idx}">
            <rect x="${x}" y="${padT}" width="${barW}" height="${plotH}" rx="8" fill="rgba(255,255,255,0.03)" />
            <rect x="${x}" y="${y}" width="${barW}" height="${barH}" rx="8" fill="${fill}" />
            <text x="${cx}" y="${h - 8}" text-anchor="middle" fill="${isToday ? '#f4f4f5' : '#686873'}" font-size="11">${day.label}</text>
            <rect class="chart-hit" x="${padL + slotW * idx}" y="${padT}" width="${slotW}" height="${plotH}" fill="transparent"
              data-date="${day.fullDate}" data-summary="${day.done}/${day.total} (${day.pct}%)" data-x="${cx}" data-y="${y}" />
          </g>
        `;
      }).join('');

      return `
        <svg class="chart-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
          ${gridLines}
          ${bars}
        </svg>
      `;
    }

    // Curves mode: 12-day multi-category spline chart (matching rightmost reference panel)
    const dayCount = 12;
    const dates = [];
    for (let i = dayCount - 1; i >= 0; i--) {
      dates.push(addDays(today, -i));
    }

    const w = 720;
    const h = 210;
    const padL = 36;
    const padR = 16;
    const padT = 14;
    const padB = 30;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    const gridLines = [0, 25, 50, 75, 100].map((val) => {
      const y = padT + plotH - (val / 100) * plotH;
      return `
        <line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="rgba(255,255,255,0.05)" stroke-dasharray="3 4" />
        <text x="${padL - 8}" y="${y + 4}" text-anchor="end" fill="#686873" font-size="10.5">${val}%</text>
      `;
    }).join('');

    const activeCats = state.categoryFilter
      ? CATEGORIES.filter((c) => c.id === state.categoryFilter)
      : CATEGORIES.filter((c) => habits.some((hb) => hb.category === c.id));

    const seriesPaths = activeCats.map((cat) => {
      const catHabits = habits.filter((hb) => hb.category === cat.id);
      if (!catHabits.length) return '';
      const pts = dates.map((d, idx) => {
        const key = dateKey(d);
        const done = catHabits.filter((hb) => hb.logs[key]).length;
        const pct = (done / catHabits.length) * 100;
        const x = padL + (idx / (dayCount - 1)) * plotW;
        const y = padT + plotH - (pct / 100) * plotH;
        return { x, y, pct: Math.round(pct) };
      });
      const pathD = smoothPath(pts);
      return `<path d="${pathD}" fill="none" stroke="${cat.color}" stroke-width="2" stroke-linecap="round" opacity="0.9" />`;
    }).join('');

    const xLabels = dates.map((d, idx) => {
      if (idx % 2 !== 0 && idx !== dayCount - 1) return '';
      const x = padL + (idx / (dayCount - 1)) * plotW;
      return `<text x="${x}" y="${h - 8}" text-anchor="middle" fill="#686873" font-size="10.5">${formatMonthDay(d)}</text>`;
    }).join('');

    const hitColumns = dates.map((d, idx) => {
      const key = dateKey(d);
      const x = padL + (idx / (dayCount - 1)) * plotW;
      const colW = plotW / (dayCount - 1);
      const done = habits.filter((hb) => hb.logs[key]).length;
      const pct = habits.length ? Math.round((done / habits.length) * 100) : 0;
      const y = padT + plotH - (pct / 100) * plotH;
      return `
        <rect class="chart-hit" x="${x - colW / 2}" y="${padT}" width="${colW}" height="${plotH}" fill="transparent"
          data-date="${formatMonthDay(d)}" data-summary="${done}/${habits.length} (${pct}%)" data-x="${x}" data-y="${y}" />
      `;
    }).join('');

    return `
      <svg class="chart-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
        ${gridLines}
        ${seriesPaths}
        ${xLabels}
        <line id="chart-crosshair" x1="0" y1="${padT}" x2="0" y2="${padT + plotH}" stroke="rgba(255,255,255,0.22)" stroke-width="1" visibility="hidden" />
        ${hitColumns}
      </svg>
    `;
  }

  // --- View Renderers ---
  function renderOverview() {
    const habits = getFilteredHabits();
    const today = new Date();
    const monthName = today.toLocaleDateString('en-US', { month: 'long' });
    const yearNum = today.getFullYear();

    const monthStats = getMonthCompletionStats(habits, yearNum, today.getMonth());
    const todayStats = getTodayStats(habits);
    const topStreak = getOverallBestStreak(habits);

    const deltaPositive = monthStats.delta >= 0;
    const deltaSign = deltaPositive ? '+' : '';

    // 7-day columns for matrix
    const weekDays = [];
    for (let i = 6; i >= 0; i--) {
      const d = addDays(today, -i);
      weekDays.push({
        key: dateKey(d),
        label: formatShortDay(d),
        num: d.getDate(),
        isToday: i === 0
      });
    }

    // Mini 7-day bars for Streak Pass visual
    const passBars = weekDays.map((wd) => {
      const done = habits.filter((h) => h.logs[wd.key]).length;
      const pct = habits.length ? done / habits.length : 0;
      const height = Math.max(20, Math.round(pct * 100));
      return `<div class="streak-pass-bar ${pct >= 0.6 ? 'is-lit' : ''}" style="height:${height}%"></div>`;
    }).join('');

    const legendItems = CATEGORIES
      .filter((c) => !state.categoryFilter || c.id === state.categoryFilter)
      .map((c) => `
        <span class="legend-item">
          <span class="dot" style="background:${c.color}"></span>
          <span>${c.name}</span>
        </span>
      `).join('');

    const matrixRows = habits.length
      ? habits.map((habit) => {
          const cat = getCategory(habit.category);
          const streak = getStreak(habit);
          const cells = weekDays.map((wd) => {
            const done = !!habit.logs[wd.key];
            return `
              <td class="day-cell">
                <button
                  class="check-box ${done ? 'is-done' : ''}"
                  style="--cat-color:${cat.color}"
                  data-toggle-habit="${habit.id}"
                  data-date="${wd.key}"
                  type="button"
                  aria-label="Toggle ${escapeHtml(habit.name)} for ${wd.key}"
                  aria-pressed="${done}"
                >
                  <i data-lucide="check"></i>
                </button>
              </td>
            `;
          }).join('');

          return `
            <tr>
              <td>
                <div class="habit-cell-main">
                  <div class="habit-icon-box" style="border-color:${cat.color}33">
                    <i data-lucide="${habit.icon}" style="color:${cat.color}"></i>
                  </div>
                  <div class="habit-info">
                    <div class="habit-name-row">
                      <span class="habit-name">${escapeHtml(habit.name)}</span>
                    </div>
                    <div class="habit-cue">${escapeHtml(habit.cue || cat.name)}</div>
                  </div>
                </div>
              </td>
              <td>
                <span class="streak-pill ${streak >= 5 ? 'is-hot' : ''}">
                  <i data-lucide="flame"></i>
                  <span>${streak}d</span>
                </span>
              </td>
              ${cells}
              <td>
                <div class="row-actions">
                  <button class="icon-btn" data-edit-habit="${habit.id}" type="button" title="Edit habit">
                    <i data-lucide="pencil"></i>
                  </button>
                  <button class="icon-btn" data-delete-habit="${habit.id}" type="button" title="Delete habit">
                    <i data-lucide="trash-2"></i>
                  </button>
                </div>
              </td>
            </tr>
          `;
        }).join('')
      : `
        <tr>
          <td colspan="10">
            <div class="empty-state">
              <i data-lucide="sparkles"></i>
              <p>No habits in this view yet.</p>
              <button class="btn-secondary btn-sm" id="empty-add-habit" type="button">Create your first habit</button>
            </div>
          </td>
        </tr>
      `;

    viewContainer.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">${monthName} <span class="year-muted">${yearNum}</span></h1>
        </div>
      </div>

      <section class="kpi-grid">
        <div class="card kpi-card">
          <div class="kpi-meta">
            <span class="kpi-label">Completed this month</span>
            <div class="kpi-value">${monthStats.rate}%</div>
            <div class="kpi-delta ${deltaPositive ? 'is-positive' : 'is-amber'}">
              <i data-lucide="${deltaPositive ? 'trending-up' : 'trending-down'}"></i>
              <span>${deltaSign}${monthStats.delta}% vs last month</span>
            </div>
          </div>
          <div class="streak-pass" aria-hidden="true">
            <div class="streak-pass-top">
              <span>7D Pulse</span>
              <i data-lucide="flame"></i>
            </div>
            <div class="streak-pass-bars">${passBars}</div>
            <div class="streak-pass-foot">${monthStats.done} check-ins</div>
          </div>
        </div>

        <div class="card kpi-card">
          <div class="kpi-meta">
            <span class="kpi-label">Active Streak</span>
            <div class="kpi-value">${String(topStreak).padStart(2, '0')} <span style="font-size:15px;font-weight:400;color:var(--text-muted)">days</span></div>
            <div class="kpi-delta is-amber">
              <i data-lucide="flame"></i>
              <span>${topStreak >= 7 ? 'Momentum locked' : 'Keep building'}</span>
            </div>
          </div>
        </div>

        <div class="card kpi-card">
          <div class="kpi-meta">
            <span class="kpi-label">Today's Check-in</span>
            <div class="kpi-value">${todayStats.done}<span style="color:var(--text-muted);font-weight:400"> / ${todayStats.total}</span></div>
            <div class="kpi-delta ${todayStats.remaining === 0 && todayStats.total > 0 ? 'is-positive' : ''}">
              <i data-lucide="${todayStats.remaining === 0 && todayStats.total > 0 ? 'check-circle-2' : 'clock'}"></i>
              <span>${todayStats.remaining === 0 && todayStats.total > 0 ? 'All habits done today' : `${todayStats.remaining} remaining today`}</span>
            </div>
          </div>
        </div>
      </section>

      <section class="card chart-card">
        <div class="chart-header">
          <div>
            <div class="chart-title">Consistency</div>
            <div class="chart-hero">
              <span class="chart-hero-value">${monthStats.done} <span style="font-size:15px;font-weight:400;color:var(--text-muted)">check-ins</span></span>
              <span class="kpi-delta ${deltaPositive ? 'is-positive' : 'is-amber'}">
                <i data-lucide="${deltaPositive ? 'arrow-up-right' : 'arrow-down-right'}"></i>
                <span>${deltaSign}${monthStats.delta}% vs previous month</span>
              </span>
            </div>
          </div>
          <div class="chart-controls">
            ${state.chartMode === 'curves' ? `<div class="chart-legend">${legendItems}</div>` : ''}
            <div class="segmented" role="tablist" aria-label="Chart view">
              <button class="segmented-btn ${state.chartMode === 'curves' ? 'is-active' : ''}" data-chart-mode="curves" type="button">Curves</button>
              <button class="segmented-btn ${state.chartMode === 'bars' ? 'is-active' : ''}" data-chart-mode="bars" type="button">7D Bars</button>
            </div>
          </div>
        </div>
        <div class="chart-stage" id="chart-stage">
          ${renderChartHTML(habits)}
          <div class="chart-tooltip" id="chart-tooltip" hidden></div>
        </div>
      </section>

      <section class="card">
        <div class="section-header">
          <div>
            <h2 class="section-title">Weekly Habit Matrix</h2>
            <p class="section-subtitle">Click any day cell to log or undo a check-in</p>
          </div>
        </div>
        <div class="habit-table-wrap">
          <table class="habit-matrix">
            <thead>
              <tr>
                <th>Habit</th>
                <th>Streak</th>
                ${weekDays.map((wd) => `<th class="${wd.isToday ? 'is-today' : ''}">${wd.label}<br><span style="font-weight:400;opacity:0.65">${wd.num}</span></th>`).join('')}
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${matrixRows}
            </tbody>
          </table>
        </div>
      </section>
    `;

    wireChartInteractions();
  }

  function renderToday() {
    const habits = getFilteredHabits();
    const today = new Date();
    const todayKey = dateKey(today);
    const stats = getTodayStats(habits);

    const radius = 58;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference - (stats.pct / 100) * circumference;

    const itemsHTML = habits.length
      ? habits.map((habit) => {
          const cat = getCategory(habit.category);
          const done = !!habit.logs[todayKey];
          const streak = getStreak(habit);
          return `
            <div class="today-item ${done ? 'is-done' : ''}">
              <div class="today-item-left">
                <button
                  class="check-box ${done ? 'is-done' : ''}"
                  style="--cat-color:${cat.color}"
                  data-toggle-habit="${habit.id}"
                  data-date="${todayKey}"
                  type="button"
                  aria-label="Toggle ${escapeHtml(habit.name)}"
                >
                  <i data-lucide="check"></i>
                </button>
                <div class="habit-icon-box" style="border-color:${cat.color}33">
                  <i data-lucide="${habit.icon}" style="color:${cat.color}"></i>
                </div>
                <div class="habit-info">
                  <div class="habit-name">${escapeHtml(habit.name)}</div>
                  <div class="habit-cue">${escapeHtml(habit.cue || cat.name)}</div>
                </div>
              </div>
              <div style="display:flex;align-items:center;gap:10px">
                <span class="streak-pill ${streak >= 5 ? 'is-hot' : ''}">
                  <i data-lucide="flame"></i>
                  <span>${streak}d</span>
                </span>
              </div>
            </div>
          `;
        }).join('')
      : `
        <div class="card empty-state">
          <i data-lucide="check-circle-2"></i>
          <p>No habits to check off today.</p>
          <button class="btn-secondary btn-sm" id="empty-add-habit" type="button">Add a habit</button>
        </div>
      `;

    viewContainer.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">${today.toLocaleDateString('en-US', { weekday: 'long' })} <span class="year-muted">${formatMonthDay(today)}</span></h1>
        </div>
      </div>

      <div class="today-grid">
        <div class="card ring-card">
          <div class="ring-wrap">
            <svg width="148" height="148" viewBox="0 0 148 148">
              <circle cx="74" cy="74" r="${radius}" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="10" />
              <circle
                cx="74" cy="74" r="${radius}"
                fill="none"
                stroke="#34d399"
                stroke-width="10"
                stroke-linecap="round"
                stroke-dasharray="${circumference}"
                stroke-dashoffset="${offset}"
                transform="rotate(-90 74 74)"
              />
            </svg>
            <div class="ring-center">
              <span class="ring-percent">${stats.pct}%</span>
              <span class="ring-caption">${stats.done} of ${stats.total}</span>
            </div>
          </div>
          <div style="font-size:15px;font-weight:500;margin-bottom:4px">
            ${stats.remaining === 0 && stats.total > 0 ? 'Daily Target Complete' : 'Daily Focus'}
          </div>
          <div class="section-subtitle">
            ${stats.remaining === 0 && stats.total > 0 ? 'Every habit logged for today.' : `${stats.remaining} habit${stats.remaining === 1 ? '' : 's'} left to lock in today.`}
          </div>
        </div>

        <div class="today-list">
          ${itemsHTML}
        </div>
      </div>
    `;
  }

  function renderHabits() {
    const habits = getFilteredHabits();
    const cardsHTML = habits.length
      ? habits.map((habit) => {
          const cat = getCategory(habit.category);
          const streak = getStreak(habit);
          const best = getBestStreak(habit);
          const rate = getRollingRate(habit, 30);
          return `
            <div class="card habit-manage-card">
              <div class="habit-manage-top">
                <div class="habit-cell-main">
                  <div class="habit-icon-box" style="border-color:${cat.color}44">
                    <i data-lucide="${habit.icon}" style="color:${cat.color}"></i>
                  </div>
                  <div class="habit-info">
                    <div class="habit-name">${escapeHtml(habit.name)}</div>
                    <div class="habit-cue">${escapeHtml(habit.cue || cat.name)}</div>
                  </div>
                </div>
                <div style="display:flex;gap:2px">
                  <button class="icon-btn" data-edit-habit="${habit.id}" type="button" title="Edit">
                    <i data-lucide="pencil"></i>
                  </button>
                  <button class="icon-btn" data-delete-habit="${habit.id}" type="button" title="Delete">
                    <i data-lucide="trash-2"></i>
                  </button>
                </div>
              </div>

              <div style="display:flex;align-items:center;justify-content:space-between;font-size:12px;color:var(--text-muted)">
                <span style="display:inline-flex;align-items:center;gap:6px">
                  <span class="dot" style="background:${cat.color}"></span>
                  <span>${cat.name}</span>
                </span>
                <span>Target: ${habit.target}d / wk</span>
              </div>

              <div class="habit-manage-stats">
                <div>
                  <div class="stat-mini-label">Current</div>
                  <div class="stat-mini-val">${streak}d</div>
                </div>
                <div>
                  <div class="stat-mini-label">Best</div>
                  <div class="stat-mini-val">${best}d</div>
                </div>
                <div>
                  <div class="stat-mini-label">30D Rate</div>
                  <div class="stat-mini-val">${rate}%</div>
                </div>
              </div>
            </div>
          `;
        }).join('')
      : `
        <div class="card empty-state" style="grid-column:1 / -1">
          <i data-lucide="layers"></i>
          <p>No habits found for this filter.</p>
          <button class="btn-secondary btn-sm" id="empty-add-habit" type="button">Create Habit</button>
        </div>
      `;

    viewContainer.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Habits <span class="year-muted">${habits.length}</span></h1>
        </div>
      </div>
      <div class="habits-cards-grid">
        ${cardsHTML}
      </div>
    `;
  }

  function renderCalendar() {
    const habits = getFilteredHabits();
    const y = state.calendarYear;
    const m = state.calendarMonth;
    const firstDay = new Date(y, m, 1);
    const monthName = firstDay.toLocaleDateString('en-US', { month: 'long' });
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday-first
    const todayKey = dateKey(new Date());

    const dows = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
      .map((d) => `<div class="cal-dow">${d}</div>`)
      .join('');

    let cells = '';
    for (let i = 0; i < startOffset; i++) {
      cells += `<div class="cal-day is-empty"></div>`;
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const key = dateKey(new Date(y, m, day));
      const done = habits.filter((h) => h.logs[key]).length;
      const total = habits.length;
      const pct = total ? done / total : 0;
      let level = 0;
      if (pct > 0 && pct <= 0.25) level = 1;
      else if (pct > 0.25 && pct <= 0.5) level = 2;
      else if (pct > 0.5 && pct < 1) level = 3;
      else if (pct === 1 && total > 0) level = 4;

      cells += `
        <div class="cal-day ${key === todayKey ? 'is-today' : ''}" data-level="${level}">
          <span class="cal-day-num">${day}</span>
          <span class="cal-day-score">${total ? `${done}/${total}` : '—'}</span>
        </div>
      `;
    }

    viewContainer.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">${monthName} <span class="year-muted">${y}</span></h1>
        </div>
        <div class="calendar-header-controls">
          <button class="btn-secondary btn-sm" id="cal-prev-btn" type="button" aria-label="Previous month">
            <i data-lucide="chevron-left"></i>
          </button>
          <button class="btn-secondary btn-sm" id="cal-today-btn" type="button">Today</button>
          <button class="btn-secondary btn-sm" id="cal-next-btn" type="button" aria-label="Next month">
            <i data-lucide="chevron-right"></i>
          </button>
        </div>
      </div>

      <div class="card">
        <div class="calendar-grid">
          ${dows}
          ${cells}
        </div>
      </div>
    `;
  }

  function render() {
    renderChrome();
    if (state.view === 'overview') renderOverview();
    else if (state.view === 'today') renderToday();
    else if (state.view === 'habits') renderHabits();
    else if (state.view === 'calendar') renderCalendar();

    if (window.lucide) {
      window.lucide.createIcons();
    }
  }

  // --- Chart Tooltip ---
  function wireChartInteractions() {
    const stage = document.getElementById('chart-stage');
    const tooltip = document.getElementById('chart-tooltip');
    const crosshair = document.getElementById('chart-crosshair');
    if (!stage || !tooltip) return;

    stage.querySelectorAll('.chart-hit').forEach((hit) => {
      hit.addEventListener('mouseenter', () => {
        const rect = stage.getBoundingClientRect();
        const svgX = parseFloat(hit.dataset.x);
        const svgY = parseFloat(hit.dataset.y);
        const leftPct = (svgX / 720) * 100;
        const topPx = (svgY / 210) * rect.height;

        if (crosshair) {
          crosshair.setAttribute('x1', svgX);
          crosshair.setAttribute('x2', svgX);
          crosshair.setAttribute('visibility', 'visible');
        }

        tooltip.innerHTML = `
          <div class="chart-tooltip-date">${hit.dataset.date}</div>
          <div class="chart-tooltip-row">
            <span>Completed</span>
            <strong>${hit.dataset.summary}</strong>
          </div>
        `;
        tooltip.style.left = `${Math.min(88, Math.max(12, leftPct))}%`;
        tooltip.style.top = `${Math.max(46, topPx)}px`;
        tooltip.hidden = false;
      });
    });

    stage.addEventListener('mouseleave', () => {
      tooltip.hidden = true;
      if (crosshair) crosshair.setAttribute('visibility', 'hidden');
    });
  }

  // --- Habit Modal Logic ---
  function renderIconPicker() {
    iconPicker.innerHTML = ICON_CHOICES.map((icon) => `
      <button
        type="button"
        class="icon-option ${state.selectedIcon === icon ? 'is-selected' : ''}"
        data-pick-icon="${icon}"
        aria-label="${icon}"
      >
        <i data-lucide="${icon}"></i>
      </button>
    `).join('');
    if (window.lucide) window.lucide.createIcons();
  }

  function openHabitModal(habit = null) {
    habitCategorySelect.innerHTML = CATEGORIES.map((c) => `
      <option value="${c.id}">${c.name}</option>
    `).join('');

    if (habit) {
      habitModalTitle.textContent = 'Edit Habit';
      saveHabitBtn.textContent = 'Save Changes';
      habitIdInput.value = habit.id;
      habitNameInput.value = habit.name;
      habitCategorySelect.value = habit.category;
      habitTargetInput.value = habit.target;
      habitNoteInput.value = habit.cue || '';
      state.selectedIcon = habit.icon || ICON_CHOICES[0];
    } else {
      habitModalTitle.textContent = 'New Habit';
      saveHabitBtn.textContent = 'Create Habit';
      habitIdInput.value = '';
      habitNameInput.value = '';
      habitCategorySelect.value = state.categoryFilter || CATEGORIES[0].id;
      habitTargetInput.value = 7;
      habitNoteInput.value = '';
      state.selectedIcon = ICON_CHOICES[0];
    }

    renderIconPicker();
    habitModal.hidden = false;
    setTimeout(() => habitNameInput.focus(), 20);
  }

  function closeHabitModal() {
    habitModal.hidden = true;
  }

  // --- Quick Search Modal ---
  function openSearchModal() {
    searchModal.hidden = false;
    quickSearchInput.value = '';
    renderSearchResults('');
    setTimeout(() => quickSearchInput.focus(), 20);
  }

  function closeSearchModal() {
    searchModal.hidden = true;
  }

  function renderSearchResults(query) {
    const q = query.trim().toLowerCase();
    const todayKey = dateKey(new Date());
    const items = [];

    // Views
    Object.entries(VIEW_META).forEach(([key, meta]) => {
      if (!q || meta.title.toLowerCase().includes(q)) {
        items.push(`
          <button class="search-result-item" data-jump-view="${key}" type="button">
            <span class="search-result-left">
              <i data-lucide="${meta.icon}"></i>
              <span>Go to ${meta.title}</span>
            </span>
            <span class="search-result-tag">View</span>
          </button>
        `);
      }
    });

    // Habits
    state.habits.forEach((h) => {
      if (!q || h.name.toLowerCase().includes(q) || (h.cue && h.cue.toLowerCase().includes(q))) {
        const done = !!h.logs[todayKey];
        items.push(`
          <button class="search-result-item" data-quick-toggle="${h.id}" type="button">
            <span class="search-result-left">
              <i data-lucide="${h.icon}"></i>
              <span>${escapeHtml(h.name)}</span>
            </span>
            <span class="search-result-tag">${done ? 'Done today' : 'Toggle today'}</span>
          </button>
        `);
      }
    });

    searchResults.innerHTML = items.length
      ? items.join('')
      : `<div class="empty-state" style="padding:24px"><p style="margin:0">No matches for "${escapeHtml(query)}"</p></div>`;

    if (window.lucide) window.lucide.createIcons();
  }

  // --- Mutations ---
  function toggleHabitDate(habitId, key) {
    const habit = state.habits.find((h) => h.id === habitId);
    if (!habit) return;
    if (habit.logs[key]) {
      delete habit.logs[key];
    } else {
      habit.logs[key] = true;
    }
    saveHabits(state.habits);
    render();
  }

  function deleteHabit(habitId) {
    const habit = state.habits.find((h) => h.id === habitId);
    if (!habit) return;
    state.habits = state.habits.filter((h) => h.id !== habitId);
    saveHabits(state.habits);
    render();
    showToast(`Removed "${habit.name}"`);
  }

  // --- Event Listeners ---
  document.getElementById('main-nav').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-view]');
    if (!btn) return;
    state.view = btn.dataset.view;
    appShell.classList.remove('is-mobile-open');
    render();
  });

  categoryNav.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-category]');
    if (!btn) return;
    const catId = btn.dataset.category;
    state.categoryFilter = state.categoryFilter === catId ? null : catId;
    appShell.classList.remove('is-mobile-open');
    render();
  });

  document.getElementById('clear-category-filter').addEventListener('click', () => {
    state.categoryFilter = null;
    render();
  });

  document.getElementById('remove-category-pill').addEventListener('click', () => {
    state.categoryFilter = null;
    render();
  });

  document.getElementById('brand-home').addEventListener('click', (e) => {
    e.preventDefault();
    state.view = 'overview';
    state.categoryFilter = null;
    render();
  });

  document.getElementById('sidebar-collapse-btn').addEventListener('click', () => {
    appShell.classList.toggle('is-collapsed');
  });

  document.getElementById('mobile-menu-btn').addEventListener('click', () => {
    appShell.classList.add('is-mobile-open');
  });

  document.getElementById('sidebar-overlay').addEventListener('click', () => {
    appShell.classList.remove('is-mobile-open');
  });

  document.getElementById('new-habit-sidebar-btn').addEventListener('click', () => openHabitModal());
  document.getElementById('new-habit-topbar-btn').addEventListener('click', () => openHabitModal());

  document.getElementById('reset-demo-btn').addEventListener('click', () => {
    state.habits = buildDemoHabits();
    saveHabits(state.habits);
    render();
    showToast('Demo data restored');
  });

  // Delegated clicks inside main view container
  viewContainer.addEventListener('click', (e) => {
    const toggleBtn = e.target.closest('[data-toggle-habit]');
    if (toggleBtn) {
      toggleHabitDate(toggleBtn.dataset.toggleHabit, toggleBtn.dataset.date);
      return;
    }

    const editBtn = e.target.closest('[data-edit-habit]');
    if (editBtn) {
      const h = state.habits.find((item) => item.id === editBtn.dataset.editHabit);
      if (h) openHabitModal(h);
      return;
    }

    const delBtn = e.target.closest('[data-delete-habit]');
    if (delBtn) {
      deleteHabit(delBtn.dataset.deleteHabit);
      return;
    }

    const modeBtn = e.target.closest('[data-chart-mode]');
    if (modeBtn) {
      state.chartMode = modeBtn.dataset.chartMode;
      render();
      return;
    }

    if (e.target.closest('#empty-add-habit')) {
      openHabitModal();
      return;
    }

    if (e.target.closest('#cal-prev-btn')) {
      state.calendarMonth -= 1;
      if (state.calendarMonth < 0) {
        state.calendarMonth = 11;
        state.calendarYear -= 1;
      }
      render();
      return;
    }

    if (e.target.closest('#cal-next-btn')) {
      state.calendarMonth += 1;
      if (state.calendarMonth > 11) {
        state.calendarMonth = 0;
        state.calendarYear += 1;
      }
      render();
      return;
    }

    if (e.target.closest('#cal-today-btn')) {
      const n = new Date();
      state.calendarYear = n.getFullYear();
      state.calendarMonth = n.getMonth();
      render();
    }
  });

  // Habit modal events
  iconPicker.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-pick-icon]');
    if (!btn) return;
    state.selectedIcon = btn.dataset.pickIcon;
    renderIconPicker();
  });

  document.getElementById('close-habit-modal').addEventListener('click', closeHabitModal);
  document.getElementById('cancel-habit-modal').addEventListener('click', closeHabitModal);
  habitModal.addEventListener('click', (e) => {
    if (e.target === habitModal) closeHabitModal();
  });

  habitForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const id = habitIdInput.value;
    const name = habitNameInput.value.trim();
    if (!name) return;

    const category = habitCategorySelect.value;
    const target = Math.min(7, Math.max(1, parseInt(habitTargetInput.value, 10) || 7));
    const cue = habitNoteInput.value.trim();

    if (id) {
      const existing = state.habits.find((h) => h.id === id);
      if (existing) {
        existing.name = name;
        existing.category = category;
        existing.target = target;
        existing.cue = cue;
        existing.icon = state.selectedIcon;
        showToast(`Updated "${name}"`);
      }
    } else {
      state.habits.unshift({
        id: 'h-' + Date.now(),
        name,
        category,
        icon: state.selectedIcon,
        target,
        cue,
        logs: {}
      });
      showToast(`Created "${name}"`);
    }

    saveHabits(state.habits);
    closeHabitModal();
    render();
  });

  // Search modal events
  document.getElementById('search-trigger').addEventListener('click', openSearchModal);
  searchModal.addEventListener('click', (e) => {
    if (e.target === searchModal) closeSearchModal();
  });

  quickSearchInput.addEventListener('input', (e) => {
    renderSearchResults(e.target.value);
  });

  searchResults.addEventListener('click', (e) => {
    const viewBtn = e.target.closest('[data-jump-view]');
    if (viewBtn) {
      state.view = viewBtn.dataset.jumpView;
      closeSearchModal();
      render();
      return;
    }

    const toggleBtn = e.target.closest('[data-quick-toggle]');
    if (toggleBtn) {
      toggleHabitDate(toggleBtn.dataset.quickToggle, dateKey(new Date()));
      closeSearchModal();
      showToast('Updated today check-in');
    }
  });

  // Global keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (searchModal.hidden) openSearchModal();
      else closeSearchModal();
    } else if (e.key === 'Escape') {
      if (!habitModal.hidden) closeHabitModal();
      if (!searchModal.hidden) closeSearchModal();
    }
  });

  // Initial render
  render();
})();
