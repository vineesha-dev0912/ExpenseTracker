namespace ExpenseTracker.Application.Features.Budgets
{
    /// <summary>The budget-vs-actual maths, kept free of any database so it is easy to test.</summary>
    public static class BudgetCalculator
    {
        /// <summary>From this share of the limit upwards a budget is flagged as a warning.</summary>
        public const decimal WarningPercent = 80m;

        public static decimal PercentUsed(decimal limit, decimal spent) =>
            limit <= 0 ? 0 : Math.Round(spent / limit * 100m, 1, MidpointRounding.AwayFromZero);

        public static decimal Remaining(decimal limit, decimal spent) => limit - spent;

        public static BudgetStatus StatusOf(decimal limit, decimal spent)
        {
            if (spent > limit) return BudgetStatus.Over;                   // exactly on the limit is not over
            return spent / (limit <= 0 ? 1 : limit) * 100m >= WarningPercent ? BudgetStatus.Warning : BudgetStatus.Ok;
        }
    }
}
