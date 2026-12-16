using ExpenseTracker.Application.Common;
using ExpenseTracker.Application.Features.Expenses;
using ExpenseTracker.Domain.Entities;

namespace ExpenseTracker.Application.Common.Interfaces
{
    public interface IExpenseRepository
    {
        /// <summary>Only the user's own, non-deleted expenses, newest first.</summary>
        Task<PagedResult<Expense>> GetPagedAsync(Guid userId, ExpenseQuery query);
        /// <summary>The user's own, non-deleted expense, or null.</summary>
        Task<Expense?> GetByIdAsync(Guid userId, Guid id);
        Task AddAsync(Expense expense);
        Task UpdateAsync(Expense expense);
    }
}
