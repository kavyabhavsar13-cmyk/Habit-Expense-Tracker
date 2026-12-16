/* ==========================================================================
   Habit & Expense Tracker — UI controller
   Depends on backend.js: createExpenseManager, saveExpensesToCloud
   ========================================================================== */
(function () {
  'use strict';

  var CATEGORIES = ['Food', 'Entertainment', 'Health', 'Personal', 'Other'];
  var CATEGORY_COLORS = {
    Food: '#f59e0b',
    Entertainment: '#8b5cf6',
    Health: '#10b981',
    Personal: '#3b82f6',
    Other: '#64748b',
  };
  var STORAGE_KEY = 'habit-expense-tracker-v1';
  var MAX_TITLE = 60;
  var MAX_NOTE = 120;
  var MAX_HABIT = 40;
  var MAX_AMOUNT = 1000000000;
  var SAMPLE_BUDGET = 500;

  var state = loadState();
  var editingExpenseId = null;
  var syncing = false;
  var syncStatus = null;

  /* ------------------------------------------------------------------------
     Small utilities
     ------------------------------------------------------------------------ */

  function $(id) {
    return document.getElementById(id);
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function toISO(date) {
    return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
  }

  function todayISO() {
    return toISO(new Date());
  }

  function shiftISO(days) {
    var now = new Date();
    var d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    d.setDate(d.getDate() + days);
    return toISO(d);
  }

  function currentMonthKey() {
    return todayISO().slice(0, 7);
  }

  function monthKeyOf(iso) {
    return typeof iso === 'string' ? iso.slice(0, 7) : '';
  }

  function isValidISODate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    var parts = value.split('-').map(Number);
    var d = new Date(parts[0], parts[1] - 1, parts[2]);
    return (
      d.getFullYear() === parts[0] &&
      d.getMonth() === parts[1] - 1 &&
      d.getDate() === parts[2]
    );
  }

  function diffDays(fromIso, toIso) {
    var a = new Date(fromIso + 'T00:00:00');
    var b = new Date(toIso + 'T00:00:00');
    return Math.round((b - a) / 86400000);
  }

  var moneyFormatter = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });

  function money(n) {
    return moneyFormatter.format(Number(n) || 0);
  }

  var shortDateFormatter = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });
  var longDateFormatter = new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  var monthLabelFormatter = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' });

  function formatDate(iso) {
    return shortDateFormatter.format(new Date(iso + 'T00:00:00'));
  }

  function formatDateLong(iso) {
    return longDateFormatter.format(new Date(iso + 'T00:00:00'));
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function makeId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      try {
        return crypto.randomUUID();
      } catch (e) {
        /* fall through */
      }
    }
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
  }

  function wait(ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
    });
  }

  function normalizeCategory(category) {
    if (typeof category !== 'string') return 'Other';
    var want = category.trim().toLowerCase();
    for (var i = 0; i < CATEGORIES.length; i++) {
      if (CATEGORIES[i].toLowerCase() === want) return CATEGORIES[i];
    }
    return 'Other';
  }

  function toast(message) {
    var root = $('toast-root');
    if (!root) return;
    var el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    root.appendChild(el);
    setTimeout(function () {
      el.classList.add('leaving');
      setTimeout(function () {
        el.remove();
      }, 250);
    }, 2200);
  }

  /* ------------------------------------------------------------------------
     State & persistence
     ------------------------------------------------------------------------ */

  function defaultState() {
    var prefersDark =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    return {
      budget: SAMPLE_BUDGET,
      expenses: [],
      habits: [],
      lastSyncedAt: null,
      theme: prefersDark ? 'dark' : 'light',
      listScope: 'month',
    };
  }

  function sanitizeExpense(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var title = typeof raw.title === 'string' ? raw.title.trim().slice(0, MAX_TITLE) : '';
    var amount = Number(raw.amount);
    if (!title || !Number.isFinite(amount) || amount <= 0) return null;
    var date = typeof raw.date === 'string' && isValidISODate(raw.date) ? raw.date : todayISO();
    return {
      id: typeof raw.id === 'string' && raw.id ? raw.id : makeId(),
      title: title,
      amount: Math.round(amount * 100) / 100,
      category: normalizeCategory(raw.category),
      isEssential: Boolean(raw.isEssential),
      date: date,
      note: typeof raw.note === 'string' ? raw.note.trim().slice(0, MAX_NOTE) : '',
      createdAt: Number.isFinite(Number(raw.createdAt)) ? Number(raw.createdAt) : Date.now(),
    };
  }

  function sanitizeHabit(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var name = typeof raw.name === 'string' ? raw.name.trim().slice(0, MAX_HABIT) : '';
    if (!name) return null;
    var completions = {};
    if (raw.completions && typeof raw.completions === 'object') {
      Object.keys(raw.completions).forEach(function (key) {
        if (raw.completions[key] && isValidISODate(key)) completions[key] = true;
      });
    }
    return {
      id: typeof raw.id === 'string' && raw.id ? raw.id : makeId(),
      name: name,
      category: raw.category ? normalizeCategory(raw.category) : '',
      completions: completions,
      createdAt: Number.isFinite(Number(raw.createdAt)) ? Number(raw.createdAt) : Date.now(),
    };
  }

  function loadState() {
    var base = defaultState();
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return base;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return base;
      var budget = Number(parsed.budget);
      return {
        budget: Number.isFinite(budget) && budget > 0 ? budget : base.budget,
        expenses: Array.isArray(parsed.expenses)
          ? parsed.expenses.map(sanitizeExpense).filter(Boolean)
          : [],
        habits: Array.isArray(parsed.habits)
          ? parsed.habits.map(sanitizeHabit).filter(Boolean)
          : [],
        lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null,
        theme: parsed.theme === 'dark' || parsed.theme === 'light' ? parsed.theme : base.theme,
        listScope: parsed.listScope === 'all' ? 'all' : 'month',
      };
    } catch (e) {
      return base;
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      /* Storage unavailable — app still works in memory for this session. */
    }
  }

  /* ------------------------------------------------------------------------
     Data helpers
     ------------------------------------------------------------------------ */

  function getMonthExpenses() {
    var month = currentMonthKey();
    return state.expenses.filter(function (e) {
      return monthKeyOf(e.date) === month;
    });
  }

  function buildTracker(expenseList, budget) {
    var tracker = createExpenseManager(budget);
    expenseList.forEach(function (e) {
      tracker.addExpense(e.title, e.amount, e.category, e.isEssential, {
        id: e.id,
        date: e.date,
        note: e.note,
        createdAt: e.createdAt,
      });
    });
    return tracker;
  }

  function sumAmounts(list) {
    return list.reduce(function (acc, e) {
      return acc + e.amount;
    }, 0);
  }

  function currentStreak(habit) {
    var streak = 0;
    var d = new Date();
    var cursor = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    if (!habit.completions[toISO(cursor)]) cursor.setDate(cursor.getDate() - 1);
    while (habit.completions[toISO(cursor)]) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  }

  function bestStreak(habit) {
    var dates = Object.keys(habit.completions)
      .filter(function (k) {
        return habit.completions[k];
      })
      .sort();
    var best = 0;
    var run = 0;
    var prev = null;
    dates.forEach(function (ds) {
      if (prev && diffDays(prev, ds) === 1) run += 1;
      else run = 1;
      if (run > best) best = run;
      prev = ds;
    });
    return best;
  }

  function emptyState(icon, message) {
    return (
      '<div class="empty-state"><span class="empty-icon" aria-hidden="true">' +
      icon +
      '</span><p>' +
      escapeHtml(message) +
      '</p></div>'
    );
  }

  /* ------------------------------------------------------------------------
     Rendering
     ------------------------------------------------------------------------ */

  function applyTheme() {
    document.documentElement.setAttribute('data-theme', state.theme);
    var btn = $('btn-theme');
    if (btn) {
      btn.textContent = state.theme === 'dark' ? '☀️ Light' : '🌙 Dark';
      btn.setAttribute(
        'aria-label',
        state.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'
      );
    }
  }

  function renderBudget() {
    var monthExpenses = getMonthExpenses();
    var manager = buildTracker(monthExpenses, state.budget);
    var spent = manager.getTotalSpent();
    var remaining = manager.getRemainingBudget();
    var budget = state.budget;
    var pct = budget > 0 ? spent / budget : 0;
    var clamped = Math.min(Math.max(pct, 0), 1);
    var tone = pct >= 1 ? 'over' : pct >= 0.8 ? 'warn' : 'ok';
    var C = 2 * Math.PI * 54;

    $('period-label').textContent = monthLabelFormatter.format(new Date());

    $('budget-ring').innerHTML =
      '<div class="ring" data-tone="' +
      tone +
      '">' +
      '<svg viewBox="0 0 140 140" aria-hidden="true">' +
      '<circle class="ring-track" cx="70" cy="70" r="54"></circle>' +
      '<circle class="ring-value" cx="70" cy="70" r="54" stroke-dasharray="' +
      (clamped * C).toFixed(2) +
      ' ' +
      C.toFixed(2) +
      '"></circle>' +
      '</svg>' +
      '<div class="ring-center"><strong>' +
      Math.round(pct * 100) +
      '%</strong><span>' +
      (pct > 1 ? 'over budget' : 'used') +
      '</span></div>' +
      '</div>';

    $('stat-spent').textContent = money(spent);
    var remainingEl = $('stat-remaining');
    remainingEl.textContent = money(remaining);
    remainingEl.classList.toggle('negative', remaining < 0);
    $('stat-budget').textContent = money(budget);

    var alertEl = $('budget-alert');
    alertEl.className = 'budget-alert ' + tone;
    if (tone === 'over') {
      alertEl.textContent =
        'Over budget by ' + money(Math.abs(remaining)) + '. Consider trimming non-essential spending.';
    } else if (tone === 'warn') {
      alertEl.textContent =
        "You've used " + Math.round(pct * 100) + '% of your monthly budget.';
    } else if (spent === 0) {
      alertEl.textContent = 'No spending logged this month yet.';
    } else {
      alertEl.textContent =
        money(remaining) + ' left to spend in ' + monthLabelFormatter.format(new Date()) + '.';
    }

    $('budget-input').value = budget;
  }

  function renderExpenseList() {
    var scope = state.listScope;
    var items = scope === 'month' ? getMonthExpenses() : state.expenses.slice();
    items.sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });

    $('expense-count').textContent = items.length + (items.length === 1 ? ' expense' : ' expenses');
    $('scope-month').classList.toggle('active', scope === 'month');
    $('scope-all').classList.toggle('active', scope === 'all');
    $('scope-month').setAttribute('aria-pressed', String(scope === 'month'));
    $('scope-all').setAttribute('aria-pressed', String(scope === 'all'));

    var listEl = $('expense-list');
    if (items.length === 0) {
      listEl.innerHTML = emptyState(
        '🧾',
        scope === 'month'
          ? 'No expenses this month yet. Add one above or load sample data.'
          : 'No expenses yet. Add your first expense above or load sample data.'
      );
      return;
    }

    listEl.innerHTML = items
      .map(function (e) {
        var color = CATEGORY_COLORS[e.category] || CATEGORY_COLORS.Other;
        var safeTitle = escapeHtml(e.title);
        return (
          '<article class="expense-item" data-id="' +
          escapeHtml(e.id) +
          '">' +
          '<div class="expense-main">' +
          '<div class="expense-title-row">' +
          '<strong>' +
          safeTitle +
          '</strong>' +
          (e.isEssential
            ? '<span class="badge badge-essential">Essential</span>'
            : '<span class="badge badge-optional">Non-essential</span>') +
          '</div>' +
          '<div class="expense-meta">' +
          '<span class="chip"><span class="dot" style="background:' +
          color +
          '"></span>' +
          escapeHtml(e.category) +
          '</span>' +
          '<span>' +
          formatDate(e.date) +
          '</span>' +
          (e.note ? '<span class="note">' + escapeHtml(e.note) + '</span>' : '') +
          '</div>' +
          '</div>' +
          '<div class="expense-right">' +
          '<strong class="expense-amount">' +
          money(e.amount) +
          '</strong>' +
          '<div class="icon-actions">' +
          '<button type="button" class="icon-btn" data-action="edit" data-id="' +
          escapeHtml(e.id) +
          '" aria-label="Edit ' +
          safeTitle +
          '" title="Edit">✏️</button>' +
          '<button type="button" class="icon-btn danger" data-action="delete" data-id="' +
          escapeHtml(e.id) +
          '" aria-label="Delete ' +
          safeTitle +
          '" title="Delete">🗑️</button>' +
          '</div>' +
          '</div>' +
          '</article>'
        );
      })
      .join('');
  }

  function renderHabits() {
    var habits = state.habits;
    var today = todayISO();
    var doneToday = habits.filter(function (h) {
      return h.completions[today];
    }).length;

    $('habit-summary').textContent = habits.length
      ? habits.length +
        (habits.length === 1 ? ' habit' : ' habits') +
        ' • ' +
        doneToday +
        '/' +
        habits.length +
        ' done today'
      : 'No habits yet';

    var listEl = $('habit-list');
    if (habits.length === 0) {
      listEl.innerHTML = emptyState(
        '🌱',
        'No habits yet. Add a daily habit above to start building streaks.'
      );
      return;
    }

    var weekDays = [];
    for (var i = -6; i <= 0; i++) {
      var ds = shiftISO(i);
      weekDays.push({
        iso: ds,
        letter: new Date(ds + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'narrow' }),
      });
    }

    listEl.innerHTML = habits
      .map(function (h) {
        var done = Boolean(h.completions[today]);
        var safeName = escapeHtml(h.name);
        var streak = currentStreak(h);
        var best = bestStreak(h);
        var catColor = CATEGORY_COLORS[h.category] || CATEGORY_COLORS.Other;
        var dots = weekDays
          .map(function (d) {
            var filled = Boolean(h.completions[d.iso]);
            return (
              '<span class="day-dot' +
              (filled ? ' filled' : '') +
              (d.iso === today ? ' today' : '') +
              '" title="' +
              formatDateLong(d.iso) +
              ' — ' +
              (filled ? 'completed' : 'not completed') +
              '">' +
              d.letter +
              '</span>'
            );
          })
          .join('');

        return (
          '<div class="habit-item' +
          (done ? ' done' : '') +
          '" data-id="' +
          escapeHtml(h.id) +
          '">' +
          '<button type="button" class="habit-check' +
          (done ? ' checked' : '') +
          '" data-action="toggle-habit" data-id="' +
          escapeHtml(h.id) +
          '" aria-pressed="' +
          done +
          '" aria-label="' +
          (done ? 'Mark ' : 'Mark ') +
          safeName +
          (done ? ' as not done today' : ' as done today') +
          '">' +
          (done ? '✓' : '') +
          '</button>' +
          '<div class="habit-body">' +
          '<div class="habit-top">' +
          '<strong>' +
          safeName +
          '</strong>' +
          (h.category
            ? '<span class="chip"><span class="dot" style="background:' +
              catColor +
              '"></span>' +
              escapeHtml(h.category) +
              '</span>'
            : '') +
          '</div>' +
          '<div class="habit-streaks">' +
          '<span class="streak">🔥 ' +
          streak +
          ' day' +
          (streak === 1 ? '' : 's') +
          ' streak</span>' +
          '<span>Best: ' +
          best +
          '</span>' +
          '</div>' +
          '<div class="habit-week" role="img" aria-label="Last 7 days of ' +
          safeName +
          '">' +
          dots +
          '</div>' +
          '</div>' +
          '<button type="button" class="icon-btn danger" data-action="delete-habit" data-id="' +
          escapeHtml(h.id) +
          '" aria-label="Delete habit ' +
          safeName +
          '" title="Delete habit">🗑️</button>' +
          '</div>'
        );
      })
      .join('');
  }

  function renderCategoryChart(manager, total) {
    var el = $('category-chart');
    if (total <= 0) {
      el.innerHTML = emptyState('📊', 'No spending this month yet. Add an expense to see the breakdown.');
      return;
    }

    var rows = CATEGORIES.map(function (cat) {
      var list = manager.getCategoryExpenses(cat);
      var sum = sumAmounts(list);
      return { cat: cat, sum: sum };
    })
      .filter(function (r) {
        return r.sum > 0;
      })
      .map(function (r) {
        return { cat: r.cat, sum: r.sum, fraction: r.sum / total };
      })
      .sort(function (a, b) {
        return b.sum - a.sum;
      });

    var C = 2 * Math.PI * 42;
    var offset = 0;
    var segments = rows
      .map(function (r) {
        var len = Math.max(0, r.fraction * C - 2);
        var dasharray = len.toFixed(2) + ' ' + (C - len).toFixed(2);
        var dashoffset = (-offset).toFixed(2);
        offset += r.fraction * C;
        return (
          '<circle cx="60" cy="60" r="42" fill="none" stroke="' +
          CATEGORY_COLORS[r.cat] +
          '" stroke-width="18" stroke-dasharray="' +
          dasharray +
          '" stroke-dashoffset="' +
          dashoffset +
          '"></circle>'
        );
      })
      .join('');

    el.innerHTML =
      '<div class="donut-layout">' +
      '<div class="donut-wrap">' +
      '<svg viewBox="0 0 120 120" role="img" aria-label="Spending by category">' +
      '<circle cx="60" cy="60" r="42" fill="none" stroke="var(--ring-track)" stroke-width="18"></circle>' +
      '<g transform="rotate(-90 60 60)">' +
      segments +
      '</g>' +
      '</svg>' +
      '<div class="donut-center"><strong>' +
      money(total) +
      '</strong><span>spent</span></div>' +
      '</div>' +
      '<ul class="legend">' +
      rows
        .map(function (r) {
          return (
            '<li>' +
            '<span class="legend-dot" style="background:' +
            CATEGORY_COLORS[r.cat] +
            '"></span>' +
            '<span class="legend-name">' +
            escapeHtml(r.cat) +
            '</span>' +
            '<span class="legend-val">' +
            money(r.sum) +
            '</span>' +
            '<span class="legend-pct">' +
            Math.round(r.fraction * 100) +
            '%</span>' +
            '</li>'
          );
        })
        .join('') +
      '</ul>' +
      '</div>';
  }

  function renderEssentialChart(manager, total) {
    var el = $('essential-chart');
    if (total <= 0) {
      el.innerHTML = emptyState('💼', 'Add expenses to see how much of your spending is essential.');
      return;
    }

    var essentialTotal = sumAmounts(manager.getEssentialExpenses());
    var nonTotal = Math.max(0, total - essentialTotal);
    var essentialPct = (essentialTotal / total) * 100;
    var nonPct = 100 - essentialPct;

    el.innerHTML =
      '<div class="split-bar" role="img" aria-label="' +
      Math.round(essentialPct) +
      '% essential, ' +
      Math.round(nonPct) +
      '% non-essential">' +
      '<span class="split-essential" style="width:' +
      essentialPct.toFixed(2) +
      '%"></span>' +
      '<span class="split-optional" style="width:' +
      nonPct.toFixed(2) +
      '%"></span>' +
      '</div>' +
      '<div class="split-stats">' +
      '<div class="split-stat">' +
      '<span class="label"><span class="dot" style="background:var(--teal)"></span>Essential</span>' +
      '<strong>' +
      money(essentialTotal) +
      '</strong>' +
      '<small>' +
      Math.round(essentialPct) +
      '% of spending</small>' +
      '</div>' +
      '<div class="split-stat">' +
      '<span class="label"><span class="dot" style="background:var(--amber)"></span>Non-essential</span>' +
      '<strong>' +
      money(nonTotal) +
      '</strong>' +
      '<small>' +
      Math.round(nonPct) +
      '% of spending</small>' +
      '</div>' +
      '</div>';
  }

  function renderTrendChart() {
    var el = $('trend-chart');
    var days = [];
    for (var i = -13; i <= 0; i++) {
      var ds = shiftISO(i);
      var spent = state.expenses.reduce(function (acc, e) {
        return e.date === ds ? acc + e.amount : acc;
      }, 0);
      days.push({ iso: ds, spent: spent, day: new Date(ds + 'T00:00:00').getDate() });
    }

    var max = days.reduce(function (m, d) {
      return Math.max(m, d.spent);
    }, 0);

    if (max <= 0) {
      el.innerHTML = emptyState('📈', 'No spending in the last 14 days.');
      return;
    }

    var today = todayISO();
    el.innerHTML =
      '<div class="trend-caption">Peak day: ' +
      money(max) +
      ' • hover a bar for details</div>' +
      '<div class="trend-bars" role="img" aria-label="Daily spending for the last 14 days">' +
      days
        .map(function (d) {
          var h = d.spent > 0 ? Math.max(5, (d.spent / max) * 100) : 0;
          return (
            '<div class="trend-col" title="' +
            formatDateLong(d.iso) +
            ': ' +
            money(d.spent) +
            '">' +
            '<div class="trend-bar-area">' +
            '<div class="trend-bar' +
            (d.spent > 0 ? '' : ' zero') +
            '" style="height:' +
            h.toFixed(1) +
            '%"></div>' +
            '</div>' +
            '<span class="trend-label' +
            (d.iso === today ? ' today' : '') +
            '">' +
            d.day +
            '</span>' +
            '</div>'
          );
        })
        .join('') +
      '</div>';
  }

  function renderHabitAnalytics() {
    var el = $('habit-analytics');
    var habits = state.habits;
    if (!habits.length) {
      el.innerHTML = emptyState('🌱', 'Add a daily habit to track streaks and completion.');
      return;
    }

    var today = todayISO();
    var doneToday = habits.filter(function (h) {
      return h.completions[today];
    }).length;
    var todayPct = Math.round((doneToday / habits.length) * 100);

    var weekDates = [];
    for (var i = -6; i <= 0; i++) weekDates.push(shiftISO(i));
    var weekDone = 0;
    habits.forEach(function (h) {
      weekDates.forEach(function (d) {
        if (h.completions[d]) weekDone += 1;
      });
    });
    var weekPct = Math.round((weekDone / (habits.length * 7)) * 100);
    var topStreak = habits.reduce(function (m, h) {
      return Math.max(m, currentStreak(h));
    }, 0);

    el.innerHTML =
      '<div class="mini-stats">' +
      '<div class="mini-stat"><strong>' +
      doneToday +
      '/' +
      habits.length +
      '</strong><span>Done today</span></div>' +
      '<div class="mini-stat"><strong>' +
      weekPct +
      '%</strong><span>7-day rate</span></div>' +
      '<div class="mini-stat"><strong>' +
      topStreak +
      'd</strong><span>Top streak</span></div>' +
      '</div>' +
      '<div class="progress-row"><span>Today’s completion</span><span>' +
      todayPct +
      '%</span></div>' +
      '<div class="progress-track"><div class="progress-fill" style="width:' +
      todayPct +
      '%"></div></div>' +
      '<p class="hint" style="margin-top:10px">' +
      weekDone +
      ' check-ins in the last 7 days.</p>';
  }

  function renderInsight() {
    var el = $('insight-box');
    var habitDays = [];
    var nonHabitDays = [];

    for (var i = 0; i < 14; i++) {
      var ds = shiftISO(-i);
      var spent = state.expenses.reduce(function (acc, e) {
        return e.date === ds ? acc + e.amount : acc;
      }, 0);
      var hasHabit = state.habits.some(function (h) {
        return Boolean(h.completions[ds]);
      });
      if (hasHabit) habitDays.push(spent);
      else nonHabitDays.push(spent);
    }

    var average = function (arr) {
      return arr.reduce(function (a, b) {
        return a + b;
      }, 0) / arr.length;
    };

    if (state.habits.length && habitDays.length >= 2 && nonHabitDays.length >= 2) {
      var avgHabit = average(habitDays);
      var avgNon = average(nonHabitDays);
      var diff = Math.abs(avgNon - avgHabit);
      var compare =
        avgHabit < avgNon
          ? ' That’s <strong>' + money(diff) + ' less</strong> per day on habit days.'
          : avgHabit > avgNon
          ? ' That’s <strong>' + money(diff) + ' more</strong> per day on habit days.'
          : ' Both averages are the same.';
      el.innerHTML =
        '<p class="insight-text">Over the last 14 days, you spent <strong>' +
        money(avgHabit) +
        '</strong> on average on days with a completed habit, compared with <strong>' +
        money(avgNon) +
        '</strong> on habit-free days.' +
        compare +
        '</p>';
    } else {
      el.innerHTML =
        '<p class="insight-text muted">Complete habits and log expenses for a few days to unlock a spending-vs-habit insight.</p>';
    }
  }

  function renderAnalytics() {
    var monthExpenses = getMonthExpenses();
    var manager = buildTracker(monthExpenses, state.budget);
    var total = manager.getTotalSpent();

    renderCategoryChart(manager, total);
    renderEssentialChart(manager, total);
    renderTrendChart();
    renderHabitAnalytics();
    renderInsight();
  }

  function renderSync() {
    var count = getMonthExpenses().length;
    var btn = $('sync-btn');
    btn.disabled = count === 0 || syncing;
    btn.textContent = syncing ? '⏳ Syncing…' : '☁️ Sync to cloud';

    $('sync-count').textContent = count
      ? count + (count === 1 ? ' expense' : ' expenses') + ' ready to sync'
      : 'No expenses to sync yet';
    $('last-synced').textContent = state.lastSyncedAt
      ? 'Last synced ' + new Date(state.lastSyncedAt).toLocaleString('en-IN')
      : 'Never synced';
    $('sync-hint').textContent =
      count === 0
        ? 'Add at least one expense this month to enable sync.'
        : 'Simulated sync — no real data leaves your browser.';

    var statusEl = $('sync-status');
    if (syncStatus) {
      statusEl.innerHTML =
        '<div class="status-banner ' +
        syncStatus.type +
        '" role="status">' +
        escapeHtml(syncStatus.message) +
        '</div>';
    } else {
      statusEl.innerHTML = '';
    }
  }

  function renderAll() {
    applyTheme();
    renderBudget();
    renderExpenseList();
    renderHabits();
    renderAnalytics();
    renderSync();
  }

  /* ------------------------------------------------------------------------
     Forms
     ------------------------------------------------------------------------ */

  function setFieldError(id, message) {
    var el = $(id);
    if (el) el.textContent = message || '';
  }

  function resetExpenseForm() {
    editingExpenseId = null;
    var form = $('expense-form');
    form.reset();
    $('exp-date').value = todayISO();
    $('exp-category').value = 'Food';
    $('exp-essential').checked = false;
    $('expense-submit').textContent = 'Add expense';
    $('expense-form-mode').textContent = 'New expense';
    $('expense-cancel').classList.add('hidden');
    setFieldError('expense-error', '');
    ['exp-title', 'exp-amount', 'exp-date'].forEach(function (id) {
      $(id).removeAttribute('aria-invalid');
    });
    renderExpenseList();
  }

  function startEditExpense(expense) {
    editingExpenseId = expense.id;
    $('exp-title').value = expense.title;
    $('exp-amount').value = expense.amount;
    $('exp-date').value = expense.date;
    $('exp-category').value = expense.category;
    $('exp-essential').checked = Boolean(expense.isEssential);
    $('exp-note').value = expense.note || '';
    $('expense-submit').textContent = 'Update expense';
    $('expense-form-mode').textContent = 'Editing expense';
    $('expense-cancel').classList.remove('hidden');
    setFieldError('expense-error', '');
  }

  function handleExpenseSubmit(event) {
    event.preventDefault();
    setFieldError('expense-error', '');
    ['exp-title', 'exp-amount', 'exp-date'].forEach(function (id) {
      $(id).removeAttribute('aria-invalid');
    });

    var title = $('exp-title').value.trim();
    var amountRaw = $('exp-amount').value.trim();
    var amount = Number(amountRaw);
    var date = $('exp-date').value;
    var category = normalizeCategory($('exp-category').value);
    var isEssential = $('exp-essential').checked;
    var note = $('exp-note').value.trim();

    var error = '';
    if (!title) {
      error = 'Please enter a title.';
      $('exp-title').setAttribute('aria-invalid', 'true');
    } else if (title.length > MAX_TITLE) {
      error = 'Title must be ' + MAX_TITLE + ' characters or fewer.';
      $('exp-title').setAttribute('aria-invalid', 'true');
    }

    if (!error) {
      if (!amountRaw) {
        error = 'Please enter an amount.';
        $('exp-amount').setAttribute('aria-invalid', 'true');
      } else if (!Number.isFinite(amount)) {
        error = 'Amount must be a valid number.';
        $('exp-amount').setAttribute('aria-invalid', 'true');
      } else if (amount <= 0) {
        error = 'Amount must be greater than zero.';
        $('exp-amount').setAttribute('aria-invalid', 'true');
      } else if (amount > MAX_AMOUNT) {
        error = 'Amount is too large.';
        $('exp-amount').setAttribute('aria-invalid', 'true');
      }
    }

    if (!error && !isValidISODate(date)) {
      error = 'Please choose a valid date.';
      $('exp-date').setAttribute('aria-invalid', 'true');
    }

    if (!error && note.length > MAX_NOTE) {
      error = 'Note must be ' + MAX_NOTE + ' characters or fewer.';
    }

    if (error) {
      setFieldError('expense-error', error);
      return;
    }

    var rounded = Math.round(amount * 100) / 100;

    if (editingExpenseId) {
      var existing = state.expenses.find(function (e) {
        return e.id === editingExpenseId;
      });
      if (existing) {
        existing.title = title;
        existing.amount = rounded;
        existing.date = date;
        existing.category = category;
        existing.isEssential = isEssential;
        existing.note = note;
        toast('Expense updated');
      }
    } else {
      state.expenses.push({
        id: makeId(),
        title: title,
        amount: rounded,
        date: date,
        category: category,
        isEssential: isEssential,
        note: note,
        createdAt: Date.now(),
      });
      toast('Expense added');
    }

    syncStatus = null;
    saveState();
    resetExpenseForm();
    renderAll();
  }

  function handleBudgetSubmit(event) {
    event.preventDefault();
    var raw = $('budget-input').value.trim();
    var value = Number(raw);
    var input = $('budget-input');

    if (!raw || !Number.isFinite(value)) {
      setFieldError('budget-error', 'Please enter a valid budget amount.');
      input.setAttribute('aria-invalid', 'true');
      return;
    }
    if (value <= 0) {
      setFieldError('budget-error', 'Budget must be greater than zero.');
      input.setAttribute('aria-invalid', 'true');
      return;
    }
    if (value > MAX_AMOUNT) {
      setFieldError('budget-error', 'Budget is too large.');
      input.setAttribute('aria-invalid', 'true');
      return;
    }

    input.removeAttribute('aria-invalid');
    setFieldError('budget-error', '');
    state.budget = Math.round(value * 100) / 100;
    syncStatus = null;
    saveState();
    renderAll();
    toast('Budget updated');
  }

  function handleHabitSubmit(event) {
    event.preventDefault();
    var input = $('habit-name');
    var name = input.value.trim();
    if (!name) {
      setFieldError('habit-error', 'Please enter a habit name.');
      input.setAttribute('aria-invalid', 'true');
      return;
    }
    if (name.length > MAX_HABIT) {
      setFieldError('habit-error', 'Habit name must be ' + MAX_HABIT + ' characters or fewer.');
      input.setAttribute('aria-invalid', 'true');
      return;
    }

    input.removeAttribute('aria-invalid');
    setFieldError('habit-error', '');
    var category = $('habit-category').value;

    state.habits.push({
      id: makeId(),
      name: name,
      category: category ? normalizeCategory(category) : '',
      completions: {},
      createdAt: Date.now(),
    });

    input.value = '';
    $('habit-category').value = '';
    saveState();
    renderAll();
    toast('Habit added');
  }

  /* ------------------------------------------------------------------------
     Actions
     ------------------------------------------------------------------------ */

  function handleExpenseListClick(event) {
    var btn = event.target.closest('button[data-action]');
    if (!btn) return;
    var id = btn.dataset.id;
    var action = btn.dataset.action;

    if (action === 'edit') {
      var expense = state.expenses.find(function (e) {
        return e.id === id;
      });
      if (!expense) return;
      startEditExpense(expense);
      $('expense-form').scrollIntoView({ behavior: 'smooth', block: 'center' });
      $('exp-title').focus({ preventScroll: true });
    } else if (action === 'delete') {
      var target = state.expenses.find(function (e) {
        return e.id === id;
      });
      if (!target) return;
      if (!window.confirm('Delete "' + target.title + '" (' + money(target.amount) + ')?')) return;
      state.expenses = state.expenses.filter(function (e) {
        return e.id !== id;
      });
      if (editingExpenseId === id) resetExpenseForm();
      syncStatus = null;
      saveState();
      renderAll();
      toast('Expense deleted');
    }
  }

  function handleHabitListClick(event) {
    var btn = event.target.closest('button[data-action]');
    if (!btn) return;
    var id = btn.dataset.id;
    var action = btn.dataset.action;
    var habit = state.habits.find(function (h) {
      return h.id === id;
    });
    if (!habit) return;

    if (action === 'toggle-habit') {
      var today = todayISO();
      if (habit.completions[today]) delete habit.completions[today];
      else habit.completions[today] = true;
      saveState();
      renderAll();
    } else if (action === 'delete-habit') {
      if (!window.confirm('Delete habit "' + habit.name + '" and its history?')) return;
      state.habits = state.habits.filter(function (h) {
        return h.id !== id;
      });
      saveState();
      renderAll();
      toast('Habit deleted');
    }
  }

  function handleSync() {
    if (syncing) return;
    var monthExpenses = getMonthExpenses();
    if (monthExpenses.length === 0) return;

    var tracker = buildTracker(monthExpenses, state.budget);
    var list = tracker.getAll();

    syncing = true;
    syncStatus = null;
    renderSync();

    Promise.all([saveExpensesToCloud(list), wait(800)])
      .then(function (results) {
        state.lastSyncedAt = new Date().toISOString();
        syncStatus = { type: 'success', message: results[0] };
        saveState();
        toast('Cloud sync complete');
      })
      .catch(function (error) {
        syncStatus = { type: 'error', message: 'Sync failed: ' + String(error) };
      })
      .then(function () {
        syncing = false;
        renderSync();
      });
  }

  function loadSampleData() {
    if (
      (state.expenses.length > 0 || state.habits.length > 0) &&
      !window.confirm('Replace your current expenses and habits with sample data?')
    ) {
      return;
    }

    var month = currentMonthKey();
    var todayDay = new Date().getDate();
    var dayInMonth = function (offset) {
      return month + '-' + pad2(Math.max(1, todayDay - offset));
    };
    var now = Date.now();

    var expenses = [
      {
        id: makeId(),
        title: 'Groceries',
        amount: 100,
        category: 'Food',
        isEssential: true,
        date: dayInMonth(0),
        note: 'Weekly groceries',
        createdAt: now - 4000,
      },
      {
        id: makeId(),
        title: 'Movie',
        amount: 80,
        category: 'Entertainment',
        isEssential: false,
        date: dayInMonth(1),
        note: 'Weekend movie',
        createdAt: now - 3000,
      },
      {
        id: makeId(),
        title: 'Medicine',
        amount: 120,
        category: 'Health',
        isEssential: true,
        date: dayInMonth(2),
        note: '',
        createdAt: now - 2000,
      },
      {
        id: makeId(),
        title: 'Shopping',
        amount: 50,
        category: 'Personal',
        isEssential: false,
        date: dayInMonth(3),
        note: '',
        createdAt: now - 1000,
      },
    ];

    var makeCompletions = function (offsets) {
      var result = {};
      offsets.forEach(function (offset) {
        result[shiftISO(-offset)] = true;
      });
      return result;
    };

    var habits = [
      {
        id: makeId(),
        name: 'Drink 2L water',
        category: 'Health',
        completions: makeCompletions([0, 1, 2, 4, 5, 6]),
        createdAt: now - 6000,
      },
      {
        id: makeId(),
        name: 'No-spend day',
        category: 'Other',
        completions: makeCompletions([1, 3]),
        createdAt: now - 5000,
      },
      {
        id: makeId(),
        name: 'Workout',
        category: 'Health',
        completions: makeCompletions([0, 2, 3, 5]),
        createdAt: now - 4500,
      },
    ];

    var theme = state.theme;
    state = defaultState();
    state.theme = theme;
    state.listScope = 'month';
    state.budget = SAMPLE_BUDGET;
    state.expenses = expenses;
    state.habits = habits;

    syncing = false;
    syncStatus = null;
    editingExpenseId = null;
    saveState();
    resetExpenseForm();
    renderAll();
    toast('Sample data loaded');
  }

  function resetData() {
    if (!window.confirm('Reset all data (budget, expenses, habits)? This cannot be undone.')) {
      return;
    }
    var theme = state.theme;
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (e) {
      /* ignore */
    }
    state = defaultState();
    state.theme = theme;
    syncing = false;
    syncStatus = null;
    editingExpenseId = null;
    saveState();
    resetExpenseForm();
    renderAll();
    toast('All data reset');
  }

  function toggleTheme() {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    saveState();
    applyTheme();
  }

  function setScope(scope) {
    state.listScope = scope === 'all' ? 'all' : 'month';
    saveState();
    renderExpenseList();
  }

  /* ------------------------------------------------------------------------
     Init
     ------------------------------------------------------------------------ */

  function init() {
    applyTheme();
    resetExpenseForm();

    if (window.matchMedia) {
      var darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
      if (typeof darkQuery.addEventListener === 'function') {
        darkQuery.addEventListener('change', function (event) {
          // Only follow system changes if the user has not picked a theme explicitly
          // in this session; stored theme still wins after reload.
          if (!localStorage.getItem(STORAGE_KEY)) {
            state.theme = event.matches ? 'dark' : 'light';
            applyTheme();
          }
        });
      }
    }

    $('expense-form').addEventListener('submit', handleExpenseSubmit);
    $('expense-form').addEventListener('input', function () {
      if ($('expense-error').textContent) setFieldError('expense-error', '');
    });
    $('expense-cancel').addEventListener('click', function () {
      resetExpenseForm();
      setFieldError('expense-error', '');
    });

    $('budget-form').addEventListener('submit', handleBudgetSubmit);
    $('budget-input').addEventListener('input', function () {
      $('budget-input').removeAttribute('aria-invalid');
      setFieldError('budget-error', '');
    });

    $('habit-form').addEventListener('submit', handleHabitSubmit);
    $('habit-name').addEventListener('input', function () {
      $('habit-name').removeAttribute('aria-invalid');
      setFieldError('habit-error', '');
    });

    $('expense-list').addEventListener('click', handleExpenseListClick);
    $('habit-list').addEventListener('click', handleHabitListClick);
    $('scope-month').addEventListener('click', function () {
      setScope('month');
    });
    $('scope-all').addEventListener('click', function () {
      setScope('all');
    });

    $('btn-theme').addEventListener('click', toggleTheme);
    $('btn-sample').addEventListener('click', loadSampleData);
    $('btn-reset').addEventListener('click', resetData);
    $('sync-btn').addEventListener('click', handleSync);

    renderAll();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
