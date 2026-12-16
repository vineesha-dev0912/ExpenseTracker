using ExpenseTracker.Domain.Entities;

namespace ExpenseTracker.Application.Common.Interfaces
{
    public interface IBudgetRepository
    {
        /// <summary>All of the user's budgets that start on or before the month (with their category).</summary>
        Task<List<Budget>> GetStartedByAsync(Guid userId, DateOnly month);
        Task<Budget?> GetByIdAsync(Guid userId, Guid id);
        Task<bool> ExistsAsync(Guid userId, Guid categoryId, DateOnly effectiveMonth, Guid? excludeId = null);
        /// <summary>Non-deleted spend per category between the two dates, both included.</summary>
        Task<Dictionary<Guid, decimal>> GetSpentByCategoryAsync(Guid userId, DateOnly from, DateOnly to);
        Task AddAsync(Budget budget);
        Task UpdateAsync(Budget budget);
    }
}
