using ExpenseTracker.Application.Common;

namespace ExpenseTracker.Application.Features.Expenses
{
    public interface IExpenseService
    {
        Task<PagedResult<ExpenseDto>> GetPagedAsync(Guid userId, ExpenseQuery query);
        Task<ServiceResult<ExpenseDto>> GetByIdAsync(Guid userId, Guid id);
        Task<ServiceResult<ExpenseDto>> CreateAsync(Guid userId, CreateExpenseRequest request);
        Task<ServiceResult<ExpenseDto>> UpdateAsync(Guid userId, Guid id, UpdateExpenseRequest request);
        Task<ServiceResult<bool>> DeleteAsync(Guid userId, Guid id);
    }
}
