using ExpenseTracker.Application.Common.Interfaces;
using ExpenseTracker.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace ExpenseTracker.Infrastructure.Persistence.Repositories
{
    public class BudgetRepository : IBudgetRepository
    {
        private readonly AppDbContext _context;

        public BudgetRepository(AppDbContext context)
        {
            _context = context;
        }

        public Task<List<Budget>> GetStartedByAsync(Guid userId, DateOnly month) =>
            _context.Budgets.AsNoTracking()
                .Include(b => b.Category)
                .Where(b => b.UserId == userId && b.EffectiveMonth <= month)
                .ToListAsync();

        public Task<Budget?> GetByIdAsync(Guid userId, Guid id) =>
            _context.Budgets.Include(b => b.Category)
                .FirstOrDefaultAsync(b => b.Id == id && b.UserId == userId);

        public Task<bool> ExistsAsync(Guid userId, Guid categoryId, DateOnly effectiveMonth, Guid? excludeId = null) =>
            _context.Budgets.AnyAsync(b => b.UserId == userId && b.CategoryId == categoryId
                && b.EffectiveMonth == effectiveMonth && (excludeId == null || b.Id != excludeId));

        public async Task<Dictionary<Guid, decimal>> GetSpentByCategoryAsync(Guid userId, DateOnly from, DateOnly to)
        {
            var rows = await _context.Expenses.AsNoTracking()      // the query filter hides soft-deleted rows
                .Where(e => e.UserId == userId && e.Date >= from && e.Date <= to)
                .GroupBy(e => e.CategoryId)
                .Select(g => new { CategoryId = g.Key, Total = g.Sum(e => e.Amount) })
                .ToListAsync();
            return rows.ToDictionary(r => r.CategoryId, r => r.Total);
        }

        public async Task AddAsync(Budget budget)
        {
            var category = budget.Category;
            budget.Category = null;             // the category row already exists: attach only the foreign key
            await _context.Budgets.AddAsync(budget);
            await _context.SaveChangesAsync();
            budget.Category = category;
        }

        public Task UpdateAsync(Budget budget) => _context.SaveChangesAsync();
    }
}
