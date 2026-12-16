using ExpenseTracker.Application.Common.Interfaces;
using ExpenseTracker.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace ExpenseTracker.Infrastructure.Persistence.Repositories
{
    public class CategoryRepository : ICategoryRepository
    {
        private readonly AppDbContext _context;

        public CategoryRepository(AppDbContext context)
        {
            _context = context;
        }

        public Task<List<Category>> GetForUserAsync(Guid userId) =>
            _context.Categories
                .AsNoTracking()
                .Where(c => c.UserId == null || c.UserId == userId)
                .ToListAsync();

        public Task<Category?> GetByIdAsync(Guid id) =>
            _context.Categories.FirstOrDefaultAsync(c => c.Id == id);

        public Task<Category?> GetVisibleAsync(Guid userId, Guid id) =>
            _context.Categories.AsNoTracking()
                .FirstOrDefaultAsync(c => c.Id == id && (c.UserId == null || c.UserId == userId));

        public Task<bool> HasExpensesAsync(Guid categoryId) =>
            _context.Expenses.AnyAsync(e => e.CategoryId == categoryId); // the query filter hides soft-deleted rows

        public Task<bool> NameExistsAsync(Guid userId, string name, Guid? excludeId = null)
        {
            var lower = name.ToLower();
            return _context.Categories.AnyAsync(c =>
                (c.UserId == null || c.UserId == userId)
                && c.Name.ToLower() == lower
                && (excludeId == null || c.Id != excludeId));
        }

        public async Task AddAsync(Category category)
        {
            await _context.Categories.AddAsync(category);
            await _context.SaveChangesAsync();
        }

        public async Task UpdateAsync(Category category)
        {
            _context.Categories.Update(category);
            await _context.SaveChangesAsync();
        }

        public async Task RemoveAsync(Category category)
        {
            // Soft-deleted expenses still point at the category: purge them so the delete can go through.
            await _context.Expenses.IgnoreQueryFilters()
                .Where(e => e.CategoryId == category.Id && e.IsDeleted)
                .ExecuteDeleteAsync();

            _context.Categories.Remove(category);
            await _context.SaveChangesAsync();
        }
    }
}
