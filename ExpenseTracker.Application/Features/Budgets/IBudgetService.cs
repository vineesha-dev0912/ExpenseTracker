using ExpenseTracker.Application.Common;

namespace ExpenseTracker.Application.Features.Budgets
{
    public interface IBudgetService
    {
        /// <summary>Budgets in force for the month (default: this month) compared with actual spend.</summary>
        Task<BudgetOverviewDto> GetOverviewAsync(Guid userId, DateOnly? month);
        Task<ServiceResult<BudgetDto>> CreateAsync(Guid userId, CreateBudgetRequest request);
        Task<ServiceResult<BudgetDto>> UpdateAsync(Guid userId, Guid id, UpdateBudgetRequest request);
    }
}
