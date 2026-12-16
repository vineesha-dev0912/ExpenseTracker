using ExpenseTracker.Application.Features.Reports;

namespace ExpenseTracker.Application.Common.Interfaces
{
    /// <summary>Read-only report queries (Dapper). Every method is scoped to one user and ignores soft-deleted expenses.</summary>
    public interface IReportRepository
    {
        Task<(decimal Total, int Count)> GetTotalAsync(Guid userId, DateOnly from, DateOnly to);
        Task<List<CategoryTotal>> GetCategoryTotalsAsync(Guid userId, DateOnly from, DateOnly to);
        /// <summary>One row per month for <paramref name="months"/> months from <paramref name="firstMonth"/>, zeros included.</summary>
        Task<List<MonthTotal>> GetMonthlyTotalsAsync(Guid userId, DateOnly firstMonth, int months);
    }
}
