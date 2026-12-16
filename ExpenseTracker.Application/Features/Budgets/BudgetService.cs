using ExpenseTracker.Application.Common;
using ExpenseTracker.Application.Common.Interfaces;
using ExpenseTracker.Domain.Entities;

namespace ExpenseTracker.Application.Features.Budgets
{
    public class BudgetService : IBudgetService
    {
        private readonly IBudgetRepository _budgets;
        private readonly ICategoryRepository _categories;
        private readonly TimeProvider _time;

        public BudgetService(IBudgetRepository budgets, ICategoryRepository categories, TimeProvider time)
        {
            _budgets = budgets;
            _categories = categories;
            _time = time;
        }

        public async Task<BudgetOverviewDto> GetOverviewAsync(Guid userId, DateOnly? month)
        {
            var first = FirstOfMonth(month ?? DateOnly.FromDateTime(_time.GetUtcNow().UtcDateTime));
            var last = first.AddMonths(1).AddDays(-1);

            // For each category the budget in force is the newest one that started on or before this month.
            var inForce = (await _budgets.GetStartedByAsync(userId, first))
                .GroupBy(b => b.CategoryId)
                .Select(g => g.OrderByDescending(b => b.EffectiveMonth).First())
                .ToList();

            var spent = await _budgets.GetSpentByCategoryAsync(userId, first, last);

            var items = inForce.Select(b =>
            {
                var s = spent.GetValueOrDefault(b.CategoryId);
                return new BudgetProgressDto
                {
                    BudgetId = b.Id,
                    CategoryId = b.CategoryId,
                    CategoryName = b.Category?.Name ?? string.Empty,
                    MonthlyLimit = b.MonthlyLimit,
                    EffectiveMonth = b.EffectiveMonth,
                    Spent = s,
                    Remaining = BudgetCalculator.Remaining(b.MonthlyLimit, s),
                    PercentUsed = BudgetCalculator.PercentUsed(b.MonthlyLimit, s),
                    Status = BudgetCalculator.StatusOf(b.MonthlyLimit, s)
                };
            })
            .OrderByDescending(i => i.PercentUsed)
            .ThenBy(i => i.CategoryName)
            .ToList();

            return new BudgetOverviewDto
            {
                Month = first,
                TotalLimit = items.Sum(i => i.MonthlyLimit),
                TotalSpent = items.Sum(i => i.Spent),
                Items = items
            };
        }

        public async Task<ServiceResult<BudgetDto>> CreateAsync(Guid userId, CreateBudgetRequest request)
        {
            var category = await _categories.GetVisibleAsync(userId, request.CategoryId);
            if (category is null)
                return ServiceResult<BudgetDto>.Invalid("Category does not exist.");

            var month = FirstOfMonth(request.EffectiveMonth);
            if (await _budgets.ExistsAsync(userId, category.Id, month))
                return ServiceResult<BudgetDto>.Conflict("A budget for this category and month already exists. Update it instead.");

            var budget = new Budget
            {
                UserId = userId,
                CategoryId = category.Id,
                Category = category,
                MonthlyLimit = request.MonthlyLimit,
                EffectiveMonth = month
            };
            await _budgets.AddAsync(budget);
            return ServiceResult<BudgetDto>.Ok(ToDto(budget));
        }

        public async Task<ServiceResult<BudgetDto>> UpdateAsync(Guid userId, Guid id, UpdateBudgetRequest request)
        {
            var budget = await _budgets.GetByIdAsync(userId, id);
            if (budget is null)
                return ServiceResult<BudgetDto>.NotFound("Budget not found.");

            budget.MonthlyLimit = request.MonthlyLimit;
            await _budgets.UpdateAsync(budget);
            return ServiceResult<BudgetDto>.Ok(ToDto(budget));
        }

        public static DateOnly FirstOfMonth(DateOnly d) => new(d.Year, d.Month, 1);

        private static BudgetDto ToDto(Budget b) => new()
        {
            Id = b.Id,
            CategoryId = b.CategoryId,
            CategoryName = b.Category?.Name ?? string.Empty,
            MonthlyLimit = b.MonthlyLimit,
            EffectiveMonth = b.EffectiveMonth
        };
    }
}
