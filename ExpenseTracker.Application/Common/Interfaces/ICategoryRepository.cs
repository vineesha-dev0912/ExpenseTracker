using ExpenseTracker.Domain.Entities;

namespace ExpenseTracker.Application.Common.Interfaces
{
    public interface ICategoryRepository
    {
        /// <summary>Default categories plus the user's own.</summary>
        Task<List<Category>> GetForUserAsync(Guid userId);
        Task<Category?> GetByIdAsync(Guid id);
        /// <summary>The category if it is a default one or belongs to the user, otherwise null.</summary>
        Task<Category?> GetVisibleAsync(Guid userId, Guid id);
        /// <summary>True if any non-deleted expense uses this category.</summary>
        Task<bool> HasExpensesAsync(Guid categoryId);
        /// <summary>True if the user already sees a category with this name (case-insensitive).</summary>
        Task<bool> NameExistsAsync(Guid userId, string name, Guid? excludeId = null);
        Task AddAsync(Category category);
        Task UpdateAsync(Category category);
        Task RemoveAsync(Category category);
    }
}
