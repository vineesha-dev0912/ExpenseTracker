namespace ExpenseTracker.Application.Features.Budgets
{
    public enum BudgetStatus { Ok, Warning, Over }

    public class CreateBudgetRequest
    {
        public Guid CategoryId { get; set; }
        public decimal MonthlyLimit { get; set; }
        /// <summary>Any day in the first month the limit applies to; it is normalised to the 1st.</summary>
        public DateOnly EffectiveMonth { get; set; }
    }

    public class UpdateBudgetRequest
    {
        public decimal MonthlyLimit { get; set; }
    }

    public class BudgetDto
    {
        public Guid Id { get; set; }
        public Guid CategoryId { get; set; }
        public string CategoryName { get; set; } = string.Empty;
        public decimal MonthlyLimit { get; set; }
        public DateOnly EffectiveMonth { get; set; }
    }

    /// <summary>One budget compared with the actual spend in a month.</summary>
    public class BudgetProgressDto
    {
        public Guid BudgetId { get; set; }
        public Guid CategoryId { get; set; }
        public string CategoryName { get; set; } = string.Empty;
        public decimal MonthlyLimit { get; set; }
        /// <summary>First month this limit applies from (the budget row in force for the viewed month).</summary>
        public DateOnly EffectiveMonth { get; set; }
        public decimal Spent { get; set; }
        public decimal Remaining { get; set; }
        public decimal PercentUsed { get; set; }
        public BudgetStatus Status { get; set; }
    }

    public class BudgetOverviewDto
    {
        public DateOnly Month { get; set; }
        public decimal TotalLimit { get; set; }
        public decimal TotalSpent { get; set; }
        public List<BudgetProgressDto> Items { get; set; } = new();
    }
}
