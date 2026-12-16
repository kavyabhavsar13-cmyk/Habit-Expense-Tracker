/*
 * Habit & Expense Tracker — core logic (backend.js)
 *
 * Original API kept intact and bug-fixed:
 *   - `getTotalspent` was defined but `getTotalSpent()` was called in runTracker().
 *     Both spellings now work.
 *   - `getall` is kept and `getAll` is provided as an alias.
 *   - `addExpense` accepts an optional 5th `meta` argument (id, date, note,
 *     createdAt) so the UI can attach extra fields without changing its shape.
 *
 * Works both as a classic browser script (globals) and as a Node module.
 */
function createExpenseManager(intialBudget) {
  let budget = Number(intialBudget);
  const expenses = [];

  function totalSpent() {
    return expenses.reduce((acc, expense) => acc + expense.amount, 0);
  }

  return {
    addExpense(title, amount, category, isEssential, meta) {
      expenses.push({
        ...(meta && typeof meta === 'object' ? meta : {}),
        title,
        amount,
        category,
        isEssential,
      });
    },

    getAll() {
      return [...expenses];
    },

    // Original spelling, kept for backwards compatibility.
    getall() {
      return [...expenses];
    },

    getremainingBudget() {
      return budget - totalSpent();
    },

    getRemainingBudget() {
      return budget - totalSpent();
    },

    getTotalspent() {
      return totalSpent();
    },

    getTotalSpent() {
      return totalSpent();
    },

    getEssentialExpenses() {
      return expenses.filter((expense) => expense.isEssential);
    },

    getCategoryExpenses(category) {
      return expenses.filter((expense) => expense.category === category);
    },

    getSummaryLabels() {
      return expenses.map(
        (expense) => `${expense.title} (${expense.amount}) - ${expense.category}`
      );
    },
  };
}

function saveExpensesToCloud(expenseList) {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      if (!Array.isArray(expenseList) || expenseList.length === 0) {
        reject('Error: No expenses to save.');
      } else {
        resolve(`Successfully synced ${expenseList.length} items to cloud.`);
      }
    });
  });
}

async function runTracker() {
  const tracker = createExpenseManager(500);

  tracker.addExpense('Groceries', 100, 'Food', true);
  tracker.addExpense('Movie', 80, 'Entertainment', false);
  tracker.addExpense('Medicine', 120, 'Health', true);
  tracker.addExpense('Shopping', 50, 'Personal', false);

  console.log('Summary Labels:');
  console.log(tracker.getSummaryLabels());

  console.log('Essential Expenses:');
  console.log(tracker.getEssentialExpenses());

  console.log('Food Expenses:');
  console.log(tracker.getCategoryExpenses('Food'));

  console.log('Total Spent:', tracker.getTotalSpent());

  console.log('Remaining Budget:', tracker.getRemainingBudget());

  try {
    const result = await saveExpensesToCloud(tracker.getall());
    console.log(result);
  } catch (error) {
    console.error('sync failed:', error);
  }

  try {
    const result = await saveExpensesToCloud([]);
    console.log(result);
  } catch (error) {
    console.error('sync failed:', error);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { createExpenseManager, saveExpensesToCloud, runTracker };
}

if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) {
  runTracker();
}
