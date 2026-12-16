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
}
}