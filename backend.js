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

}