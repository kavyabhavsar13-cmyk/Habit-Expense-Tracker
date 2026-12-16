# Habit & Expense Tracker

A self-contained, vanilla JavaScript app that tracks daily expenses against a monthly budget, builds daily habits with streaks, generates spending analytics, and simulates cloud sync.

No build step, no dependencies, no CDN. Open `index.html` in a browser to use it.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | App layout and semantic structure |
| `styles.css` | Responsive light/dark theme, cards, charts, animations |
| `backend.js` | `createExpenseManager`, `saveExpensesToCloud`, `runTracker` |
| `app.js` | State, localStorage persistence, UI rendering, SVG/CSS charts, forms |
| `backend.test.js` | Node assertions for the core logic (`node backend.test.js`) |

## Features

- **Monthly budget** — editable, default `₹500`, color-coded ring (green → amber at 80% → red when overspent), remaining/over-budget alert.
- **Expenses** — add, edit, delete; fields: title, amount, date, category (`Food`, `Entertainment`, `Health`, `Personal`, `Other`), essential flag, optional note. Validation blocks empty titles, non-positive/NaN amounts, and invalid dates. List can be filtered to this month or all time.
- **Analytics** — category donut with legend, essential vs non-essential split, 14-day spending trend, habit completion/streak stats, and a spending-vs-habit insight. All charts are hand-built with SVG/CSS.
- **Daily habits** — add habits with an optional linked spending category, check off today, view 7-day completion grid, current streak and best streak, delete habit.
- **Cloud sync (simulated)** — syncs this month's expenses through `saveExpensesToCloud`, with a loading state, success/error banner, last-synced timestamp, and disabled state + hint when there are no expenses.
- **Persistence** — budget, expenses, habits, theme, list filter, and last-synced timestamp are saved in `localStorage`.
- **Extras** — light/dark theme toggle (defaults to system preference), "Sample data" loader, "Reset data", toast notifications, empty states, keyboard focus styles, reduced-motion support.

## Fixes made to the original script

`backend.js` keeps the original public API while fixing:

1. `runTracker()` called `getTotalSpent()` but only `getTotalspent()` existed → added both spellings.
2. `getall()` is kept and `getAll()` is provided as an alias.
3. `addExpense(title, amount, category, isEssential, meta)` accepts an optional `meta` object (`id`, `date`, `note`, `createdAt`) so the UI can use the manager without changing the original call shape.
4. The module is exportable in Node (`require('./backend.js')`) and auto-runs `runTracker()` only when run directly with `node backend.js`.
5. `saveExpensesToCloud` keeps the exact original contract: resolves with `Successfully synced N items to cloud.` and rejects with `Error: No expenses to save.` for an empty list.

`node backend.js` now prints Total Spent `350`, Remaining Budget `150`, the successful sync, and the caught `sync failed: Error: No expenses to save.` message.

## Run

- **In a browser:** open `index.html` directly (works over `file://`), or serve the folder:
  ```powershell
  node -e "const http=require('http'),fs=require('fs'),p=require('path');http.createServer((q,r)=>{const f=p.join(__dirname,q.url==='/'?'index.html':q.url.split('?')[0]);fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end()}r.writeHead(200,{'Content-Type':{'.html':'text/html','.css':'text/css','.js':'text/javascript'}[p.extname(f)]||'application/octet-stream'});r.end(d)})}).listen(4173)"
  ```
- **Core logic tests:** `node backend.test.js`
- **Original demo script:** `node backend.js`

## Manual test checklist

- [ ] Empty first load shows zero-state cards, `₹0` spent, budget `₹500`, sync button disabled with hint.
- [ ] "Load sample data" loads Groceries 100 / Movie 80 / Medicine 120 / Shopping 50 → spent `₹350`, remaining `₹150`, 70% ring, 4 expenses, 3 habits.
- [ ] Add expense with empty title / zero or negative amount / missing date → inline error, no item added.
- [ ] Add a valid expense → totals, ring, charts, list, and sync count update; reload keeps data.
- [ ] Edit an expense → form switches to "Update expense", cancel restores "Add expense".
- [ ] Delete an expense (confirm prompt) → list and totals update.
- [ ] Budget 80–99% → amber warning; budget exceeded → red ring, negative remaining, over-budget alert.
- [ ] Sync with expenses → button shows "Syncing…", then success banner and "Last synced" time; sync with no expenses → disabled.
- [ ] Habit check-off updates today's summary, streak, 7-day dots, and habit analytics; unchecking reverses it.
- [ ] Delete habit → removed with its history.
- [ ] Theme toggle switches light/dark and persists after reload.
- [ ] "Reset data" clears everything (keeps theme) and returns to the empty state.
- [ ] Layout is usable at mobile width and on desktop.

## Notes

- Budget and monthly analytics use the current calendar month (based on each expense's date).
- Habit "current streak" counts consecutive completed days ending today, or ending yesterday if today isn't checked off yet. "Best" is the longest consecutive run in history.
- Sync is simulated only; no network requests are made.
