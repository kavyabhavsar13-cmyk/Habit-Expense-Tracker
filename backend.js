function createExpenseManager(intialBudget){
let budget=intialBudget;
let expenses=[];
return{
    addExpense(title, amount, category, isEssential){
    expenses.push({title, amount, category, isEssential});
    }
    ,getall(){
        return [...expenses];
    }
    ,getremainingBudget(){
        let totalExpenses=expenses.reduce((acc, expense)=>acc+expense.amount, 0);
        return budget-totalExpenses;
}
    ,getTotalspent(){
        return expenses.reduce((acc, expense)=>acc+expense.amount, 0);
    }
    ,getEssentialExpenses(){
        return expenses.filter(expense=>expense.isEssential);
    }
    ,getCategoryExpenses(category){
        return expenses.filter(expense=>expense.category===category);
}
    ,getSummaryLabels(){
        return expenses.map(expense=>`${expense.title} (${expense.amount}) - ${expense.category}`);
}
}
}
function saveExpensesToCloud(expenseList) {
    return new Promise((resolve, reject) => {
        setTimeout(()=>{
             if (expenseList.length === 0) {
        reject("Error: No expenses to save.");
      } else {
        resolve(`Successfully synced ${expenseList.length} items to cloud.`)
      }
        })
})
}
async function runTracker(){
    const tracker = createExpenseManager(500);


  tracker.addExpense("Groceries", 100, "Food", true);
  tracker.addExpense("Movie", 80, "Entertainment", false);
  tracker.addExpense("Medicine", 120, "Health", true);
  tracker.addExpense("Shopping", 50, "Personal", false);
   console.log("Summary Labels:");
  console.log(tracker.getSummaryLabels());

  console.log("Essential Expenses:");
  console.log(tracker.getEssentialExpenses());

  console.log("Food Expenses:");
  console.log(tracker.getCategoryExpenses("Food"));

  console.log("Total Spent:", tracker.getTotalSpent());

  console.log("Remaining Budget:", tracker.getRemainingBudget());
  try{
    const result= await saveExpensesToCloud(tracker.getall());
    console.log(result);

}
catch(error){
    console.error("sync failed:", error);
}
try{
    const result= await saveExpensesToCloud([]);
    console.log(result);

}
catch(error){
    console.error("sync failed:", error);
}
}
