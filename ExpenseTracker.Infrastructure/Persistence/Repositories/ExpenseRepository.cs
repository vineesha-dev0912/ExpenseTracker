using ExpenseTracker.Application.Common;
using ExpenseTracker.Application.Common.Interfaces;
using ExpenseTracker.Application.Features.Expenses;
using ExpenseTracker.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace ExpenseTracker.Infrastructure.Persistence.Repositories
{
    public class ExpenseRepository : IExpenseRepository
    {
        private readonly AppDbContext _context;

        public ExpenseRepository(AppDbContext context)
        {
            _context = context;
        }

        public async Task<PagedResult<Expense>> GetPagedAsync(Guid userId, ExpenseQuery query)
        {
            // UserId filter comes first and always: no query can return another user's data.
            var q = _context.Expenses.AsNoTracking().Where(e => e.UserId == userId);

            if (query.CategoryId.HasValue) q = q.Where(e => e.CategoryId == query.CategoryId);
            if (query.From.HasValue) q = q.Where(e => e.Date >= query.From.Value);
            if (query.To.HasValue) q = q.Where(e => e.Date <= query.To.Value);
            if (query.PaymentMethod.HasValue) q = q.Where(e => e.PaymentMethod == query.PaymentMethod);

            if (!string.IsNullOrWhiteSpace(query.Search))
            {
                // Escape LIKE wildcards so "50%" searches for the text, not a pattern.
                var term = query.Search.Trim().Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_");
                q = q.Where(e => e.Note != null && EF.Functions.ILike(e.Note, $"%{term}%", "\\"));
            }

            var total = await q.CountAsync();
            var items = await q
                .Include(e => e.Category)
                .OrderByDescending(e => e.Date)
                .ThenByDescending(e => e.CreatedAt)
                .ThenBy(e => e.Id)
                .Skip((query.Page - 1) * query.PageSize)
                .Take(query.PageSize)
                .ToListAsync();

            return new PagedResult<Expense>
            {
                Items = items,
                Page = query.Page,
                PageSize = query.PageSize,
                TotalCount = total
            };
        }

        public Task<Expense?> GetByIdAsync(Guid userId, Guid id) =>
            _context.Expenses
                .Include(e => e.Category)
                .FirstOrDefaultAsync(e => e.Id == id && e.UserId == userId);

        public async Task AddAsync(Expense expense)
        {
            // Attach only the foreign key: the category row already exists.
            var category = expense.Category;
            expense.Category = null;
            await _context.Expenses.AddAsync(expense);
            await _context.SaveChangesAsync();
            expense.Category = category;
        }

        public async Task UpdateAsync(Expense expense)
        {
            await _context.SaveChangesAsync();
        }
    }
}
