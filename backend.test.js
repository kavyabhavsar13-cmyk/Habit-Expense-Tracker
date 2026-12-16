/*
 * Run with: node backend.test.js
 * Minimal assertions for backend.js (no test framework needed).
 */
const assert = require('assert');
const { createExpenseManager, saveExpensesToCloud, runTracker } = require('./backend.js');

async function main() {
  const tracker = createExpenseManager(500);
  tracker.addExpense('Groceries', 100, 'Food', true);
  tracker.addExpense('Movie', 80, 'Entertainment', false);
  tracker.addExpense('Medicine', 120, 'Health', true);
  tracker.addExpense('Shopping', 50, 'Personal', false, { date: '2026-12-01', note: 'gift' });

  assert.strictEqual(tracker.getTotalSpent(), 350);
  assert.strictEqual(tracker.getTotalspent(), 350);
  assert.strictEqual(tracker.getRemainingBudget(), 150);
  assert.strictEqual(tracker.getremainingBudget(), 150);
  assert.strictEqual(tracker.getAll().length, 4);
  assert.strictEqual(tracker.getall().length, 4);
  assert.strictEqual(tracker.getAll()[3].date, '2026-12-01');
  assert.strictEqual(tracker.getAll()[3].note, 'gift');

  // getAll/getall return copies, not the internal array
  const copy = tracker.getAll();
  copy.push({ title: 'Hack', amount: 1 });
  assert.strictEqual(tracker.getAll().length, 4);

  const essential = tracker.getEssentialExpenses();
  assert.strictEqual(essential.length, 2);
  assert.ok(essential.every((e) => e.isEssential));

  const food = tracker.getCategoryExpenses('Food');
  assert.strictEqual(food.length, 1);
  assert.strictEqual(food[0].title, 'Groceries');

  assert.deepStrictEqual(tracker.getSummaryLabels(), [
    'Groceries (100) - Food',
    'Movie (80) - Entertainment',
    'Medicine (120) - Health',
    'Shopping (50) - Personal',
  ]);

  const ok = await saveExpensesToCloud(tracker.getAll());
  assert.strictEqual(ok, 'Successfully synced 4 items to cloud.');

  await assert.rejects(
    () => saveExpensesToCloud([]),
    (err) => err === 'Error: No expenses to save.'
  );

  assert.strictEqual(typeof runTracker, 'function');

  console.log('All backend tests passed.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
