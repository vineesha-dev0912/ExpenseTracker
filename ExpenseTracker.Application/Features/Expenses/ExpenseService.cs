using ExpenseTracker.Application.Common;
using ExpenseTracker.Application.Common.Interfaces;
using ExpenseTracker.Domain.Entities;

namespace ExpenseTracker.Application.Features.Expenses
{
    public class ExpenseService : IExpenseService
    {
        private readonly IExpenseRepository _expenses;
        private readonly ICategoryRepository _categories;

        public ExpenseService(IExpenseRepository expenses, ICategoryRepository categories)
        {
            _expenses = expenses;
            _categories = categories;
        }

        public async Task<PagedResult<ExpenseDto>> GetPagedAsync(Guid userId, ExpenseQuery query)
        {
            var page = await _expenses.GetPagedAsync(userId, query);
            return new PagedResult<ExpenseDto>
            {
                Items = page.Items.Select(e => ToDto(e)).ToList(),
                Page = page.Page,
                PageSize = page.PageSize,
                TotalCount = page.TotalCount
            };
        }

        public async Task<ServiceResult<ExpenseDto>> GetByIdAsync(Guid userId, Guid id)
        {
            var expense = await _expenses.GetByIdAsync(userId, id);
            return expense is null
                ? ServiceResult<ExpenseDto>.NotFound("Expense not found.")
                : ServiceResult<ExpenseDto>.Ok(ToDto(expense));
        }

        public async Task<ServiceResult<ExpenseDto>> CreateAsync(Guid userId, CreateExpenseRequest request)
        {
            var category = await _categories.GetVisibleAsync(userId, request.CategoryId);
            if (category is null)
                return ServiceResult<ExpenseDto>.Invalid("Category does not exist.");

            var expense = new Expense
            {
                UserId = userId,
                CategoryId = category.Id,
                Category = category,
                Amount = request.Amount,
                Date = request.Date,
                PaymentMethod = request.PaymentMethod,
                Note = Clean(request.Note)
            };

            await _expenses.AddAsync(expense);
            return ServiceResult<ExpenseDto>.Ok(ToDto(expense));
        }

        public async Task<ServiceResult<ExpenseDto>> UpdateAsync(Guid userId, Guid id, UpdateExpenseRequest request)
        {
            var expense = await _expenses.GetByIdAsync(userId, id);
            if (expense is null)
                return ServiceResult<ExpenseDto>.NotFound("Expense not found.");

            var category = await _categories.GetVisibleAsync(userId, request.CategoryId);
            if (category is null)
                return ServiceResult<ExpenseDto>.Invalid("Category does not exist.");

            // Change only the foreign key. Assigning the Category object here would hand EF Core a second copy
            // of a category it already tracks (the one loaded with the expense) and the save would fail
            // whenever the category was not changed.
            expense.CategoryId = category.Id;
            expense.Amount = request.Amount;
            expense.Date = request.Date;
            expense.PaymentMethod = request.PaymentMethod;
            expense.Note = Clean(request.Note);

            await _expenses.UpdateAsync(expense);
            return ServiceResult<ExpenseDto>.Ok(ToDto(expense, category.Name));
        }

        public async Task<ServiceResult<bool>> DeleteAsync(Guid userId, Guid id)
        {
            var expense = await _expenses.GetByIdAsync(userId, id);
            if (expense is null)
                return ServiceResult<bool>.NotFound("Expense not found.");

            expense.IsDeleted = true; // soft delete
            await _expenses.UpdateAsync(expense);
            return ServiceResult<bool>.Ok(true);
        }

        private static string? Clean(string? note) =>
            string.IsNullOrWhiteSpace(note) ? null : note.Trim();

        private static ExpenseDto ToDto(Expense e, string? categoryName = null) => new()
        {
            Id = e.Id,
            CategoryId = e.CategoryId,
            CategoryName = categoryName ?? e.Category?.Name ?? string.Empty,
            Amount = e.Amount,
            Date = e.Date,
            PaymentMethod = e.PaymentMethod,
            Note = e.Note,
            CreatedAt = e.CreatedAt
        };
    }
}
